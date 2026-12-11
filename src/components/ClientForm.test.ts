import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import ClientForm from "./ClientForm.vue";
import type { Plan } from "@/types";

const plans: Plan[] = [
  { id: "pro", name: "Pro", price: "R$ 497", priceMonthly: 497, period: "/mês", description: "", features: [] },
];

const fillValid = async (wrapper: ReturnType<typeof mount>) => {
  await wrapper.find('[name="name"]').setValue("Clínica Nova");
  await wrapper.find('[name="email"]').setValue("contato@clinica.com");
  await wrapper.find('[name="plan"]').setValue("pro");
};

describe("ClientForm", () => {
  it("does not submit when the e-mail is invalid", async () => {
    const wrapper = mount(ClientForm, { props: { plans } });
    await wrapper.find('[name="name"]').setValue("Clínica Nova");
    await wrapper.find('[name="email"]').setValue("sem-arroba");
    await wrapper.find("form").trigger("submit");

    expect(wrapper.emitted("submit")).toBeUndefined();
    expect(wrapper.text()).toContain("E-mail inválido");
  });

  it("emits the client data when the form is valid", async () => {
    const wrapper = mount(ClientForm, { props: { plans } });
    await fillValid(wrapper);
    await wrapper.find('[name="owner"]').setValue("Dra. Ana");
    await wrapper.find('[name="internalNotes"]').setValue("  Prefere contato à tarde.  ");
    await wrapper.find("form").trigger("submit");

    expect(wrapper.text()).toContain("Observações internas");
    const emitted = wrapper.emitted("submit");
    expect(emitted).toBeTruthy();
    expect(emitted![0]![0]).toMatchObject({
      data: { name: "Clínica Nova", email: "contato@clinica.com", plan_id: "pro", owner: "Dra. Ana", internalNotes: "Prefere contato à tarde." },
    });
    expect(emitted![0]![0]).not.toMatchObject({ data: { notes: expect.anything() } });
  });
});
