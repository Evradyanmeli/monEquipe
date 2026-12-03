import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { creerContexteTest } from "../test/contexte";
import type { DefinitionEquipe, FournisseurIA } from "./fournisseur";
import { piloterIA } from "./pilotage";

function iaFactice() {
  const appels: DefinitionEquipe[] = [];
  const ia = {
    reconfigurer: async (d: DefinitionEquipe) => {
      appels.push(d);
    },
  } as unknown as FournisseurIA;
  return { ia, appels };
}

const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("piloterIA", () => {
  it("ne démarre rien tant qu'aucune équipe n'est configurée", async () => {
    const { deps } = await creerContexteTest();
    const { ia, appels } = iaFactice();
    const arreter = await piloterIA(ia, deps.equipe, deps.bus, 10);
    expect(appels).toHaveLength(0);
    arreter();
  });

  it("démarre à la création de l'équipe, puis suit ses modifications en les regroupant", async () => {
    const { deps, racine } = await creerContexteTest();
    const { ia, appels } = iaFactice();
    const arreter = await piloterIA(ia, deps.equipe, deps.bus, 20);

    await deps.equipe.creerEquipe(join(racine, "equipe"));
    await attendre(60);
    expect(appels).toHaveLength(1);
    expect(appels[0]?.agents).toHaveLength(14);

    await deps.equipe.creerAgent({ classe: "analyste", nom: "Inès" });
    await attendre(60);
    expect(appels).toHaveLength(2);
    expect(appels[1]?.agents.map((a) => a.nom)).toContain("Inès");

    // Une rafale de modifications ne provoque qu'une reconfiguration.
    for (let i = 0; i < 3; i++) deps.bus.emettre({ type: "equipe.modifiee", cible: "agent" });
    await attendre(60);
    expect(appels).toHaveLength(3);
    arreter();
  });
});
