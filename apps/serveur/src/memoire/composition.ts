/**
 * Composition du contexte d'un agent (S1-10, conception §5).
 *
 * Ordre : du plus stable au plus variable, pour que le fournisseur de modèle mette en
 * cache le début du contexte d'un message à l'autre.
 *   1. âme de la classe   2. leçons de la classe   3. spécialisation + leçons d'agent
 *   4. protocole          5. vision du projet      6. mémoire du projet
 *   7. contexte de session (qui je suis, l'équipe du projet, le mode)
 */
import { readFile } from "node:fs/promises";
import type {
  AgentResolu,
  ContexteCompose,
  IdPartieContexte,
  ModeSession,
  PartieContexte,
} from "@monequipe/commun";
import type { Registre } from "../equipe/registre";
import { cheminsProjet } from "../projets/structure";

export interface MembreEquipe {
  id: string;
  nom: string;
  classe: string;
}

export interface EntreesContexte {
  agent: AgentResolu;
  protocole: string;
  projet: { nom: string; chemin: string; vision: string; memoire: string };
  /** Les autres membres de l'équipe disponibles sur ce projet. */
  equipe: MembreEquipe[];
  mode: ModeSession;
}

const SEPARATEUR = "\n\n---\n\n";

export const estimerTokens = (texte: string) => Math.ceil(texte.length / 3.5);

/** Vrai si le texte contient autre chose que des titres et des lignes vides. */
export function aDuContenu(texte: string): boolean {
  return texte
    .split("\n")
    .some((ligne) => ligne.trim() !== "" && !ligne.trimStart().startsWith("#"));
}

function partie(id: IdPartieContexte, titre: string, texte: string): PartieContexte {
  const t = texte.trim();
  return { id, titre, texte: t, caracteres: t.length, tokensEstimes: estimerTokens(t) };
}

function texteAgent(agent: AgentResolu): string {
  const morceaux: string[] = [];
  if (agent.specialisation?.trim()) {
    morceaux.push(`# Ta spécialisation\n\n${agent.specialisation.trim()}`);
  }
  if (aDuContenu(agent.lecons)) {
    morceaux.push(
      `# Tes leçons personnelles\n\nPrincipes que tu as appris toi-même. Applique-les dans leur esprit, au-delà des cas qui les ont fait naître.\n\n${agent.lecons.trim()}`,
    );
  }
  return morceaux.join("\n\n");
}

function texteSession(e: EntreesContexte): string {
  const { agent, projet, equipe, mode } = e;
  const metier = agent.nom === agent.classe.nom ? "" : `, ${agent.classe.nom}`;
  const lignes = [
    "# Contexte de cette session",
    "",
    `- Tu es **${agent.nom}** (identifiant \`${agent.id}\`)${metier}.`,
    `- Projet : **${projet.nom}**, dans le dossier \`${projet.chemin}\`. Les chemins sont relatifs à ce dossier.`,
    mode === "chat"
      ? "- Mode : **chat**. L'utilisateur te parle directement ; réponds-lui."
      : "- Mode : **tâche**. Traite la tâche qui suit jusqu'à sa livraison.",
  ];
  if (agent.ecriture_limitee_a?.length) {
    lignes.push(
      `- Tu n'écris que dans : ${agent.ecriture_limitee_a.map((c) => `\`${c}\``).join(", ")}.`,
    );
  }
  lignes.push("", "## Équipe sur ce projet", "");
  if (equipe.length === 0) lignes.push("_Personne d'autre pour l'instant._");
  for (const m of equipe) {
    lignes.push(`- ${m.nom}${m.nom === m.classe ? "" : ` : ${m.classe}`} (\`${m.id}\`)`);
  }
  return lignes.join("\n");
}

/** Assemble le contexte. Fonction pure : toutes les entrées sont fournies. */
export function composerContexte(e: EntreesContexte): ContexteCompose {
  const { agent, protocole, projet } = e;
  const candidates: PartieContexte[] = [
    partie("ame", `Âme : ${agent.classe.nom}`, agent.classe.ame),
    partie(
      "lecons_classe",
      "Leçons du métier",
      aDuContenu(agent.classe.lecons)
        ? `Principes tirés de l'expérience de ton métier. Applique-les dans leur esprit, au-delà des cas qui les ont fait naître.\n\n${agent.classe.lecons.trim()}`
        : "",
    ),
    partie("agent", "Spécialisation et leçons de l'agent", texteAgent(agent)),
    partie("protocole", "Protocole d'équipe", protocole),
    partie("vision", "Vision du projet", projet.vision),
    partie("memoire", "Mémoire du projet", projet.memoire),
    partie("session", "Contexte de session", texteSession(e)),
  ];
  const parties = candidates.filter((p) => aDuContenu(p.texte));
  const texte = parties.map((p) => p.texte).join(SEPARATEUR);
  return { texte, parties, tokensEstimes: estimerTokens(texte) };
}

async function lireOuVide(chemin: string): Promise<string> {
  try {
    return await readFile(chemin, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw e;
  }
}

/**
 * Lit tout ce qu'il faut sur disque puis compose le contexte d'un agent pour un projet.
 * L'équipe du projet est celle de `projet.json` ; si elle est vide, toute l'équipe active.
 */
export async function chargerContexte(
  registre: Registre,
  agentId: string,
  projet: { nom: string; chemin: string; agents: string[] },
  mode: ModeSession,
): Promise<ContexteCompose> {
  const agent = registre.agent(agentId);
  const c = cheminsProjet(projet.chemin);
  const [vision, memoire] = await Promise.all([lireOuVide(c.vision), lireOuVide(c.memoire)]);

  const ids = projet.agents.length > 0 ? projet.agents : registre.listerAgents().map((a) => a.id);
  const equipe = ids
    .filter((id) => id !== agentId && registre.aAgent(id))
    .map((id) => registre.agent(id))
    .filter((a) => a.actif)
    .map((a) => ({ id: a.id, nom: a.nom, classe: a.classe.nom }));

  return composerContexte({
    agent,
    protocole: registre.protocole,
    projet: { nom: projet.nom, chemin: projet.chemin, vision, memoire },
    equipe,
    mode,
  });
}
