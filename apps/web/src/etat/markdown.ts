/**
 * Markdown → HTML nettoyé. Le texte vient d'un modèle : il peut contenir du HTML actif
 * (volontairement ou non), d'où le passage obligatoire par DOMPurify.
 */
import DOMPurify from "dompurify";
import { Marked } from "marked";

const marked = new Marked({ gfm: true, breaks: true, async: false });

let lienConfigure = false;
function configurerLiens() {
  if (lienConfigure) return;
  lienConfigure = true;
  // Les liens s'ouvrent dans un nouvel onglet, sans accès à la page d'origine.
  DOMPurify.addHook("afterSanitizeAttributes", (noeud) => {
    if (noeud.tagName === "A" && noeud.getAttribute("href")) {
      noeud.setAttribute("target", "_blank");
      noeud.setAttribute("rel", "noopener noreferrer");
    }
  });
}

export function markdownEnHtml(texte: string): string {
  configurerLiens();
  const html = marked.parse(texte) as string;
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}
