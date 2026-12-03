/**
 * Registre de l'équipe (S1-06) : charge classes et agents depuis le dépôt d'expérience
 * et résout l'héritage classe → agent (conception §4.1).
 */
import { readdir, readFile } from "node:fs/promises";
import type {
  AgentResolu,
  ChoixModele,
  Classe,
  ConfigAgent,
  ConfigEquipe,
  Gamme,
  RefModele,
  Surcharges,
} from "@monequipe/commun";
import { GAMMES } from "@monequipe/commun";
import { z } from "zod";
import { ErreurMetier } from "../erreurs";
import { cheminsDepot } from "./depot";
import { schemaConfigAgent, schemaConfigClasse, schemaConfigEquipe } from "./schemas";

/** Fichier invalide dans le dépôt : chemin + explication. */
export interface ProblemeFichier {
  fichier: string;
  message: string;
}

export class ErreurChargement extends Error {
  constructor(readonly problemes: ProblemeFichier[]) {
    super(
      `Dépôt d'équipe invalide :\n${problemes.map((p) => `- ${p.fichier} : ${p.message}`).join("\n")}`,
    );
    this.name = "ErreurChargement";
  }
}

async function lireTexteSiExiste(chemin: string): Promise<string> {
  try {
    return await readFile(chemin, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw e;
  }
}

/** Traduit un choix (gamme ou « fournisseur/modèle ») en modèle réel. */
export function resoudreModele(choix: ChoixModele, equipe: ConfigEquipe): RefModele | null {
  const precis = GAMMES.includes(choix as Gamme) ? equipe.gammes[choix as Gamme] : choix;
  if (!precis) return null;
  const separateur = precis.indexOf("/");
  return { fournisseur: precis.slice(0, separateur), modele: precis.slice(separateur + 1) };
}

/** Applique les surcharges d'un agent à sa classe. */
export function resoudreAgent(
  agent: ConfigAgent,
  classe: Classe,
  equipe: ConfigEquipe,
  leconsAgent: string,
): AgentResolu {
  const s: Surcharges = agent.surcharges ?? {};
  const choixModele = s.modele ?? classe.modele;
  return {
    id: agent.id,
    nom: agent.nom,
    classe,
    ...(agent.specialisation ? { specialisation: agent.specialisation } : {}),
    lecons: leconsAgent,
    actif: agent.actif,
    choixModele,
    modele: resoudreModele(choixModele, equipe),
    temperature: s.temperature ?? classe.temperature,
    outils: s.outils ?? classe.outils,
    ...(classe.ecriture_limitee_a ? { ecriture_limitee_a: classe.ecriture_limitee_a } : {}),
    permissions: { ...classe.permissions, ...s.permissions },
    limites: { ...classe.limites, ...s.limites },
    surcharges: (Object.keys(s) as (keyof Surcharges)[]).filter((k) => s[k] !== undefined),
  };
}

export class Registre {
  private constructor(
    readonly racine: string,
    readonly equipe: ConfigEquipe,
    readonly protocole: string,
    private readonly classes: Map<string, Classe>,
    private readonly agents: Map<string, { config: ConfigAgent; lecons: string }>,
  ) {}

  /** Charge tout le dépôt. Rassemble toutes les erreurs avant d'échouer. */
  static async charger(racine: string): Promise<Registre> {
    const c = cheminsDepot(racine);
    const problemes: ProblemeFichier[] = [];

    async function lireJson<S extends z.ZodType>(fichier: string, schema: S) {
      try {
        const resultat = schema.safeParse(JSON.parse(await readFile(fichier, "utf8")));
        if (resultat.success) return resultat.data as z.infer<S>;
        problemes.push({ fichier, message: z.prettifyError(resultat.error) });
      } catch (e) {
        problemes.push({ fichier, message: (e as Error).message });
      }
      return undefined;
    }

    const equipe = (await lireJson(c.equipe, schemaConfigEquipe)) as ConfigEquipe | undefined;
    const protocole = await lireTexteSiExiste(c.protocole);

    const classes = new Map<string, Classe>();
    for (const id of await readdir(c.classes).catch(() => [])) {
      const f = c.classe(id);
      const config = await lireJson(f.config, schemaConfigClasse);
      if (!config) continue;
      if (config.id !== id) {
        problemes.push({
          fichier: f.config,
          message: `id « ${config.id} » différent du dossier « ${id} »`,
        });
        continue;
      }
      const ame = await lireTexteSiExiste(f.ame);
      if (!ame.trim()) problemes.push({ fichier: f.ame, message: "âme absente ou vide" });
      classes.set(id, {
        ...(config as Classe),
        ame,
        lecons: await lireTexteSiExiste(f.lecons),
      });
    }

    const agents = new Map<string, { config: ConfigAgent; lecons: string }>();
    const fichiersAgents = (await readdir(c.agents).catch(() => [])).filter((n) =>
      n.endsWith(".json"),
    );
    for (const nom of fichiersAgents) {
      const id = nom.slice(0, -".json".length);
      const f = c.agent(id);
      const config = (await lireJson(f.config, schemaConfigAgent)) as ConfigAgent | undefined;
      if (!config) continue;
      if (config.id !== id) {
        problemes.push({
          fichier: f.config,
          message: `id « ${config.id} » différent du fichier « ${id} »`,
        });
        continue;
      }
      if (!classes.has(config.classe)) {
        problemes.push({ fichier: f.config, message: `classe inconnue : « ${config.classe} »` });
        continue;
      }
      agents.set(id, { config, lecons: await lireTexteSiExiste(f.lecons) });
    }

    if (problemes.length > 0 || !equipe) throw new ErreurChargement(problemes);
    return new Registre(racine, equipe, protocole, classes, agents);
  }

  listerClasses(): Classe[] {
    return [...this.classes.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  }

  classe(id: string): Classe {
    const classe = this.classes.get(id);
    if (!classe) throw new ErreurMetier("classe_inconnue", `Classe inconnue : ${id}.`, 404);
    return classe;
  }

  aClasse(id: string): boolean {
    return this.classes.has(id);
  }

  aAgent(id: string): boolean {
    return this.agents.has(id);
  }

  configAgent(id: string): ConfigAgent {
    const agent = this.agents.get(id);
    if (!agent) throw new ErreurMetier("agent_inconnu", `Agent inconnu : ${id}.`, 404);
    return agent.config;
  }

  agent(id: string): AgentResolu {
    const agent = this.agents.get(id);
    if (!agent) throw new ErreurMetier("agent_inconnu", `Agent inconnu : ${id}.`, 404);
    return resoudreAgent(agent.config, this.classe(agent.config.classe), this.equipe, agent.lecons);
  }

  listerAgents(): AgentResolu[] {
    return [...this.agents.keys()]
      .map((id) => this.agent(id))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  }

  agentsDeClasse(classe: string): string[] {
    return [...this.agents.values()]
      .filter((a) => a.config.classe === classe)
      .map((a) => a.config.id);
  }
}
