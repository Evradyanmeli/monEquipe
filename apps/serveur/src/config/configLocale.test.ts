import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { ConfigLocale } from "./configLocale";

let dossier: string;

beforeEach(async () => {
  dossier = await mkdtemp(join(tmpdir(), "monequipe-config-"));
});

describe("ConfigLocale", () => {
  it("part des valeurs par défaut quand le fichier n'existe pas", async () => {
    const config = await ConfigLocale.charger(dossier);
    expect(config.valeurs).toEqual({ version: 1, depotEquipe: null, projets: [] });
  });

  it("enregistre les modifications et les relit", async () => {
    const config = await ConfigLocale.charger(dossier);
    await config.modifier((d) => {
      d.depotEquipe = "/tmp/equipe";
      d.projets.push({ id: "p1", chemin: "/tmp/p1", ajouteLe: "2026-12-03T10:00:00Z" });
    });
    const relue = await ConfigLocale.charger(dossier);
    expect(relue.valeurs.depotEquipe).toBe("/tmp/equipe");
    expect(relue.valeurs.projets).toHaveLength(1);
  });

  it("refuse une modification invalide sans toucher au fichier", async () => {
    const config = await ConfigLocale.charger(dossier);
    await config.modifier((d) => {
      d.depotEquipe = "/tmp/a";
    });
    await expect(
      config.modifier((d) => {
        (d as { version: number }).version = 2;
      }),
    ).rejects.toThrow();
    expect(config.valeurs.depotEquipe).toBe("/tmp/a");
    const surDisque = JSON.parse(await readFile(join(dossier, "local.json"), "utf8"));
    expect(surDisque.version).toBe(1);
  });

  it("n'écrase aucune modification lancée en parallèle", async () => {
    const config = await ConfigLocale.charger(dossier);
    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        config.modifier((d) => {
          d.projets.push({ id: `p${i}`, chemin: `/tmp/p${i}`, ajouteLe: "2026-12-03T10:00:00Z" });
        }),
      ),
    );
    expect((await ConfigLocale.charger(dossier)).valeurs.projets).toHaveLength(10);
  });

  it("signale un fichier corrompu au lieu de l'écraser", async () => {
    await writeFile(join(dossier, "local.json"), JSON.stringify({ version: 1, projets: "x" }));
    await expect(ConfigLocale.charger(dossier)).rejects.toThrow(/Configuration locale invalide/);
  });
});
