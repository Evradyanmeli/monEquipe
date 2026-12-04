import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import type { ErreurApi, EtatChat, Evenement, EvenementIA, MessageChat } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import { cheminsProjet } from "../projets/structure";
import { creerContexteTest } from "../test/contexte";
import { IAFactice } from "../test/iaFactice";
import { cheminChat, ServiceChats } from "./serviceChats";

async function preparer() {
  const ia = new IAFactice();
  const ctx = await creerContexteTest(ia);
  await ctx.deps.equipe.creerEquipe(join(ctx.racine, "equipe"));
  await ctx.deps.equipe.modifierGammes({ moyen: "openai/gpt-5.6-luna" });
  const projet = await ctx.deps.projets.creer(ctx.racine, "Boutique", false);
  const evenements: Evenement[] = [];
  ctx.deps.bus.abonner((e) => evenements.push(e));
  return { ...ctx, ia, projet, evenements, chats: ctx.deps.chats };
}

/** Attend que les écritures asynchrones (fin de réponse) soient faites. */
const laisserFinir = () => new Promise((r) => setTimeout(r, 20));

/** Événements d'une réponse typique : texte, écriture d'un fichier, texte, deux appels au modèle. */
function reponseType(session: string, racine: string): EvenementIA[] {
  const base = { session, messageId: "m1" };
  const tokens = { entree: 1000, sortie: 50, raisonnement: 10, cacheLu: 2400, cacheEcrit: 0 };
  const modele = { fournisseur: "openai", modele: "gpt-5.6-luna" };
  return [
    { type: "statut", session, etat: "occupe" },
    { type: "texte", ...base, partieId: "p1", delta: "Je crée " },
    { type: "texte", ...base, partieId: "p1", delta: "le fichier." },
    { type: "outil", ...base, appelId: "a1", outil: "apply_patch", etat: "en_cours" },
    {
      type: "outil",
      ...base,
      appelId: "a1",
      outil: "apply_patch",
      etat: "termine",
      titre: "A index.html",
      fichiers: [join(racine, "index.html"), "/ailleurs/notes.txt"],
    },
    { type: "message_termine", ...base, modele, tokens, cout: 0.002 },
    { type: "texte", session, messageId: "m2", partieId: "p2", delta: "C'est fait." },
    { type: "message_termine", session, messageId: "m2", modele, tokens, cout: 0.001 },
    { type: "fin", session },
  ];
}

describe("ServiceChats", () => {
  it("mène une conversation complète, rejouable depuis le JSONL", async () => {
    const { ia, projet, chats, evenements, deps } = await preparer();

    const moi = await chats.envoyer(projet.id, "developpeur-frontend", "  Crée index.html  ");
    expect(moi).toMatchObject({ role: "utilisateur", texte: "Crée index.html" });

    // Une session créée dans le dossier du projet, retenue dans local/sessions.json.
    expect(ia.sessionsCreees).toEqual([
      {
        agent: "developpeur-frontend",
        dossier: projet.chemin,
        titre: "Boutique · Développeur frontend",
      },
    ]);
    const sessions = JSON.parse(
      await readFile(join(cheminsProjet(projet.chemin).local, "sessions.json"), "utf8"),
    );
    expect(sessions.chats["developpeur-frontend"].id).toBe(ia.derniereSession);

    // L'agent reçoit le contexte composé et le message.
    const { envoi } = ia.envois[0] ?? {};
    expect(envoi?.message).toBe("Crée index.html");
    expect(envoi?.contexte).toContain("Boutique");
    expect(envoi?.agent.modele).toEqual({ fournisseur: "openai", modele: "gpt-5.6-luna" });
    expect((await chats.etat(projet.id, "developpeur-frontend")).enCours).toBe(true);

    ia.emettre(...reponseType(ia.derniereSession, projet.chemin));
    await laisserFinir();

    const etat = await chats.etat(projet.id, "developpeur-frontend");
    expect(etat.enCours).toBe(false);
    expect(etat.messages).toHaveLength(2);
    expect(etat.messages[1]).toMatchObject({
      role: "agent",
      agent: "developpeur-frontend",
      texte: "Je crée le fichier.\n\nC'est fait.",
      modele: "openai/gpt-5.6-luna",
      outils: [{ outil: "apply_patch", titre: "A index.html", ok: true }],
      fichiers: ["index.html", "/ailleurs/notes.txt"],
      tokens: { entree: 2000, sortie: 100, raisonnement: 20, cacheLu: 4800, cacheEcrit: 0 },
      cout: 0.003,
    });
    expect(etat.messages[1]?.dureeMs).toBeGreaterThanOrEqual(0);

    // Diffusé en direct, puis complet.
    const types = evenements.map((e) => e.type);
    expect(types.filter((t) => t === "chat.direct")).toHaveLength(9);
    expect(evenements.filter((e) => e.type === "chat.message")).toHaveLength(2);

    // Rejouable : un nouveau service (redémarrage de la plateforme) relit la même chose.
    const apresRedemarrage = new ServiceChats(deps.projets, deps.equipe, new IAFactice(), deps.bus);
    expect(await apresRedemarrage.etat(projet.id, "developpeur-frontend")).toEqual(etat);
    const lignes = (await readFile(cheminChat(projet.chemin, "developpeur-frontend"), "utf8"))
      .trim()
      .split("\n");
    expect(lignes).toHaveLength(2);
  });

  it("garde la même session d'un message à l'autre, sans résumé", async () => {
    const { ia, projet, chats } = await preparer();
    await chats.envoyer(projet.id, "analyste", "Bonjour");
    const premiere = ia.derniereSession;
    ia.emettre({ type: "fin", session: premiere });
    await laisserFinir();

    await chats.envoyer(projet.id, "analyste", "Encore");
    expect(ia.derniereSession).toBe(premiere);
    expect(ia.sessionsCreees).toHaveLength(1);
    expect(ia.envois.map((e) => e.envoi.message)).toEqual(["Bonjour", "Encore"]);
  });

  it("session supprimée côté opencode : nouvelle session, avec le résumé de la conversation", async () => {
    const { ia, projet, chats } = await preparer();
    await chats.envoyer(projet.id, "analyste", "Retiens le mot ZORGLUB");
    const premiere = ia.derniereSession;
    ia.emettre(
      { type: "texte", session: premiere, messageId: "m1", partieId: "p1", delta: "Retenu." },
      { type: "fin", session: premiere },
    );
    await laisserFinir();

    ia.sessions.delete(premiere); // perdue pendant que la plateforme tourne
    await chats.envoyer(projet.id, "analyste", "Quel mot ?");

    expect(ia.derniereSession).not.toBe(premiere);
    const envoye = ia.envois.at(-1)?.envoi.message ?? "";
    expect(envoye).toMatch(/^# Reprise de notre conversation/);
    expect(envoye).toContain("Retiens le mot ZORGLUB");
    expect(envoye).toContain("**Toi** :\nRetenu.");
    expect(envoye.endsWith("# Mon nouveau message\n\nQuel mot ?")).toBe(true);

    // Le JSONL garde mon vrai message, marqué comme reprise.
    const messages = (await chats.etat(projet.id, "analyste")).messages;
    expect(messages.at(-1)).toMatchObject({ texte: "Quel mot ?", reprise: true });

    // La session suivante est la nouvelle, sans nouveau résumé.
    ia.emettre({ type: "fin", session: ia.derniereSession });
    await laisserFinir();
    await chats.envoyer(projet.id, "analyste", "Merci");
    expect(ia.envois.at(-1)?.envoi.message).toBe("Merci");
  });

  it("nouveau PC (sessions.json absent, historique présent) : reprise avec résumé", async () => {
    const { ia, projet, chats } = await preparer();
    await chats.envoyer(projet.id, "analyste", "Bonjour");
    ia.emettre({ type: "fin", session: ia.derniereSession });
    await laisserFinir();

    await rm(join(cheminsProjet(projet.chemin).local, "sessions.json"));
    await chats.envoyer(projet.id, "analyste", "Me revoilà");
    expect(ia.sessionsCreees).toHaveLength(2);
    expect(ia.envois.at(-1)?.envoi.message).toContain("**Moi** (");
  });

  it("refuse un deuxième envoi simultané au même agent", async () => {
    const { ia, projet, chats } = await preparer();
    const resultats = await Promise.allSettled([
      chats.envoyer(projet.id, "analyste", "Un"),
      chats.envoyer(projet.id, "analyste", "Deux"),
    ]);
    expect(resultats.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(ia.sessionsCreees).toHaveLength(1);
  });

  it("note une réponse interrompue", async () => {
    const { ia, projet, chats } = await preparer();
    await chats.envoyer(projet.id, "analyste", "Écris un roman");
    const session = ia.derniereSession;
    ia.emettre({ type: "texte", session, messageId: "m1", partieId: "p1", delta: "Il était" });

    expect(await chats.interrompre(projet.id, "analyste")).toBe(true);
    expect(ia.interruptions).toEqual([{ id: session, dossier: projet.chemin }]);
    ia.emettre(
      { type: "erreur", session, nom: "MessageAbortedError", message: "Aborted" },
      { type: "fin", session },
    );
    await laisserFinir();

    const [, reponse] = (await chats.etat(projet.id, "analyste")).messages;
    expect(reponse).toMatchObject({ texte: "Il était", interrompu: true });
    expect(reponse).not.toHaveProperty("erreur");
    expect(await chats.interrompre(projet.id, "analyste")).toBe(false);
  });

  it("enregistre l'erreur du modèle dans la réponse", async () => {
    const { ia, projet, chats } = await preparer();
    await chats.envoyer(projet.id, "analyste", "Bonjour");
    const session = ia.derniereSession;
    ia.emettre(
      {
        type: "message_termine",
        session,
        messageId: "m1",
        modele: { fournisseur: "openai", modele: "gpt-5.6-luna" },
        tokens: { entree: 0, sortie: 0, raisonnement: 0, cacheLu: 0, cacheEcrit: 0 },
        cout: 0,
        erreur: { nom: "APIError", message: "model not supported" },
      },
      { type: "fin", session },
    );
    await laisserFinir();
    const [, reponse] = (await chats.etat(projet.id, "analyste")).messages;
    expect(reponse).toMatchObject({ role: "agent", erreur: "model not supported" });
  });

  it("refuse : agent occupé, sans modèle, inconnu, message vide ; rien n'est écrit", async () => {
    const { projet, chats } = await preparer();
    await chats.envoyer(projet.id, "analyste", "Bonjour");
    await expect(chats.envoyer(projet.id, "analyste", "Et alors ?")).rejects.toMatchObject({
      code: "chat_occupe",
    });
    // Le master utilise la gamme « puissant », qui n'a pas de modèle.
    await expect(chats.envoyer(projet.id, "master", "Salut")).rejects.toMatchObject({
      code: "modele_non_configure",
      statut: 409,
    });
    await expect(chats.envoyer(projet.id, "inconnu", "Salut")).rejects.toMatchObject({
      statut: 404,
    });
    await expect(chats.envoyer(projet.id, "testeur-qa", "   ")).rejects.toMatchObject({
      code: "message_vide",
    });
    await expect(chats.envoyer("projet-inconnu", "analyste", "Salut")).rejects.toMatchObject({
      statut: 404,
    });
    expect((await chats.etat(projet.id, "master")).messages).toEqual([]);
    expect((await chats.etat(projet.id, "analyste")).messages).toHaveLength(1);
  });

  it("garde une trace si opencode refuse le message", async () => {
    const { ia, projet, chats } = await preparer();
    ia.erreurEnvoi = new Error("opencode n'est pas démarré.");
    await expect(chats.envoyer(projet.id, "analyste", "Bonjour")).rejects.toThrow("démarré");
    const etat = await chats.etat(projet.id, "analyste");
    expect(etat.enCours).toBe(false);
    expect(etat.messages.map((m) => m.role)).toEqual(["utilisateur", "agent"]);
    expect(etat.messages[1]?.erreur).toContain("démarré");
  });

  it("ignore une dernière ligne abîmée du JSONL (plantage pendant l'écriture)", async () => {
    const { ia, projet, chats } = await preparer();
    await chats.envoyer(projet.id, "analyste", "Bonjour");
    ia.emettre({ type: "fin", session: ia.derniereSession });
    await laisserFinir();
    const { appendFile } = await import("node:fs/promises");
    await appendFile(cheminChat(projet.chemin, "analyste"), '{"id":"x","ts":');
    expect((await chats.etat(projet.id, "analyste")).messages).toHaveLength(2);
  });
});

describe("routes /api/projets/:id/chats/:agent", () => {
  it("envoie (202), relit l'historique, interrompt, et explique les refus", async () => {
    const { app, ia, projet } = await preparer();
    const url = `/api/projets/${projet.id}/chats/analyste`;
    const poster = (corps: unknown, chemin = url) =>
      app.request(chemin, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(corps),
      });

    const envoi = await poster({ message: "Bonjour" });
    expect(envoi.status).toBe(202);
    expect(((await envoi.json()) as MessageChat).texte).toBe("Bonjour");

    const occupe = await poster({ message: "Encore" });
    expect(occupe.status).toBe(409);
    expect(((await occupe.json()) as ErreurApi).erreur.code).toBe("chat_occupe");

    const interruption = await poster({}, `${url}/interrompre`);
    expect(await interruption.json()).toEqual({ interrompu: true });
    ia.emettre({ type: "fin", session: ia.derniereSession });
    await laisserFinir();

    const etat = (await (await app.request(url)).json()) as EtatChat;
    expect(etat).toMatchObject({ agent: "analyste", enCours: false });
    expect(etat.messages.map((m) => m.role)).toEqual(["utilisateur", "agent"]);

    expect((await poster({ texte: "mauvais champ" })).status).toBe(422);
    expect((await app.request(`/api/projets/${projet.id}/chats/personne`)).status).toBe(404);
  });
});
