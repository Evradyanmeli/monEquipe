/** Mise en forme des nombres pour l'affichage (en français). */
import type { ConsommationTokens, ModeleIA } from "@monequipe/commun";

const fr = (n: number, decimales = 1) =>
  n.toLocaleString("fr-FR", { maximumFractionDigits: decimales });

/** 950 → « 950 », 3 140 → « 3,1k », 1 200 000 → « 1,2M ». */
export function formaterNombre(n: number): string {
  if (n < 1000) return fr(n, 0);
  if (n < 1_000_000) return `${fr(n / 1000, n < 10_000 ? 1 : 0)}k`;
  return `${fr(n / 1_000_000)}M`;
}

/** Coût en dollars, lisible même quand il est minuscule. */
export function formaterCout(dollars: number): string {
  if (dollars === 0) return "0 $";
  if (dollars < 0.01) return `${fr(dollars, 4)} $`;
  return `${fr(dollars, 2)} $`;
}

export function formaterDuree(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  return `${min} min ${String(s % 60).padStart(2, "0")}`;
}

/** Prix d'un modèle par million de tokens : « 3 $ / 15 $ » ou « gratuit ». */
export function formaterPrix(m: ModeleIA): string {
  if (m.prix.entree === 0 && m.prix.sortie === 0) return "gratuit";
  return `${fr(m.prix.entree, 2)} $ / ${fr(m.prix.sortie, 2)} $`;
}

/** Une ligne pour une liste de modèles. */
export function libelleModele(m: ModeleIA): string {
  const capacites = [m.raisonnement ? "raisonne" : null, m.images ? "images" : null]
    .filter(Boolean)
    .join(", ");
  const statut =
    m.statut === "actif" ? "" : ` · ${m.statut === "deprecie" ? "déprécié" : m.statut}`;
  return `${m.nom} · ${formaterPrix(m)} · ${formaterNombre(m.contexte)}${capacites ? ` · ${capacites}` : ""}${statut}`;
}

/** Résumé de consommation d'une réponse : « 3,1k tokens (2,4k en cache) ». */
export function formaterTokens(t: ConsommationTokens): string {
  const total = t.entree + t.sortie + t.raisonnement + t.cacheLu + t.cacheEcrit;
  const cache = t.cacheLu > 0 ? ` (${formaterNombre(t.cacheLu)} en cache)` : "";
  return `${formaterNombre(total)} tokens${cache}`;
}
