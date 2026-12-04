import type { Evenement, ModeleIA, ResumeFournisseur } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import {
  formaterCout,
  formaterDuree,
  formaterNombre,
  formaterPrix,
  formaterTokens,
  libelleModele,
} from "./format";
import { appliquerEvenement, ETAT_INITIAL } from "./magasin";
import { separerModele } from "./modeles";

// Espaces insécables du français normalisées, pour des attentes lisibles.
const n = (s: string) => s.replace(/[  ]/g, " ");

const modele = (extra: Partial<ModeleIA> = {}): ModeleIA => ({
  id: "m",
  fournisseur: "acme",
  nom: "Acme Pro",
  raisonnement: true,
  images: false,
  temperature: true,
  prix: { entree: 3, sortie: 15, cacheLu: 0.3, cacheEcrit: 3.75 },
  contexte: 200_000,
  sortieMax: 64_000,
  statut: "actif",
  sortiLe: "2026-01-01",
  ...extra,
});

describe("formatage", () => {
  it("nombres, coûts, durées", () => {
    expect(formaterNombre(950)).toBe("950");
    expect(n(formaterNombre(3140))).toBe("3,1k");
    expect(formaterNombre(200_000)).toBe("200k");
    expect(n(formaterNombre(1_200_000))).toBe("1,2M");
    expect(formaterCout(0)).toBe("0 $");
    expect(n(formaterCout(0.00312))).toBe("0,0031 $");
    expect(n(formaterCout(1.5))).toBe("1,5 $");
    expect(formaterDuree(12_400)).toBe("12 s");
    expect(formaterDuree(65_000)).toBe("1 min 05");
  });

  it("modèles et consommation", () => {
    expect(formaterPrix(modele())).toBe("3 $ / 15 $");
    expect(
      formaterPrix(modele({ prix: { entree: 0, sortie: 0, cacheLu: 0, cacheEcrit: 0 } })),
    ).toBe("gratuit");
    expect(libelleModele(modele())).toBe("Acme Pro · 3 $ / 15 $ · 200k · raisonne");
    expect(libelleModele(modele({ statut: "deprecie", raisonnement: false }))).toBe(
      "Acme Pro · 3 $ / 15 $ · 200k · déprécié",
    );
    expect(
      n(
        formaterTokens({
          entree: 500,
          sortie: 100,
          raisonnement: 40,
          cacheLu: 2400,
          cacheEcrit: 0,
        }),
      ),
    ).toBe("3k tokens (2,4k en cache)");
  });

  it("sépare fournisseur et modèle, même quand le modèle contient des /", () => {
    expect(separerModele("openai/gpt-5.6-luna")).toEqual({
      fournisseur: "openai",
      modele: "gpt-5.6-luna",
    });
    expect(separerModele("openrouter/anthropic/claude")).toEqual({
      fournisseur: "openrouter",
      modele: "anthropic/claude",
    });
    expect(separerModele("puissant")).toBeNull();
    expect(separerModele("openai/")).toBeNull();
  });
});

describe("fournisseurs dans le magasin", () => {
  const f = (id: string, connecte: boolean): ResumeFournisseur => ({
    id,
    nom: id.toUpperCase(),
    connecte,
    variablesEnv: [],
    accepteCle: true,
    modeles: 1,
  });
  const evt = (fournisseur: ResumeFournisseur) =>
    ({ id: "e", ts: "", type: "fournisseur.modifie", fournisseur }) as Evenement;

  it("met à jour la ligne, et garde les connectés en tête", () => {
    const etat = { ...ETAT_INITIAL, fournisseurs: [f("openai", true), f("groq", false)] };
    const connecte = appliquerEvenement(etat, evt(f("groq", true))).etat;
    expect(connecte.fournisseurs?.map((x) => [x.id, x.connecte])).toEqual([
      ["openai", true],
      ["groq", true],
    ]);
    const deconnecte = appliquerEvenement(connecte, evt(f("openai", false))).etat;
    expect(deconnecte.fournisseurs?.map((x) => x.id)).toEqual(["groq", "openai"]);
  });

  it("ne crée pas la liste si elle n'a jamais été chargée", () => {
    expect(appliquerEvenement(ETAT_INITIAL, evt(f("groq", true))).etat.fournisseurs).toBeNull();
  });
});
