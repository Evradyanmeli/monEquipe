/**
 * Dépôt d'expérience de l'équipe (conception §3.1, §11) : un dépôt git séparé qui contient
 * les classes, les agents et l'historique des projets.
 */
import { cp, mkdir, readdir, readFile, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import type { ConfigAgent, ConfigClasse, ConfigEquipe } from "@monequipe/commun";
import { ErreurMetier } from "../erreurs";
import { creerSiAbsent, ecrireJson, estDossier, existe } from "../fs/fichiers";
import { cloner, commiterTout, initialiserDepot, poserTag } from "../git/git";

export const TAG_INITIAL = "v0-catalogue";

export const cheminParDefautDepot = () => join(homedir(), "monequipe-equipe");

/** Emplacement du catalogue fourni avec la plateforme. */
export const cheminCatalogueParDefaut = () => join(import.meta.dirname, "../../../../catalogue");

export const cheminsDepot = (racine: string) => ({
  racine,
  equipe: join(racine, "equipe.json"),
  protocole: join(racine, "protocole.md"),
  classes: join(racine, "classes"),
  classe: (id: string) => ({
    dossier: join(racine, "classes", id),
    config: join(racine, "classes", id, "classe.json"),
    ame: join(racine, "classes", id, "ame.md"),
    lecons: join(racine, "classes", id, "lecons.md"),
  }),
  agents: join(racine, "agents"),
  agent: (id: string) => ({
    config: join(racine, "agents", `${id}.json`),
    lecons: join(racine, "agents", `${id}.lecons.md`),
  }),
  historique: join(racine, "historique"),
  leconsEnAttente: join(racine, "lecons-en-attente.jsonl"),
});

export const CONFIG_EQUIPE_PAR_DEFAUT: ConfigEquipe = {
  version: 1,
  gammes: { puissant: null, moyen: null, leger: null },
  commandes_a_confirmer: [
    "rm -rf",
    "sudo",
    "git push",
    "git reset --hard",
    "git clean",
    "chmod -R",
    "chown -R",
  ],
};

const README = `# Équipe monEquipe

Ce dépôt contient l'expérience de mon équipe d'agents : leurs métiers (classes), leurs
membres (agents) et ce qu'ils ont appris de projet en projet.

Il est géré par la plateforme monEquipe ; chaque modification fait l'objet d'un commit,
et chaque projet clôturé d'un tag \`apres-<projet>\`.

| Élément | Contenu |
|---|---|
| \`equipe.json\` | Paramètres de l'équipe (modèles des gammes, commandes à confirmer) |
| \`protocole.md\` | Règles de collaboration communes |
| \`classes/<id>/\` | \`ame.md\`, \`lecons.md\`, \`classe.json\` de chaque métier |
| \`agents/<id>.json\` | Les membres de l'équipe |
| \`historique/\` | Rétrospectives des projets |
`;

async function verifierDestinationLibre(chemin: string): Promise<void> {
  if (!(await existe(chemin))) {
    if (!(await estDossier(dirname(chemin)))) {
      throw new ErreurMetier(
        "parent_introuvable",
        `Le dossier parent n'existe pas : ${dirname(chemin)}.`,
        404,
      );
    }
    return;
  }
  if (!(await estDossier(chemin)) || (await readdir(chemin)).length > 0) {
    throw new ErreurMetier(
      "destination_occupee",
      `${chemin} existe déjà et n'est pas un dossier vide.`,
      409,
    );
  }
}

/**
 * Crée un nouveau dépôt d'équipe à partir du catalogue : les 14 classes, et un agent
 * par classe pour que l'équipe soit utilisable tout de suite.
 */
export async function creerDepot(chemin: string, catalogue: string): Promise<void> {
  await verifierDestinationLibre(chemin);
  const c = cheminsDepot(chemin);
  await mkdir(chemin, { recursive: true });

  await cp(join(catalogue, "protocole.md"), c.protocole);
  await cp(join(catalogue, "classes"), c.classes, { recursive: true });
  await ecrireJson(c.equipe, CONFIG_EQUIPE_PAR_DEFAUT);
  await creerSiAbsent(join(chemin, "README.md"), README);
  await creerSiAbsent(join(c.historique, ".gitkeep"), "");
  await creerSiAbsent(c.leconsEnAttente, "");

  for (const id of await readdir(c.classes)) {
    const config = JSON.parse(await readFile(c.classe(id).config, "utf8")) as ConfigClasse;
    await creerSiAbsent(c.classe(id).lecons, `# Leçons : ${config.nom}\n`);
    const agent: ConfigAgent = { id, nom: config.nom, classe: id, actif: true };
    await ecrireJson(c.agent(id).config, agent);
  }

  await initialiserDepot(chemin);
  await commiterTout(chemin, "équipe : création à partir du catalogue (14 classes)");
  await poserTag(chemin, TAG_INITIAL, "Équipe initiale, issue du catalogue");
}

/** Clone une équipe existante (nouveau PC) et vérifie que c'est bien un dépôt d'équipe. */
export async function clonerDepot(url: string, chemin: string): Promise<void> {
  await verifierDestinationLibre(chemin);
  try {
    await cloner(url, basename(chemin), dirname(chemin));
  } catch (e) {
    throw new ErreurMetier(
      "clonage_impossible",
      `Impossible de cloner ${url} : ${(e as Error).message.split("\n").slice(-2).join(" ")}`,
    );
  }
  if (!(await existe(cheminsDepot(chemin).equipe))) {
    // On retire le clone qu'on vient de créer, pour laisser la destination libre.
    await rm(chemin, { recursive: true, force: true });
    throw new ErreurMetier(
      "depot_invalide",
      `${url} ne ressemble pas à un dépôt d'équipe monEquipe (equipe.json absent).`,
      422,
    );
  }
}
