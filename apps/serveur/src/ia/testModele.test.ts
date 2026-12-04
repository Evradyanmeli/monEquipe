import { join } from "node:path";
import type { ErreurApi, EvenementIA, ResultatTestModele } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import { creerContexteTest } from "../test/contexte";
import { IAFactice } from "../test/iaFactice";
import { testerModele } from "./testModele";

async function preparer() {
  const ia = new IAFactice();
  const ctx = await creerContexteTest(ia);
  await ctx.deps.equipe.creerEquipe(join(ctx.racine, "equipe"));
  return { ...ctx, ia, agent: ctx.deps.equipe.agent("analyste") };
}

/** Joue les événements dès que le message est envoyé. */
function repondre(ia: IAFactice, evenements: (session: string) => EvenementIA[]) {
  const envoyer = ia.envoyer.bind(ia);
  ia.envoyer = async (session, envoi) => {
    await envoyer(session, envoi);
    setTimeout(() => ia.emettre(...evenements(session.id)), 5);
  };
}

const tokens = { entree: 20, sortie: 1, raisonnement: 0, cacheLu: 0, cacheEcrit: 0 };
const modele = { fournisseur: "opencode", modele: "big-pickle" };

describe("testerModele", () => {
  it("envoie un message minimal avec le modèle testé, dans une session jetable", async () => {
    const { ia, agent } = await preparer();
    repondre(ia, (session) => [
      { type: "texte", session, messageId: "m", partieId: "p", delta: "OK" },
      {
        type: "message_termine",
        session,
        messageId: "m",
        modele: { fournisseur: "opencode", modele: "big-pickle" },
        tokens,
        cout: 0,
      },
      { type: "fin", session },
    ]);
    const r = await testerModele(ia, agent, modele);
    expect(r).toMatchObject({ ok: true, modele: "opencode/big-pickle", reponse: "OK", tokens });
    expect(ia.envois[0]?.envoi.agent.modele).toEqual(modele);
    expect(ia.envois[0]?.envoi.contexte).toContain("test de connexion");
    expect(ia.sessionsCreees[0]?.dossier).toMatch(/monequipe-test-modele-/);
  });

  it("rapporte l'erreur du fournisseur (modèle refusé par le compte)", async () => {
    const { ia, agent } = await preparer();
    repondre(ia, (session) => [
      {
        type: "message_termine",
        session,
        messageId: "m",
        modele: { fournisseur: "openai", modele: "x" },
        tokens,
        cout: 0,
        erreur: { nom: "APIError", message: "model not supported" },
      },
      { type: "fin", session },
    ]);
    expect(await testerModele(ia, agent, modele)).toMatchObject({
      ok: false,
      erreur: "model not supported",
    });
  });

  it("abandonne après le délai et interrompt la session", async () => {
    const { ia, agent } = await preparer();
    const r = await testerModele(ia, agent, modele, 50);
    expect(r).toMatchObject({ ok: false, erreur: "Pas de réponse en 0 s." });
    expect(ia.interruptions).toHaveLength(1);
  });

  it("route : valide le modèle demandé et exige un agent actif", async () => {
    const ia = new IAFactice();
    const { app } = await creerContexteTest(ia);
    const poster = (corps: unknown) =>
      app.request("/api/modeles/tester", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(corps),
      });
    expect((await poster({ modele: "sans-barre" })).status).toBe(422);
    const sansEquipe = await poster({ modele: "opencode/big-pickle" });
    expect(sansEquipe.status).toBe(409);
    expect(((await sansEquipe.json()) as ErreurApi).erreur.code).toBe("equipe_non_configuree");
  });

  it("route : renvoie le résultat du test", async () => {
    const { ia, app } = await preparer();
    repondre(ia, (session) => [
      { type: "texte", session, messageId: "m", partieId: "p", delta: "OK" },
      { type: "fin", session },
    ]);
    const r = await app.request("/api/modeles/tester", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ modele: "opencode/big-pickle" }),
    });
    expect((await r.json()) as ResultatTestModele).toMatchObject({ ok: true, reponse: "OK" });
  });
});
