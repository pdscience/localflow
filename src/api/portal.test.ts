import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rows: {} as Record<string, unknown>,
  errors: {} as Record<string, { message: string } | null>,
  eqCalls: [] as Array<{ table: string; args: unknown[] }>,
  orderCalls: [] as Array<{ table: string; args: unknown[] }>,
  insertCalls: [] as Array<{ table: string; rows: unknown }>,
  rpcCalls: [] as unknown[][],
  rpcResult: { data: null, error: null } as { data: unknown; error: { message: string } | null },
  insertResult: { data: null, error: null } as { data: unknown; error: { message: string } | null },
  invokeCalls: [] as Array<{ name: string; options: unknown }>,
  invokeResult: { data: { ok: true }, error: null } as { data: unknown; error: unknown },
}));

vi.mock("@/utils/supabase", () => {
  const resultFor = (table: string) => ({
    data: mocks.rows[table] ?? null,
    error: mocks.errors[table] ?? null,
  });
  const listResultFor = (table: string) => ({
    data: mocks.rows[table] ?? [],
    error: mocks.errors[table] ?? null,
  });

  const builder = (table: string): Record<string, unknown> => {
    const b: Record<string, unknown> = {};
    b.select = () => b;
    b.eq = (...args: unknown[]) => {
      mocks.eqCalls.push({ table, args });
      return b;
    };
    b.order = (...args: unknown[]) => {
      mocks.orderCalls.push({ table, args });
      return b;
    };
    b.limit = () => b;
    b.maybeSingle = async () => resultFor(table);
    b.single = async () => resultFor(table);
    b.then = (resolve: (value: unknown) => void) => {
      resolve(listResultFor(table));
    };
    b.insert = (rows: unknown) => {
      mocks.insertCalls.push({ table, rows });
      return { select: () => ({ single: async () => mocks.insertResult }) };
    };
    return b;
  };

  return {
    supabase: {
      from: (table: string) => builder(table),
      rpc: (...args: unknown[]) => {
        mocks.rpcCalls.push(args);
        return Promise.resolve(mocks.rpcResult);
      },
      functions: {
        invoke: (name: string, options: unknown) => {
          mocks.invokeCalls.push({ name, options });
          return Promise.resolve(mocks.invokeResult);
        },
      },
    },
  };
});

import { changeMyPassword, createPortalRequest, fetchPortalData } from "./portal";
import type {
  ClientRow,
  GoogleRow,
  InvoiceRow,
  PlanRow,
  RequestRow,
  ReviewRow,
  SiteRow,
} from "@/types/database";

const client = {
  id: "c1",
  user_id: "u-gestor",
  name: "Clínica Sorriso",
  segment: "Clínica odontológica",
  city: "Dourados - MS",
  owner: "Dra. Mariana",
  phone: "(67) 99999-2222",
  email: "contato@clinicasorriso.com",
  plan_id: "pro",
  status: "active",
  created_at: "2026-02-20",
  google_location_id: null,
  google_place_id: null,
  google_reconciled_at: null,
} satisfies ClientRow;

const site = {
  client_id: "c1",
  url: "https://clinicasorriso.com.br",
  domain: "clinicasorriso.com.br",
  domain_expiry: "2027-02-20",
  ssl: true,
  uptime: 99.9,
  last_deploy: "2026-11-15",
  pages: 12,
  seo_score: 91,
} satisfies SiteRow;

const google = {
  client_id: "c1",
  name: "Clínica Sorriso",
  category: "Dentista",
  address: "Av. Marcelino Pires, 450",
  phone: "(67) 99999-2222",
  hours: "Seg-Sex 08:00-19:00",
  photos: 24,
  posts: 8,
  completeness: 96,
  verified: true,
  profile_url: null,
  last_synced_at: null,
} satisfies GoogleRow;

const plan = {
  id: "pro",
  name: "Clínica / Empresa Estruturada",
  price: "R$ 497",
  price_monthly: 497,
  period: "/mês",
  description: "Plano para clínicas e empresas estruturadas.",
  features: [],
  highlight: true,
  user_id: "u-gestor",
} satisfies PlanRow;

const reviews = [
  {
    id: "r1",
    client_id: "c1",
    author: "Beatriz",
    rating: 5,
    text: "Ótima",
    date: "2026-11-20",
    replied: true,
    google_review_id: null,
  },
] satisfies ReviewRow[];

const requests = [
  {
    id: "u1",
    client_id: "c1",
    title: "Novo serviço",
    description: "Clareamento",
    status: "pending",
    priority: "medium",
    created_at: "2026-11-10",
    origin: "client",
    requested_by: "u-cliente",
  },
] satisfies RequestRow[];

const invoices = [
  {
    id: "i1",
    client_id: "c1",
    month: "Nov/2026",
    amount: 497,
    status: "pending",
    paid_at: null,
    method: null,
  },
] satisfies InvoiceRow[];

const createdRequest = {
  id: "u2",
  client_id: "c1",
  title: "Novo título",
  description: "Detalhes",
  status: "pending",
  priority: "medium",
  created_at: "2026-12-11",
  origin: "client",
  requested_by: "u-cliente",
} satisfies RequestRow;

const agency = { agency: "LocalFlow", phone: "(67) 3333-0000", email: "oi@localflow.com" };

describe("fetchPortalData", () => {
  beforeEach(() => {
    mocks.rows = {
      clients: client,
      client_sites: site,
      google_profiles: google,
      reviews,
      update_requests: requests,
      invoices,
      plans: plan,
    };
    mocks.errors = {};
    mocks.eqCalls = [];
    mocks.orderCalls = [];
    mocks.insertCalls = [];
    mocks.rpcCalls = [];
    mocks.rpcResult = { data: agency, error: null };
    mocks.insertResult = { data: createdRequest, error: null };
  });

  it("assembles the portal data from the parallel queries and the agency rpc", async () => {
    const result = await fetchPortalData("c1");

    expect(result).toEqual({
      client,
      site,
      google,
      planName: "Clínica / Empresa Estruturada",
      reviews,
      requests,
      invoices,
      agency,
      recentGoogleSyncError: false,
    });
  });

  it("filters every child query by client_id and resolves the plan by the client's plan_id", async () => {
    await fetchPortalData("c1");

    expect(mocks.eqCalls).toEqual(
      expect.arrayContaining([
        { table: "clients", args: ["id", "c1"] },
        { table: "client_sites", args: ["client_id", "c1"] },
        { table: "google_profiles", args: ["client_id", "c1"] },
        { table: "reviews", args: ["client_id", "c1"] },
        { table: "update_requests", args: ["client_id", "c1"] },
        { table: "invoices", args: ["client_id", "c1"] },
        { table: "plans", args: ["id", "pro"] },
      ]),
    );
    expect(mocks.rpcCalls).toEqual([["get_my_agency_contact"]]);
  });

  it("orders reviews newest first and requests newest first", async () => {
    await fetchPortalData("c1");

    expect(mocks.orderCalls).toEqual(
      expect.arrayContaining([
        { table: "reviews", args: ["date", { ascending: false }] },
        { table: "update_requests", args: ["created_at", { ascending: false }] },
      ]),
    );
  });

  it("returns null site/google/agency and an empty plan name when those rows are missing", async () => {
    mocks.rows = { ...mocks.rows, client_sites: null, google_profiles: null, plans: null };
    mocks.rpcResult = { data: null, error: null };

    const result = await fetchPortalData("c1");

    expect(result.site).toBeNull();
    expect(result.google).toBeNull();
    expect(result.planName).toBe("");
    expect(result.agency).toBeNull();
  });

  it("propagates a child query error instead of returning partial data", async () => {
    mocks.errors = { reviews: { message: "reviews falhou" } };

    await expect(fetchPortalData("c1")).rejects.toThrow("reviews falhou");
  });

  it("propagates an rpc error", async () => {
    mocks.rpcResult = { data: null, error: { message: "rpc falhou" } };

    await expect(fetchPortalData("c1")).rejects.toThrow("rpc falhou");
  });

  it("propagates a client lookup error", async () => {
    mocks.errors = { clients: { message: "cliente não encontrado" } };

    await expect(fetchPortalData("c1")).rejects.toThrow("cliente não encontrado");
  });
});

describe("createPortalRequest", () => {
  beforeEach(() => {
    mocks.rows = {};
    mocks.errors = {};
    mocks.eqCalls = [];
    mocks.orderCalls = [];
    mocks.insertCalls = [];
    mocks.rpcCalls = [];
    mocks.rpcResult = { data: null, error: null };
    mocks.insertResult = { data: createdRequest, error: null };
  });

  it("inserts exactly a pending client request with the caller-provided values", async () => {
    const row = await createPortalRequest("c1", "u-cliente", {
      title: "Novo título",
      description: "Detalhes",
    });

    expect(row).toEqual(createdRequest);
    expect(mocks.insertCalls).toEqual([
      {
        table: "update_requests",
        rows: [
          {
            client_id: "c1",
            status: "pending",
            origin: "client",
            requested_by: "u-cliente",
            title: "Novo título",
            description: "Detalhes",
          },
        ],
      },
    ]);
  });

  it("propagates an insert error", async () => {
    mocks.insertResult = { data: null, error: { message: "RLS negado" } };

    await expect(
      createPortalRequest("c1", "u-cliente", { title: "Novo título", description: "Detalhes" }),
    ).rejects.toThrow("RLS negado");
  });
});


describe("changeMyPassword", () => {
  beforeEach(() => {
    mocks.invokeCalls = [];
    mocks.invokeResult = { data: { ok: true }, error: null };
  });

  it("invokes the change-my-password function with the current and new passwords", async () => {
    await expect(changeMyPassword("atual123", "nova-senha-1")).resolves.toBeUndefined();

    expect(mocks.invokeCalls).toEqual([
      {
        name: "change-my-password",
        options: { body: { currentPassword: "atual123", newPassword: "nova-senha-1" } },
      },
    ]);
  });

  it("throws the server error message carried in the function response body", async () => {
    mocks.invokeResult = {
      data: null,
      error: {
        message: "Edge Function returned a non-2xx status code",
        context: { json: async () => ({ error: "Senha atual incorreta." }) },
      },
    };

    await expect(changeMyPassword("errada", "nova-senha-1")).rejects.toThrow("Senha atual incorreta.");
  });

  it("falls back to the invoke error message when there is no response body error", async () => {
    mocks.invokeResult = { data: null, error: { message: "falha de rede" } };

    await expect(changeMyPassword("atual123", "nova-senha-1")).rejects.toThrow("falha de rede");
  });
});
