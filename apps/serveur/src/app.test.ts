import type { EtatSante } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import { creerContexteTest } from "./test/contexte";

describe("route /api/sante", () => {
  it("répond ok", async () => {
    const { app } = await creerContexteTest();
    const res = await app.request("/api/sante");
    expect(res.status).toBe(200);
    const corps = (await res.json()) as EtatSante;
    expect(corps.ok).toBe(true);
  });
});
