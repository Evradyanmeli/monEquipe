import { describe, expect, it } from "vitest";
import { ancetres, COLORATION_MAX, colorer, dossierDe, urlBrut } from "./fichiers";

describe("chemins des fichiers", () => {
  it("adresse brute : chaque segment encodé, les / gardés (liens relatifs des pages HTML)", () => {
    expect(urlBrut("boutique", "site/mon fichier.html")).toBe(
      "/api/projets/boutique/brut/site/mon%20fichier.html",
    );
    expect(urlBrut("boutique", "")).toBe("/api/projets/boutique/brut/");
    expect(urlBrut("boutique", "a#b?.txt")).toBe("/api/projets/boutique/brut/a%23b%3F.txt");
  });

  it("dossier et ancêtres d'un fichier", () => {
    expect(dossierDe("src/app/main.ts")).toBe("src/app");
    expect(dossierDe("README.md")).toBe("");
    expect(ancetres("src/app/main.ts")).toEqual(["src", "src/app"]);
    expect(ancetres("README.md")).toEqual([]);
  });
});

describe("coloration", () => {
  it("colore un langage connu et échappe le HTML du code", async () => {
    const html = await colorer('const a = "<script>";', "typescript");
    expect(html).toContain('<span class="hljs-keyword">const</span>');
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("traduit nos noms de langage (html → xml, shell → bash)", async () => {
    expect(await colorer("<h1>Salut</h1>", "html")).toContain("hljs-tag");
    expect(await colorer("echo salut", "shell")).toContain("hljs-built_in");
  });

  it("ne colore pas le texte brut, un langage inconnu ou un fichier énorme", async () => {
    expect(await colorer("bonjour", "texte")).toBeNull();
    expect(await colorer("x", "langage-inconnu")).toBeNull();
    expect(await colorer("x", undefined)).toBeNull();
    expect(await colorer("a".repeat(COLORATION_MAX + 1), "typescript")).toBeNull();
  });
});
