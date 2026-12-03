/**
 * Tests d'intégration contre un vrai `opencode serve` (S1-08).
 *
 * - Sans modèle (gratuits) : lancés si la commande `opencode` est disponible.
 * - Avec modèle (consomment des tokens) : seulement si `MONEQUIPE_TEST_MODELE` est défini,
 *   par exemple `MONEQUIPE_TEST_MODELE=openai/gpt-5.6-luna npm test`.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentResolu, EvenementIA, RefSession } from "@monequipe/commun";
import { createOpencodeClient } from "@opencode-ai/sdk/v2";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cheminCatalogueParDefaut, creerDepot } from "../../equipe/depot";
import { Registre } from "../../equipe/registre";
import type { DefinitionEquipe } from "../fournisseur";
import { FournisseurOpencode } from "./adaptateur";
import { nomAgentOpencode } from "./configuration";

function opencodeDisponible(): boolean {
  try {
    execFileSync("opencode", ["--version"], { stdio: "ignore", timeout: 10_000 });
    return true;
  } catch {
    return false;
  }
}

const MODELE = process.env.MONEQUIPE_TEST_MODELE;

describe.skipIf(!opencodeDisponible())("FournisseurOpencode (vrai opencode)", () => {
  const ia = new FournisseurOpencode();
  let registre: Registre;
  let definition: DefinitionEquipe;
  let dossier: string;
  const evenements: EvenementIA[] = [];

  const url = () => {
    const e = ia.etat();
    if (e.etat !== "pret") throw new Error(`opencode pas prêt : ${JSON.stringify(e)}`);
    return e.url;
  };

  beforeAll(async () => {
    const racine = await mkdtemp(join(tmpdir(), "monequipe-ia-"));
    await creerDepot(join(racine, "equipe"), cheminCatalogueParDefaut());
    registre = await Registre.charger(join(racine, "equipe"));
    definition = { agents: registre.listerAgents(), equipe: registre.equipe };
    dossier = await mkdtemp(join(racine, "projet-"));
    ia.abonner((e) => evenements.push(e));
    await ia.demarrer(definition);
  }, 60_000);

  afterAll(() => ia.arreter());

  it("démarre opencode avec un agent par membre de l'équipe", async () => {
    const client = createOpencodeClient({ baseUrl: url() });
    const agents = (await client.app.agents({ directory: dossier })).data ?? [];
    const noms = agents.map((a) => a.name);
    for (const a of registre.listerAgents()) expect(noms).toContain(nomAgentOpencode(a.id));
  });

  it("opencode applique nos permissions : le master n'écrit que dans .monequipe/ et docs/", async () => {
    const client = createOpencodeClient({ baseUrl: url() });
    const agents = (await client.app.agents({ directory: dossier })).data ?? [];
    const master = agents.find((a) => a.name === nomAgentOpencode("master"));
    // Dernière règle applicable = décision d'opencode.
    const decision = (permission: string, motif: string) =>
      master?.permission.filter((r) => r.permission === permission && r.pattern === motif).at(-1)
        ?.action;
    expect(decision("*", "*")).toBe("deny");
    expect(decision("edit", "*")).toBe("deny");
    expect(decision("edit", "docs/*")).toBe("allow");
    expect(decision("bash", "*")).toBeUndefined();
    expect(decision("read", "*")).toBe("allow");
  });

  it("crée une session dans le dossier du projet et sait si elle existe", async () => {
    const session = await ia.creerSession(registre.agent("analyste"), dossier, "test");
    expect(session.dossier).toBe(dossier);
    expect(await ia.sessionExiste(session)).toBe(true);
    expect(await ia.sessionExiste({ id: "ses_inexistante", dossier })).toBe(false);
  });

  it("refuse d'envoyer un message tant que l'agent n'a pas de modèle", async () => {
    const agent = registre.agent("analyste");
    const session = await ia.creerSession(agent, dossier, "sans modèle");
    await expect(
      ia.envoyer(session, { agent, contexte: "", message: "Bonjour" }),
    ).rejects.toMatchObject({
      code: "modele_non_configure",
    });
  });

  it("ne redémarre que si la configuration change, et garde les sessions", async () => {
    const session = await ia.creerSession(registre.agent("analyste"), dossier, "redémarrage");
    const avant = url();
    await ia.reconfigurer(definition);
    expect(url()).toBe(avant);

    const nouvelAgent: AgentResolu = {
      ...registre.agent("analyste"),
      id: "analyste-2",
      nom: "Analyste 2",
    };
    await ia.reconfigurer({ ...definition, agents: [...definition.agents, nouvelAgent] });
    expect(url()).not.toBe(avant);
    expect(await ia.sessionExiste(session)).toBe(true);
  }, 60_000);

  describe.skipIf(!MODELE)(`avec un vrai modèle (${MODELE})`, () => {
    const [fournisseur = "", ...reste] = (MODELE ?? "").split("/");
    const avecModele = (): AgentResolu => ({
      ...registre.agent("developpeur-backend"),
      modele: { fournisseur, modele: reste.join("/") },
    });

    function attendreFin(session: RefSession, delaiMs = 90_000): Promise<EvenementIA[]> {
      const debut = evenements.length;
      return new Promise((resolve, reject) => {
        const minuteur = setTimeout(() => reject(new Error("pas d'événement de fin")), delaiMs);
        const fin = ia.abonner((e) => {
          if (e.type === "fin" && e.session === session.id) {
            clearTimeout(minuteur);
            fin();
            resolve(
              evenements.slice(debut).filter((x) => "session" in x && x.session === session.id),
            );
          }
        });
      });
    }

    it("envoie un message avec contexte et modèle : texte en direct, outil, fichier, tokens", async () => {
      const agent = avecModele();
      const session = await ia.creerSession(agent, dossier, "avec modèle");
      const fini = attendreFin(session);
      await ia.envoyer(session, {
        agent,
        contexte:
          "Tu es Zorglub, un agent de test. Tu termines toujours ta réponse par le mot ZORGLUB.",
        message:
          "Crée le fichier bonjour.txt contenant exactement « salut », puis réponds en une phrase.",
      });
      const recus = await fini;

      const texte = recus.flatMap((e) => (e.type === "texte" ? [e.delta] : [])).join("");
      expect(texte).toContain("ZORGLUB");
      expect(
        recus.some((e) => e.type === "outil" && e.fichiers?.some((f) => f.endsWith("bonjour.txt"))),
      ).toBe(true);
      const messages = recus.filter((e) => e.type === "message_termine");
      expect(messages.length).toBeGreaterThanOrEqual(1);
      expect(
        messages.every((m) => m.type === "message_termine" && m.modele.modele === reste.join("/")),
      ).toBe(true);
      const sortie = messages.reduce(
        (s, m) => s + (m.type === "message_termine" ? m.tokens.sortie : 0),
        0,
      );
      expect(sortie).toBeGreaterThan(0);
      expect(existsSync(join(dossier, "bonjour.txt"))).toBe(true);
      expect(readFileSync(join(dossier, "bonjour.txt"), "utf8").trim()).toBe("salut");
    }, 120_000);

    it("interrompt une génération longue", async () => {
      const agent = avecModele();
      const session = await ia.creerSession(agent, dossier, "interruption");
      const fini = attendreFin(session);
      await ia.envoyer(session, {
        agent,
        contexte: "",
        message: "Écris un poème de 400 vers sur la mer.",
      });
      await new Promise((r) => setTimeout(r, 3000));
      await ia.interrompre(session);
      const recus = await fini;
      expect(recus.some((e) => e.type === "erreur" && e.nom === "MessageAbortedError")).toBe(true);
    }, 120_000);
  });
});
