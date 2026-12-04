/**
 * Thème clair / sombre. « Système » suit le réglage du système d'exploitation.
 * Le choix est propre à ce navigateur.
 */
import { useEffect, useState } from "react";

export type PreferenceTheme = "systeme" | "clair" | "sombre";

const CLE = "monequipe.theme";
export const PREFERENCES: PreferenceTheme[] = ["systeme", "clair", "sombre"];

export function lirePreference(): PreferenceTheme {
  try {
    const valeur = localStorage.getItem(CLE);
    return PREFERENCES.includes(valeur as PreferenceTheme)
      ? (valeur as PreferenceTheme)
      : "systeme";
  } catch {
    return "systeme";
  }
}

/** Applique le thème sur `<html data-theme>` (absent : celui du système). */
export function appliquerTheme(preference: PreferenceTheme): void {
  const racine = document.documentElement;
  if (preference === "systeme") delete racine.dataset.theme;
  else racine.dataset.theme = preference === "clair" ? "light" : "dark";
}

export function useTheme(): [PreferenceTheme, (p: PreferenceTheme) => void] {
  const [preference, setPreference] = useState(lirePreference);
  useEffect(() => {
    appliquerTheme(preference);
    try {
      localStorage.setItem(CLE, preference);
    } catch {
      // stockage indisponible : le choix vaut pour cette visite
    }
  }, [preference]);
  return [preference, setPreference];
}
