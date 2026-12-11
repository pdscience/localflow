// Aceite de segurança do portal (spec §6.3): dois usuários-cliente de empresas
// A e B sob o gestor; JWT de A só enxerga A e não escreve onde não deve.
// Uso (ambiente local, nunca commitar valores):
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/portal-rls-check.mjs
// Opcional: SUPABASE_PUBLISHABLE_KEY / SUPABASE_ANON_KEY como apikey das chamadas
// com JWT de usuário (sem isso, a service_role é usada só como apikey; quem
// manda no RLS é o JWT de usuário em Authorization).
// Cria e apaga seus próprios usuários/empresas de teste ao final, sempre.
import { randomBytes } from "node:crypto";

const baseUrl = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "").replace(/\/$/, "");
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const userApiKey =
  process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || serviceKey;

if (!baseUrl || !serviceKey) {
  console.error("FAIL setup: defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente.");
  process.exit(2);
}

const runId = Date.now().toString(36) + randomBytes(3).toString("hex");
const created = { userA: null, userB: null, clientA: null, clientB: null, settings: false, requestA: null };
let passes = 0;
let failures = 0;

async function raw(method, path, { token = null, apiKey = serviceKey, body = undefined, prefer = null } = {}) {
  const headers = { apikey: apiKey, "Content-Type": "application/json" };
  if (prefer) headers.Prefer = prefer;
  // Sem JWT de usuário, o Bearer é a própria api key (service_role nas chamadas
  // svc): só apikey sem Authorization cairia para o papel anon no PostgREST.
  headers.Authorization = "Bearer " + (token || apiKey);
  const res = await fetch(baseUrl + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}
const svc = (method, path, body, prefer) => raw(method, path, { body, prefer });
const asUser = (token, method, path, body, prefer) =>
  raw(method, path, { token, apiKey: userApiKey, body, prefer });

async function check(label, fn) {
  try {
    await fn();
    passes += 1;
    console.log("PASS " + label);
  } catch (e) {
    failures += 1;
    console.log("FAIL " + label + ": " + (e instanceof Error ? e.message : String(e)));
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
const rows = (r) => (Array.isArray(r.data) ? r.data : []);
const detail = (r) => (r.data && r.data.message ? r.data.message : "HTTP " + r.status);

async function signIn(email, password) {
  const r = await raw("POST", "/auth/v1/token?grant_type=password", {
    apiKey: userApiKey,
    body: { email, password },
  });
  assert(r.status === 200 && r.data && r.data.access_token, "login de teste falhou (" + detail(r) + ")");
  return r.data.access_token;
}
async function createTestUser(email, password) {
  const r = await svc("POST", "/auth/v1/admin/users", {
    email, password, email_confirm: true, user_metadata: { portal_rls_check: runId },
  });
  // Se o servidor criou o usuário, devolve o id ANTES de qualquer assert:
  // assim o cleanup nunca perde um usuário recém-criado por divergência de status.
  if (r.data && r.data.id) return r.data.id;
  throw new Error("criar usuário de teste falhou (HTTP " + r.status + " " + detail(r) + ")");
}
async function createClient(managerId, planId, name) {
  const r = await svc("POST", "/rest/v1/clients?select=*", {
    user_id: managerId, name, segment: "Teste RLS", city: "Dourados - MS",
    owner: "Teste", phone: "", email: "", plan_id: planId, status: "active",
  }, "return=representation");
  assert(r.status === 201 && rows(r)[0] && rows(r)[0].id, "criar empresa de teste falhou (" + detail(r) + ")");
  return rows(r)[0].id;
}
async function insertSvc(path, body) {
  const r = await svc("POST", path, body, "return=representation");
  assert(r.status === 201, "insert de teste em " + path + " falhou (" + detail(r) + ")");
  return rows(r)[0] ?? null;
}

async function cleanup() {
  const errors = [];
  const tryDel = async (label, promise) => { try { await promise; } catch (e) { errors.push(label); } };
  // clients em cascata apagam sites/google/reviews/invoices/requests/client_access/notas
  if (created.clientA) await tryDel("clientA", svc("DELETE", "/rest/v1/clients?id=eq." + created.clientA));
  if (created.clientB) await tryDel("clientB", svc("DELETE", "/rest/v1/clients?id=eq." + created.clientB));
  if (created.settings) {
    const s = await svc("GET", "/rest/v1/settings?select=user_id&agency=eq." + encodeURIComponent(expectedAgency));
    for (const row of rows(s)) await tryDel("settings", svc("DELETE", "/rest/v1/settings?user_id=eq." + row.user_id));
  }
  if (created.userA) await tryDel("userA", svc("DELETE", "/auth/v1/admin/users/" + created.userA));
  if (created.userB) await tryDel("userB", svc("DELETE", "/auth/v1/admin/users/" + created.userB));
  return errors;
}

let expectedAgency = "";
let tokenA = "";
let tokenB = "";
let invoiceAId = null;
let reviewAId = null;

try {
  // --- setup sob o gestor existente ---
  const settingsRes = await svc("GET", "/rest/v1/settings?select=user_id,agency,phone,email&limit=1");
  let managerId = rows(settingsRes)[0]?.user_id ?? null;
  let expectedContact = rows(settingsRes)[0] ?? null;
  if (!managerId) {
    const c = await svc("GET", "/rest/v1/clients?select=user_id&limit=1");
    managerId = rows(c)[0]?.user_id ?? null;
  }
  assert(managerId, "gestor não encontrado (settings HTTP " + settingsRes.status + " " + detail(settingsRes) + "); aplique o seed antes.");
  const plansRes = await svc("GET", "/rest/v1/plans?select=id&limit=1");
  const planId = rows(plansRes)[0]?.id ?? null;
  assert(planId, "nenhum plano encontrado; aplique o seed antes.");

  if (!expectedContact) {
    expectedAgency = "Agência RLS " + runId;
    const r = await svc("POST", "/rest/v1/settings?select=agency,phone,email", {
      user_id: managerId, agency: expectedAgency, phone: "(00) 90000-0000", email: "rls" + runId + "@example.com",
    }, "return=representation");
    assert(r.status === 201 && rows(r)[0], "criar settings de teste falhou (" + detail(r) + ")");
    expectedContact = rows(r)[0];
    created.settings = true;
  } else {
    expectedAgency = expectedContact.agency;
  }

  const passwordA = "Rls!" + randomBytes(12).toString("hex");
  const passwordB = "Rls!" + randomBytes(12).toString("hex");
  created.userA = await createTestUser("portal-rls-a-" + runId + "@example.com", passwordA);
  created.userB = await createTestUser("portal-rls-b-" + runId + "@example.com", passwordB);
  created.clientA = await createClient(managerId, planId, "Empresa RLS A " + runId);
  created.clientB = await createClient(managerId, planId, "Empresa RLS B " + runId);
  const A = created.clientA;
  const B = created.clientB;

  for (const clientId of [A, B]) {
    await insertSvc("/rest/v1/client_sites", {
      client_id: clientId, url: "", domain: "", domain_expiry: "2099-12-31", ssl: false,
      uptime: 0, last_deploy: "2000-01-01", pages: 0, seo_score: 0,
    });
    await insertSvc("/rest/v1/google_profiles", {
      client_id: clientId, name: "Teste " + clientId.slice(0, 8), category: "", address: "",
      phone: "", hours: "", photos: 0, posts: 0, completeness: 0, verified: false,
    });
    const review = await insertSvc("/rest/v1/reviews", {
      client_id: clientId, author: "Teste RLS", rating: 5, text: "avaliação de teste", date: "2026-01-01", replied: false,
    });
    if (clientId === A) reviewAId = review.id;
    const invoice = await insertSvc("/rest/v1/invoices", {
      client_id: clientId, month: "Jan/2026", amount: 123.45, status: "pending",
    });
    if (clientId === A) invoiceAId = invoice.id;
    await insertSvc("/rest/v1/service_entries", {
      client_id: clientId, date: "2026-01-01", type: "Teste", description: "interno", responsible: "Agência", status: "done",
    });
    await insertSvc("/rest/v1/update_requests", {
      client_id: clientId, title: "Solicitação do gestor", description: "", status: "pending",
      priority: "medium", origin: "manager",
    });
    await insertSvc("/rest/v1/client_access", {
      user_id: clientId === A ? created.userA : created.userB, client_id: clientId,
      active: true, must_change_password: false,
    });
  }
  await insertSvc("/rest/v1/client_internal_notes", { client_id: A, notes: "nota interna de teste" });

  tokenA = await signIn("portal-rls-a-" + runId + "@example.com", passwordA);
  tokenB = await signIn("portal-rls-b-" + runId + "@example.com", passwordB);

  // --- leituras: A só vê A; zero de B ---
  await check("A lê clients e vê só a própria empresa", async () => {
    const r = await asUser(tokenA, "GET", "/rest/v1/clients?select=*");
    assert(r.status === 200 && rows(r).length === 1 && rows(r)[0].id === A, "esperado só A, veio " + JSON.stringify(rows(r).map((x) => x.id)));
  });
  await check("A não lê a empresa B em clients (id de B = zero linhas)", async () => {
    const r = await asUser(tokenA, "GET", "/rest/v1/clients?id=eq." + B);
    assert(r.status === 200 && rows(r).length === 0, "vazou B: " + JSON.stringify(rows(r)));
  });
  await check("B lê clients e vê só a própria empresa", async () => {
    const r = await asUser(tokenB, "GET", "/rest/v1/clients?select=*");
    assert(r.status === 200 && rows(r).length === 1 && rows(r)[0].id === B, "esperado só B");
  });
  await check("A lê reviews só da própria empresa (zero de B)", async () => {
    const all = await asUser(tokenA, "GET", "/rest/v1/reviews?select=*");
    assert(rows(all).length === 1 && rows(all)[0].client_id === A, "reviews inesperadas: " + rows(all).length);
    const b = await asUser(tokenA, "GET", "/rest/v1/reviews?client_id=eq." + B);
    assert(rows(b).length === 0, "vazou review de B");
  });
  await check("A lê invoices só da própria empresa (zero de B)", async () => {
    const all = await asUser(tokenA, "GET", "/rest/v1/invoices?select=*");
    assert(rows(all).length === 1 && rows(all)[0].client_id === A, "invoices inesperadas: " + rows(all).length);
    const b = await asUser(tokenA, "GET", "/rest/v1/invoices?client_id=eq." + B);
    assert(rows(b).length === 0, "vazou invoice de B");
  });
  await check("A lê client_sites só da própria empresa (zero de B)", async () => {
    const b = await asUser(tokenA, "GET", "/rest/v1/client_sites?client_id=eq." + B);
    const own = await asUser(tokenA, "GET", "/rest/v1/client_sites?client_id=eq." + A);
    assert(rows(b).length === 0 && rows(own).length === 1, "sites: B=" + rows(b).length + " A=" + rows(own).length);
  });
  await check("A lê google_profiles só da própria empresa (zero de B)", async () => {
    const b = await asUser(tokenA, "GET", "/rest/v1/google_profiles?client_id=eq." + B);
    const own = await asUser(tokenA, "GET", "/rest/v1/google_profiles?client_id=eq." + A);
    assert(rows(b).length === 0 && rows(own).length === 1, "google: B=" + rows(b).length + " A=" + rows(own).length);
  });
  await check("A lê update_requests só da própria empresa (zero de B)", async () => {
    const all = await asUser(tokenA, "GET", "/rest/v1/update_requests?select=*");
    assert(rows(all).every((x) => x.client_id === A) && rows(all).length >= 1, "requests vazaram ou sumiram");
    const b = await asUser(tokenA, "GET", "/rest/v1/update_requests?client_id=eq." + B);
    assert(rows(b).length === 0, "vazou request de B");
  });
  await check("A lê plans (authenticated pode SELECT)", async () => {
    const r = await asUser(tokenA, "GET", "/rest/v1/plans?select=id&limit=1");
    assert(r.status === 200 && rows(r).length === 1, "plans não lido por A");
  });
  await check("A lê client_access só da própria linha", async () => {
    const r = await asUser(tokenA, "GET", "/rest/v1/client_access?select=*");
    assert(rows(r).length === 1 && rows(r)[0].user_id === created.userA && rows(r)[0].client_id === A, "client_access inesperado");
  });
  await check("A não lê service_entries (sem policy de cliente)", async () => {
    const r = await asUser(tokenA, "GET", "/rest/v1/service_entries?client_id=eq." + A);
    assert(rows(r).length === 0, "service_entries visível ao cliente");
  });
  await check("A não lê client_internal_notes (só gestor)", async () => {
    const r = await asUser(tokenA, "GET", "/rest/v1/client_internal_notes?client_id=eq." + A);
    assert(rows(r).length === 0, "nota interna visível ao cliente");
  });
  await check("A não lê settings direto (contato só via RPC)", async () => {
    const r = await asUser(tokenA, "GET", "/rest/v1/settings?select=*");
    assert(rows(r).length === 0, "settings legível direto pelo cliente");
  });
  await check("A lê get_my_agency_contact (agência/phone/email do gestor dono)", async () => {
    const r = await asUser(tokenA, "POST", "/rest/v1/rpc/get_my_agency_contact", {});
    const contact = Array.isArray(r.data) ? (r.data[0] ?? null) : r.data;
    assert(r.status === 200 && contact && contact.agency === expectedContact.agency
      && contact.phone === expectedContact.phone && contact.email === expectedContact.email,
      "contato inesperado: " + JSON.stringify(contact));
    assert(contact && !("notify_requests" in contact), "RPC vazou campos além de agency/phone/email");
  });

  // --- escritas do cliente ---
  await check("A insere solicitação pending origin=client para A (201)", async () => {
    const r = await asUser(tokenA, "POST", "/rest/v1/update_requests?select=*", {
      client_id: A, title: "Teste RLS", description: "solicitação de teste", status: "pending",
      priority: "medium", origin: "client", requested_by: created.userA,
    }, "return=representation");
    assert(r.status === 201 && rows(r)[0] && rows(r)[0].id, "insert recusado: " + detail(r));
    created.requestA = rows(r)[0].id;
  });
  await check("A não insere solicitação com status done", async () => {
    const r = await asUser(tokenA, "POST", "/rest/v1/update_requests", {
      client_id: A, title: "Teste done", description: "", status: "done", priority: "medium", origin: "client",
    });
    assert(r.status >= 400, "status done aceito (HTTP " + r.status + ")");
  });
  await check("A não forja origin=manager", async () => {
    const r = await asUser(tokenA, "POST", "/rest/v1/update_requests", {
      client_id: A, title: "Teste origin", description: "", status: "pending", priority: "medium", origin: "manager",
    });
    assert(r.status >= 400, "origin manager aceito (HTTP " + r.status + ")");
  });
  await check("A não insere solicitação para B", async () => {
    const r = await asUser(tokenA, "POST", "/rest/v1/update_requests", {
      client_id: B, title: "Teste B", description: "", status: "pending", priority: "medium", origin: "client",
    });
    assert(r.status >= 400, "insert para B aceito (HTTP " + r.status + ")");
  });
  await check("A não forja requested_by de outro usuário", async () => {
    const r = await asUser(tokenA, "POST", "/rest/v1/update_requests", {
      client_id: A, title: "Teste requested_by", description: "", status: "pending",
      priority: "medium", origin: "client", requested_by: created.userB,
    });
    assert(r.status >= 400, "requested_by alheio aceito (HTTP " + r.status + ")");
  });
  await check("A não atualiza invoices (0 linhas, valor intacto)", async () => {
    const r = await asUser(tokenA, "PATCH", "/rest/v1/invoices?id=eq." + invoiceAId, { status: "paid" }, "return=representation");
    assert(rows(r).length === 0, "UPDATE em invoices afetou linhas");
    const after = await svc("GET", "/rest/v1/invoices?id=eq." + invoiceAId + "&select=status");
    assert(rows(after)[0] && rows(after)[0].status === "pending", "invoice mudou via service check");
  });
  await check("A não insere reviews", async () => {
    const r = await asUser(tokenA, "POST", "/rest/v1/reviews", {
      client_id: A, author: "Teste", rating: 1, text: "forjado", date: "2026-01-02",
    });
    assert(r.status >= 400, "insert em reviews aceito (HTTP " + r.status + ")");
  });
  await check("A não atualiza reviews (0 linhas)", async () => {
    const r = await asUser(tokenA, "PATCH", "/rest/v1/reviews?id=eq." + reviewAId, { replied: true }, "return=representation");
    assert(rows(r).length === 0, "UPDATE em reviews afetou linhas");
    const after = await svc("GET", "/rest/v1/reviews?id=eq." + reviewAId + "&select=replied");
    assert(rows(after)[0] && rows(after)[0].replied === false, "review mudou");
  });
  await check("A não conclui a própria solicitação (UPDATE 0 linhas)", async () => {
    assert(created.requestA, "sem request de A para testar");
    const r = await asUser(tokenA, "PATCH", "/rest/v1/update_requests?id=eq." + created.requestA, { status: "done" }, "return=representation");
    assert(rows(r).length === 0, "UPDATE em update_requests afetou linhas");
    const after = await svc("GET", "/rest/v1/update_requests?id=eq." + created.requestA + "&select=status");
    assert(rows(after)[0] && rows(after)[0].status === "pending", "solicitação mudou");
  });
  await check("acesso desativado bloqueia o portal (active=false zera leituras)", async () => {
    const off = await svc("PATCH", "/rest/v1/client_access?user_id=eq." + created.userA, { active: false }, "return=representation");
    assert(rows(off).length === 1, "não desativou via service");
    try {
      const r = await asUser(tokenA, "GET", "/rest/v1/clients?id=eq." + A);
      assert(rows(r).length === 0, "cliente desativado ainda lê clients");
    } finally {
      await svc("PATCH", "/rest/v1/client_access?user_id=eq." + created.userA, { active: true });
    }
    const back = await asUser(tokenA, "GET", "/rest/v1/clients?id=eq." + A);
    assert(rows(back).length === 1, "cliente reativado não voltou a ler");
  });
} catch (e) {
  failures += 1;
  console.log("FAIL setup: " + (e instanceof Error ? e.message : String(e)));
} finally {
  const cleanErrors = await cleanup();
  if (cleanErrors.length) {
    failures += 1;
    console.log("FAIL cleanup: " + cleanErrors.join(", "));
  } else {
    console.log("PASS cleanup (usuários/empresas de teste apagados)");
    passes += 1;
  }
}

console.log("RESULT: " + passes + " PASS, " + failures + " FAIL");
process.exit(failures ? 1 : 0);
