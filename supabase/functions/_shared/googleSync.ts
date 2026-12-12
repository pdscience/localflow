import type { GoogleRow, MetricRow, ReviewRow } from "@/types/database";

/**
 * Lógica pura de mapeamento e reconciliação do sync do Google (Fase 2, somente leitura).
 * Sem I/O: nenhuma chamada de rede, nenhum acesso ao banco, nenhum segredo.
 *
 * ATENÇÃO (pendente de confirmação do dono, spike §2/§4): os nomes de endpoint/path
 * da Google Business Profile API ainda não puderam ser verificados na documentação
 * oficial (404 / rate limit). Este arquivo NÃO contém endereços de API; eles ficam
 * para _shared/google.ts (Task 14), que fará as chamadas HTTP reais após o dono
 * confirmar os escopos/endpoints no Google Cloud Console. Os marcadores abaixo
 * ("to confirm with owner") são intencionais: não inventar caminhos de API como fato.
 */

export interface GoogleReviewInput {
  id: string;
  author: string;
  rating: number;
  text: string;
  date: string;
  replied: boolean;
}

export interface GoogleProfileInput {
  name?: string;
  category?: string;
  address?: string;
  phone?: string;
  hours?: string;
  photos?: number;
  posts?: number;
  verified?: boolean;
  profile_url?: string | null;
}

export interface GooglePerformanceInput {
  label: string;
  value: string;
  delta: string;
  trend: "up" | "down" | "flat";
}

/**
 * Normaliza texto de avaliação para comparação: minúsculas, sem acento,
 * espaços colapsados e trim.
 * Nomes de campos da API do Google (autor, texto, data) são placeholders até o
 * dono confirmar os endpoints — ver nota do arquivo.
 */
export function normalizeReviewText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Casa avaliações manuais (do banco) com avaliações vindas do Google na primeira
 * sync de um cliente (reconciliação, spec §6.7).
 *
 * Regra de casamento: autor normalizado + date + rating + texto normalizado,
 * todos exatos. Cada entrada do Google casa no máximo uma vez; quando há
 * duplicatas no Google, a primeira vence.
 *
 * Não modifica os arrays de entrada.
 */
export function planReconciliation(
  manual: ReviewRow[],
  google: GoogleReviewInput[],
): {
  matches: { manualId: string; google: GoogleReviewInput }[];
  unmatchedManual: ReviewRow[];
  unmatchedGoogle: GoogleReviewInput[];
} {
  const usedGoogle = google.map(() => false);
  const matches: { manualId: string; google: GoogleReviewInput }[] = [];
  const unmatchedManual: ReviewRow[] = [];

  for (const m of manual) {
    const matchIdx = google.findIndex((g, i) => {
      if (usedGoogle[i]) {
        return false;
      }
      return (
        normalizeReviewText(m.author) === normalizeReviewText(g.author) &&
        m.date === g.date &&
        m.rating === g.rating &&
        normalizeReviewText(m.text) === normalizeReviewText(g.text)
      );
    });

    if (matchIdx === -1) {
      unmatchedManual.push(m);
    } else {
      usedGoogle[matchIdx] = true;
      matches.push({ manualId: m.id, google: google[matchIdx]! });
    }
  }

  const unmatchedGoogle = google.filter((_g, i) => !usedGoogle[i]);
  return { matches, unmatchedManual, unmatchedGoogle };
}

/**
 * Monta o patch de google_profiles a partir da entrada da API do Google.
 * Apenas campos presentes (não undefined) entram no patch; `completeness` nunca
 * vem da API — o cálculo manual permanece (spec §6.7).
 * client_id/last_synced_at são definidos pelo chamador (sync), não aqui.
 */
export function toProfilePatch(input: GoogleProfileInput): Partial<GoogleRow> {
  const patch: Partial<GoogleRow> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.category !== undefined) patch.category = input.category;
  if (input.address !== undefined) patch.address = input.address;
  if (input.phone !== undefined) patch.phone = input.phone;
  if (input.hours !== undefined) patch.hours = input.hours;
  if (input.photos !== undefined) patch.photos = input.photos;
  if (input.posts !== undefined) patch.posts = input.posts;
  if (input.verified !== undefined) patch.verified = input.verified;
  if (input.profile_url !== undefined) patch.profile_url = input.profile_url;
  return patch;
}

/**
 * Monta upserts de performance_metrics para um cliente/período, a partir dos
 * valores entregues pela API de performance (apenas o que ela entregar,
 * spec §6.7 — "Visitas ao site" do Analytics não é inventada).
 * O id não é incluído (gera-se no banco); client_id/period vêm dos parâmetros.
 */
export function toMetricUpserts(
  clientId: string,
  period: string,
  values: GooglePerformanceInput[],
): Omit<MetricRow, "id">[] {
  return values.map((v) => ({
    client_id: clientId,
    label: v.label,
    value: v.value,
    delta: v.delta,
    trend: v.trend,
    period,
  }));
}
