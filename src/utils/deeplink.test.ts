import { describe, expect, it } from "vitest";
import { clients } from "@/data/mock";
import { resolveRouteSelection } from "./deeplink";

describe("resolveRouteSelection", () => {
  it("uses the client and tab from the URL when the client exists", () => {
    expect(resolveRouteSelection({ client: "c3", tab: "invoices" }, clients, { selectedId: "c1", activeTab: "overview" })).toEqual({
      selectedId: "c3",
      activeTab: "invoices",
    });
  });

  it("ignores an unknown client id", () => {
    expect(resolveRouteSelection({ client: "inexistente" }, clients, { selectedId: "c2", activeTab: "site" })).toEqual({
      selectedId: "c2",
      activeTab: "site",
    });
  });

  it("keeps the current tab when the URL has no tab", () => {
    expect(resolveRouteSelection({ client: "c4" }, clients, { selectedId: "c1", activeTab: "reviews" })).toEqual({
      selectedId: "c4",
      activeTab: "reviews",
    });
  });
});
