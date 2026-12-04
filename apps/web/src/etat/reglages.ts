/**
 * Réglages d'une classe ou d'un agent (S1-21). Règle : un réglage d'agent égal à celui de
 * sa classe est **hérité** ; sinon il est **surchargé**. Les surcharges envoyées au serveur
 * sont donc la différence avec la classe : remettre une valeur, c'est réinitialiser.
 */
import {
  type AgentResolu,
  type ChoixModele,
  type ConfigClasse,
  type Limites,
  OUTILS,
  type Outil,
  type Permissions,
  type Surcharges,
} from "@monequipe/commun";

export interface Reglages {
  modele: ChoixModele;
  temperature: number;
  outils: Outil[];
  permissions: Permissions;
  limites: Limites;
}

export type CleReglage = keyof Reglages;
export const CLES_REGLAGES: CleReglage[] = [
  "modele",
  "temperature",
  "outils",
  "permissions",
  "limites",
];

/** Outils dans l'ordre canonique (l'ordre de saisie n'a pas de sens). */
export const trierOutils = (outils: Outil[]) => OUTILS.filter((o) => outils.includes(o));

export function reglagesClasse(c: ConfigClasse): Reglages {
  return {
    modele: c.modele,
    temperature: c.temperature,
    outils: trierOutils(c.outils),
    permissions: { ...c.permissions },
    limites: { ...c.limites },
  };
}

export function reglagesAgent(a: AgentResolu): Reglages {
  return {
    modele: a.choixModele,
    temperature: a.temperature,
    outils: trierOutils(a.outils),
    permissions: { ...a.permissions },
    limites: { ...a.limites },
  };
}

const memesOutils = (a: Outil[], b: Outil[]) =>
  a.length === b.length && trierOutils(a).every((o, i) => o === trierOutils(b)[i]);

/** Vrai si le réglage `cle` est identique dans les deux jeux (ordre des outils ignoré). */
export function memeReglage(a: Reglages, b: Reglages, cle: CleReglage): boolean {
  switch (cle) {
    case "outils":
      return memesOutils(a.outils, b.outils);
    case "permissions":
      return a.permissions.hors_projet === b.permissions.hors_projet;
    case "limites":
      return (Object.keys(a.limites) as (keyof Limites)[]).every(
        (k) => a.limites[k] === b.limites[k],
      );
    default:
      return a[cle] === b[cle];
  }
}

export const reglagesModifies = (a: Reglages, b: Reglages): CleReglage[] =>
  CLES_REGLAGES.filter((c) => !memeReglage(a, b, c));

/** Surcharges d'un agent : seulement ce qui diffère de la classe (champ par champ pour les limites). */
export function calculerSurcharges(classe: Reglages, agent: Reglages): Surcharges {
  const s: Surcharges = {};
  if (agent.modele !== classe.modele) s.modele = agent.modele;
  if (agent.temperature !== classe.temperature) s.temperature = agent.temperature;
  if (!memesOutils(agent.outils, classe.outils)) s.outils = trierOutils(agent.outils);
  if (agent.permissions.hors_projet !== classe.permissions.hors_projet) {
    s.permissions = { hors_projet: agent.permissions.hors_projet };
  }
  const limites: Partial<Limites> = {};
  for (const k of Object.keys(agent.limites) as (keyof Limites)[]) {
    if (agent.limites[k] !== classe.limites[k]) limites[k] = agent.limites[k];
  }
  if (Object.keys(limites).length > 0) s.limites = limites;
  return s;
}

/** Modèle réel d'un choix : la gamme traduite, ou le modèle précis. */
export function modeleReel(
  choix: ChoixModele,
  gammes: Record<string, string | null> | null,
): string | null {
  return choix.includes("/") ? choix : (gammes?.[choix] ?? null);
}

/** Vérifie les limites saisies ; renvoie les problèmes par champ. */
export function problemesLimites(l: Limites): Partial<Record<keyof Limites, string>> {
  const p: Partial<Record<keyof Limites, string>> = {};
  const entier = (v: number) => Number.isInteger(v) && v > 0;
  if (!entier(l.etapes_max_par_tache)) p.etapes_max_par_tache = "Un entier supérieur à 0.";
  if (!Number.isInteger(l.ajustements_max) || l.ajustements_max < 0) {
    p.ajustements_max = "Un entier positif ou nul.";
  }
  if (!entier(l.budget_tokens_par_tache)) p.budget_tokens_par_tache = "Un entier supérieur à 0.";
  return p;
}
