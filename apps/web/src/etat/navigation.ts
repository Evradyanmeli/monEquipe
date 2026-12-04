/**
 * Vue affichée au centre, reflétée dans l'adresse (`#/chat/analyste`) : recharger la page
 * ou revenir en arrière garde la vue.
 */
export type Vue =
  | { type: "accueil" }
  | { type: "chat"; agent: string }
  | { type: "fichier"; chemin: string }
  | { type: "equipe" }
  /** Paramètres d'un agent, d'une classe. */
  | { type: "agent"; agent: string }
  | { type: "classe"; classe: string }
  | { type: "fournisseurs" };

export const ACCUEIL: Vue = { type: "accueil" };

export function lireAdresse(hash: string): Vue {
  const [type, ...reste] = hash.replace(/^#\/?/, "").split("/");
  let valeur: string;
  try {
    valeur = reste.map(decodeURIComponent).join("/");
  } catch {
    return ACCUEIL;
  }
  switch (type) {
    case "chat":
      return valeur ? { type: "chat", agent: valeur } : ACCUEIL;
    case "fichier":
      return valeur ? { type: "fichier", chemin: valeur } : ACCUEIL;
    case "equipe":
      return { type: "equipe" };
    case "agent":
      return valeur ? { type: "agent", agent: valeur } : ACCUEIL;
    case "classe":
      return valeur ? { type: "classe", classe: valeur } : ACCUEIL;
    case "fournisseurs":
      return { type: "fournisseurs" };
    default:
      return ACCUEIL;
  }
}

export function ecrireAdresse(vue: Vue): string {
  switch (vue.type) {
    case "accueil":
      return "#/";
    case "chat":
      return `#/chat/${encodeURIComponent(vue.agent)}`;
    case "agent":
      return `#/agent/${encodeURIComponent(vue.agent)}`;
    case "classe":
      return `#/classe/${encodeURIComponent(vue.classe)}`;
    case "fichier":
      return `#/fichier/${vue.chemin.split("/").map(encodeURIComponent).join("/")}`;
    default:
      return `#/${vue.type}`;
  }
}

export const memeVue = (a: Vue, b: Vue) => ecrireAdresse(a) === ecrireAdresse(b);
