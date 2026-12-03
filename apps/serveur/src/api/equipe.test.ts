import { join } from "node:path";
import type { AgentResolu, Classe, ErreurApi } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import type { EtatEquipe } from "../equipe/serviceEquipe";
import { creerContexteTest } from "../test/contexte";

const envoyer = (method: string, corps: unknown) => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(corps),
});

describe("API équipe, agents et classes", () => {
  it("parcours complet : créer l'équipe, régler une gamme, ajouter et régler un agent", async () => {
    const { app, racine } = await creerContexteTest();

    const avant = (await (await app.request("/api/equipe")).json()) as EtatEquipe;
    expect(avant.configuree).toBe(false);
    const sansEquipe = await app.request("/api/agents");
    expect(sansEquipe.status).toBe(409);
    expect(((await sansEquipe.json()) as ErreurApi).erreur.code).toBe("equipe_non_configuree");

    const creation = await app.request(
      "/api/equipe",
      envoyer("POST", { mode: "creer", chemin: join(racine, "equipe") }),
    );
    expect(creation.status).toBe(201);

    const gammes = await app.request(
      "/api/equipe/gammes",
      envoyer("PUT", { moyen: "openai/gpt-5.6-luna" }),
    );
    expect(await gammes.json()).toMatchObject({ moyen: "openai/gpt-5.6-luna", puissant: null });

    const classes = (await (await app.request("/api/classes")).json()) as Classe[];
    expect(classes).toHaveLength(14);

    const nouvel = await app.request(
      "/api/agents",
      envoyer("POST", { classe: "analyste", nom: "Inès" }),
    );
    expect(nouvel.status).toBe(201);
    const ines = (await nouvel.json()) as AgentResolu;
    expect(ines.modele).toEqual({ fournisseur: "openai", modele: "gpt-5.6-luna" });

    const regle = await app.request(
      `/api/agents/${ines.id}`,
      envoyer("PATCH", { surcharges: { modele: "opencode/deepseek-v4.1-flash-free" } }),
    );
    expect(((await regle.json()) as AgentResolu).surcharges).toEqual(["modele"]);

    const historique = (await (await app.request("/api/equipe/historique")).json()) as {
      message: string;
    }[];
    expect(historique.map((c) => c.message).slice(0, 3)).toEqual([
      "agent(ines): réglages",
      "agent(ines): création (classe analyste)",
      "equipe: gammes de modèles (moyen → openai/gpt-5.6-luna)",
    ]);
  });

  it("renvoie 422 avec un message lisible pour des données invalides", async () => {
    const { app, racine } = await creerContexteTest();
    await app.request(
      "/api/equipe",
      envoyer("POST", { mode: "creer", chemin: join(racine, "equipe") }),
    );

    const gamme = await app.request("/api/equipe/gammes", envoyer("PUT", { moyen: "gpt" }));
    expect(gamme.status).toBe(422);
    expect(((await gamme.json()) as ErreurApi).erreur.message).toContain("fournisseur/modèle");

    const temperature = await app.request(
      "/api/classes/sre",
      envoyer("PUT", { config: { temperature: 5 } }),
    );
    expect(temperature.status).toBe(422);
  });
});
