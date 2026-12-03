import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentResolu, Classe } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import { cheminCatalogueParDefaut, cheminsDepot, creerDepot } from "../equipe/depot";
import { Registre } from "../equipe/registre";
import { cheminsProjet, initialiserStructure } from "../projets/structure";
import { aDuContenu, chargerContexte, composerContexte, type EntreesContexte } from "./composition";

const classe: Classe = {
  id: "designer-ux-ui",
  nom: "Designer UX/UI",
  phase: "conception",
  description: "",
  modele: "moyen",
  temperature: 0.6,
  outils: ["lire", "ecrire"],
  permissions: { hors_projet: "demander" },
  limites: { etapes_max_par_tache: 40, ajustements_max: 3, budget_tokens_par_tache: 200000 },
  livrables_types: ["html"],
  couleur: "#C026D3",
  ame: "# Designer UX/UI\n\n## Mission\nConcevoir des parcours clairs.",
  lecons: "# Leçons : Designer UX/UI\n\n## L-001 · Vérifier la charte\nToujours.",
};

const agent: AgentResolu = {
  id: "lea",
  nom: "Léa",
  classe,
  specialisation: "E-commerce, mobile d'abord.",
  lecons: "# Leçons de Léa\n\n## L-002 · Montrer deux variantes\nPour choisir vite.",
  actif: true,
  choixModele: "moyen",
  modele: null,
  temperature: 0.6,
  outils: classe.outils,
  permissions: classe.permissions,
  limites: classe.limites,
  surcharges: [],
};

const entrees: EntreesContexte = {
  agent,
  protocole: "# Protocole d'équipe\n\nRègles communes.",
  projet: {
    nom: "Boutique",
    chemin: "/home/moi/boutique",
    vision: "# Vision\n\nVendre des chaussettes.",
    memoire: "# Mémoire\n\nCharte : bleu.",
  },
  equipe: [{ id: "master", nom: "Master (chef de projet)", classe: "Master (chef de projet)" }],
  mode: "chat",
};

describe("composerContexte", () => {
  it("assemble les parties dans l'ordre de la conception", () => {
    const ctx = composerContexte(entrees);
    expect(ctx.parties.map((p) => p.id)).toEqual([
      "ame",
      "lecons_classe",
      "agent",
      "protocole",
      "vision",
      "memoire",
      "session",
    ]);
    const positions = [
      "Concevoir des parcours",
      "L-001",
      "E-commerce",
      "L-002",
      "Règles communes",
      "chaussettes",
      "Charte : bleu",
      "Contexte de cette session",
    ].map((m) => ctx.texte.indexOf(m));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("mesure chaque partie et le total", () => {
    const ctx = composerContexte(entrees);
    for (const p of ctx.parties) {
      expect(p.caracteres).toBe(p.texte.length);
      expect(p.tokensEstimes).toBeGreaterThan(0);
    }
    const somme = ctx.parties.reduce((s, p) => s + p.tokensEstimes, 0);
    // Le total inclut les séparateurs : proche de la somme, jamais en dessous.
    expect(ctx.tokensEstimes).toBeGreaterThanOrEqual(somme - ctx.parties.length);
  });

  it("omet les parties sans contenu utile (fichiers de leçons vides, pas de spécialisation)", () => {
    const ctx = composerContexte({
      ...entrees,
      agent: {
        ...agent,
        specialisation: undefined,
        lecons: "",
        classe: { ...classe, lecons: "# Leçons : Designer UX/UI\n" },
      },
    } as EntreesContexte);
    expect(ctx.parties.map((p) => p.id)).toEqual([
      "ame",
      "protocole",
      "vision",
      "memoire",
      "session",
    ]);
  });

  it("décrit la session : identité, projet, mode, équipe, sans répéter un nom égal au métier", () => {
    const session = composerContexte({ ...entrees, mode: "tache" }).parties.at(-1)?.texte ?? "";
    expect(session).toContain("Tu es **Léa** (identifiant `lea`), Designer UX/UI.");
    expect(session).toContain("`/home/moi/boutique`");
    expect(session).toContain("Mode : **tâche**");
    expect(session).toContain("- Master (chef de projet) (`master`)");
  });

  it("rappelle la limite d'écriture quand la classe en a une", () => {
    const ctx = composerContexte({
      ...entrees,
      agent: { ...agent, ecriture_limitee_a: [".monequipe/", "docs/"] },
    });
    expect(ctx.texte).toContain("Tu n'écris que dans : `.monequipe/`, `docs/`.");
  });

  it("ne contient rien qui change d'un message à l'autre (cache du fournisseur)", () => {
    expect(composerContexte(entrees).texte).toBe(composerContexte(entrees).texte);
    expect(composerContexte(entrees).texte).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});

describe("aDuContenu", () => {
  it("ignore les titres et les lignes vides", () => {
    expect(aDuContenu("# Titre\n\n## Sous-titre\n")).toBe(false);
    expect(aDuContenu("# Titre\nUn fait.")).toBe(true);
  });
});

describe("chargerContexte", () => {
  it("compose le contexte d'un agent réel pour un projet réel", async () => {
    const racine = await mkdtemp(join(tmpdir(), "monequipe-contexte-"));
    const depot = join(racine, "equipe");
    await creerDepot(depot, cheminCatalogueParDefaut());
    await writeFile(
      cheminsDepot(depot).agent("developpeur-backend").lecons,
      "# Leçons\n\n## L-003 · Tester les cas limites\nAvant de livrer.",
    );
    const registre = await Registre.charger(depot);

    const dossier = join(racine, "boutique");
    await initialiserStructure(dossier, {
      version: 1,
      id: "boutique-abc123",
      nom: "Boutique",
      etat: "actif",
      creeLe: new Date().toISOString(),
      agents: ["master", "developpeur-backend", "testeur-qa"],
    });
    await writeFile(cheminsProjet(dossier).vision, "# Vision\n\nVendre des chaussettes en ligne.");

    const ctx = await chargerContexte(
      registre,
      "developpeur-backend",
      { nom: "Boutique", chemin: dossier, agents: ["master", "developpeur-backend", "testeur-qa"] },
      "chat",
    );
    expect(ctx.parties.map((p) => p.id)).toEqual([
      "ame",
      "agent",
      "protocole",
      "vision",
      "memoire",
      "session",
    ]);
    expect(ctx.texte).toContain("# Développeur backend");
    expect(ctx.texte).toContain("L-003");
    expect(ctx.texte).toContain("chaussettes en ligne");
    const session = ctx.parties.at(-1)?.texte ?? "";
    expect(session).toContain("`master`");
    expect(session).toContain("`testeur-qa`");
    // L'agent ne se liste pas lui-même dans l'équipe.
    expect(session.split("## Équipe")[1]).not.toContain("developpeur-backend");
    expect(session).not.toContain("`designer-ux-ui`");
    // Budget indicatif de la conception (§5) : ~5 000 tokens de texte.
    expect(ctx.tokensEstimes).toBeLessThan(6000);
  });
});
