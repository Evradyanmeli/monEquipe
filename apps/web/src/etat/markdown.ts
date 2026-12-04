/**
 * Markdown → HTML nettoyé. Le texte vient d'un modèle ou d'un fichier du projet : il peut
 * contenir du HTML actif (volontairement ou non), d'où le passage obligatoire par DOMPurify.
 */
import DOMPurify from "dompurify";
import { Marked } from "marked";

const marked = new Marked({ gfm: true, breaks: true, async: false });

/** Base des liens et images relatifs pendant le nettoyage en cours (les crochets sont globaux). */
let baseImages: string | null = null;

const estRelatif = (src: string) => !/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(src);

/** Chemin relatif résolu depuis le dossier du fichier (ancre et paramètres conservés). */
const resoudre = (relatif: string, base: string) => {
  const url = new URL(relatif, new URL(base, window.location.origin));
  return url.pathname + url.search + url.hash;
};

let crochetsInstalles = false;
function installerCrochets() {
  if (crochetsInstalles) return;
  crochetsInstalles = true;
  DOMPurify.addHook("afterSanitizeAttributes", (noeud) => {
    const href = noeud.tagName === "A" ? noeud.getAttribute("href") : null;
    if (href) {
      // Lien relatif d'un fichier du projet : vers ce fichier, servi par l'explorateur.
      if (baseImages !== null && estRelatif(href))
        noeud.setAttribute("href", resoudre(href, baseImages));
      // Les liens s'ouvrent dans un nouvel onglet, sans accès à la page d'origine.
      noeud.setAttribute("target", "_blank");
      noeud.setAttribute("rel", "noopener noreferrer");
    }
    // Image relative d'un fichier du projet : servie par l'explorateur.
    const src = noeud.tagName === "IMG" ? noeud.getAttribute("src") : null;
    if (src && baseImages !== null && estRelatif(src))
      noeud.setAttribute("src", resoudre(src, baseImages));
  });
}

/**
 * @param options.baseImages adresse du dossier du fichier (finie par `/`), pour résoudre
 *   ses liens et images relatifs ; absente pour les messages des agents.
 */
export function markdownEnHtml(texte: string, options: { baseImages?: string } = {}): string {
  installerCrochets();
  const html = marked.parse(texte) as string;
  baseImages = options.baseImages ?? null;
  try {
    return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
  } finally {
    baseImages = null;
  }
}
