/**
 * État d'un chat ouvert : l'historique, et la réponse de l'agent pendant qu'elle s'écrit
 * (assemblée à partir des événements `chat.direct`).
 */
import type { EtatChat, Evenement, EvenementIA, MessageChat } from "@monequipe/commun";

export interface OutilDirect {
  appelId: string;
  outil: string;
  titre?: string;
  etat: "en_cours" | "termine" | "erreur";
}

export interface ReponseDirecte {
  /** Textes dans l'ordre d'apparition (un avant et un après chaque outil). */
  parties: { id: string; texte: string }[];
  outils: OutilDirect[];
  fichiers: string[];
  /** Nouvel essai en cours (quota, surcharge du fournisseur). */
  reessai?: string;
}

export const REPONSE_VIDE: ReponseDirecte = { parties: [], outils: [], fichiers: [] };

/** Chemin relatif au projet quand il y est (comme dans l'historique). */
export function relatifAuProjet(racine: string, chemin: string): string {
  const base = racine.endsWith("/") ? racine : `${racine}/`;
  return chemin.startsWith(base) ? chemin.slice(base.length) : chemin;
}

export function appliquerDirect(
  r: ReponseDirecte,
  e: EvenementIA,
  racineProjet: string,
): ReponseDirecte {
  switch (e.type) {
    case "texte": {
      const existe = r.parties.some((p) => p.id === e.partieId);
      const parties = existe
        ? r.parties.map((p) => (p.id === e.partieId ? { ...p, texte: p.texte + e.delta } : p))
        : [...r.parties, { id: e.partieId, texte: e.delta }];
      return { ...r, parties, reessai: undefined };
    }
    case "outil": {
      const outil: OutilDirect = {
        appelId: e.appelId,
        outil: e.outil,
        ...(e.titre ? { titre: e.titre } : {}),
        etat: e.etat,
      };
      const existe = r.outils.some((o) => o.appelId === e.appelId);
      const outils = existe
        ? r.outils.map((o) => (o.appelId === e.appelId ? { ...o, ...outil } : o))
        : [...r.outils, outil];
      const nouveaux = (e.fichiers ?? [])
        .map((f) => relatifAuProjet(racineProjet, f))
        .filter((f) => !r.fichiers.includes(f));
      return { ...r, outils, fichiers: [...r.fichiers, ...nouveaux], reessai: undefined };
    }
    case "statut":
      if (e.etat === "reessai") {
        return {
          ...r,
          reessai: `nouvel essai${e.tentative ? ` n° ${e.tentative}` : ""}${e.motif ? ` : ${e.motif}` : ""}`,
        };
      }
      return r.reessai ? { ...r, reessai: undefined } : r;
    default:
      return r;
  }
}

export interface EtatVueChat {
  messages: MessageChat[];
  enCours: boolean;
  /** Réponse en train de s'écrire ; `null` si aucune. */
  direct: ReponseDirecte | null;
}

export function depuisHistorique(etat: EtatChat): EtatVueChat {
  return {
    messages: etat.messages,
    enCours: etat.enCours,
    direct: etat.enCours ? REPONSE_VIDE : null,
  };
}

/** Applique un événement du serveur au chat ouvert (ignore ceux des autres chats). */
export function appliquerEvenementChat(
  etat: EtatVueChat,
  e: Evenement,
  projetId: string,
  agent: string,
  racineProjet: string,
): EtatVueChat {
  if (
    (e.type !== "chat.message" && e.type !== "chat.direct") ||
    e.projetId !== projetId ||
    e.agent !== agent
  ) {
    return etat;
  }
  if (e.type === "chat.direct") {
    return {
      ...etat,
      enCours: true,
      direct: appliquerDirect(etat.direct ?? REPONSE_VIDE, e.evenement, racineProjet),
    };
  }
  // Un message peut déjà être là (rechargement de l'historique pendant son arrivée).
  const messages = etat.messages.some((m) => m.id === e.message.id)
    ? etat.messages
    : [...etat.messages, e.message];
  if (e.message.role === "utilisateur") {
    // Un échec d'envoi est suivi aussitôt d'une réponse d'erreur : pas de réponse en cours.
    return { messages, enCours: true, direct: REPONSE_VIDE };
  }
  return { messages, enCours: false, direct: null };
}
