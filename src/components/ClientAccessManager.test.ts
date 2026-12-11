import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";

const mocks = vi.hoisted(() => ({
  listClientAccess: vi.fn(),
  inviteClientUser: vi.fn(),
  setClientAccessActive: vi.fn(),
}));

vi.mock("@/api/clientAccess", () => ({
  listClientAccess: mocks.listClientAccess,
  inviteClientUser: mocks.inviteClientUser,
  setClientAccessActive: mocks.setClientAccessActive,
}));

import ClientAccessManager from "./ClientAccessManager.vue";
import type { ClientAccessRow } from "@/types/database";

const accessRow = (patch: Partial<ClientAccessRow> = {}): ClientAccessRow => ({
  id: "a1",
  user_id: "u-cliente-1",
  client_id: "c1",
  active: true,
  must_change_password: true,
  created_at: "2026-12-11T10:00:00.000Z",
  ...patch,
});

const buttonByText = (wrapper: ReturnType<typeof mount>, text: string) =>
  wrapper.findAll("button").find((b) => b.text() === text);

const mountManager = async (rows: ClientAccessRow[]) => {
  mocks.listClientAccess.mockResolvedValue(rows);
  const wrapper = mount(ClientAccessManager, {
    props: { clientId: "c1", clientName: "Clínica Sorriso" },
  });
  await flushPromises();
  return wrapper;
};

describe("ClientAccessManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listClientAccess.mockResolvedValue([]);
    mocks.inviteClientUser.mockResolvedValue({
      userId: "u-novo",
      tempPassword: "Temp!1234567890abcd",
    });
    mocks.setClientAccessActive.mockResolvedValue(undefined);
  });

  it("loads the accesses on mount and shows status and creation date without the user id", async () => {
    const wrapper = await mountManager([
      accessRow(),
      accessRow({
        id: "a2",
        user_id: "u-cliente-2",
        active: false,
        must_change_password: false,
        created_at: "2026-12-10T10:00:00.000Z",
      }),
    ]);

    expect(mocks.listClientAccess).toHaveBeenCalledWith("c1");
    const text = wrapper.text();
    expect(text).toContain("Ativo");
    expect(text).toContain("Inativo");
    expect(text).toContain("11/12/2026");
    expect(text).toContain("10/12/2026");
    expect(text).not.toContain("u-cliente-1");
    expect(text).not.toContain("u-cliente-2");
  });

  it("shows an error when loading the accesses fails and keeps the invite form", async () => {
    mocks.listClientAccess.mockRejectedValue(new Error("falha ao carregar"));
    const wrapper = mount(ClientAccessManager, {
      props: { clientId: "c1", clientName: "Clínica Sorriso" },
    });
    await flushPromises();

    expect(wrapper.text()).toContain("falha ao carregar");
    expect(wrapper.find('[name="email"]').exists()).toBe(true);
  });

  it("does not invite when the e-mail is invalid", async () => {
    const wrapper = await mountManager([]);
    await wrapper.find('[name="email"]').setValue("sem-arroba");
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(mocks.inviteClientUser).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("E-mail inválido");
  });

  it("does not invite when the e-mail is only whitespace", async () => {
    const wrapper = await mountManager([]);
    await wrapper.find('[name="email"]').setValue("   ");
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(mocks.inviteClientUser).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("E-mail inválido");
  });

  it("invites with the trimmed e-mail, shows the temporary password once and reloads the list", async () => {
    const wrapper = await mountManager([]);
    await wrapper.find('[name="email"]').setValue("  cliente@exemplo.com  ");
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(mocks.inviteClientUser).toHaveBeenCalledTimes(1);
    expect(mocks.inviteClientUser).toHaveBeenCalledWith("c1", "cliente@exemplo.com");
    expect(wrapper.text()).toContain("Temp!1234567890abcd");
    expect(wrapper.text()).toContain("uma única vez");
    expect(wrapper.text()).toContain("fora do sistema");
    expect((wrapper.find('[name="email"]').element as HTMLInputElement).value).toBe("");
    expect(mocks.listClientAccess).toHaveBeenCalledTimes(2);
  });

  it("copies the temporary password and clears it from the screen when dismissed", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const wrapper = await mountManager([]);
    await wrapper.find('[name="email"]').setValue("cliente@exemplo.com");
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    await buttonByText(wrapper, "Copiar")!.trigger("click");
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith("Temp!1234567890abcd");
    expect(wrapper.text()).toContain("Copiado");

    await buttonByText(wrapper, "Já entreguei")!.trigger("click");
    expect(wrapper.text()).not.toContain("Temp!1234567890abcd");
  });

  it("keeps the typed e-mail and shows the server error when the invite fails", async () => {
    mocks.inviteClientUser.mockRejectedValue(new Error("E-mail já cadastrado."));
    const wrapper = await mountManager([]);
    await wrapper.find('[name="email"]').setValue("cliente@exemplo.com");
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(wrapper.text()).toContain("E-mail já cadastrado.");
    expect(wrapper.text()).not.toContain("Temp!1234567890abcd");
    expect((wrapper.find('[name="email"]').element as HTMLInputElement).value).toBe(
      "cliente@exemplo.com",
    );
  });

  it("deactivates an access only after the inline confirmation", async () => {
    const wrapper = await mountManager([accessRow()]);

    await buttonByText(wrapper, "Desativar")!.trigger("click");
    expect(mocks.setClientAccessActive).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("histórico é mantido");

    await buttonByText(wrapper, "Sim, desativar")!.trigger("click");
    await flushPromises();

    expect(mocks.setClientAccessActive).toHaveBeenCalledWith("a1", false);
    expect(wrapper.text()).toContain("Inativo");
    expect(buttonByText(wrapper, "Reativar")).toBeTruthy();
  });

  it("cancels the confirmation without calling the API", async () => {
    const wrapper = await mountManager([accessRow()]);

    await buttonByText(wrapper, "Desativar")!.trigger("click");
    await buttonByText(wrapper, "Cancelar")!.trigger("click");

    expect(mocks.setClientAccessActive).not.toHaveBeenCalled();
    expect(buttonByText(wrapper, "Sim, desativar")).toBeUndefined();
    expect(wrapper.text()).toContain("Ativo");
  });

  it("reactivates an inactive access after the inline confirmation", async () => {
    const wrapper = await mountManager([accessRow({ active: false, must_change_password: false })]);

    await buttonByText(wrapper, "Reativar")!.trigger("click");
    expect(mocks.setClientAccessActive).not.toHaveBeenCalled();

    await buttonByText(wrapper, "Sim, reativar")!.trigger("click");
    await flushPromises();

    expect(mocks.setClientAccessActive).toHaveBeenCalledWith("a1", true);
    expect(wrapper.text()).toContain("Ativo");
    expect(buttonByText(wrapper, "Desativar")).toBeTruthy();
  });

  it("keeps the access active and shows the error when toggling fails", async () => {
    mocks.setClientAccessActive.mockRejectedValue(new Error("RLS negado"));
    const wrapper = await mountManager([accessRow()]);

    await buttonByText(wrapper, "Desativar")!.trigger("click");
    await buttonByText(wrapper, "Sim, desativar")!.trigger("click");
    await flushPromises();

    expect(wrapper.text()).toContain("RLS negado");
    expect(buttonByText(wrapper, "Sim, desativar")).toBeUndefined();
    expect(buttonByText(wrapper, "Desativar")).toBeTruthy();
  });

  it("clears the temporary password and reloads when the client changes", async () => {
    const wrapper = await mountManager([]);
    await wrapper.find('[name="email"]').setValue("cliente@exemplo.com");
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(wrapper.text()).toContain("Temp!1234567890abcd");

    await wrapper.setProps({ clientId: "c2", clientName: "Outra Empresa" });
    await flushPromises();

    expect(mocks.listClientAccess).toHaveBeenCalledWith("c2");
    expect(wrapper.text()).not.toContain("Temp!1234567890abcd");
  });
});
