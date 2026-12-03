/**
 * Traduction du catalogue de fournisseurs d'opencode (S1-09, conception §12.2).
 *
 * opencode connaît tout le catalogue models.dev (plus de 300 fournisseurs et près de
 * 10 000 modèles, 8 Mo de JSON). On n'en garde que ce qui sert à une équipe :
 * les modèles qui savent appeler des outils et produire du texte.
 */
import type { ModeConnexion, ModeleIA, ResumeFournisseur } from "@monequipe/commun";
import type { Model, Provider, ProviderAuthMethod } from "@opencode-ai/sdk/v2";

export interface CatalogueOpencode {
  all: Provider[];
  connected: string[];
}

/** Méthodes de connexion par fournisseur (`provider.auth`). Absent = clé d'API acceptée. */
export type MethodesConnexion = Record<string, ProviderAuthMethod[]>;

/** Un agent a besoin d'outils, et lit et écrit du texte. */
export const estUtilisableParAgent = (m: Model) =>
  m.capabilities.toolcall && m.capabilities.input.text && m.capabilities.output.text;

const STATUTS: Record<Model["status"], ModeleIA["statut"]> = {
  alpha: "alpha",
  beta: "beta",
  deprecated: "deprecie",
  active: "actif",
};

/** Constaté sur opencode 1.19.6 : une clé enregistrée par `auth.set` donne `custom`. */
const CONNEXIONS: Record<Provider["source"], ModeConnexion> = {
  api: "cle",
  custom: "cle",
  env: "environnement",
  config: "configuration",
};

export function traduireModele(m: Model): ModeleIA {
  return {
    id: m.id,
    fournisseur: m.providerID,
    nom: m.name,
    ...(m.family ? { famille: m.family } : {}),
    raisonnement: m.capabilities.reasoning,
    images: m.capabilities.input.image,
    temperature: m.capabilities.temperature,
    prix: {
      entree: m.cost.input,
      sortie: m.cost.output,
      cacheLu: m.cost.cache.read,
      cacheEcrit: m.cost.cache.write,
    },
    contexte: m.limit.context,
    sortieMax: m.limit.output,
    statut: STATUTS[m.status] ?? "actif",
    sortiLe: m.release_date,
  };
}

export function accepteCle(id: string, methodes: MethodesConnexion): boolean {
  const liste = methodes[id];
  return !liste || liste.some((m) => m.type === "api");
}

export function resumerFournisseur(
  p: Provider,
  catalogue: CatalogueOpencode,
  methodes: MethodesConnexion,
): ResumeFournisseur {
  const connecte = catalogue.connected.includes(p.id);
  return {
    id: p.id,
    nom: p.name,
    connecte,
    ...(connecte ? { connexion: CONNEXIONS[p.source] ?? "configuration" } : {}),
    variablesEnv: p.env,
    accepteCle: accepteCle(p.id, methodes),
    modeles: Object.values(p.models).filter(estUtilisableParAgent).length,
  };
}

/** Fournisseurs ayant au moins un modèle utilisable : connectés d'abord, puis par nom. */
export function resumerCatalogue(
  catalogue: CatalogueOpencode,
  methodes: MethodesConnexion,
): ResumeFournisseur[] {
  return catalogue.all
    .map((p) => resumerFournisseur(p, catalogue, methodes))
    .filter((f) => f.modeles > 0)
    .sort(
      (a, b) =>
        Number(b.connecte) - Number(a.connecte) ||
        a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }),
    );
}

/** Modèles utilisables d'un fournisseur : les actifs d'abord, puis les plus récents. */
export function modelesFournisseur(p: Provider): ModeleIA[] {
  const rang = (m: ModeleIA) => (m.statut === "deprecie" ? 1 : 0);
  return Object.values(p.models)
    .filter(estUtilisableParAgent)
    .map(traduireModele)
    .sort((a, b) => rang(a) - rang(b) || b.sortiLe.localeCompare(a.sortiLe));
}
