/**
 * Structure du dossier `.monequipe/` d'un projet (conception §3.2).
 * L'initialisation ne remplace jamais un fichier existant.
 */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { FichierProjet } from "@monequipe/commun";
import { z } from "zod";
import { creerSiAbsent, ecrireJson, lireJsonSiExiste } from "../fs/fichiers";

export const DOSSIER_MONEQUIPE = ".monequipe";

export const cheminsProjet = (racine: string) => {
  const base = join(racine, DOSSIER_MONEQUIPE);
  return {
    base,
    projet: join(base, "projet.json"),
    vision: join(base, "vision.md"),
    memoire: join(base, "memoire.md"),
    taches: join(base, "taches.json"),
    journal: join(base, "equipe.jsonl"),
    chats: join(base, "chats"),
    gitignore: join(base, ".gitignore"),
    local: join(base, "local"),
  };
};

const schemaFichierProjet = z.object({
  version: z.literal(1),
  id: z.string().min(1),
  nom: z.string().min(1),
  etat: z.enum(["actif", "cloture"]),
  creeLe: z.string(),
  agents: z.array(z.string()),
});

/** Lit `projet.json` ; `undefined` si le projet n'a pas encore de `.monequipe/`. */
export async function lireFichierProjet(racine: string): Promise<FichierProjet | undefined> {
  const chemin = cheminsProjet(racine).projet;
  const brut = await lireJsonSiExiste(chemin);
  if (brut === undefined) return undefined;
  const resultat = schemaFichierProjet.safeParse(brut);
  if (!resultat.success) {
    throw new Error(`${chemin} invalide : ${z.prettifyError(resultat.error)}`);
  }
  return resultat.data;
}

export async function ecrireFichierProjet(racine: string, fichier: FichierProjet): Promise<void> {
  await ecrireJson(cheminsProjet(racine).projet, fichier);
}

/**
 * Crée ce qui manque dans `.monequipe/`. Si `projet.json` existe déjà, il est conservé
 * (projet déjà mené avec l'équipe) ; sinon il est créé avec `nouveau`.
 */
export async function initialiserStructure(
  racine: string,
  nouveau: FichierProjet,
): Promise<FichierProjet> {
  const c = cheminsProjet(racine);
  await mkdir(c.chats, { recursive: true });
  await mkdir(c.local, { recursive: true });

  const existant = await lireFichierProjet(racine);
  const fichier = existant ?? nouveau;
  if (!existant) await ecrireFichierProjet(racine, fichier);

  await creerSiAbsent(
    c.gitignore,
    "# Données propres à cette machine (sessions de l'outil d'IA)\nlocal/\n",
  );
  await creerSiAbsent(
    c.vision,
    `# Vision : ${fichier.nom}\n\n_À rédiger avec le master : objectifs, contraintes, critères de réussite, hors périmètre._\n`,
  );
  await creerSiAbsent(
    c.memoire,
    `# Mémoire du projet : ${fichier.nom}\n\n_Faits et décisions propres à ce projet (charte, conventions, choix techniques)._\n`,
  );
  await creerSiAbsent(c.taches, "[]\n");
  await creerSiAbsent(c.journal, "");
  await creerSiAbsent(join(c.chats, ".gitkeep"), "");
  return fichier;
}
