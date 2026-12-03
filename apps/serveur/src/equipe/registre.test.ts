import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Classe, ConfigAgent, ConfigEquipe } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import { CONFIG_EQUIPE_PAR_DEFAUT, cheminCatalogueParDefaut, creerDepot } from "./depot";
import { ErreurChargement, Registre, resoudreAgent, resoudreModele } from "./registre";

const equipe: ConfigEquipe = {
  ...CONFIG_EQUIPE_PAR_DEFAUT,
  gammes: { puissant: "openai/gpt-6-sol", moyen: "opencode/deepseek-v4.1-flash-free", leger: null },
};

const classe: Classe = {
  id: "designer-ux-ui",
  nom: "Designer UX/UI",
  phase: "conception",
  description: "",
  modele: "moyen",
  temperature: 0.6,
  outils: ["lire", "ecrire", "web"],
  permissions: { hors_projet: "demander" },
  limites: { etapes_max_par_tache: 40, ajustements_max: 3, budget_tokens_par_tache: 200000 },
  livrables_types: ["html"],
  couleur: "#C026D3",
  ame: "# Designer",
  lecons: "",
};

describe("resoudreModele", () => {
  it("traduit une gamme en modèle réel", () => {
    expect(resoudreModele("puissant", equipe)).toEqual({
      fournisseur: "openai",
      modele: "gpt-6-sol",
    });
  });
  it("garde un modèle précis tel quel, y compris avec des / dans le nom", () => {
    expect(resoudreModele("openrouter/meta/llama-5", equipe)).toEqual({
      fournisseur: "openrouter",
      modele: "meta/llama-5",
    });
  });
  it("renvoie null pour une gamme pas encore configurée", () => {
    expect(resoudreModele("leger", equipe)).toBeNull();
  });
});

describe("resoudreAgent : héritage classe → agent", () => {
  const base: ConfigAgent = { id: "lea", nom: "Léa", classe: "designer-ux-ui", actif: true };

  it("hérite de tout quand il n'y a pas de surcharge", () => {
    const a = resoudreAgent(base, classe, equipe, "");
    expect(a.choixModele).toBe("moyen");
    expect(a.modele).toEqual({ fournisseur: "opencode", modele: "deepseek-v4.1-flash-free" });
    expect(a.temperature).toBe(0.6);
    expect(a.outils).toEqual(["lire", "ecrire", "web"]);
    expect(a.surcharges).toEqual([]);
  });

  it("applique les surcharges et fusionne les limites clé par clé", () => {
    const a = resoudreAgent(
      {
        ...base,
        specialisation: "E-commerce",
        surcharges: {
          modele: "openai/gpt-6-luna",
          temperature: 0.2,
          limites: { ajustements_max: 5 },
        },
      },
      classe,
      equipe,
      "# Leçons de Léa",
    );
    expect(a.modele).toEqual({ fournisseur: "openai", modele: "gpt-6-luna" });
    expect(a.temperature).toBe(0.2);
    expect(a.limites).toEqual({
      etapes_max_par_tache: 40,
      ajustements_max: 5,
      budget_tokens_par_tache: 200000,
    });
    expect(a.specialisation).toBe("E-commerce");
    expect(a.lecons).toBe("# Leçons de Léa");
    expect(a.surcharges.sort()).toEqual(["limites", "modele", "temperature"]);
  });

  it("une température surchargée à 0 n'est pas ignorée", () => {
    const a = resoudreAgent({ ...base, surcharges: { temperature: 0 } }, classe, equipe, "");
    expect(a.temperature).toBe(0);
  });
});

describe("Registre.charger", () => {
  async function depotTemporaire() {
    const dossier = join(await mkdtemp(join(tmpdir(), "monequipe-registre-")), "equipe");
    await creerDepot(dossier, cheminCatalogueParDefaut());
    return dossier;
  }

  it("charge un dépôt neuf : 14 classes et un agent par classe", async () => {
    const registre = await Registre.charger(await depotTemporaire());
    expect(registre.listerClasses()).toHaveLength(14);
    expect(registre.listerAgents()).toHaveLength(14);
    expect(registre.agent("master").classe.ame).toContain("# Master");
    expect(registre.protocole).toContain("# Protocole d'équipe");
    // Gammes non configurées à la création : modèle inconnu.
    expect(registre.agent("master").modele).toBeNull();
  });

  it("rassemble toutes les erreurs du dépôt avant d'échouer", async () => {
    const dossier = await depotTemporaire();
    await writeFile(
      join(dossier, "agents/fantome.json"),
      JSON.stringify({ id: "fantome", nom: "Fantôme", classe: "inexistante", actif: true }),
    );
    await writeFile(join(dossier, "classes/sre/classe.json"), "{ pas du json");
    const erreur = await Registre.charger(dossier).catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(ErreurChargement);
    const fichiers = (erreur as ErreurChargement).problemes.map((p) => p.fichier);
    expect(fichiers.some((f) => f.endsWith("agents/fantome.json"))).toBe(true);
    expect(fichiers.some((f) => f.endsWith("classes/sre/classe.json"))).toBe(true);
  });
});
