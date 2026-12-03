/**
 * Configuration opencode générée à partir de l'équipe (conception §12.2, §13).
 *
 * Tout passe par les règles `permission` d'opencode, où **la dernière règle qui
 * correspond l'emporte** (vérifié sur opencode 1.19.6) : on interdit tout (`"*": "deny"`),
 * puis on autorise outil par outil. Un outil interdit disparaît de la liste envoyée au
 * modèle, ce qui économise sa définition à chaque message (~8 000 tokens pour tous).
 */
import type { AgentResolu, ConfigEquipe, DecisionPermission, Outil } from "@monequipe/commun";
import type { Config, PermissionActionConfig, PermissionRuleConfig } from "@opencode-ai/sdk/v2";

/** Règles d'un agent, dans l'ordre : la dernière qui correspond l'emporte. */
export type ReglesPermission = Record<string, PermissionRuleConfig>;

import type { DefinitionEquipe } from "../fournisseur";

/** Nom de l'agent côté opencode, préfixé pour ne pas écraser ses agents natifs (`build`, `plan`…). */
export const nomAgentOpencode = (id: string) => `equipe-${id}`;

/**
 * Remplace le prompt par défaut d'opencode (~1 800 tokens) ; le contexte composé
 * arrive à chaque message par le champ `system`, donc sans redémarrage.
 */
export const PROMPT_BASE =
  "Tu es un agent de l'équipe monEquipe. Ton métier, tes leçons, le protocole d'équipe et le contexte du projet suivent.";

/** Permissions opencode ouvertes par chacun de nos outils neutres. */
export const PERMISSIONS_PAR_OUTIL: Record<Outil, string[]> = {
  lire: ["read"],
  lister: ["list", "glob"],
  chercher: ["grep", "glob"],
  // `write`, `edit` et `apply_patch` dépendent tous de la permission `edit`.
  ecrire: ["edit"],
  modifier: ["edit"],
  shell: ["bash"],
  web: ["webfetch", "websearch"],
};

const ACTION: Record<DecisionPermission, PermissionActionConfig> = {
  autoriser: "allow",
  demander: "ask",
  refuser: "deny",
};

/** `docs/` ou `docs` → `docs/*` (le joker d'opencode traverse les sous-dossiers). */
const motifDossier = (chemin: string) => `${chemin.replace(/\/+$/, "")}/*`;

export function permissionsAgent(agent: AgentResolu, equipe: ConfigEquipe): ReglesPermission {
  const ouvertes = new Set(agent.outils.flatMap((o) => PERMISSIONS_PAR_OUTIL[o]));
  const p: ReglesPermission = { "*": "deny" };

  for (const permission of ouvertes) {
    switch (permission) {
      case "read":
        // On garde la protection des fichiers de secrets.
        p.read = { "*": "allow", "*.env": "ask", "*.env.*": "ask", "*.env.example": "allow" };
        break;
      case "edit":
        p.edit = agent.ecriture_limitee_a?.length
          ? {
              "*": "deny",
              ...Object.fromEntries(
                agent.ecriture_limitee_a.map((c) => [motifDossier(c), "allow"]),
              ),
            }
          : "allow";
        break;
      case "bash":
        p.bash = {
          "*": "allow",
          ...Object.fromEntries(equipe.commandes_a_confirmer.map((c) => [`${c}*`, "ask"])),
        };
        break;
      default:
        p[permission] = "allow";
    }
  }
  p.external_directory = ACTION[agent.permissions.hors_projet];
  p.doom_loop = "ask";
  return p;
}

/**
 * Le modèle n'y figure pas : il est passé à chaque message. Changer de modèle ou de
 * gamme ne modifie donc pas la configuration et ne redémarre pas opencode.
 */
export function genererConfiguration({ agents, equipe }: DefinitionEquipe): Config {
  return {
    autoupdate: false,
    share: "disabled",
    agent: Object.fromEntries(
      agents.map((a) => [
        nomAgentOpencode(a.id),
        {
          mode: "primary",
          description: a.nom === a.classe.nom ? a.nom : `${a.nom} · ${a.classe.nom}`,
          prompt: PROMPT_BASE,
          temperature: a.temperature,
          steps: a.limites.etapes_max_par_tache,
          color: a.classe.couleur,
          permission: permissionsAgent(a, equipe),
        },
      ]),
    ),
  };
}
