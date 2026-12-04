/** Branchement du magasin sur React. */
import { useSyncExternalStore } from "react";
import { Connexion, memoriserProjet } from "./connexion";
import { type EtatApp, Magasin } from "./magasin";
import { ecrireAdresse, lireAdresse, memeVue, type Vue } from "./navigation";

export const magasin = new Magasin();
export const connexion = new Connexion(magasin);

/** Lit une partie de l'état ; le composant se met à jour quand elle change. */
export function useEtat<T>(selection: (e: EtatApp) => T): T {
  return useSyncExternalStore(magasin.abonner, () => selection(magasin.etat));
}

/** Change la vue centrale et l'adresse de la page. */
export function naviguer(vue: Vue): void {
  if (memeVue(vue, magasin.etat.vue)) return;
  magasin.modifier({ vue });
  const adresse = ecrireAdresse(vue);
  if (window.location.hash !== adresse) window.location.hash = adresse;
}

export function choisirProjet(id: string): void {
  magasin.modifier({ projetActif: id });
  memoriserProjet(id);
}

/** Suit l'adresse (retour arrière, lien collé, rechargement). */
export function suivreAdresse(): () => void {
  const lire = () => {
    const vue = lireAdresse(window.location.hash);
    if (!memeVue(vue, magasin.etat.vue)) magasin.modifier({ vue });
  };
  lire();
  window.addEventListener("hashchange", lire);
  return () => window.removeEventListener("hashchange", lire);
}
