/**
 * « Tester ce modèle » (S1-21) : un message minimal dans une session jetable, pour
 * savoir tout de suite si le modèle répond (clé valide, modèle accepté par le compte).
 */
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  AgentResolu,
  ConsommationTokens,
  RefModele,
  ResultatTestModele,
} from "@monequipe/commun";
import type { FournisseurIA } from "./fournisseur";

const CONTEXTE = "Tu es un test de connexion. Réponds uniquement par le mot OK, sans rien d'autre.";

let dossierTests: Promise<string> | undefined;
/** Dossier vide où travaillent les sessions de test (aucun projet n'est touché). */
const dossier = () => {
  dossierTests ??= mkdtemp(join(tmpdir(), "monequipe-test-modele-"));
  return dossierTests;
};

export async function testerModele(
  ia: FournisseurIA,
  agentSupport: AgentResolu,
  modele: RefModele,
  delaiMs = 60_000,
): Promise<ResultatTestModele> {
  const nom = `${modele.fournisseur}/${modele.modele}`;
  const debut = Date.now();
  const echec = (erreur: string): ResultatTestModele => ({
    ok: false,
    modele: nom,
    erreur,
    dureeMs: Date.now() - debut,
  });

  let session: Awaited<ReturnType<FournisseurIA["creerSession"]>>;
  try {
    session = await ia.creerSession(agentSupport, await dossier(), `Test de ${nom}`);
  } catch (e) {
    return echec((e as Error).message);
  }

  let texte = "";
  let erreur: string | undefined;
  let tokens: ConsommationTokens | undefined;
  let cout = 0;
  let terminer: () => void = () => {};
  const fini = new Promise<void>((ok) => {
    terminer = ok;
  });
  const desabonner = ia.abonner((e) => {
    if (!("session" in e) || e.session !== session.id) return;
    if (e.type === "texte") texte += e.delta;
    if (e.type === "message_termine") {
      tokens = e.tokens;
      cout += e.cout;
      if (e.erreur) erreur = e.erreur.message;
    }
    if (e.type === "erreur") erreur = e.message;
    if (e.type === "fin") terminer();
  });

  try {
    await ia.envoyer(session, {
      agent: { ...agentSupport, modele },
      contexte: CONTEXTE,
      message: "Réponds uniquement par le mot OK.",
    });
    let minuteur: ReturnType<typeof setTimeout> | undefined;
    const delai = new Promise<"delai">((ok) => {
      minuteur = setTimeout(() => ok("delai"), delaiMs);
    });
    const issue = await Promise.race([fini.then(() => "fin" as const), delai]);
    clearTimeout(minuteur);
    if (issue === "delai") {
      await ia.interrompre(session).catch(() => {});
      return echec(`Pas de réponse en ${Math.round(delaiMs / 1000)} s.`);
    }
  } catch (e) {
    return echec((e as Error).message);
  } finally {
    desabonner();
  }

  const reponse = texte.trim();
  if (erreur) return { ...echec(erreur), ...(reponse ? { reponse } : {}) };
  if (!reponse) return echec("Le modèle n'a renvoyé aucun texte.");
  return {
    ok: true,
    modele: nom,
    reponse: reponse.slice(0, 200),
    dureeMs: Date.now() - debut,
    ...(tokens ? { tokens } : {}),
    cout,
  };
}
