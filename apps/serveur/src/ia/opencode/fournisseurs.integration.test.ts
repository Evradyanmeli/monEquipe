/**
 * Fournisseurs et clés d'API contre un vrai `opencode serve` (S1-09). Gratuit.
 *
 * opencode range les clés dans son dossier de données : ici, un dossier temporaire
 * (`XDG_DATA_HOME`), pour que la fausse clé du test ne touche jamais les vraies.
 */
import { execFileSync } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ErreurApi, Evenement, ModeleIA, ResumeFournisseur } from "@monequipe/commun";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { creerContexteTest } from "../../test/contexte";
import { FournisseurOpencode } from "./adaptateur";

function opencodeDisponible(): boolean {
  try {
    execFileSync("opencode", ["--version"], { stdio: "ignore", timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
}

const VARIABLES = ["XDG_DATA_HOME", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "GROQ_API_KEY"];

describe.skipIf(!opencodeDisponible())("fournisseurs (vrai opencode)", () => {
  const ia = new FournisseurOpencode();
  const sauvegarde = Object.fromEntries(VARIABLES.map((v) => [v, process.env[v]]));
  let app: Awaited<ReturnType<typeof creerContexteTest>>["app"];
  const evenements: Evenement[] = [];

  beforeAll(async () => {
    const donnees = await mkdtemp(join(tmpdir(), "monequipe-opencode-"));
    process.env.XDG_DATA_HOME = join(donnees, "data");
    process.env.XDG_CONFIG_HOME = join(donnees, "config");
    process.env.XDG_STATE_HOME = join(donnees, "state");
    delete process.env.GROQ_API_KEY;

    const ctx = await creerContexteTest(ia);
    app = ctx.app;
    ctx.deps.bus.abonner((e) => evenements.push(e));
    await ctx.deps.equipe.creerEquipe(join(ctx.racine, "equipe"));
    await ia.demarrer({
      agents: ctx.deps.equipe.listerAgents(),
      equipe: ctx.deps.equipe.registre.equipe,
    });
  }, 60_000);

  afterAll(async () => {
    await ia.arreter();
    for (const [v, valeur] of Object.entries(sauvegarde)) {
      if (valeur === undefined) delete process.env[v];
      else process.env[v] = valeur;
    }
  });

  const json = async <T>(chemin: string, init?: RequestInit) => {
    const r = await app.request(chemin, init);
    return { statut: r.status, corps: (await r.json()) as T };
  };
  const cle = (methode: string, valeur: string) => ({
    method: methode,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ cle: valeur }),
  });

  it("liste les fournisseurs, dont ceux qui ne sont pas encore connectés", async () => {
    const { corps } = await json<ResumeFournisseur[]>("/api/fournisseurs");
    expect(corps.length).toBeGreaterThan(20);
    expect(corps.find((f) => f.id === "groq")).toMatchObject({
      connecte: false,
      accepteCle: true,
      variablesEnv: ["GROQ_API_KEY"],
    });
    // Les connectés sont en tête de liste.
    const premierNonConnecte = corps.findIndex((f) => !f.connecte);
    expect(corps.slice(premierNonConnecte).every((f) => !f.connecte)).toBe(true);
  });

  it("donne les modèles d'un fournisseur, tous capables d'utiliser des outils", async () => {
    const { statut, corps } = await json<ModeleIA[]>("/api/fournisseurs/anthropic/modeles");
    expect(statut).toBe(200);
    expect(corps.length).toBeGreaterThan(0);
    expect(corps[0]).toMatchObject({
      fournisseur: "anthropic",
      prix: { entree: expect.any(Number) },
    });
  });

  it("connecte un fournisseur par clé d'API, sans redémarrer opencode, puis l'oublie", async () => {
    const url = ia.etat();
    const connecte = await json<ResumeFournisseur>(
      "/api/fournisseurs/groq/connexion",
      cle("POST", "gsk_fausse_cle_de_test"),
    );
    expect(connecte.statut).toBe(200);
    expect(connecte.corps).toMatchObject({ id: "groq", connecte: true, connexion: "cle" });
    expect(ia.etat()).toEqual(url);
    expect(evenements.at(-1)).toMatchObject({
      type: "fournisseur.modifie",
      fournisseur: { id: "groq", connecte: true },
    });

    const liste = await json<ResumeFournisseur[]>("/api/fournisseurs");
    expect(liste.corps.find((f) => f.id === "groq")?.connecte).toBe(true);

    const oublie = await json<ResumeFournisseur>("/api/fournisseurs/groq/connexion", {
      method: "DELETE",
    });
    expect(oublie.corps).toMatchObject({ id: "groq", connecte: false });
  });

  it("refuse un fournisseur inconnu, une clé vide, une clé pour un compte OAuth seul", async () => {
    const inconnu = await json<ErreurApi>(
      "/api/fournisseurs/nexistepas/connexion",
      cle("POST", "x"),
    );
    expect(inconnu.statut).toBe(404);
    expect(inconnu.corps.erreur.code).toBe("fournisseur_inconnu");

    const vide = await json<ErreurApi>("/api/fournisseurs/groq/connexion", cle("POST", "  "));
    expect(vide.statut).toBe(422);

    const copilot = await json<ErreurApi>(
      "/api/fournisseurs/github-copilot/connexion",
      cle("POST", "x"),
    );
    expect(copilot.statut).toBe(422);
    expect(copilot.corps.erreur.code).toBe("cle_non_acceptee");
  });
});
