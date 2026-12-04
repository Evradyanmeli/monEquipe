/**
 * Gestion de l'équipe (S1-05, S1-07) : dépôt d'expérience, classes, agents et gammes.
 * Chaque modification est écrite, validée en rechargeant le registre, puis commitée.
 */
import { rm } from "node:fs/promises";
import type {
  AgentResolu,
  Classe,
  ConfigAgent,
  ConfigClasse,
  ConfigEquipe,
  EtatEquipe,
  Gamme,
  Surcharges,
} from "@monequipe/commun";
import type { ConfigLocale } from "../config/configLocale";
import { ErreurMetier } from "../erreurs";
import type { BusEvenements } from "../evenements/bus";
import { cheminAbsolu, ecrireAtomique, ecrireJson } from "../fs/fichiers";
import { type Commit, commiterTout, historique } from "../git/git";
import { cheminParDefautDepot, cheminsDepot, clonerDepot, creerDepot } from "./depot";
import { ErreurChargement, Registre } from "./registre";
import { ID_VALIDE, schemaConfigAgent, schemaConfigClasse, schemaConfigEquipe } from "./schemas";

export interface DemandeCreationAgent {
  classe: string;
  nom: string;
  specialisation?: string;
  surcharges?: Surcharges;
}

export interface ModificationAgent {
  nom?: string;
  /** `null` retire la spécialisation. */
  specialisation?: string | null;
  /** Remplace toutes les surcharges ; `{}` revient aux valeurs de la classe. */
  surcharges?: Surcharges;
  actif?: boolean;
  lecons?: string;
}

export interface DemandeCreationClasse {
  id: string;
  nom: string;
  /** Classe à copier (âme et configuration) ; sinon, modèle vierge. */
  baseeSur?: string;
}

export interface ModificationClasse {
  config?: Partial<Omit<ConfigClasse, "id">>;
  ame?: string;
  lecons?: string;
}

/** Transforme un nom en identifiant (« Léa Martin » → « lea-martin »). */
export function versIdentifiant(texte: string): string {
  return (
    texte
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/, "") || "agent"
  );
}

const AME_VIERGE = (nom: string) => `# ${nom}

## Mission
_Une phrase : à quoi sert ce métier._

## Périmètre
- _Ce que je fais_
- _Ce que je **ne fais pas** (et à qui je le demande)_

## Méthode
1. _Étapes de travail, dans l'ordre._

## Définition de « terminé »
- _Critères à vérifier avant de livrer._

## Livrables
- _Formats et emplacements attendus._

## Collaboration
- _Avec qui je travaille le plus._
`;

export class ServiceEquipe {
  private registreCharge: Registre | null = null;
  private probleme: string | undefined;
  private file: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly config: ConfigLocale,
    private readonly bus: BusEvenements,
    private readonly catalogue: string,
  ) {}

  /** Charge le dépôt configuré, s'il y en a un. Ne lève pas : le problème est exposé par `etat()`. */
  async initialiser(): Promise<void> {
    const chemin = this.config.valeurs.depotEquipe;
    if (!chemin) return;
    try {
      this.registreCharge = await Registre.charger(chemin);
      this.probleme = undefined;
    } catch (e) {
      this.registreCharge = null;
      this.probleme =
        e instanceof ErreurChargement ? e.message : `${chemin} : ${(e as Error).message}`;
    }
  }

  etat(): EtatEquipe {
    const r = this.registreCharge;
    return {
      configuree: r !== null,
      chemin: this.config.valeurs.depotEquipe,
      ...(this.probleme ? { probleme: this.probleme } : {}),
      classes: r?.listerClasses().length ?? 0,
      agents: r?.listerAgents().length ?? 0,
      gammes: r?.equipe.gammes ?? null,
    };
  }

  get registre(): Registre {
    if (!this.registreCharge) {
      throw new ErreurMetier(
        "equipe_non_configuree",
        this.probleme ??
          "Aucune équipe n'est configurée : créez-en une ou clonez une équipe existante.",
        409,
      );
    }
    return this.registreCharge;
  }

  // ── Dépôt ──────────────────────────────────────────────────────────────

  creerEquipe(cheminBrut?: string): Promise<EtatEquipe> {
    return this.enSerie(async () => {
      const chemin = this.cheminCible(cheminBrut);
      await creerDepot(chemin, this.catalogue);
      return this.adopterDepot(chemin);
    });
  }

  clonerEquipe(url: string, cheminBrut?: string): Promise<EtatEquipe> {
    return this.enSerie(async () => {
      const chemin = this.cheminCible(cheminBrut);
      await clonerDepot(url, chemin);
      return this.adopterDepot(chemin);
    });
  }

  historique(limite?: number): Promise<Commit[]> {
    return historique(this.registre.racine, limite);
  }

  // ── Gammes ─────────────────────────────────────────────────────────────

  modifierGammes(gammes: Partial<Record<Gamme, string | null>>): Promise<ConfigEquipe> {
    return this.enSerie(async () => {
      const r = this.registre;
      const nouvelle = schemaConfigEquipe.parse({
        ...r.equipe,
        gammes: { ...r.equipe.gammes, ...gammes },
      }) as ConfigEquipe;
      await ecrireJson(cheminsDepot(r.racine).equipe, nouvelle);
      const details = Object.entries(gammes)
        .map(([g, m]) => `${g} → ${m ?? "aucun"}`)
        .join(", ");
      await this.enregistrer(`equipe: gammes de modèles (${details})`, { cible: "gammes" });
      return this.registre.equipe;
    });
  }

  // ── Agents ─────────────────────────────────────────────────────────────

  listerAgents(): AgentResolu[] {
    return this.registre.listerAgents();
  }

  agent(id: string): AgentResolu {
    return this.registre.agent(id);
  }

  creerAgent(demande: DemandeCreationAgent): Promise<AgentResolu> {
    return this.enSerie(async () => {
      const r = this.registre;
      r.classe(demande.classe); // 404 si la classe n'existe pas
      const nom = demande.nom.trim();
      const id = this.identifiantLibre(versIdentifiant(nom), (x) => r.aAgent(x));
      const config = this.validerAgent({
        id,
        nom,
        classe: demande.classe,
        ...(demande.specialisation?.trim()
          ? { specialisation: demande.specialisation.trim() }
          : {}),
        ...(demande.surcharges && Object.keys(demande.surcharges).length
          ? { surcharges: demande.surcharges }
          : {}),
        actif: true,
      });
      await ecrireJson(cheminsDepot(r.racine).agent(id).config, config);
      await this.enregistrer(`agent(${id}): création (classe ${demande.classe})`, {
        cible: "agent",
        cibleId: id,
        creation: true,
      });
      return this.registre.agent(id);
    });
  }

  modifierAgent(id: string, modif: ModificationAgent): Promise<AgentResolu> {
    return this.enSerie(async () => {
      const r = this.registre;
      const actuel = r.configAgent(id);
      const suivant: ConfigAgent = {
        ...actuel,
        ...(modif.nom !== undefined ? { nom: modif.nom.trim() } : {}),
        ...(modif.actif !== undefined ? { actif: modif.actif } : {}),
      };
      if (modif.specialisation !== undefined) {
        if (modif.specialisation?.trim()) suivant.specialisation = modif.specialisation.trim();
        else delete suivant.specialisation;
      }
      if (modif.surcharges !== undefined) {
        if (Object.keys(modif.surcharges).length) suivant.surcharges = modif.surcharges;
        else delete suivant.surcharges;
      }
      const f = cheminsDepot(r.racine).agent(id);
      await ecrireJson(f.config, this.validerAgent(suivant));
      if (modif.lecons !== undefined) await ecrireAtomique(f.lecons, modif.lecons);

      const quoi = [
        modif.nom !== undefined && "nom",
        modif.specialisation !== undefined && "spécialisation",
        modif.surcharges !== undefined && "réglages",
        modif.actif !== undefined && (modif.actif ? "activé" : "désactivé"),
        modif.lecons !== undefined && "leçons",
      ].filter(Boolean);
      await this.enregistrer(`agent(${id}): ${quoi.join(", ") || "modification"}`, {
        cible: "agent",
        cibleId: id,
      });
      return this.registre.agent(id);
    });
  }

  supprimerAgent(id: string): Promise<void> {
    return this.enSerie(async () => {
      const r = this.registre;
      const nom = r.configAgent(id).nom; // 404 si inconnu
      const f = cheminsDepot(r.racine).agent(id);
      await rm(f.config);
      await rm(f.lecons, { force: true });
      await this.enregistrer(`agent(${id}): suppression`, {
        cible: "agent",
        cibleId: id,
        nom,
        existe: false,
      });
    });
  }

  // ── Classes ────────────────────────────────────────────────────────────

  listerClasses(): Classe[] {
    return this.registre.listerClasses();
  }

  classe(id: string): Classe {
    return this.registre.classe(id);
  }

  creerClasse(demande: DemandeCreationClasse): Promise<Classe> {
    return this.enSerie(async () => {
      const r = this.registre;
      if (!ID_VALIDE.test(demande.id)) {
        throw new ErreurMetier(
          "id_invalide",
          `Identifiant de classe invalide : « ${demande.id} » (minuscules, chiffres et tirets).`,
          422,
        );
      }
      if (r.aClasse(demande.id)) {
        throw new ErreurMetier("classe_existante", `La classe ${demande.id} existe déjà.`, 409);
      }
      const base = demande.baseeSur ? r.classe(demande.baseeSur) : undefined;
      const {
        ame: ameBase,
        lecons: _,
        ...configBase
      } = base ?? {
        ame: "",
        lecons: "",
        phase: "realisation" as const,
        description: "",
        modele: "moyen" as const,
        temperature: 0.3,
        outils: ["lire", "lister", "chercher"] as ConfigClasse["outils"],
        permissions: { hors_projet: "demander" as const },
        limites: { etapes_max_par_tache: 40, ajustements_max: 3, budget_tokens_par_tache: 200000 },
        livrables_types: ["md"],
        couleur: "#64748B",
      };
      const config = schemaConfigClasse.parse({
        ...configBase,
        id: demande.id,
        nom: demande.nom.trim(),
      }) as ConfigClasse;

      const f = cheminsDepot(r.racine).classe(demande.id);
      await ecrireJson(f.config, config);
      await ecrireAtomique(
        f.ame,
        base ? ameBase.replace(/^# .*$/m, `# ${config.nom}`) : AME_VIERGE(config.nom),
      );
      await ecrireAtomique(f.lecons, `# Leçons : ${config.nom}\n`);
      await this.enregistrer(
        `classe(${demande.id}): création${base ? ` à partir de ${base.id}` : ""}`,
        { cible: "classe", cibleId: demande.id, creation: true },
      );
      return this.registre.classe(demande.id);
    });
  }

  modifierClasse(id: string, modif: ModificationClasse): Promise<Classe> {
    return this.enSerie(async () => {
      const r = this.registre;
      const { ame: _ame, lecons: _lecons, ...configActuelle } = r.classe(id);
      const f = cheminsDepot(r.racine).classe(id);
      if (modif.config) {
        const config = schemaConfigClasse.parse({ ...configActuelle, ...modif.config, id });
        await ecrireJson(f.config, config);
      }
      if (modif.ame !== undefined) {
        if (!modif.ame.trim())
          throw new ErreurMetier("ame_vide", "L'âme ne peut pas être vide.", 422);
        await ecrireAtomique(f.ame, modif.ame);
      }
      if (modif.lecons !== undefined) await ecrireAtomique(f.lecons, modif.lecons);

      const quoi = [
        modif.config && "configuration",
        modif.ame !== undefined && "âme",
        modif.lecons !== undefined && "leçons",
      ].filter(Boolean);
      await this.enregistrer(`classe(${id}): ${quoi.join(", ") || "modification"}`, {
        cible: "classe",
        cibleId: id,
      });
      return this.registre.classe(id);
    });
  }

  supprimerClasse(id: string): Promise<void> {
    return this.enSerie(async () => {
      const r = this.registre;
      const nom = r.classe(id).nom;
      const agents = r.agentsDeClasse(id);
      if (agents.length) {
        throw new ErreurMetier(
          "classe_utilisee",
          `La classe ${id} est utilisée par : ${agents.join(", ")}. Supprimez ou changez ces agents d'abord.`,
          409,
        );
      }
      await rm(cheminsDepot(r.racine).classe(id).dossier, { recursive: true });
      await this.enregistrer(`classe(${id}): suppression`, {
        cible: "classe",
        cibleId: id,
        nom,
        existe: false,
      });
    });
  }

  // ── Interne ────────────────────────────────────────────────────────────

  /** Exécute les écritures l'une après l'autre (fichiers + commit git). */
  private enSerie<T>(action: () => Promise<T>): Promise<T> {
    const resultat = this.file.then(action);
    this.file = resultat.catch(() => {});
    return resultat;
  }

  private cheminCible(cheminBrut?: string): string {
    if (this.config.valeurs.depotEquipe && this.registreCharge) {
      throw new ErreurMetier(
        "equipe_deja_configuree",
        `Une équipe est déjà configurée : ${this.config.valeurs.depotEquipe}.`,
        409,
      );
    }
    const chemin = cheminBrut ? cheminAbsolu(cheminBrut) : cheminParDefautDepot();
    if (!chemin) {
      throw new ErreurMetier("chemin_relatif", `Chemin absolu attendu : « ${cheminBrut} ».`);
    }
    return chemin;
  }

  private async adopterDepot(chemin: string): Promise<EtatEquipe> {
    this.registreCharge = await Registre.charger(chemin);
    this.probleme = undefined;
    await this.config.modifier((d) => {
      d.depotEquipe = chemin;
    });
    this.bus.emettre({ type: "equipe.modifiee", cible: "depot" });
    return this.etat();
  }

  /** Recharge le registre (ce qui valide le dépôt), commite, puis prévient l'interface. */
  private async enregistrer(
    message: string,
    evenement: {
      cible: "gammes" | "classe" | "agent";
      cibleId?: string;
      nom?: string;
      creation?: true;
      existe?: boolean;
    },
  ): Promise<void> {
    const racine = this.registre.racine;
    const registre = await Registre.charger(racine);
    this.registreCharge = registre;
    await commiterTout(racine, message);
    // Nom d'affichage, pour que l'interface n'ait pas à le chercher (suppression comprise).
    const id = evenement.cibleId;
    let nom = evenement.nom;
    if (!nom && id && evenement.cible === "agent" && registre.aAgent(id))
      nom = registre.agent(id).nom;
    if (!nom && id && evenement.cible === "classe" && registre.aClasse(id))
      nom = registre.classe(id).nom;
    this.bus.emettre({ type: "equipe.modifiee", ...evenement, ...(nom ? { nom } : {}) });
  }

  private validerAgent(config: ConfigAgent): ConfigAgent {
    if (!config.nom) throw new ErreurMetier("nom_vide", "Le nom de l'agent est vide.", 422);
    const resultat = schemaConfigAgent.safeParse(config);
    if (!resultat.success) {
      throw new ErreurMetier(
        "agent_invalide",
        resultat.error.issues.map((i) => i.message).join(" ; "),
        422,
      );
    }
    return resultat.data as ConfigAgent;
  }

  private identifiantLibre(base: string, pris: (id: string) => boolean): string {
    if (!pris(base)) return base;
    for (let i = 2; ; i++) if (!pris(`${base}-${i}`)) return `${base}-${i}`;
  }
}
