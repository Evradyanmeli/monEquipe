import type { EtatSante } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import { creerApp } from "./app";

describe("route /api/sante", () => {
  it("répond ok", async () => {
    const res = await creerApp().request("/api/sante");
    expect(res.status).toBe(200);
    const corps = (await res.json()) as EtatSante;
    expect(corps.ok).toBe(true);
  });
});
