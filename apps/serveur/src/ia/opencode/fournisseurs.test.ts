import type { Model, Provider } from "@opencode-ai/sdk/v2";
import { describe, expect, it } from "vitest";
import { modelesFournisseur, resumerCatalogue, traduireModele } from "./fournisseurs";

function modele(id: string, extra: Partial<Model> = {}, outils = true): Model {
  const io = { text: true, audio: false, image: false, video: false, pdf: false };
  return {
    id,
    providerID: "acme",
    api: { id, url: "", npm: "" },
    name: id.toUpperCase(),
    capabilities: {
      temperature: true,
      reasoning: false,
      attachment: false,
      toolcall: outils,
      input: { ...io, image: true },
      output: io,
      interleaved: false,
    },
    cost: { input: 3, output: 15, cache: { read: 0.3, write: 3.75 } },
    limit: { context: 200_000, output: 64_000 },
    status: "active",
    options: {},
    headers: {},
    release_date: "2026-01-01",
    ...extra,
  };
}

function fournisseur(
  id: string,
  nom: string,
  modeles: Model[],
  source: Provider["source"] = "env",
) {
  return {
    id,
    name: nom,
    source,
    env: [`${id.toUpperCase()}_API_KEY`],
    options: {},
    models: Object.fromEntries(modeles.map((m) => [m.id, m])),
  } satisfies Provider;
}

describe("catalogue des fournisseurs", () => {
  it("traduit un modèle : capacités, prix par million de tokens, limites", () => {
    expect(traduireModele(modele("m1", { family: "m" }))).toEqual({
      id: "m1",
      fournisseur: "acme",
      nom: "M1",
      famille: "m",
      raisonnement: false,
      images: true,
      temperature: true,
      prix: { entree: 3, sortie: 15, cacheLu: 0.3, cacheEcrit: 3.75 },
      contexte: 200_000,
      sortieMax: 64_000,
      statut: "actif",
      sortiLe: "2026-01-01",
    });
  });

  it("ne garde que les modèles capables d'utiliser des outils, récents et actifs d'abord", () => {
    const p = fournisseur("acme", "Acme", [
      modele("ancien", { release_date: "2025-01-01" }),
      modele("recent", { release_date: "2026-06-01" }),
      modele("deprecie", { release_date: "2026-09-01", status: "deprecated" }),
      modele("transcription", {}, false),
    ]);
    expect(modelesFournisseur(p).map((m) => m.id)).toEqual(["recent", "ancien", "deprecie"]);
  });

  it("liste les connectés d'abord, masque les fournisseurs sans modèle utilisable", () => {
    const catalogue = {
      all: [
        fournisseur("zeta", "Zeta", [modele("z")]),
        fournisseur("alpha", "Alpha", [modele("a")]),
        fournisseur("voix", "Voix", [modele("v", {}, false)]),
        fournisseur("copilot", "Copilot", [modele("c")], "api"),
      ],
      connected: ["zeta", "copilot"],
    };
    const methodes = {
      copilot: [{ type: "oauth" as const, label: "Compte GitHub" }],
      alpha: [
        { type: "oauth" as const, label: "Compte" },
        { type: "api" as const, label: "Clé" },
      ],
    };
    const liste = resumerCatalogue(catalogue, methodes);
    expect(liste.map((f) => f.id)).toEqual(["copilot", "zeta", "alpha"]);
    expect(liste[0]).toEqual({
      id: "copilot",
      nom: "Copilot",
      connecte: true,
      connexion: "cle",
      variablesEnv: ["COPILOT_API_KEY"],
      accepteCle: false,
      modeles: 1,
    });
    expect(liste[1]).toMatchObject({ connexion: "environnement", accepteCle: true });
    expect(liste[2]).toMatchObject({ connecte: false, accepteCle: true });
    expect(liste[2]).not.toHaveProperty("connexion");
  });
});
