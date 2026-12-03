import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { creerApp, creerDependances } from "../app";
import { ConfigLocale } from "../config/configLocale";
import { cheminCatalogueParDefaut } from "../equipe/depot";
import type { FournisseurIA } from "../ia/fournisseur";

/**
 * Environnement de test isolé : configuration et dossier de travail temporaires.
 * `ia` permet de fournir un outil d'IA factice (par défaut : opencode, non démarré).
 */
export async function creerContexteTest(ia?: FournisseurIA) {
  const racine = await mkdtemp(join(tmpdir(), "monequipe-test-"));
  const config = await ConfigLocale.charger(join(racine, "config"));
  const deps = await creerDependances(config, cheminCatalogueParDefaut(), ia);
  const app = creerApp(deps);
  return { racine, config, deps, app };
}
