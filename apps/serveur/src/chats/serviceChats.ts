/**
 * Chat avec un agent (S1-13, conception §3.2 et §14).
 *
 * - une session opencode par agent et par projet, retenue dans `local/sessions.json`
 *   (propre à la machine, non versionné) ;
 * - chaque message (le mien, puis la réponse complète de l'agent) est copié dans
 *   `chats/<agent>.jsonl`, versionné avec le projet : la conversation se relit sans opencode ;
 * - pendant la réponse, l'activité de l'agent est diffusée en direct sur le bus.
 */
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import type {
  AgentResolu,
  ConsommationTokens,
  EtatChat,
  EvenementIA,
  MessageChat,
  OutilUtilise,
  Projet,
  RefSession,
} from "@monequipe/commun";
import type { ServiceEquipe } from "../equipe/serviceEquipe";
import { ErreurMetier } from "../erreurs";
import type { BusEvenements } from "../evenements/bus";
import { ajouterLigneJsonl, ecrireJson, lireJsonSiExiste } from "../fs/fichiers";
import type { FournisseurIA } from "../ia/fournisseur";
import { chargerContexte } from "../memoire/composition";
import type { ServiceProjets } from "../projets/serviceProjets";
import { cheminsProjet } from "../projets/structure";
import { composerReprise } from "./reprise";

/** Contenu de `.monequipe/local/sessions.json`. */
interface FichierSessions {
  version: 1;
  /** Session de chat de chaque agent, par identifiant d'agent. */
  chats: Record<string, { id: string; creeLe: string }>;
}

/** Réponse d'un agent en train de s'écrire. */
interface ReponseEnCours {
  projet: Projet;
  agent: string;
  debut: number;
  /** Textes par partie, dans l'ordre d'apparition (une partie avant et après chaque outil). */
  parties: Map<string, string>;
  outils: Map<string, OutilUtilise>;
  fichiers: Set<string>;
  tokens: ConsommationTokens;
  cout: number;
  modele?: string;
  erreur?: string;
  interrompu: boolean;
}

const MESSAGE_MAX = 100_000;

export const cheminChat = (racineProjet: string, agent: string) =>
  join(cheminsProjet(racineProjet).chats, `${agent}.jsonl`);
const cheminSessions = (racineProjet: string) =>
  join(cheminsProjet(racineProjet).local, "sessions.json");

/** Lit un JSONL ; une ligne abîmée (plantage pendant l'écriture) est ignorée. */
async function lireJsonl<T>(chemin: string): Promise<T[]> {
  let contenu: string;
  try {
    contenu = await readFile(chemin, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
  return contenu.split("\n").flatMap((ligne) => {
    if (!ligne.trim()) return [];
    try {
      return [JSON.parse(ligne) as T];
    } catch {
      return [];
    }
  });
}

export class ServiceChats {
  /** Réponses en cours, par identifiant de session. */
  private readonly enCours = new Map<string, ReponseEnCours>();
  /** Chats (`projet/agent`) dont l'envoi est en préparation. */
  private readonly preparations = new Set<string>();
  /** Écritures de `sessions.json`, une à la fois par projet. */
  private readonly ecritures = new Map<string, Promise<unknown>>();

  constructor(
    private readonly projets: ServiceProjets,
    private readonly equipe: ServiceEquipe,
    private readonly ia: FournisseurIA,
    private readonly bus: BusEvenements,
  ) {
    ia.abonner((e) => this.recevoir(e));
  }

  async etat(projetId: string, agentId: string): Promise<EtatChat> {
    const projet = await this.projetOuvert(projetId);
    this.equipe.agent(agentId); // 404 si l'agent est inconnu
    return {
      agent: agentId,
      enCours: this.reponseDe(projetId, agentId) !== undefined,
      messages: await lireJsonl<MessageChat>(cheminChat(projet.chemin, agentId)),
    };
  }

  /**
   * Envoie un message à un agent. Rend la main dès que l'agent l'a reçu : sa réponse
   * arrive en direct par le bus (`chat.direct`), puis complète (`chat.message`).
   */
  async envoyer(projetId: string, agentId: string, texte: string): Promise<MessageChat> {
    const message = texte.trim();
    if (!message) throw new ErreurMetier("message_vide", "Le message est vide.", 422);
    if (message.length > MESSAGE_MAX) {
      throw new ErreurMetier("message_trop_long", "Le message dépasse 100 000 caractères.", 422);
    }
    const projet = await this.projetOuvert(projetId);
    const agent = this.equipe.agent(agentId);
    if (!agent.actif) {
      throw new ErreurMetier("agent_inactif", `${agent.nom} est désactivé.`, 409);
    }
    if (!agent.modele) {
      throw new ErreurMetier(
        "modele_non_configure",
        `${agent.nom} n'a pas de modèle : choisis-en un dans ses paramètres, ou associe un modèle à la gamme « ${agent.choixModele} ».`,
        409,
      );
    }
    if (this.reponseDe(projetId, agentId) || this.preparations.has(`${projetId}/${agentId}`)) {
      throw new ErreurMetier(
        "chat_occupe",
        `${agent.nom} est en train de répondre : attends la fin ou interromps-le.`,
        409,
      );
    }

    // Réservé tout de suite : un deuxième envoi simultané est refusé pendant la préparation.
    const cle = `${projetId}/${agentId}`;
    this.preparations.add(cle);
    try {
      return await this.preparerEtEnvoyer(projet, agent, message);
    } finally {
      this.preparations.delete(cle);
    }
  }

  private async preparerEtEnvoyer(
    projet: Projet,
    agent: AgentResolu,
    message: string,
  ): Promise<MessageChat> {
    const agentId = agent.id;
    const historique = await lireJsonl<MessageChat>(cheminChat(projet.chemin, agentId));
    const { session, nouvelle } = await this.session(projet, agentId);
    const contexte = await chargerContexte(this.equipe.registre, agentId, projet, "chat");
    // Nouvelle session alors qu'on a déjà parlé : l'agent reçoit le fil de la conversation.
    const reprise = nouvelle ? composerReprise(historique) : undefined;

    const reponse: ReponseEnCours = {
      projet,
      agent: agentId,
      debut: Date.now(),
      parties: new Map(),
      outils: new Map(),
      fichiers: new Set(),
      tokens: { entree: 0, sortie: 0, raisonnement: 0, cacheLu: 0, cacheEcrit: 0 },
      cout: 0,
      interrompu: false,
    };
    // Enregistrée avant l'envoi : les premiers événements peuvent arriver très vite.
    this.enCours.set(session.id, reponse);

    const moi: MessageChat = {
      id: randomUUID(),
      ts: new Date().toISOString(),
      agent: agentId,
      role: "utilisateur",
      texte: message,
      ...(reprise ? { reprise: true } : {}),
    };
    await this.ajouter(projet, moi);

    try {
      await this.ia.envoyer(session, {
        agent,
        contexte: contexte.texte,
        message: reprise ? `${reprise}\n\n${message}` : message,
      });
    } catch (e) {
      this.enCours.delete(session.id);
      await this.ajouter(projet, {
        id: randomUUID(),
        ts: new Date().toISOString(),
        agent: agentId,
        role: "agent",
        texte: "",
        erreur: (e as Error).message,
      });
      throw e;
    }
    return moi;
  }

  /** Interrompt la réponse en cours. Sans effet si l'agent ne répond pas. */
  async interrompre(projetId: string, agentId: string): Promise<boolean> {
    const projet = await this.projetOuvert(projetId);
    const enCours = this.reponseDe(projetId, agentId);
    if (!enCours) return false;
    enCours[1].interrompu = true;
    await this.ia.interrompre({ id: enCours[0], dossier: projet.chemin });
    return true;
  }

  // ── Interne ─────────────────────────────────────────────────────────────────

  private async projetOuvert(projetId: string): Promise<Projet> {
    const projet = await this.projets.obtenir(projetId);
    if (projet.etat === "introuvable") {
      throw new ErreurMetier(
        "projet_introuvable",
        `Le dossier du projet n'existe plus : ${projet.chemin}.`,
        409,
      );
    }
    return projet;
  }

  private reponseDe(projetId: string, agentId: string): [string, ReponseEnCours] | undefined {
    for (const entree of this.enCours) {
      if (entree[1].projet.id === projetId && entree[1].agent === agentId) return entree;
    }
    return undefined;
  }

  /**
   * Session de chat de l'agent dans ce projet. Vérifiée à chaque message (appel local,
   * quelques millisecondes) : si opencode l'a perdue, on en crée une nouvelle (`nouvelle`).
   * Sur un nouveau PC, `sessions.json` (non versionné) est absent : même chose.
   */
  private async session(
    projet: Projet,
    agentId: string,
  ): Promise<{ session: RefSession; nouvelle: boolean }> {
    const fichier = await this.lireSessions(projet.chemin);
    const connue = fichier.chats[agentId];
    if (connue) {
      const ref = { id: connue.id, dossier: projet.chemin };
      if (await this.ia.sessionExiste(ref)) return { session: ref, nouvelle: false };
    }
    const agent = this.equipe.agent(agentId);
    const ref = await this.ia.creerSession(agent, projet.chemin, `${projet.nom} · ${agent.nom}`);
    await this.modifierSessions(projet.chemin, (f) => {
      f.chats[agentId] = { id: ref.id, creeLe: new Date().toISOString() };
    });
    return { session: ref, nouvelle: true };
  }

  private async lireSessions(racine: string): Promise<FichierSessions> {
    const brut = (await lireJsonSiExiste(cheminSessions(racine))) as FichierSessions | undefined;
    return brut?.version === 1 && brut.chats ? brut : { version: 1, chats: {} };
  }

  private modifierSessions(racine: string, modifier: (f: FichierSessions) => void): Promise<void> {
    const precedente = this.ecritures.get(racine) ?? Promise.resolve();
    const suite = precedente.then(async () => {
      const fichier = await this.lireSessions(racine);
      modifier(fichier);
      await ecrireJson(cheminSessions(racine), fichier);
    });
    this.ecritures.set(
      racine,
      suite.catch(() => undefined),
    );
    return suite;
  }

  private async ajouter(projet: Projet, message: MessageChat): Promise<void> {
    await ajouterLigneJsonl(cheminChat(projet.chemin, message.agent), message);
    this.bus.emettre({ type: "chat.message", projetId: projet.id, agent: message.agent, message });
  }

  private recevoir(e: EvenementIA): void {
    if (!("session" in e) || !e.session) return;
    const reponse = this.enCours.get(e.session);
    if (!reponse) return; // session d'une tâche (étape 2) ou d'un autre usage

    const { projet, agent } = reponse;
    switch (e.type) {
      case "texte":
        reponse.parties.set(e.partieId, (reponse.parties.get(e.partieId) ?? "") + e.delta);
        break;
      case "outil":
        if (e.etat !== "en_cours") {
          reponse.outils.set(e.appelId, {
            outil: e.outil,
            ...(e.titre ? { titre: e.titre } : {}),
            ok: e.etat === "termine",
          });
        }
        for (const f of e.fichiers ?? []) reponse.fichiers.add(cheminRelatif(projet.chemin, f));
        break;
      case "message_termine":
        for (const cle of Object.keys(reponse.tokens) as (keyof ConsommationTokens)[]) {
          reponse.tokens[cle] += e.tokens[cle];
        }
        reponse.cout += e.cout;
        reponse.modele = `${e.modele.fournisseur}/${e.modele.modele}`;
        if (e.erreur?.nom === "MessageAbortedError") reponse.interrompu = true;
        else if (e.erreur) reponse.erreur = e.erreur.message;
        break;
      case "erreur":
        if (e.nom === "MessageAbortedError") reponse.interrompu = true;
        else reponse.erreur = e.message;
        break;
      case "fin":
        this.enCours.delete(e.session);
        void this.terminer(reponse).catch((err) =>
          console.error(`Chat ${projet.id}/${agent} : enregistrement de la réponse :`, err),
        );
        break;
    }
    this.bus.emettre({ type: "chat.direct", projetId: projet.id, agent, evenement: e });
  }

  private async terminer(r: ReponseEnCours): Promise<void> {
    const texte = [...r.parties.values()]
      .map((t) => t.trim())
      .filter(Boolean)
      .join("\n\n");
    await this.ajouter(r.projet, {
      id: randomUUID(),
      ts: new Date().toISOString(),
      agent: r.agent,
      role: "agent",
      texte,
      ...(r.modele ? { modele: r.modele } : {}),
      ...(r.outils.size > 0 ? { outils: [...r.outils.values()] } : {}),
      ...(r.fichiers.size > 0 ? { fichiers: [...r.fichiers] } : {}),
      ...(r.modele ? { tokens: r.tokens, cout: r.cout } : {}),
      dureeMs: Date.now() - r.debut,
      ...(r.interrompu ? { interrompu: true } : {}),
      ...(r.erreur && !r.interrompu ? { erreur: r.erreur } : {}),
    });
  }
}

/** Chemin relatif au projet s'il y est (l'historique reste valable sur un autre PC). */
function cheminRelatif(racine: string, chemin: string): string {
  if (!isAbsolute(chemin)) return chemin;
  const rel = relative(racine, chemin);
  return rel.startsWith("..") || isAbsolute(rel) ? chemin : rel;
}
