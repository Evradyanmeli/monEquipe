/**
 * Description lisible des événements pour la colonne de droite. En attendant le journal
 * d'équipe (S2-10), elle montre ce que la plateforme fait en direct.
 */
import type { Evenement } from "@monequipe/commun";

export interface LigneJournal {
  id: string;
  ts: string;
  icone: string;
  texte: string;
  /** Mise en évidence (erreur). */
  alerte?: boolean;
}

const extrait = (texte: string, max = 80) => {
  // Sans les marques de Markdown (titres, gras, code) : un extrait se lit d'un coup d'œil.
  const ligne = texte
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return ligne.length <= max ? ligne : `${ligne.slice(0, max - 1)}…`;
};

/** `nom(id)` : nom d'affichage d'un agent ou d'une classe, l'identifiant à défaut. */
export type Nommer = (id: string) => string;

/** `undefined` pour les événements trop fréquents ou sans intérêt dans le journal. */
export function decrireEvenement(e: Evenement, nom: Nommer = (id) => id): LigneJournal | undefined {
  const base = { id: e.id, ts: e.ts };
  switch (e.type) {
    case "projet.ajoute":
      return { ...base, icone: "📁", texte: `Projet ajouté : ${e.projet.nom}` };
    case "projet.modifie":
      return { ...base, icone: "📁", texte: `Projet mis à jour : ${e.projet.nom}` };
    case "projet.retire":
      return { ...base, icone: "📁", texte: "Projet retiré de la liste" };
    case "equipe.modifiee": {
      const cible = e.nom ?? (e.cibleId ? nom(e.cibleId) : "");
      const action = e.existe === false ? "supprimé" : e.creation ? "créé" : "modifié";
      switch (e.cible) {
        case "depot":
          return { ...base, icone: "👥", texte: "Dépôt d'équipe chargé" };
        case "gammes":
          return { ...base, icone: "🎚️", texte: "Gammes de modèles modifiées" };
        case "classe":
          return {
            ...base,
            icone: "🧩",
            texte: `Classe ${cible} ${action}e`,
          };
        case "agent":
          return {
            ...base,
            icone: "🧑‍💻",
            texte: `Agent ${cible} ${action}`,
          };
      }
      return undefined;
    }
    case "fournisseur.modifie":
      return {
        ...base,
        icone: "🔌",
        texte: `${e.fournisseur.nom} ${e.fournisseur.connecte ? "connecté" : "déconnecté"}`,
      };
    case "chat.message": {
      const m = e.message;
      if (m.role === "utilisateur") {
        return { ...base, icone: "💬", texte: `Moi → ${nom(e.agent)} : ${extrait(m.texte)}` };
      }
      if (m.erreur) {
        return {
          ...base,
          icone: "⚠️",
          texte: `${nom(e.agent)} : ${extrait(m.erreur)}`,
          alerte: true,
        };
      }
      const suffixe = m.interrompu ? " (interrompu)" : "";
      return {
        ...base,
        icone: "💬",
        texte: `${nom(e.agent)} → moi : ${extrait(m.texte || "(sans texte)")}${suffixe}`,
      };
    }
    case "chat.direct":
      return undefined; // trop fréquent : affiché dans la vue chat
  }
}
