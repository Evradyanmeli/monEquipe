/**
 * Lien avec l'orchestrateur : chargement des données, flux d'événements en direct,
 * et suivi de l'état de l'outil d'IA.
 */
import {
  type AgentResolu,
  type Classe,
  type EtatEquipe,
  type EtatSante,
  type Evenement,
  NOM_EVENEMENT_SSE,
  type Projet,
  type ResumeFournisseur,
} from "@monequipe/commun";
import { api, ErreurClient } from "../api/client";
import { appliquerEvenement, choisirProjetActif, type Donnee, type Magasin } from "./magasin";

const CLE_PROJET_ACTIF = "monequipe.projetActif";

/** Préférence propre à ce navigateur : on s'en passe si le stockage est indisponible. */
export function lireProjetMemorise(): string | null {
  try {
    return localStorage.getItem(CLE_PROJET_ACTIF);
  } catch {
    return null;
  }
}

export function memoriserProjet(id: string | null): void {
  try {
    if (id) localStorage.setItem(CLE_PROJET_ACTIF, id);
    else localStorage.removeItem(CLE_PROJET_ACTIF);
  } catch {
    // stockage indisponible : la préférence ne sera pas retenue
  }
}

export class Connexion {
  private source?: EventSource;
  private minuteurSante?: ReturnType<typeof setTimeout>;
  private dejaConnecte = false;
  private readonly ecouteurs = new Set<(e: Evenement) => void>();

  constructor(private readonly magasin: Magasin) {}

  demarrer(): () => void {
    void this.chargerTout();
    this.ouvrirFlux();
    this.suivreSante();
    return () => {
      this.source?.close();
      clearTimeout(this.minuteurSante);
    };
  }

  /** Reçoit chaque événement du serveur (après sa prise en compte par le magasin). */
  ecouter(ecouteur: (e: Evenement) => void): () => void {
    this.ecouteurs.add(ecouteur);
    return () => this.ecouteurs.delete(ecouteur);
  }

  async chargerTout(): Promise<void> {
    await Promise.all([this.charger("sante"), this.charger("projets"), this.charger("equipe")]);
    await Promise.all([this.charger("agents"), this.charger("classes")]);
    if (this.magasin.etat.fournisseurs) await this.charger("fournisseurs");
  }

  async charger(donnee: Donnee): Promise<void> {
    try {
      switch (donnee) {
        case "sante":
          this.magasin.modifier({ sante: await api<EtatSante>("/api/sante") });
          break;
        case "projets": {
          const projets = await api<Projet[]>("/api/projets");
          this.magasin.modifier((e) => ({
            ...e,
            projets,
            projetActif: choisirProjetActif(projets, e.projetActif ?? lireProjetMemorise()),
          }));
          break;
        }
        case "equipe":
          this.magasin.modifier({ equipe: await api<EtatEquipe>("/api/equipe") });
          break;
        case "agents": {
          // Sans équipe configurée, il n'y a pas d'agents (l'API répond 409).
          const agents = this.magasin.etat.equipe?.configuree
            ? await api<AgentResolu[]>("/api/agents")
            : [];
          this.magasin.modifier({ agents });
          break;
        }
        case "classes": {
          const classes = this.magasin.etat.equipe?.configuree
            ? await api<Classe[]>("/api/classes")
            : [];
          this.magasin.modifier({ classes });
          break;
        }
        case "fournisseurs":
          this.magasin.modifier({
            fournisseurs: await api<ResumeFournisseur[]>("/api/fournisseurs"),
            erreurFournisseurs: null,
          });
          break;
      }
    } catch (e) {
      if (donnee === "fournisseurs") {
        // Fréquent (opencode pas encore prêt) : affiché dans la vue, pas en alerte.
        this.magasin.modifier({ erreurFournisseurs: e instanceof Error ? e.message : String(e) });
        return;
      }
      if (donnee === "sante") {
        this.magasin.modifier({ sante: null });
        return; // signalé par la barre d'état
      }
      const message = e instanceof ErreurClient ? e.message : String(e);
      this.magasin.alerter("erreur", `Chargement impossible (${donnee}) : ${message}`);
    }
  }

  private ouvrirFlux(): void {
    const source = new EventSource("/api/evenements");
    this.source = source;
    source.addEventListener("connecte", () => {
      // Après une coupure, des événements ont pu être manqués : on recharge tout.
      if (this.dejaConnecte) void this.chargerTout();
      this.dejaConnecte = true;
      this.magasin.modifier({ connexion: "connecte" });
    });
    source.addEventListener("error", () => {
      // EventSource se reconnecte de lui-même.
      this.magasin.modifier({ connexion: "reconnexion" });
    });
    source.addEventListener(NOM_EVENEMENT_SSE, (m) => {
      let evenement: Evenement;
      try {
        evenement = JSON.parse((m as MessageEvent<string>).data) as Evenement;
      } catch {
        return;
      }
      let aRecharger: Donnee[] = [];
      this.magasin.modifier((e) => {
        const { etat, recharger } = appliquerEvenement(e, evenement);
        aRecharger = recharger;
        return etat;
      });
      void this.rechargerDans(aRecharger);
      for (const ecouteur of this.ecouteurs) {
        try {
          ecouteur(evenement);
        } catch (err) {
          console.error("Écouteur d'événements en erreur :", err);
        }
      }
    });
  }

  private async rechargerDans(donnees: Donnee[]): Promise<void> {
    // L'équipe d'abord : la liste des agents en dépend.
    if (donnees.includes("equipe")) await this.charger("equipe");
    for (const d of donnees) if (d !== "equipe") await this.charger(d);
  }

  /**
   * L'état d'opencode change sans événement (démarrage, redémarrage) : on le relit
   * souvent tant qu'il n'est pas prêt, rarement ensuite.
   */
  private suivreSante(): void {
    const suivant = async () => {
      await this.charger("sante");
      const pret = this.magasin.etat.sante?.ia.etat === "pret";
      this.minuteurSante = setTimeout(suivant, pret ? 30_000 : 3_000);
    };
    this.minuteurSante = setTimeout(suivant, 3_000);
  }
}
