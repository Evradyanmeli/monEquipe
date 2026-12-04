import { describe, expect, it } from "vitest";
import {
  calculerSurcharges,
  memeReglage,
  modeleReel,
  problemesLimites,
  type Reglages,
  reglagesModifies,
} from "./reglages";

const classe: Reglages = {
  modele: "moyen",
  temperature: 0.3,
  outils: ["lire", "lister", "chercher", "ecrire", "modifier"],
  permissions: { hors_projet: "demander" },
  limites: { etapes_max_par_tache: 40, ajustements_max: 3, budget_tokens_par_tache: 200_000 },
};

describe("réglages hérités / surchargés", () => {
  it("aucune surcharge quand l'agent a les valeurs de sa classe", () => {
    expect(calculerSurcharges(classe, structuredClone(classe))).toEqual({});
    // L'ordre des outils ne compte pas.
    const memes = { ...classe, outils: [...classe.outils].reverse() };
    expect(calculerSurcharges(classe, memes)).toEqual({});
    expect(memeReglage(classe, memes, "outils")).toBe(true);
  });

  it("ne surcharge que ce qui diffère, limite par limite", () => {
    const agent: Reglages = {
      ...classe,
      modele: "opencode/big-pickle",
      outils: ["modifier", "lire", "shell"],
      limites: { ...classe.limites, budget_tokens_par_tache: 50_000 },
    };
    expect(calculerSurcharges(classe, agent)).toEqual({
      modele: "opencode/big-pickle",
      outils: ["lire", "modifier", "shell"],
      limites: { budget_tokens_par_tache: 50_000 },
    });
    expect(reglagesModifies(classe, agent)).toEqual(["modele", "outils", "limites"]);
  });

  it("remettre la valeur de la classe, c'est réinitialiser", () => {
    const agent = { ...classe, temperature: 0.8 };
    expect(calculerSurcharges(classe, agent)).toEqual({ temperature: 0.8 });
    expect(calculerSurcharges(classe, { ...agent, temperature: classe.temperature })).toEqual({});
  });

  it("modèle réel : gamme traduite, ou modèle précis tel quel", () => {
    const gammes = { puissant: null, moyen: "openai/gpt-5.6-luna", leger: null };
    expect(modeleReel("moyen", gammes)).toBe("openai/gpt-5.6-luna");
    expect(modeleReel("puissant", gammes)).toBeNull();
    expect(modeleReel("opencode/big-pickle", gammes)).toBe("opencode/big-pickle");
  });

  it("limites : entiers attendus, comme le serveur", () => {
    expect(problemesLimites(classe.limites)).toEqual({});
    expect(
      Object.keys(
        problemesLimites({
          etapes_max_par_tache: 0,
          ajustements_max: -1,
          budget_tokens_par_tache: 1.5,
        }),
      ),
    ).toEqual(["etapes_max_par_tache", "ajustements_max", "budget_tokens_par_tache"]);
    expect(problemesLimites({ ...classe.limites, ajustements_max: 0 })).toEqual({});
  });
});
