import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Evenement } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import { ErreurMetier } from "../erreurs";
import { existe } from "../fs/fichiers";
import { creerContexteTest } from "../test/contexte";
import { genererIdProjet, validerNomProjet } from "./serviceProjets";

async function contexte() {
  const ctx = await creerContexteTest();
  const evenements: Evenement[] = [];
  ctx.deps.bus.abonner((e) => evenements.push(e));
  return { ...ctx, projets: ctx.deps.projets, evenements };
}

describe("validerNomProjet", () => {
  it.each(["", "  ", "a/b", "a\\b", "..", "x:y", "a".repeat(101)])("refuse « %s »", (nom) => {
    expect(() => validerNomProjet(nom)).toThrow(ErreurMetier);
  });

  it("accepte un nom avec espaces et accents, et le nettoie", () => {
    expect(validerNomProjet("  Ma boutique é ")).toBe("Ma boutique é");
  });
});

describe("genererIdProjet", () => {
  it("produit un identifiant lisible et unique", () => {
    const id = genererIdProjet("Ma Boutique Été !");
    expect(id).toMatch(/^ma-boutique-ete-[0-9a-f]{6}$/);
    expect(genererIdProjet("Ma Boutique Été !")).not.toBe(id);
  });
});

describe("ServiceProjets.creer", () => {
  it("crée le dossier, la structure .monequipe/ et un dépôt git", async () => {
    const { racine, projets, evenements } = await contexte();
    const projet = await projets.creer(racine, "Boutique", true);

    expect(projet.chemin).toBe(join(racine, "Boutique"));
    expect(projet.etat).toBe("actif");
    expect(projet.estDepotGit).toBe(true);
    const contenu = await readdir(join(projet.chemin, ".monequipe"));
    expect(contenu.sort()).toEqual(
      [
        ".gitignore",
        "chats",
        "equipe.jsonl",
        "local",
        "memoire.md",
        "projet.json",
        "taches.json",
        "vision.md",
      ].sort(),
    );
    expect(await readFile(join(projet.chemin, ".monequipe/.gitignore"), "utf8")).toContain(
      "local/",
    );
    expect(evenements.map((e) => e.type)).toEqual(["projet.ajoute"]);
    expect(await projets.lister()).toHaveLength(1);
  });

  it("n'initialise pas git si ce n'est pas demandé", async () => {
    const { racine, projets } = await contexte();
    const projet = await projets.creer(racine, "Sans git", false);
    expect(projet.estDepotGit).toBe(false);
  });

  it("refuse un dossier qui existe déjà", async () => {
    const { racine, projets } = await contexte();
    await mkdir(join(racine, "Existant"));
    await expect(projets.creer(racine, "Existant", false)).rejects.toMatchObject({
      code: "dossier_existant",
    });
  });

  it("refuse un parent relatif ou introuvable", async () => {
    const { racine, projets } = await contexte();
    await expect(projets.creer("relatif", "X", false)).rejects.toMatchObject({
      code: "chemin_relatif",
    });
    await expect(projets.creer(join(racine, "absent"), "X", false)).rejects.toMatchObject({
      code: "parent_introuvable",
    });
  });
});

describe("ServiceProjets.ajouterExistant", () => {
  it("ajoute un dossier sans .monequipe/ sans toucher à ses fichiers", async () => {
    const { racine, projets } = await contexte();
    const dossier = join(racine, "ancien-projet");
    await mkdir(dossier);
    await writeFile(join(dossier, "README.md"), "existant");

    const projet = await projets.ajouterExistant(dossier, false);
    expect(projet.nom).toBe("ancien-projet");
    expect(await readFile(join(dossier, "README.md"), "utf8")).toBe("existant");
    expect(await existe(join(dossier, ".monequipe/projet.json"))).toBe(true);
  });

  it("recharge un projet déjà mené avec l'équipe et conserve son historique", async () => {
    const premier = await contexte();
    const cree = await premier.projets.creer(premier.racine, "Blog", false);
    await writeFile(join(cree.chemin, ".monequipe/vision.md"), "Ma vision");

    // Autre machine (autre configuration locale), même dossier.
    const second = await contexte();
    const recharge = await second.projets.ajouterExistant(cree.chemin, false);
    expect(recharge.id).toBe(cree.id);
    expect(recharge.nom).toBe("Blog");
    expect(await readFile(join(cree.chemin, ".monequipe/vision.md"), "utf8")).toBe("Ma vision");
  });

  it("refuse un dossier déjà dans la liste", async () => {
    const { racine, projets } = await contexte();
    const projet = await projets.creer(racine, "Doublon", false);
    await expect(projets.ajouterExistant(projet.chemin, false)).rejects.toMatchObject({
      code: "deja_ajoute",
    });
  });

  it("met à jour le chemin d'un projet déplacé", async () => {
    const { racine, projets, evenements } = await contexte();
    const projet = await projets.creer(racine, "Mobile", false);
    const nouveauChemin = join(racine, "Mobile-deplace");
    await rename(projet.chemin, nouveauChemin);
    expect((await projets.obtenir(projet.id)).etat).toBe("introuvable");

    const deplace = await projets.ajouterExistant(nouveauChemin, false);
    expect(deplace.id).toBe(projet.id);
    expect(deplace.chemin).toBe(nouveauChemin);
    expect(await projets.lister()).toHaveLength(1);
    expect(evenements.at(-1)?.type).toBe("projet.modifie");
  });

  it("refuse une copie d'un projet déjà ouvert", async () => {
    const { racine, projets } = await contexte();
    const projet = await projets.creer(racine, "Original", false);
    const copie = join(racine, "Copie");
    await mkdir(join(copie, ".monequipe"), { recursive: true });
    await writeFile(
      join(copie, ".monequipe/projet.json"),
      await readFile(join(projet.chemin, ".monequipe/projet.json"), "utf8"),
    );
    await expect(projets.ajouterExistant(copie, false)).rejects.toMatchObject({
      code: "projet_en_double",
    });
  });
});

describe("ServiceProjets.retirer", () => {
  it("retire le projet de la liste sans supprimer le dossier", async () => {
    const { racine, projets, evenements } = await contexte();
    const projet = await projets.creer(racine, "Temporaire", false);
    await projets.retirer(projet.id);
    expect(await projets.lister()).toHaveLength(0);
    expect(await existe(projet.chemin)).toBe(true);
    expect(evenements.at(-1)).toMatchObject({ type: "projet.retire", projetId: projet.id });
  });
});
