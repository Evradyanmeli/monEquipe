import type { MessageChat } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import { composerReprise, LONGUEUR_MAX_MESSAGE } from "./reprise";

let n = 0;
const moi = (texte: string): MessageChat => ({
  id: `m${++n}`,
  ts: "2026-12-03T10:42:11.000Z",
  agent: "analyste",
  role: "utilisateur",
  texte,
});
const lui = (texte: string, extra: Partial<MessageChat> = {}): MessageChat => ({
  ...moi(texte),
  role: "agent",
  ...extra,
});

describe("composerReprise", () => {
  it("rien à reprendre sans historique", () => {
    expect(composerReprise([])).toBeUndefined();
  });

  it("recopie la conversation, avec les fichiers touchés, interruptions et erreurs", () => {
    const texte = composerReprise([
      moi("Crée index.html"),
      lui("C'est fait.", { fichiers: ["index.html"] }),
      moi("Ajoute un style"),
      lui("J'ai comm", { interrompu: true }),
      moi("Reprends"),
      lui("", { erreur: "model not supported" }),
    ]);
    expect(texte).toContain("# Reprise de notre conversation");
    expect(texte).toContain("**Moi** (2026-12-03 10:42) :\nCrée index.html");
    expect(texte).toContain("**Toi** :\nC'est fait.\n_Fichiers touchés : index.html_");
    expect(texte).toContain("_(réponse interrompue)_");
    expect(texte).toContain("_(pas de réponse : model not supported)_");
    expect(texte).toContain("Fichiers touchés depuis le début de la conversation : index.html.");
    expect(texte?.trimEnd().endsWith("# Mon nouveau message")).toBe(true);
    expect(texte).not.toContain("omis");
  });

  it("garde les échanges les plus récents dans le budget, et compte les omis", () => {
    const historique = Array.from({ length: 40 }, (_, i) =>
      i % 2 === 0
        ? moi(`question ${i} ${"x".repeat(300)}`)
        : lui(`réponse ${i}`, { fichiers: [`f${i}.ts`] }),
    );
    const texte = composerReprise(historique, 2_000) ?? "";
    expect(texte).toContain("réponse 39");
    expect(texte).not.toContain("question 0 ");
    expect(texte).toMatch(/_\(\d+ messages plus anciens omis\.\)_/);
    // Les fichiers de toute la conversation restent listés, même ceux des messages omis.
    expect(texte).toContain("f1.ts");
  });

  it("coupe un message trop long, mais garde toujours le dernier", () => {
    const texte = composerReprise([moi("y".repeat(LONGUEUR_MAX_MESSAGE * 3))], 100) ?? "";
    expect(texte).toContain("… [coupé]");
    expect(texte.length).toBeLessThan(LONGUEUR_MAX_MESSAGE + 1_000);
  });
});
