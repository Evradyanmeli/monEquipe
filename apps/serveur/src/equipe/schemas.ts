/** Validation des fichiers du dépôt d'expérience (conception §3.1, §4). */
import { GAMMES, type Gamme, OUTILS, type Outil } from "@monequipe/commun";
import { z } from "zod";

export const ID_VALIDE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const schemaId = z
  .string()
  .regex(ID_VALIDE, "identifiant attendu en minuscules, chiffres et tirets (ex. dev-front-2)");

/** Modèle précis : « fournisseur/modèle ». */
export const schemaModelePrecis = z.custom<`${string}/${string}`>(
  (v) => typeof v === "string" && /^[^/\s]+\/\S+$/.test(v),
  "modèle attendu sous la forme fournisseur/modèle",
);

/** Une gamme, ou « fournisseur/modèle ». */
export const schemaChoixModele = z.union([
  z.enum(GAMMES as [Gamme, ...Gamme[]]),
  schemaModelePrecis,
]);

const schemaOutil = z.enum(OUTILS as [Outil, ...Outil[]]);
const schemaDecision = z.enum(["autoriser", "demander", "refuser"]);

const schemaPermissions = z.object({ hors_projet: schemaDecision });
const schemaLimites = z.object({
  etapes_max_par_tache: z.number().int().positive(),
  ajustements_max: z.number().int().nonnegative(),
  budget_tokens_par_tache: z.number().int().positive(),
});

export const schemaConfigClasse = z.object({
  id: schemaId,
  nom: z.string().min(1),
  phase: z.enum([
    "pilotage",
    "cadrage",
    "conception",
    "realisation",
    "qualite",
    "securite",
    "livraison",
    "exploitation",
    "documentation",
  ]),
  description: z.string(),
  modele: schemaChoixModele,
  temperature: z.number().min(0).max(2),
  outils: z.array(schemaOutil),
  ecriture_limitee_a: z.array(z.string().min(1)).optional(),
  permissions: schemaPermissions,
  limites: schemaLimites,
  livrables_types: z.array(z.string()),
  couleur: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export const schemaSurcharges = z.object({
  modele: schemaChoixModele.optional(),
  temperature: z.number().min(0).max(2).optional(),
  outils: z.array(schemaOutil).optional(),
  permissions: schemaPermissions.partial().optional(),
  limites: schemaLimites.partial().optional(),
});

export const schemaConfigAgent = z.object({
  id: schemaId,
  nom: z.string().min(1),
  classe: schemaId,
  specialisation: z.string().optional(),
  surcharges: schemaSurcharges.optional(),
  actif: z.boolean(),
});

export const schemaConfigEquipe = z.object({
  version: z.literal(1),
  gammes: z.object({
    puissant: schemaModelePrecis.nullable(),
    moyen: schemaModelePrecis.nullable(),
    leger: schemaModelePrecis.nullable(),
  }),
  commandes_a_confirmer: z.array(z.string()),
});
