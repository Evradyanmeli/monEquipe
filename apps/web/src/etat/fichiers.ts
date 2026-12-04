/** Fichiers d'un projet : adresses, coloration du code (chargée à la demande). */

/** Adresse brute d'un fichier (images, pages HTML), servie dans un bac à sable. */
export function urlBrut(projetId: string, chemin: string): string {
  return `/api/projets/${encodeURIComponent(projetId)}/brut/${chemin.split("/").map(encodeURIComponent).join("/")}`;
}

/** Dossier d'un chemin relatif (`""` pour la racine). */
export function dossierDe(chemin: string): string {
  const i = chemin.lastIndexOf("/");
  return i < 0 ? "" : chemin.slice(0, i);
}

/** Dossiers à ouvrir pour montrer un fichier : `a/b/c.ts` → `["a", "a/b"]`. */
export function ancetres(chemin: string): string[] {
  const parties = chemin.split("/").slice(0, -1);
  return parties.map((_, i) => parties.slice(0, i + 1).join("/"));
}

/** Nos noms de langage (serveur) → langages de highlight.js. */
const LANGAGES: Record<string, string> = {
  tsx: "typescript",
  jsx: "javascript",
  html: "xml",
  vue: "xml",
  svelte: "xml",
  shell: "bash",
  toml: "ini",
  csv: "plaintext",
  texte: "plaintext",
};

/** Au-delà, pas de coloration : le navigateur resterait figé. */
export const COLORATION_MAX = 300_000;

let hljs: Promise<typeof import("highlight.js").default> | undefined;

/** HTML coloré (échappé par highlight.js) ; `null` si le langage est inconnu ou le texte trop long. */
export async function colorer(code: string, langage?: string): Promise<string | null> {
  if (!langage || code.length > COLORATION_MAX) return null;
  hljs ??= import("highlight.js/lib/common").then((m) => m.default);
  const h = await hljs;
  const nom = LANGAGES[langage] ?? langage;
  if (nom === "plaintext" || !h.getLanguage(nom)) return null;
  return h.highlight(code, { language: nom, ignoreIllegals: true }).value;
}
