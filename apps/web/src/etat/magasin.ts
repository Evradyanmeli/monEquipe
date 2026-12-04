/**
 * État de l'interface. Les règles qui appliquent les événements du serveur sont des
 * fonctions pures (testées sans navigateur) ; le magasin ne fait que les enchaîner.
 */
import type {
  AgentResolu,
  Classe,
  EtatEquipe,
  EtatSante,
  Evenement,
  Projet,
  ResumeFournisseur,
} from "@monequipe/commun";
import { decrireEvenement, type LigneJournal } from "./journal";
import { ACCUEIL, type Vue } from "./navigation";

export type EtatConnexion = "connexion" | "connecte" | "reconnexion";

export interface Alerte {
  id: number;
  niveau: "erreur" | "info";
  texte: string;
}

export interface EtatApp {
  /** Flux d'événements temps réel. */
  connexion: EtatConnexion;
  sante: EtatSante | null;
  equipe: EtatEquipe | null;
  /** `null` : pas encore chargé. */
  projets: Projet[] | null;
  agents: AgentResolu[] | null;
  classes: Classe[] | null;
  /** Chargés à la demande (vue Fournisseurs, choix d'un modèle). */
  fournisseurs: ResumeFournisseur[] | null;
  /** Pourquoi la liste des fournisseurs n'a pas pu être chargée (opencode arrêté…). */
  erreurFournisseurs: string | null;
  projetActif: string | null;
  /** Agents en train de répondre dans un chat (`projet/agent`). */
  reponsesEnCours: string[];
  vue: Vue;
  journal: LigneJournal[];
  alertes: Alerte[];
}

export type Donnee = "sante" | "equipe" | "projets" | "agents" | "classes" | "fournisseurs";

export const JOURNAL_MAX = 300;

export const ETAT_INITIAL: EtatApp = {
  connexion: "connexion",
  sante: null,
  equipe: null,
  projets: null,
  agents: null,
  classes: null,
  fournisseurs: null,
  erreurFournisseurs: null,
  projetActif: null,
  reponsesEnCours: [],
  vue: ACCUEIL,
  journal: [],
  alertes: [],
};

/** Nom d'affichage d'un agent ou d'une classe. */
export function nommer(etat: EtatApp, id: string): string {
  const agent = etat.agents?.find((a) => a.id === id);
  if (agent) return agent.nom;
  return etat.agents?.find((a) => a.classe.id === id)?.classe.nom ?? id;
}

/** Vrai si l'agent répond en ce moment, dans un projet quelconque. */
export const agentOccupe = (reponsesEnCours: string[], agent: string) =>
  reponsesEnCours.some((c) => c.endsWith(`/${agent}`));

/** Projet actif : celui choisi s'il existe encore, sinon le premier. */
export function choisirProjetActif(projets: Projet[], voulu: string | null): string | null {
  if (voulu && projets.some((p) => p.id === voulu)) return voulu;
  return projets[0]?.id ?? null;
}

/**
 * Applique un événement du serveur. Renvoie le nouvel état et les données à recharger
 * (quand l'événement ne contient pas tout ce qu'il faut pour mettre l'état à jour).
 */
export function appliquerEvenement(
  etat: EtatApp,
  e: Evenement,
): { etat: EtatApp; recharger: Donnee[] } {
  let suivant = etat;
  const recharger: Donnee[] = [];

  switch (e.type) {
    case "projet.ajoute":
    case "projet.modifie": {
      const autres = (etat.projets ?? []).filter((p) => p.id !== e.projet.id);
      const projets = [...autres, e.projet];
      suivant = { ...etat, projets, projetActif: choisirProjetActif(projets, etat.projetActif) };
      break;
    }
    case "projet.retire": {
      const projets = (etat.projets ?? []).filter((p) => p.id !== e.projetId);
      suivant = { ...etat, projets, projetActif: choisirProjetActif(projets, etat.projetActif) };
      break;
    }
    case "equipe.modifiee":
      recharger.push("equipe", "agents", "classes");
      break;
    case "fournisseur.modifie":
      if (etat.fournisseurs) {
        const f = e.fournisseur;
        const liste = etat.fournisseurs.map((x) => (x.id === f.id ? f : x));
        // Les connectés restent en tête de liste.
        suivant = {
          ...etat,
          fournisseurs: [...liste.filter((x) => x.connecte), ...liste.filter((x) => !x.connecte)],
        };
      }
      break;
    case "chat.message": {
      const cle = `${e.projetId}/${e.agent}`;
      const autres = etat.reponsesEnCours.filter((c) => c !== cle);
      suivant = {
        ...etat,
        reponsesEnCours:
          e.message.role === "utilisateur" && !e.message.erreur ? [...autres, cle] : autres,
      };
      break;
    }
    default:
      break;
  }

  const ligne = decrireEvenement(e, (id) => nommer(suivant, id));
  if (ligne) {
    suivant = { ...suivant, journal: [...suivant.journal, ligne].slice(-JOURNAL_MAX) };
  }
  return { etat: suivant, recharger };
}

type Abonne = () => void;

/** Magasin minimal, branché sur React par `useSyncExternalStore` (voir `react.ts`). */
export class Magasin {
  private courant: EtatApp;
  private readonly abonnes = new Set<Abonne>();
  private prochaineAlerte = 1;

  constructor(initial: EtatApp = ETAT_INITIAL) {
    this.courant = initial;
  }

  get etat(): EtatApp {
    return this.courant;
  }

  modifier(modif: Partial<EtatApp> | ((e: EtatApp) => EtatApp)): void {
    const suivant =
      typeof modif === "function" ? modif(this.courant) : { ...this.courant, ...modif };
    if (suivant === this.courant) return;
    this.courant = suivant;
    for (const abonne of this.abonnes) abonne();
  }

  abonner = (abonne: Abonne): (() => void) => {
    this.abonnes.add(abonne);
    return () => this.abonnes.delete(abonne);
  };

  /** Affiche une alerte, retirée automatiquement après `dureeMs` (0 : à fermer à la main). */
  alerter(niveau: Alerte["niveau"], texte: string, dureeMs = 6000): void {
    const id = this.prochaineAlerte++;
    this.modifier((e) => ({ ...e, alertes: [...e.alertes, { id, niveau, texte }] }));
    if (dureeMs > 0) setTimeout(() => this.fermerAlerte(id), dureeMs);
  }

  fermerAlerte(id: number): void {
    this.modifier((e) => ({ ...e, alertes: e.alertes.filter((a) => a.id !== id) }));
  }
}
