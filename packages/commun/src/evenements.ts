/**
 * Événements diffusés en temps réel à l'interface (flux SSE `/api/evenements`).
 * La liste s'enrichit au fil des étapes ; chaque événement a un `type` unique.
 */
import type { ResumeFournisseur } from "./ia";
import type { Projet } from "./projets";

interface Base<T extends string> {
  id: string;
  ts: string;
  type: T;
}

export type Evenement =
  | (Base<"projet.ajoute"> & { projet: Projet })
  | (Base<"projet.retire"> & { projetId: string })
  | (Base<"projet.modifie"> & { projet: Projet })
  | (Base<"equipe.modifiee"> & {
      cible: "depot" | "gammes" | "classe" | "agent";
      /** Identifiant de la classe ou de l'agent concerné. */
      cibleId?: string;
      /** `false` si l'élément a été supprimé. */
      existe?: boolean;
    })
  | (Base<"fournisseur.modifie"> & { fournisseur: ResumeFournisseur });

export type TypeEvenement = Evenement["type"];

/** Données d'un événement avant que le bus ne lui attribue `id` et `ts`. */
export type DonneesEvenement = Evenement extends infer E
  ? E extends Evenement
    ? Omit<E, "id" | "ts">
    : never
  : never;

/** Nom de l'événement SSE envoyé au navigateur. */
export const NOM_EVENEMENT_SSE = "evenement";
