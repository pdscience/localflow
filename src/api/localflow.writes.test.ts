import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  clientsInsert: vi.fn(),
  clientsUpdate: vi.fn(),
  clientsDelete: vi.fn(),
  sitesInsert: vi.fn(),
  sitesUpdate: vi.fn(),
  googleInsert: vi.fn(),
  internalNotesUpsert: vi.fn(),
  historyInsert: vi.fn(),
  historySingle: vi.fn(),
}));

vi.mock("@/utils/supabase", () => ({
  supabase: {
    from: (table: string) => {
      if (table === "clients") {
        return {
          insert: (rows: unknown[]) => {
            mocks.clientsInsert(rows);
            return { select: () => ({ single: async () => ({ data: { id: "c-new", name: "Nova" }, error: null }) }) };
          },
          update: (patch: unknown) => {
            mocks.clientsUpdate(patch);
            return { eq: () => ({ select: () => ({ single: async () => ({ data: { id: "c-new" }, error: null }) }) }) };
          },
          select: () => ({
            eq: () => ({ single: async () => ({ data: { id: "c-new" }, error: null }) }),
          }),
          delete: () => ({
            eq: (...args: unknown[]) => {
              mocks.clientsDelete(args);
              return Promise.resolve({ error: null });
            },
          }),
        };
      }
      if (table === "client_internal_notes") {
        return {
          upsert: (rows: Array<{ client_id: string; notes: string }>) => {
            mocks.internalNotesUpsert(rows);
            const result = Promise.resolve({ error: null }) as Promise<{ error: null }> & {
              select: () => { single: () => Promise<{ data: unknown; error: null }> };
            };
            result.select = () => ({
              single: async () => ({ data: { client_id: rows[0]!.client_id, notes: rows[0]!.notes, updated_at: "2026-12-11T00:00:00Z" }, error: null }),
            });
            return result;
          },
        };
      }
      if (table === "service_entries") {
        return {
          insert: (rows: unknown[]) => {
            mocks.historyInsert(rows);
            return { select: () => ({ single: () => mocks.historySingle() }) };
          },
        };
      }
      if (table === "client_sites") {
        return {
          insert: (rows: unknown[]) => mocks.sitesInsert(rows),
          update: (patch: unknown) => {
            mocks.sitesUpdate(patch);
            return { eq: () => Promise.resolve({ error: null }) };
          },
        };
      }
      return { insert: (rows: unknown[]) => mocks.googleInsert(rows) };
    },
  },
}));

import { createClientRecord, createHistoryRecord, updateClientRecord } from "./localflow";

const input = {
  name: "Nova Clínica",
  segment: "Saúde",
  city: "Dourados",
  owner: "Ana",
  phone: "",
  email: "ana@clinica.com",
  plan_id: "pro",
  status: "active" as const,
};

describe("createClientRecord", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sitesInsert.mockResolvedValue({ error: null });
    mocks.googleInsert.mockResolvedValue({ error: null });
  });

  it("sends the gestor id in the insert payload", async () => {
    await createClientRecord(input, "u-gestor");

    expect(mocks.clientsInsert).toHaveBeenCalledWith([{ ...input, user_id: "u-gestor", google_location_id: null, google_place_id: null, google_reconciled_at: null }]);
  });

  it("saves the internal note separately and keeps it out of the clients insert", async () => {
    await createClientRecord({ ...input, internalNotes: "Prefere contato à tarde." }, "u-gestor");

    expect(mocks.clientsInsert).toHaveBeenCalledWith([{ ...input, user_id: "u-gestor", google_location_id: null, google_place_id: null, google_reconciled_at: null }]);
    expect(mocks.internalNotesUpsert).toHaveBeenCalledWith([{ client_id: "c-new", notes: "Prefere contato à tarde." }]);
  });

  it("persists internalNotes via upsert without patching the clients row", async () => {
    await updateClientRecord("c-new", { internalNotes: "Nota atualizada" });

    expect(mocks.clientsUpdate).not.toHaveBeenCalled();
    expect(mocks.internalNotesUpsert).toHaveBeenCalledWith([{ client_id: "c-new", notes: "Nota atualizada" }]);
  });

  it("does not send an empty PATCH when only site and Google data change", async () => {
    await updateClientRecord("c-new", { site: { domain: "nova.com.br" } });

    expect(mocks.clientsUpdate).not.toHaveBeenCalled();
    expect(mocks.sitesUpdate).toHaveBeenCalledWith({ domain: "nova.com.br" });
  });

  it("rolls back the client when a dependent insert fails", async () => {
    mocks.sitesInsert.mockResolvedValueOnce({ error: { message: "RLS negado" } });

    await expect(createClientRecord(input, "u-gestor")).rejects.toThrow("RLS negado");
    expect(mocks.clientsDelete).toHaveBeenCalledWith(["id", "c-new"]);
  });
});

describe("createHistoryRecord", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.historySingle.mockResolvedValue({
      data: {
        id: "h-new",
        client_id: "c1",
        date: "2026-12-11",
        type: "Manutenção",
        description: "Atualização do site",
        responsible: "Agência",
        status: "done",
      },
      error: null,
    });
  });

  it("inserts into service_entries with client_id and exact fields", async () => {
    const input = {
      type: "Manutenção",
      description: "Atualização do site",
      responsible: "Agência",
      status: "done" as const,
      date: "2026-12-11",
    };

    const row = await createHistoryRecord("c1", input);

    expect(mocks.historyInsert).toHaveBeenCalledWith([{ ...input, client_id: "c1" }]);
    expect(row).toMatchObject({ id: "h-new", client_id: "c1" });
  });

  it("propagates insert errors", async () => {
    mocks.historySingle.mockResolvedValueOnce({ data: null, error: { message: "RLS negado" } });

    await expect(
      createHistoryRecord("c1", {
        type: "Manutenção",
        description: "Atualização do site",
        responsible: "Agência",
        status: "done",
        date: "2026-12-11",
      }),
    ).rejects.toThrow("RLS negado");
  });
});
