/** Modèles d'un fournisseur, chargés une fois par visite (ils changent rarement). */
import type { ModeleIA } from "@monequipe/commun";
import { api } from "../api/client";

const cache = new Map<string, Promise<ModeleIA[]>>();

export function chargerModeles(fournisseur: string): Promise<ModeleIA[]> {
  let modeles = cache.get(fournisseur);
  if (!modeles) {
    modeles = api<ModeleIA[]>(`/api/fournisseurs/${encodeURIComponent(fournisseur)}/modeles`);
    cache.set(fournisseur, modeles);
    // Un échec n'est pas mémorisé : on réessaiera.
    modeles.catch(() => cache.delete(fournisseur));
  }
  return modeles;
}

/** Sépare `fournisseur/modèle` (le modèle peut lui-même contenir des `/`). */
export function separerModele(valeur: string): { fournisseur: string; modele: string } | null {
  const i = valeur.indexOf("/");
  if (i <= 0 || i === valeur.length - 1) return null;
  return { fournisseur: valeur.slice(0, i), modele: valeur.slice(i + 1) };
}
