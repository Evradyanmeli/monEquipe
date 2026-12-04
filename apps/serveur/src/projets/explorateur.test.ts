import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  ApercuFichier,
  ContenuDossier,
  ContenuDossierSysteme,
  ErreurApi,
} from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import { listerDossiersSysteme } from "../systeme/dossiers";
import { creerContexteTest } from "../test/contexte";
import { lireFichier, listerDossier, resoudreDansProjet, TEXTE_MAX } from "./explorateur";

/** Un projet d'exemple, plus un dossier « secret » à côté, hors du projet. */
async function exemple() {
  const base = await mkdtemp(join(tmpdir(), "monequipe-explo-"));
  const racine = join(base, "projet");
  const secret = join(base, "secret");
  await mkdir(join(racine, "src", "composants"), { recursive: true });
  await mkdir(join(racine, ".git"), { recursive: true });
  await mkdir(join(racine, "node_modules", "x"), { recursive: true });
  await mkdir(join(racine, ".monequipe", "local"), { recursive: true });
  await mkdir(join(racine, ".monequipe", "chats"), { recursive: true });
  await mkdir(secret);
  await writeFile(join(secret, "cle.txt"), "mot de passe");
  await writeFile(join(racine, "README.md"), "# Projet\n");
  await writeFile(join(racine, "src", "app.ts"), "export const a = 1;\n");
  await writeFile(join(racine, "src", "fichier10.ts"), "");
  await writeFile(join(racine, "src", "fichier9.ts"), "");
  await writeFile(join(racine, "logo.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0]));
  await writeFile(join(racine, "donnees.bin"), Buffer.from([1, 2, 0, 3, 4]));
  await writeFile(join(racine, "Dockerfile"), "FROM node:22\n");
  await symlink(secret, join(racine, "vers-secret"));
  await symlink(join(racine, "src"), join(racine, "raccourci-src"));
  return { base, racine, secret };
}

const refus = (code: string, statut: number) => ({ code, statut });

describe("explorateur : arborescence", () => {
  it("liste un niveau : dossiers d'abord, tri naturel, dossiers lourds masqués", async () => {
    const { racine } = await exemple();
    const r = await listerDossier(racine);
    expect(r.chemin).toBe("");
    expect(r.entrees.map((e) => e.nom)).toEqual([
      ".monequipe",
      "raccourci-src",
      "src",
      "vers-secret",
      "Dockerfile",
      "donnees.bin",
      "logo.png",
      "README.md",
    ]);
    expect(r.masquees).toBe(2); // .git et node_modules
    expect(r.entrees.find((e) => e.nom === "README.md")).toMatchObject({
      chemin: "README.md",
      type: "fichier",
      taille: 9,
    });

    const src = await listerDossier(racine, "src");
    expect(src.entrees.map((e) => e.chemin)).toEqual([
      "src/composants",
      "src/app.ts",
      "src/fichier9.ts",
      "src/fichier10.ts",
    ]);
  });

  it("masque .monequipe/local (propre à la machine) mais montre l'historique", async () => {
    const { racine } = await exemple();
    const r = await listerDossier(racine, ".monequipe");
    expect(r.entrees.map((e) => e.nom)).toEqual(["chats"]);
    expect(r.masquees).toBe(1);
  });

  it("signale les liens symboliques, et ceux qui sortent du projet", async () => {
    const { racine } = await exemple();
    const { entrees } = await listerDossier(racine);
    expect(entrees.find((e) => e.nom === "vers-secret")).toMatchObject({
      type: "dossier",
      lien: true,
      horsProjet: true,
    });
    const interne = entrees.find((e) => e.nom === "raccourci-src");
    expect(interne).toMatchObject({ type: "dossier", lien: true });
    expect(interne).not.toHaveProperty("horsProjet");
    expect((await listerDossier(racine, "raccourci-src")).entrees).toHaveLength(4);
  });
});

describe("explorateur : impossible de sortir du projet", () => {
  it.each([
    "..",
    "../secret",
    "../secret/cle.txt",
    "src/../../secret/cle.txt",
    "..\\secret\\cle.txt",
    "/etc/passwd",
    "vers-secret",
    "vers-secret/cle.txt",
  ])("refuse %s", async (chemin) => {
    const { racine } = await exemple();
    await expect(resoudreDansProjet(racine, chemin)).rejects.toMatchObject(
      refus("chemin_hors_projet", 403),
    );
    await expect(lireFichier(racine, chemin)).rejects.toMatchObject({ statut: 403 });
  });

  it("accepte ce qui reste dans le projet, même par un détour", async () => {
    const { racine } = await exemple();
    expect((await resoudreDansProjet(racine, "src/../README.md")).relatif).toBe("README.md");
    expect((await resoudreDansProjet(racine, "./src")).relatif).toBe("src");
  });

  it("refuse un octet nul, et explique ce qui n'existe pas", async () => {
    const { racine } = await exemple();
    await expect(resoudreDansProjet(racine, "a\0b")).rejects.toMatchObject({ statut: 422 });
    await expect(listerDossier(racine, "absent")).rejects.toMatchObject(
      refus("chemin_introuvable", 404),
    );
    await expect(listerDossier(racine, "README.md")).rejects.toMatchObject({ statut: 422 });
    await expect(lireFichier(racine, "src")).rejects.toMatchObject(refus("pas_un_fichier", 422));
  });
});

describe("explorateur : aperçu d'un fichier", () => {
  it("texte avec langage, image, binaire, nom de fichier connu", async () => {
    const { racine } = await exemple();
    expect(await lireFichier(racine, "src/app.ts")).toMatchObject({
      nom: "app.ts",
      nature: "texte",
      langage: "typescript",
      contenu: "export const a = 1;\n",
      tronque: false,
    });
    expect(await lireFichier(racine, "logo.png")).toMatchObject({
      nature: "image",
      mime: "image/png",
    });
    const binaire = await lireFichier(racine, "donnees.bin");
    expect(binaire).toMatchObject({ nature: "binaire" });
    expect(binaire).not.toHaveProperty("contenu");
    expect(await lireFichier(racine, "Dockerfile")).toMatchObject({ langage: "dockerfile" });
  });

  it("coupe un fichier texte trop gros", async () => {
    const { racine } = await exemple();
    await writeFile(join(racine, "gros.log"), "a".repeat(TEXTE_MAX + 10));
    const r = await lireFichier(racine, "gros.log");
    expect(r).toMatchObject({ nature: "texte", tronque: true, taille: TEXTE_MAX + 10 });
    expect(r.contenu).toHaveLength(TEXTE_MAX);
  });
});

describe("sélecteur de dossiers du PC", () => {
  it("liste les sous-dossiers seulement, signale les projets, masque les cachés", async () => {
    const { base } = await exemple();
    await writeFile(join(base, "note.txt"), "");
    await mkdir(join(base, ".cache"));
    const r = await listerDossiersSysteme(base);
    expect(r.chemin).toBe(base);
    expect(r.parent).toBe(tmpdir());
    expect(r.dossiers).toEqual([
      { nom: "projet", chemin: join(base, "projet"), estProjet: false },
      { nom: "secret", chemin: join(base, "secret"), estProjet: false },
    ]);
    expect((await listerDossiersSysteme(base, true)).dossiers.map((d) => d.nom)).toContain(
      ".cache",
    );
    expect((await listerDossiersSysteme("/")).parent).toBeNull();
  });

  it("refuse un chemin relatif, signale un dossier absent", async () => {
    await expect(listerDossiersSysteme("projets/essai")).rejects.toMatchObject({ statut: 422 });
    await expect(listerDossiersSysteme("/nexiste/pas")).rejects.toMatchObject({ statut: 404 });
  });
});

describe("routes de l'explorateur", () => {
  async function avecProjet() {
    const ctx = await creerContexteTest();
    const projet = await ctx.deps.projets.creer(ctx.racine, "Site", false);
    await mkdir(join(projet.chemin, "site"));
    await writeFile(
      join(projet.chemin, "site", "index.html"),
      '<link rel="stylesheet" href="style.css"><script>fetch("/api/agents")</script>',
    );
    await writeFile(join(projet.chemin, "site", "style.css"), "h1 { color: red }");
    await writeFile(join(projet.chemin, "mon fichier.txt"), "é");
    await writeFile(join(ctx.racine, "secret.txt"), "mot de passe");
    return { ...ctx, projet };
  }

  it("arbre, aperçu, et sélecteur de dossiers", async () => {
    const { app, projet, racine } = await avecProjet();
    const arbre = (await (
      await app.request(`/api/projets/${projet.id}/arbre`)
    ).json()) as ContenuDossier;
    expect(arbre.entrees.map((e) => e.nom)).toEqual([".monequipe", "site", "mon fichier.txt"]);

    const apercu = (await (
      await app.request(
        `/api/projets/${projet.id}/fichier?chemin=${encodeURIComponent("site/index.html")}`,
      )
    ).json()) as ApercuFichier;
    expect(apercu).toMatchObject({ nature: "texte", langage: "html" });

    const dossiers = (await (
      await app.request(`/api/systeme/dossiers?chemin=${encodeURIComponent(racine)}`)
    ).json()) as ContenuDossierSysteme;
    expect(dossiers.dossiers.find((d) => d.nom === "Site")?.estProjet).toBe(true);
  });

  it("sert un fichier brut dans un bac à sable, liens relatifs compris", async () => {
    const { app, projet } = await avecProjet();
    const page = await app.request(`/api/projets/${projet.id}/brut/site/index.html`);
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(page.headers.get("content-security-policy")).toMatch(/^sandbox /);
    expect(page.headers.get("content-security-policy")).not.toContain("allow-same-origin");
    expect(await page.text()).toContain("style.css");

    const css = await app.request(`/api/projets/${projet.id}/brut/site/style.css`);
    expect(css.headers.get("content-type")).toBe("text/css; charset=utf-8");

    const espace = await app.request(`/api/projets/${projet.id}/brut/mon%20fichier.txt`);
    expect(await espace.text()).toBe("é");
  });

  it("refuse de sortir du projet par toutes les routes", async () => {
    const { app, projet } = await avecProjet();
    const urls = [
      `/api/projets/${projet.id}/arbre?chemin=..`,
      `/api/projets/${projet.id}/fichier?chemin=../secret.txt`,
      `/api/projets/${projet.id}/fichier?chemin=${encodeURIComponent("/etc/passwd")}`,
      `/api/projets/${projet.id}/brut/..%2Fsecret.txt`,
      `/api/projets/${projet.id}/brut/site/..%2F..%2Fsecret.txt`,
    ];
    for (const url of urls) {
      const r = await app.request(url);
      expect(r.status, url).toBe(403);
      expect(((await r.json()) as ErreurApi).erreur.code).toBe("chemin_hors_projet");
    }
  });

  it("projet dont le dossier a disparu : 409 explicite", async () => {
    const { app, projet } = await avecProjet();
    await rm(projet.chemin, { recursive: true });
    const r = await app.request(`/api/projets/${projet.id}/arbre`);
    expect(r.status).toBe(409);
    expect(((await r.json()) as ErreurApi).erreur.code).toBe("projet_introuvable");
  });
});
