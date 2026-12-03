import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { creerApp, creerDependances } from "../app";
import { ConfigLocale } from "../config/configLocale";

/** Environnement de test isolé : configuration et dossier de travail temporaires. */
export async function creerContexteTest() {
  const racine = await mkdtemp(join(tmpdir(), "monequipe-test-"));
  const config = await ConfigLocale.charger(join(racine, "config"));
  const deps = await creerDependances(config);
  const app = creerApp(deps);
  return { racine, config, deps, app };
}
