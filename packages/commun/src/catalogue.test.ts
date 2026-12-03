import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type ConfigClasse, GAMMES, OUTILS } from "./equipe";

const dossierClasses = join(import.meta.dirname, "../../../catalogue/classes");
const ids = readdirSync(dossierClasses);

describe("catalogue des classes", () => {
  it("contient les 14 classes prévues", () => {
    expect(ids).toHaveLength(14);
  });

  it.each(ids)("%s : classe.json cohérent et âme présente", (id) => {
    const config = JSON.parse(
      readFileSync(join(dossierClasses, id, "classe.json"), "utf8"),
    ) as ConfigClasse;
    expect(config.id).toBe(id);
    expect(GAMMES.includes(config.modele as never) || /^[^/]+\/.+$/.test(config.modele)).toBe(true);
    for (const outil of config.outils) expect(OUTILS).toContain(outil);
    expect(config.temperature).toBeGreaterThanOrEqual(0);
    expect(config.temperature).toBeLessThanOrEqual(1);
    expect(config.couleur).toMatch(/^#[0-9A-F]{6}$/i);

    const ame = readFileSync(join(dossierClasses, id, "ame.md"), "utf8");
    for (const section of ["## Mission", "## Périmètre", "## Méthode", "## Livrables"]) {
      expect(ame).toContain(section);
    }
  });
});
