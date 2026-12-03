/**
 * Interface neutre vers l'outil d'IA (conception §12.1). Le reste de l'orchestrateur ne
 * connaît qu'elle ; l'adaptateur opencode est dans `./opencode/`.
 */
import type {
  AgentResolu,
  ConfigEquipe,
  EtatFournisseurIA,
  EvenementIA,
  ModeleIA,
  RefSession,
  ResumeFournisseur,
} from "@monequipe/commun";

export interface DefinitionEquipe {
  agents: AgentResolu[];
  equipe: ConfigEquipe;
}

export interface Envoi {
  agent: AgentResolu;
  /** Prompt système composé (voir `memoire/composition.ts`). */
  contexte: string;
  message: string;
}

export interface FournisseurIA {
  etat(): EtatFournisseurIA;

  /** Démarre l'outil d'IA avec la configuration générée à partir de l'équipe. */
  demarrer(definition: DefinitionEquipe): Promise<void>;
  /**
   * Applique une nouvelle définition de l'équipe. Ne redémarre l'outil que si la
   * configuration générée a changé, et seulement quand plus aucune session ne travaille.
   */
  reconfigurer(definition: DefinitionEquipe): Promise<void>;
  arreter(): Promise<void>;

  creerSession(agent: AgentResolu, dossier: string, titre: string): Promise<RefSession>;
  /** Faux si l'outil d'IA a perdu la session (nouveau PC, nettoyage). */
  sessionExiste(session: RefSession): Promise<boolean>;
  /**
   * Envoie un message sans attendre la réponse : elle arrive par les événements,
   * jusqu'à l'événement `fin`. Le modèle et le contexte sont pris à chaque envoi,
   * donc un changement de modèle prend effet dès le message suivant.
   */
  envoyer(session: RefSession, envoi: Envoi): Promise<void>;
  interrompre(session: RefSession): Promise<void>;

  /** Fournisseurs qui proposent au moins un modèle utilisable par un agent. */
  fournisseurs(): Promise<ResumeFournisseur[]>;
  /** Modèles utilisables d'un fournisseur (erreur 404 s'il est inconnu). */
  modeles(fournisseur: string): Promise<ModeleIA[]>;
  /** Enregistre une clé d'API. Elle est stockée par l'outil d'IA, jamais par nous. */
  connecter(fournisseur: string, cle: string): Promise<ResumeFournisseur>;
  /** Oublie la clé enregistrée (une variable d'environnement reste prise en compte). */
  deconnecter(fournisseur: string): Promise<ResumeFournisseur>;

  /** S'abonne aux événements de toutes les sessions. Renvoie la fonction de désabonnement. */
  abonner(ecouteur: (evenement: EvenementIA) => void): () => void;
}
