import type { Evenement, EvenementIA, MessageChat } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import {
  appliquerDirect,
  appliquerEvenementChat,
  depuisHistorique,
  type EtatVueChat,
  REPONSE_VIDE,
  relatifAuProjet,
} from "./chat";

const RACINE = "/projets/boutique";
const base = { session: "s1", messageId: "m1" };

const direct = (evenement: EvenementIA, agent = "analyste", projetId = "boutique") =>
  ({ id: "e", ts: "", type: "chat.direct", projetId, agent, evenement }) as Evenement;
const msg = (message: Partial<MessageChat>, agent = "analyste") =>
  ({
    id: "e",
    ts: "",
    type: "chat.message",
    projetId: "boutique",
    agent,
    message: { id: "m", ts: "", agent, role: "agent", texte: "", ...message },
  }) as Evenement;

describe("réponse en direct", () => {
  it("assemble le texte par partie, dans l'ordre", () => {
    let r = REPONSE_VIDE;
    for (const [partieId, delta] of [
      ["p1", "Je "],
      ["p1", "crée."],
      ["p2", "Fait."],
    ] as const) {
      r = appliquerDirect(r, { type: "texte", ...base, partieId, delta }, RACINE);
    }
    expect(r.parties).toEqual([
      { id: "p1", texte: "Je crée." },
      { id: "p2", texte: "Fait." },
    ]);
  });

  it("suit les outils et les fichiers touchés, relatifs au projet", () => {
    const outil = (etat: "en_cours" | "termine", fichiers?: string[]): EvenementIA => ({
      type: "outil",
      ...base,
      appelId: "a1",
      outil: "apply_patch",
      etat,
      ...(fichiers ? { fichiers, titre: "A index.html" } : {}),
    });
    let r = appliquerDirect(REPONSE_VIDE, outil("en_cours"), RACINE);
    expect(r.outils).toEqual([{ appelId: "a1", outil: "apply_patch", etat: "en_cours" }]);
    r = appliquerDirect(r, outil("termine", [`${RACINE}/index.html`, "/ailleurs/x.txt"]), RACINE);
    expect(r.outils).toEqual([
      { appelId: "a1", outil: "apply_patch", etat: "termine", titre: "A index.html" },
    ]);
    expect(r.fichiers).toEqual(["index.html", "/ailleurs/x.txt"]);
    // Pas de doublon si l'outil est signalé deux fois.
    r = appliquerDirect(r, outil("termine", [`${RACINE}/index.html`]), RACINE);
    expect(r.fichiers).toEqual(["index.html", "/ailleurs/x.txt"]);
  });

  it("affiche un nouvel essai, puis l'efface quand la réponse reprend", () => {
    let r = appliquerDirect(
      REPONSE_VIDE,
      { type: "statut", session: "s1", etat: "reessai", tentative: 2, motif: "quota" },
      RACINE,
    );
    expect(r.reessai).toBe("nouvel essai n° 2 : quota");
    r = appliquerDirect(r, { type: "texte", ...base, partieId: "p", delta: "a" }, RACINE);
    expect(r.reessai).toBeUndefined();
  });

  it("chemins relatifs", () => {
    expect(relatifAuProjet(RACINE, `${RACINE}/src/a.ts`)).toBe("src/a.ts");
    expect(relatifAuProjet(`${RACINE}/`, `${RACINE}/a`)).toBe("a");
    expect(relatifAuProjet(RACINE, "/projets/boutique-2/a")).toBe("/projets/boutique-2/a");
  });
});

describe("chat ouvert", () => {
  const vide: EtatVueChat = depuisHistorique({ agent: "analyste", enCours: false, messages: [] });
  const appliquer = (etat: EtatVueChat, e: Evenement) =>
    appliquerEvenementChat(etat, e, "boutique", "analyste", RACINE);

  it("déroule un échange : mon message, la réponse en direct, puis la réponse complète", () => {
    let etat = appliquer(vide, msg({ id: "u1", role: "utilisateur", texte: "Bonjour" }));
    expect(etat).toMatchObject({ enCours: true, direct: REPONSE_VIDE });
    etat = appliquer(etat, direct({ type: "texte", ...base, partieId: "p", delta: "Salut" }));
    expect(etat.direct?.parties).toEqual([{ id: "p", texte: "Salut" }]);
    etat = appliquer(etat, direct({ type: "fin", session: "s1" }));
    etat = appliquer(etat, msg({ id: "a1", role: "agent", texte: "Salut" }));
    expect(etat).toMatchObject({ enCours: false, direct: null });
    expect(etat.messages.map((m) => m.id)).toEqual(["u1", "a1"]);
  });

  it("ignore les autres chats, et les messages déjà présents", () => {
    expect(appliquer(vide, msg({ id: "x" }, "master"))).toBe(vide);
    expect(
      appliquer(
        vide,
        direct({ type: "texte", ...base, partieId: "p", delta: "a" }, "analyste", "autre"),
      ),
    ).toBe(vide);
    const avec = appliquer(vide, msg({ id: "a1" }));
    expect(appliquer(avec, msg({ id: "a1" })).messages).toHaveLength(1);
  });

  it("reprend une réponse déjà en cours à l'ouverture du chat", () => {
    const ouvert = depuisHistorique({ agent: "analyste", enCours: true, messages: [] });
    expect(ouvert.direct).toEqual(REPONSE_VIDE);
  });
});
