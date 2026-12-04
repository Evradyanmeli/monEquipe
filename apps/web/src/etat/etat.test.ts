import type { AgentResolu, Evenement, MessageChat, Projet } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import { decrireEvenement } from "./journal";
import {
  agentOccupe,
  appliquerEvenement,
  choisirProjetActif,
  ETAT_INITIAL,
  type EtatApp,
  JOURNAL_MAX,
  Magasin,
} from "./magasin";
import { ecrireAdresse, lireAdresse, type Vue } from "./navigation";

let n = 0;
const evt = (donnees: object) =>
  ({ id: `e${++n}`, ts: "2026-12-04T09:15:00.000Z", ...donnees }) as Evenement;

const projet = (id: string, nom = id): Projet => ({
  id,
  nom,
  chemin: `/projets/${id}`,
  etat: "actif",
  creeLe: "",
  agents: [],
  estDepotGit: true,
});

const message = (role: MessageChat["role"], texte: string, extra = {}): MessageChat => ({
  id: "m",
  ts: "",
  agent: "analyste",
  role,
  texte,
  ...extra,
});

describe("navigation par l'adresse", () => {
  it.each<[Vue, string]>([
    [{ type: "accueil" }, "#/"],
    [{ type: "chat", agent: "designer-lea" }, "#/chat/designer-lea"],
    [{ type: "fichier", chemin: "src/mon fichier.ts" }, "#/fichier/src/mon%20fichier.ts"],
    [{ type: "fournisseurs" }, "#/fournisseurs"],
    [{ type: "equipe" }, "#/equipe"],
    [{ type: "agent", agent: "ines" }, "#/agent/ines"],
    [{ type: "classe", classe: "testeur-qa" }, "#/classe/testeur-qa"],
  ])("%o ⇄ %s", (vue, adresse) => {
    expect(ecrireAdresse(vue)).toBe(adresse);
    expect(lireAdresse(adresse)).toEqual(vue);
  });

  it("revient à l'accueil sur une adresse inconnue ou abîmée", () => {
    for (const a of ["", "#", "#/nimporte", "#/chat/", "#/fichier/%E0%A4%A"]) {
      expect(lireAdresse(a)).toEqual({ type: "accueil" });
    }
  });
});

describe("projet actif", () => {
  it("garde le choix s'il existe encore, sinon prend le premier", () => {
    const projets = [projet("a"), projet("b")];
    expect(choisirProjetActif(projets, "b")).toBe("b");
    expect(choisirProjetActif(projets, "disparu")).toBe("a");
    expect(choisirProjetActif([], "a")).toBeNull();
  });
});

describe("appliquerEvenement", () => {
  const avecProjets: EtatApp = {
    ...ETAT_INITIAL,
    projets: [projet("a", "Boutique")],
    projetActif: "a",
  };

  it("tient la liste des projets à jour sans rechargement", () => {
    const ajout = appliquerEvenement(
      avecProjets,
      evt({ type: "projet.ajoute", projet: projet("b", "Blog") }),
    );
    expect(ajout.etat.projets?.map((p) => p.id)).toEqual(["a", "b"]);
    expect(ajout.recharger).toEqual([]);
    expect(ajout.etat.journal.at(-1)?.texte).toBe("Projet ajouté : Blog");

    const modif = appliquerEvenement(
      ajout.etat,
      evt({ type: "projet.modifie", projet: projet("b", "Blog 2") }),
    );
    expect(modif.etat.projets?.map((p) => p.nom)).toEqual(["Boutique", "Blog 2"]);

    // Retirer le projet actif : le suivant devient actif.
    const retrait = appliquerEvenement(modif.etat, evt({ type: "projet.retire", projetId: "a" }));
    expect(retrait.etat.projets?.map((p) => p.id)).toEqual(["b"]);
    expect(retrait.etat.projetActif).toBe("b");
  });

  it("demande de recharger l'équipe et les agents quand l'équipe change", () => {
    const r = appliquerEvenement(
      ETAT_INITIAL,
      evt({ type: "equipe.modifiee", cible: "agent", cibleId: "ines" }),
    );
    expect(r.recharger).toEqual(["equipe", "agents", "classes"]);
    expect(r.etat.journal.at(-1)?.texte).toBe("Agent ines modifié");
    const cree = appliquerEvenement(
      ETAT_INITIAL,
      evt({
        type: "equipe.modifiee",
        cible: "agent",
        cibleId: "ines",
        nom: "Inès",
        creation: true,
      }),
    );
    expect(cree.etat.journal.at(-1)?.texte).toBe("Agent Inès créé");
    const classe = appliquerEvenement(
      ETAT_INITIAL,
      evt({ type: "equipe.modifiee", cible: "classe", cibleId: "qa", nom: "QA", existe: false }),
    );
    expect(classe.etat.journal.at(-1)?.texte).toBe("Classe QA supprimée");
  });

  it("suit les agents en train de répondre", () => {
    const envoye = appliquerEvenement(
      ETAT_INITIAL,
      evt({
        type: "chat.message",
        projetId: "a",
        agent: "analyste",
        message: message("utilisateur", "Bonjour"),
      }),
    ).etat;
    expect(agentOccupe(envoye.reponsesEnCours, "analyste")).toBe(true);
    expect(agentOccupe(envoye.reponsesEnCours, "master")).toBe(false);

    const repondu = appliquerEvenement(
      envoye,
      evt({
        type: "chat.message",
        projetId: "a",
        agent: "analyste",
        message: message("agent", "Salut"),
      }),
    ).etat;
    expect(repondu.reponsesEnCours).toEqual([]);
  });

  it("n'encombre pas le journal avec l'activité en direct, et le borne", () => {
    const direct = appliquerEvenement(
      ETAT_INITIAL,
      evt({
        type: "chat.direct",
        projetId: "a",
        agent: "analyste",
        evenement: { type: "fin", session: "s" },
      }),
    );
    expect(direct.etat.journal).toEqual([]);

    let etat = ETAT_INITIAL;
    for (let i = 0; i < JOURNAL_MAX + 20; i++) {
      etat = appliquerEvenement(etat, evt({ type: "projet.retire", projetId: "x" })).etat;
    }
    expect(etat.journal).toHaveLength(JOURNAL_MAX);
  });
});

describe("decrireEvenement", () => {
  const nom = (id: string) => ({ analyste: "Inès" })[id] ?? id;

  it("décrit les messages de chat, avec le nom de l'agent et un extrait", () => {
    const long = "mot ".repeat(50);
    expect(
      decrireEvenement(
        evt({
          type: "chat.message",
          projetId: "a",
          agent: "analyste",
          message: message("utilisateur", long),
        }),
        nom,
      )?.texte,
    ).toMatch(/^Moi → Inès : mot mot .*…$/);
    expect(
      decrireEvenement(
        evt({
          type: "chat.message",
          projetId: "a",
          agent: "analyste",
          message: message("agent", "", { erreur: "model not supported" }),
        }),
        nom,
      ),
    ).toMatchObject({ texte: "Inès : model not supported", alerte: true });
  });

  it("retire le Markdown des extraits", () => {
    expect(
      decrireEvenement(
        evt({
          type: "chat.message",
          projetId: "a",
          agent: "analyste",
          message: message("agent", "# Titre\n\nUn **mot** et du `code`"),
        }),
        nom,
      )?.texte,
    ).toBe("Inès → moi : Titre Un mot et du code");
  });

  it("décrit les fournisseurs et les gammes", () => {
    expect(
      decrireEvenement(
        evt({
          type: "fournisseur.modifie",
          fournisseur: {
            id: "groq",
            nom: "Groq",
            connecte: true,
            variablesEnv: [],
            accepteCle: true,
            modeles: 3,
          },
        }),
      )?.texte,
    ).toBe("Groq connecté");
    expect(decrireEvenement(evt({ type: "equipe.modifiee", cible: "gammes" }))?.texte).toBe(
      "Gammes de modèles modifiées",
    );
  });
});

describe("Magasin", () => {
  it("prévient les abonnés seulement quand l'état change", () => {
    const m = new Magasin();
    let appels = 0;
    const desabonner = m.abonner(() => appels++);
    m.modifier({ connexion: "connecte" });
    m.modifier((e) => e); // rien ne change
    expect(appels).toBe(1);
    m.alerter("erreur", "Oups", 0);
    expect(m.etat.alertes).toMatchObject([{ niveau: "erreur", texte: "Oups" }]);
    m.fermerAlerte(m.etat.alertes[0]?.id ?? 0);
    expect(m.etat.alertes).toEqual([]);
    desabonner();
    m.modifier({ connexion: "reconnexion" });
    expect(appels).toBe(3);
  });

  it("nomme un agent ou une classe", async () => {
    const { nommer } = await import("./magasin");
    const agent = {
      id: "ines",
      nom: "Inès",
      classe: { id: "analyste", nom: "Analyste" },
    } as AgentResolu;
    const etat = { ...ETAT_INITIAL, agents: [agent] };
    expect(nommer(etat, "ines")).toBe("Inès");
    expect(nommer(etat, "analyste")).toBe("Analyste");
    expect(nommer(etat, "inconnu")).toBe("inconnu");
  });
});
