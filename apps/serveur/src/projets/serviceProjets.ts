import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { basename, join } from "node:path";
import type { FichierProjet, Projet } from "@monequipe/commun";
import type { ConfigLocale, ProjetConnu } from "../config/configLocale";
import { ErreurMetier } from "../erreurs";
import type { BusEvenements } from "../evenements/bus";
import { cheminAbsolu, estDossier, existe } from "../fs/fichiers";
import { estDansDepotGit, initialiserDepot } from "../git/git";
import { initialiserStructure, lireFichierProjet } from "./structure";

/** Caractères interdits dans un nom de dossier (Linux, macOS, Windows). */
const CARACTERES_INTERDITS = /[/\\:*?"<>|\0]/;

export function validerNomProjet(nom: string): string {
  const propre = nom.trim();
  if (!propre) throw new ErreurMetier("nom_vide", "Le nom du projet est vide.");
  if (propre.length > 100) {
    throw new ErreurMetier("nom_trop_long", "Le nom du projet dépasse 100 caractères.");
  }
  if (CARACTERES_INTERDITS.test(propre) || propre === "." || propre === "..") {
    throw new ErreurMetier(
      "nom_invalide",
      `Le nom « ${propre} » ne peut pas servir de nom de dossier (caractères interdits : / \\ : * ? " < > |).`,
    );
  }
  return propre;
}

export function genererIdProjet(nom: string): string {
  const base = nom
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "projet"}-${randomBytes(3).toString("hex")}`;
}

function exigerCheminAbsolu(chemin: string, champ: string): string {
  const absolu = cheminAbsolu(chemin);
  if (!absolu) {
    throw new ErreurMetier(
      "chemin_relatif",
      `${champ} doit être un chemin absolu : « ${chemin} ».`,
    );
  }
  return absolu;
}

/** Gestion des projets connus de cette machine (conception §10, §14.3). */
export class ServiceProjets {
  constructor(
    private readonly config: ConfigLocale,
    private readonly bus: BusEvenements,
  ) {}

  async lister(): Promise<Projet[]> {
    return Promise.all(this.config.valeurs.projets.map((p) => this.decrire(p)));
  }

  async obtenir(id: string): Promise<Projet> {
    const connu = this.config.valeurs.projets.find((p) => p.id === id);
    if (!connu) throw new ErreurMetier("projet_inconnu", `Projet inconnu : ${id}.`, 404);
    return this.decrire(connu);
  }

  /** Projet dont le dossier existe encore (409 sinon) : pour y lire ou y travailler. */
  async ouvert(id: string): Promise<Projet> {
    const projet = await this.obtenir(id);
    if (projet.etat === "introuvable") {
      throw new ErreurMetier(
        "projet_introuvable",
        `Le dossier du projet n'existe plus : ${projet.chemin}.`,
        409,
      );
    }
    return projet;
  }

  /** Crée un nouveau dossier de projet dans `parent`. */
  async creer(parentBrut: string, nomBrut: string, initGit: boolean): Promise<Projet> {
    const parent = exigerCheminAbsolu(parentBrut, "Le dossier parent");
    const nom = validerNomProjet(nomBrut);
    if (!(await estDossier(parent))) {
      throw new ErreurMetier(
        "parent_introuvable",
        `Le dossier parent n'existe pas : ${parent}.`,
        404,
      );
    }
    const chemin = join(parent, nom);
    if (await existe(chemin)) {
      throw new ErreurMetier(
        "dossier_existant",
        `Le dossier ${chemin} existe déjà. Utilisez « Ajouter un dossier existant ».`,
        409,
      );
    }
    await mkdir(chemin);
    return this.enregistrer(chemin, nom, initGit);
  }

  /** Ajoute un dossier existant ; recharge son `.monequipe/` s'il en a un. */
  async ajouterExistant(cheminBrut: string, initGit: boolean): Promise<Projet> {
    const chemin = exigerCheminAbsolu(cheminBrut, "Le dossier");
    if (!(await estDossier(chemin))) {
      throw new ErreurMetier("dossier_introuvable", `Le dossier n'existe pas : ${chemin}.`, 404);
    }
    if (this.config.valeurs.projets.some((p) => p.chemin === chemin)) {
      throw new ErreurMetier("deja_ajoute", `Ce dossier est déjà dans la liste : ${chemin}.`, 409);
    }
    const existant = await lireFichierProjet(chemin);
    return this.enregistrer(chemin, existant?.nom ?? basename(chemin), initGit);
  }

  /** Retire le projet de la liste. Ne supprime aucun fichier. */
  async retirer(id: string): Promise<void> {
    if (!this.config.valeurs.projets.some((p) => p.id === id)) {
      throw new ErreurMetier("projet_inconnu", `Projet inconnu : ${id}.`, 404);
    }
    await this.config.modifier((d) => {
      d.projets = d.projets.filter((p) => p.id !== id);
    });
    this.bus.emettre({ type: "projet.retire", projetId: id });
  }

  private async enregistrer(chemin: string, nom: string, initGit: boolean): Promise<Projet> {
    const fichier = await initialiserStructure(chemin, {
      version: 1,
      id: genererIdProjet(nom),
      nom,
      etat: "actif",
      creeLe: new Date().toISOString(),
      agents: [],
    });

    const memeId = this.config.valeurs.projets.find((p) => p.id === fichier.id);
    if (memeId && (await existe(memeId.chemin))) {
      // Deux dossiers portent le même projet (copie) : on refuse plutôt que de les confondre.
      throw new ErreurMetier(
        "projet_en_double",
        `Ce dossier contient le projet « ${fichier.nom} », déjà ouvert depuis ${memeId.chemin}.`,
        409,
      );
    }

    if (initGit && !(await estDansDepotGit(chemin))) await initialiserDepot(chemin);

    await this.config.modifier((d) => {
      // Si le projet avait été déplacé, on met simplement son chemin à jour.
      d.projets = d.projets.filter((p) => p.id !== fichier.id);
      d.projets.push({ id: fichier.id, chemin, ajouteLe: new Date().toISOString() });
    });
    const projet = await this.decrire({ id: fichier.id, chemin, ajouteLe: "" }, fichier);
    this.bus.emettre({ type: memeId ? "projet.modifie" : "projet.ajoute", projet });
    return projet;
  }

  private async decrire(connu: ProjetConnu, fichierConnu?: FichierProjet): Promise<Projet> {
    const fichier =
      fichierConnu ??
      ((await estDossier(connu.chemin)) ? await lireFichierProjet(connu.chemin) : undefined);
    if (!fichier) {
      return {
        id: connu.id,
        nom: basename(connu.chemin),
        chemin: connu.chemin,
        etat: "introuvable",
        creeLe: connu.ajouteLe,
        agents: [],
        estDepotGit: false,
      };
    }
    return {
      id: fichier.id,
      nom: fichier.nom,
      chemin: connu.chemin,
      etat: fichier.etat,
      creeLe: fichier.creeLe,
      agents: fichier.agents,
      estDepotGit: await estDansDepotGit(connu.chemin),
    };
  }
}
