import { randomUUID } from "node:crypto";
import type { DonneesEvenement, Evenement } from "@monequipe/commun";

export type Abonne = (evenement: Evenement) => void;

/**
 * Bus d'événements interne : les modules y publient, le flux SSE (et plus tard le journal
 * d'équipe) s'y abonne. Synchrone et en mémoire.
 */
export class BusEvenements {
  private readonly abonnes = new Set<Abonne>();

  /** Publie un événement ; le bus lui attribue un identifiant et un horodatage. */
  emettre(donnees: DonneesEvenement): Evenement {
    const evenement = { ...donnees, id: randomUUID(), ts: new Date().toISOString() } as Evenement;
    for (const abonne of this.abonnes) {
      try {
        abonne(evenement);
      } catch (e) {
        // Un abonné défaillant ne doit pas empêcher les autres de recevoir l'événement.
        console.error("Abonné au bus en erreur :", e);
      }
    }
    return evenement;
  }

  /** S'abonne ; renvoie la fonction de désabonnement. */
  abonner(abonne: Abonne): () => void {
    this.abonnes.add(abonne);
    return () => this.abonnes.delete(abonne);
  }

  get nombreAbonnes(): number {
    return this.abonnes.size;
  }
}
