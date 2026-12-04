/**
 * Chat de bout en bout avec un vrai modèle (S1-13) : HTTP → orchestrateur → opencode → modèle.
 * Consomme des tokens : lancé seulement si `MONEQUIPE_TEST_MODELE` est défini, par exemple
 * `MONEQUIPE_TEST_MODELE=openai/gpt-5.6-luna npm test`.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { EtatChat, Evenement, MessageChat, Projet } from "@monequipe/commun";
import { createOpencodeClient } from "@opencode-ai/sdk/v2";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FournisseurOpencode } from "../ia/opencode/adaptateur";
import { cheminsProjet } from "../projets/structure";
import { creerContexteTest } from "../test/contexte";

const MODELE = process.env.MONEQUIPE_TEST_MODELE;
const AGENT = "developpeur-frontend";

describe.skipIf(!MODELE)("chat avec un vrai modèle", () => {
  const ia = new FournisseurOpencode();
  let ctx: Awaited<ReturnType<typeof creerContexteTest>>;
  let projet: Projet;
  const reponses: MessageChat[] = [];

  beforeAll(async () => {
    ctx = await creerContexteTest(ia);
    await ctx.deps.equipe.creerEquipe(join(ctx.racine, "equipe"));
    await ctx.deps.equipe.modifierGammes({ moyen: MODELE ?? null });
    projet = await ctx.deps.projets.creer(ctx.racine, "Essai", false);
    ctx.deps.bus.abonner((e: Evenement) => {
      if (e.type === "chat.message" && e.message.role === "agent") reponses.push(e.message);
    });
    await ia.demarrer({
      agents: ctx.deps.equipe.listerAgents(),
      equipe: ctx.deps.equipe.registre.equipe,
    });
  }, 60_000);

  afterAll(() => ia.arreter());

  const envoyer = async (message: string) => {
    const avant = reponses.length;
    const r = await ctx.app.request(`/api/projets/${projet.id}/chats/${AGENT}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message }),
    });
    expect(r.status).toBe(202);
    const debut = Date.now();
    while (reponses.length === avant) {
      if (Date.now() - debut > 120_000) throw new Error("pas de réponse en 2 minutes");
      await new Promise((ok) => setTimeout(ok, 200));
    }
    return reponses.at(-1) as MessageChat;
  };

  it("l'agent crée un fichier dans le projet, la réponse est copiée dans le JSONL", async () => {
    const reponse = await envoyer(
      "Crée le fichier index.html à la racine du projet, contenant exactement `<h1>ZORGLUB</h1>`. Ne fais rien d'autre, puis réponds « OK ».",
    );
    expect(reponse.erreur).toBeUndefined();
    expect(reponse.fichiers).toContain("index.html");
    expect(reponse.tokens?.sortie).toBeGreaterThan(0);
    expect(reponse.modele).toBe(MODELE);
    expect(await readFile(join(projet.chemin, "index.html"), "utf8")).toContain("ZORGLUB");

    const etat = (await (
      await ctx.app.request(`/api/projets/${projet.id}/chats/${AGENT}`)
    ).json()) as EtatChat;
    expect(etat.messages.map((m) => m.role)).toEqual(["utilisateur", "agent"]);
  }, 150_000);

  // Le cache du fournisseur n'est pas garanti d'un message à l'autre (constaté : lu une
  // fois sur deux avec OpenAI) : on ne le vérifie pas ici.
  it("le message suivant reprend la même session : l'agent se souvient", async () => {
    const reponse = await envoyer("Quel fichier viens-tu de créer ? Réponds par son nom seul.");
    expect(reponse.texte).toContain("index.html");
  }, 150_000);

  it("session supprimée côté opencode : l'agent repart du résumé et se souvient (S1-14)", async () => {
    const fichier = JSON.parse(
      await readFile(join(cheminsProjet(projet.chemin).local, "sessions.json"), "utf8"),
    );
    const ancienne: string = fichier.chats[AGENT].id;
    const etat = ia.etat();
    if (etat.etat !== "pret") throw new Error("opencode pas prêt");
    const client = createOpencodeClient({ baseUrl: etat.url });
    await client.session.delete({ sessionID: ancienne, directory: projet.chemin });

    const reponse = await envoyer(
      "Rappelle-moi le contenu exact du fichier que tu as créé, sans le relire. Réponds par ce contenu seul.",
    );
    expect(reponse.texte).toContain("ZORGLUB");

    const apres = JSON.parse(
      await readFile(join(cheminsProjet(projet.chemin).local, "sessions.json"), "utf8"),
    );
    expect(apres.chats[AGENT].id).not.toBe(ancienne);
    const historique = (await (
      await ctx.app.request(`/api/projets/${projet.id}/chats/${AGENT}`)
    ).json()) as EtatChat;
    expect(historique.messages.at(-2)).toMatchObject({ role: "utilisateur", reprise: true });
  }, 150_000);
});
