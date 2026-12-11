import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";

const mocks = vi.hoisted(() => ({
  changeMyPassword: vi.fn(),
  resolveAccess: vi.fn(),
  push: vi.fn(),
}));

vi.mock("@/api/portal", () => ({
  changeMyPassword: mocks.changeMyPassword,
}));

vi.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ resolveAccess: mocks.resolveAccess }),
}));

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

import PortalChangePasswordView from "./PortalChangePasswordView.vue";

const fill = async (wrapper: ReturnType<typeof mount>, current: string, next: string, confirmation: string) => {
  await wrapper.find('[name="currentPassword"]').setValue(current);
  await wrapper.find('[name="newPassword"]').setValue(next);
  await wrapper.find('[name="confirmation"]').setValue(confirmation);
};

describe("PortalChangePasswordView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.changeMyPassword.mockResolvedValue(undefined);
    mocks.resolveAccess.mockResolvedValue("client");
  });

  it("rejects a new password shorter than 8 without calling the API", async () => {
    const wrapper = mount(PortalChangePasswordView);
    await fill(wrapper, "atual123", "curta", "curta");
    await wrapper.find("form").trigger("submit");

    expect(mocks.changeMyPassword).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("pelo menos 8 caracteres");
  });

  it("rejects a mismatched confirmation without calling the API", async () => {
    const wrapper = mount(PortalChangePasswordView);
    await fill(wrapper, "atual123", "nova-senha-1", "outra-senha-1");
    await wrapper.find("form").trigger("submit");

    expect(mocks.changeMyPassword).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("As senhas não conferem.");
  });

  it("keeps the typed fields when the server rejects the current password", async () => {
    mocks.changeMyPassword.mockRejectedValue(new Error("Senha atual incorreta."));
    const wrapper = mount(PortalChangePasswordView);
    await fill(wrapper, "errada", "nova-senha-1", "nova-senha-1");
    await wrapper.find("form").trigger("submit");

    expect(wrapper.text()).toContain("Senha atual incorreta.");
    expect((wrapper.find('[name="currentPassword"]').element as HTMLInputElement).value).toBe("errada");
    expect((wrapper.find('[name="newPassword"]').element as HTMLInputElement).value).toBe("nova-senha-1");
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("calls the API, re-resolves access and navigates to /portal on success", async () => {
    const wrapper = mount(PortalChangePasswordView);
    await fill(wrapper, "atual123", "nova-senha-1", "nova-senha-1");
    await wrapper.find("form").trigger("submit");

    expect(mocks.changeMyPassword).toHaveBeenCalledWith("atual123", "nova-senha-1");
    expect(mocks.resolveAccess).toHaveBeenCalledTimes(1);
    expect(mocks.push).toHaveBeenCalledWith("/portal");
  });
});
