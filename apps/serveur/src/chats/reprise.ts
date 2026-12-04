/**
 * Reprise d'une conversation dont la session opencode est perdue (S1-14, conception §6.3).
 *
 * Le résumé est construit à partir de notre copie (`chats/<agent>.jsonl`), sans appel
 * au modèle : les échanges les plus récents tels quels, dans une limite de taille,
 * et la liste de tous les fichiers touchés depuis le début.
 */
import type { MessageChat } from "@monequipe/commun";

/** ≈ 4 000 tokens : assez pour le fil récent, sans alourdir chaque message suivant. */
export const BUDGET_REPRISE = 14_000;
/** Un message très long (code collé, longue réponse) est coupé au-delà. */
export const LONGUEUR_MAX_MESSAGE = 2_000;

function couper(texte: string, max: number): string {
  return texte.length <= max ? texte : `${texte.slice(0, max).trimEnd()} … [coupé]`;
}

function ecrire(m: MessageChat): string {
  const date = m.ts.slice(0, 16).replace("T", " ");
  if (m.role === "utilisateur")
    return `**Moi** (${date}) :\n${couper(m.texte, LONGUEUR_MAX_MESSAGE)}`;

  const lignes = [`**Toi** :`];
  if (m.texte) lignes.push(couper(m.texte, LONGUEUR_MAX_MESSAGE));
  if (m.interrompu) lignes.push("_(réponse interrompue)_");
  else if (m.erreur) lignes.push(`_(pas de réponse : ${couper(m.erreur, 200)})_`);
  else if (!m.texte) lignes.push("_(réponse sans texte)_");
  if (m.fichiers?.length) lignes.push(`_Fichiers touchés : ${m.fichiers.join(", ")}_`);
  return lignes.join("\n");
}

/**
 * Texte à placer avant mon nouveau message dans la nouvelle session.
 * `undefined` s'il n'y a rien à reprendre.
 */
export function composerReprise(
  historique: MessageChat[],
  budget = BUDGET_REPRISE,
): string | undefined {
  if (historique.length === 0) return undefined;

  // On remonte depuis la fin tant que le budget le permet.
  const retenus: string[] = [];
  let taille = 0;
  for (let i = historique.length - 1; i >= 0; i--) {
    const bloc = ecrire(historique[i] as MessageChat);
    if (retenus.length > 0 && taille + bloc.length > budget) break;
    retenus.unshift(bloc);
    taille += bloc.length;
  }
  const omis = historique.length - retenus.length;

  const fichiers = [...new Set(historique.flatMap((m) => m.fichiers ?? []))];
  const parties = [
    "# Reprise de notre conversation",
    "Notre session précédente a été perdue (changement de PC ou nettoyage). Voici notre conversation jusqu'ici, recopiée depuis l'historique du projet. Elle fait foi : reprends à partir de là, sans la commenter. Relis les fichiers concernés avant de t'appuyer sur leur contenu, ils ont pu changer.",
  ];
  if (omis > 0)
    parties.push(
      `_(${omis} message${omis > 1 ? "s" : ""} plus ancien${omis > 1 ? "s" : ""} omis.)_`,
    );
  if (fichiers.length > 0) {
    parties.push(`Fichiers touchés depuis le début de la conversation : ${fichiers.join(", ")}.`);
  }
  parties.push(retenus.join("\n\n"));
  parties.push("# Mon nouveau message");
  return parties.join("\n\n");
}
