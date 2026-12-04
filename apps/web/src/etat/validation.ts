/** Vérifications faites dans l'interface avant d'appeler l'API (messages immédiats). */

/** Mêmes règles que le serveur (`validerNomProjet`) : un nom de dossier valable partout. */
export function problemeNom(nom: string): string | null {
  const n = nom.trim();
  if (!n) return null;
  if (n.length > 100) return "Le nom dépasse 100 caractères.";
  if (/[/\\:*?"<>|\0]/.test(n)) return 'Caractères interdits : / \\ : * ? " < > |';
  if (n === "." || n === "..") return "Nom réservé.";
  return null;
}
