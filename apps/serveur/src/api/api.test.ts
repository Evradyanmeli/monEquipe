import type { ErreurApi, Evenement, Projet } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import { creerContexteTest } from "../test/contexte";

const json = (corps: unknown) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(corps),
});

describe("API projets", () => {
  it("crée, liste, obtient puis retire un projet", async () => {
    const { app, racine } = await creerContexteTest();

    const creation = await app.request(
      "/api/projets",
      json({ mode: "nouveau", parent: racine, nom: "Essai" }),
    );
    expect(creation.status).toBe(201);
    const projet = (await creation.json()) as Projet;
    expect(projet.estDepotGit).toBe(true); // initGit vaut true par défaut pour un nouveau projet

    const liste = (await (await app.request("/api/projets")).json()) as Projet[];
    expect(liste.map((p) => p.id)).toEqual([projet.id]);
    expect((await app.request(`/api/projets/${projet.id}`)).status).toBe(200);

    expect((await app.request(`/api/projets/${projet.id}`, { method: "DELETE" })).status).toBe(204);
    expect((await app.request(`/api/projets/${projet.id}`)).status).toBe(404);
  });

  it("renvoie des erreurs explicites", async () => {
    const { app } = await creerContexteTest();

    const invalide = await app.request("/api/projets", json({ mode: "nouveau", nom: "X" }));
    expect(invalide.status).toBe(422);
    expect(((await invalide.json()) as ErreurApi).erreur.code).toBe("requete_invalide");

    const pasJson = await app.request("/api/projets", { method: "POST", body: "{" });
    expect(((await pasJson.json()) as ErreurApi).erreur.code).toBe("json_invalide");

    const absent = await app.request(
      "/api/projets",
      json({ mode: "existant", chemin: "/nexiste/pas" }),
    );
    expect(absent.status).toBe(404);
    expect(((await absent.json()) as ErreurApi).erreur.code).toBe("dossier_introuvable");
  });
});

describe("flux SSE /api/evenements", () => {
  it("relaie au navigateur les événements du bus", async () => {
    const { app, racine } = await creerContexteTest();
    const controleur = new AbortController();
    const res = await app.request("/api/evenements", { signal: controleur.signal });
    expect(res.headers.get("content-type")).toContain("text/event-stream");

    const lecteur = res.body?.getReader();
    if (!lecteur) throw new Error("pas de corps");
    const decodeur = new TextDecoder();
    let recu = "";
    const lireJusqua = async (motif: string) => {
      while (!recu.includes(motif)) {
        const { value, done } = await lecteur.read();
        if (done) throw new Error(`flux terminé avant « ${motif} »`);
        recu += decodeur.decode(value);
      }
    };

    await lireJusqua("event: connecte");
    await app.request(
      "/api/projets",
      json({ mode: "nouveau", parent: racine, nom: "Direct", initGit: false }),
    );
    await lireJusqua("event: evenement");
    await lireJusqua("\n\n");

    const ligneData = recu
      .split("\n")
      .find((l) => l.startsWith("data: ") && l.includes("projet.ajoute"));
    const evenement = JSON.parse(ligneData?.slice(6) ?? "null") as Evenement;
    expect(evenement.type).toBe("projet.ajoute");
    controleur.abort();
  });
});
