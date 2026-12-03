import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Evenement } from "@monequipe/commun";
import { describe, expect, it } from "vitest";
import { ConfigLocale } from "../config/configLocale";
import { BusEvenements } from "../evenements/bus";
import { existe } from "../fs/fichiers";
import { git } from "../git/git";
import { creerContexteTest } from "../test/contexte";
import { cheminCatalogueParDefaut, TAG_INITIAL } from "./depot";
import { ServiceEquipe, versIdentifiant } from "./serviceEquipe";

async function equipeCreee() {
  const ctx = await creerContexteTest();
  const evenements: Evenement[] = [];
  ctx.deps.bus.abonner((e) => evenements.push(e));
  const chemin = join(ctx.racine, "equipe");
  await ctx.deps.equipe.creerEquipe(chemin);
  const dernierCommit = () => git(chemin, "log", "-1", "--format=%s");
  return { ...ctx, equipe: ctx.deps.equipe, chemin, evenements, dernierCommit };
}

describe("versIdentifiant", () => {
  it.each([
    ["Léa", "lea"],
    ["Dev Front n°2", "dev-front-n-2"],
    ["!!!", "agent"],
  ])("%s → %s", (nom, id) => expect(versIdentifiant(nom)).toBe(id));
});

describe("dépôt d'équipe", () => {
  it("n'est pas configuré au départ et le dit clairement", async () => {
    const { deps } = await creerContexteTest();
    expect(deps.equipe.etat().configuree).toBe(false);
    expect(() => deps.equipe.listerAgents()).toThrow(/Aucune équipe/);
  });

  it("création : catalogue copié, git initialisé, tag initial, chemin mémorisé", async () => {
    const { equipe, chemin, config, evenements } = await equipeCreee();
    expect(equipe.etat()).toMatchObject({ configuree: true, chemin, classes: 14, agents: 14 });
    expect(await git(chemin, "tag")).toBe(TAG_INITIAL);
    expect(await git(chemin, "status", "--porcelain")).toBe("");
    expect(config.valeurs.depotEquipe).toBe(chemin);
    expect(evenements.at(-1)).toMatchObject({ type: "equipe.modifiee", cible: "depot" });
  });

  it("refuse de créer une deuxième équipe", async () => {
    const { equipe, racine } = await equipeCreee();
    await expect(equipe.creerEquipe(join(racine, "autre"))).rejects.toMatchObject({
      code: "equipe_deja_configuree",
    });
  });

  it("clonage sur un « nouveau PC » : on retrouve les agents et leurs réglages", async () => {
    const { equipe, chemin } = await equipeCreee();
    await equipe.creerAgent({ classe: "analyste", nom: "Analyste 2" });

    const nouveauPc = await creerContexteTest();
    const clone = join(nouveauPc.racine, "equipe-clonee");
    await nouveauPc.deps.equipe.clonerEquipe(chemin, clone);
    expect(nouveauPc.deps.equipe.agent("analyste-2").classe.id).toBe("analyste");
  });

  it("refuse de cloner un dépôt qui n'est pas une équipe, et nettoie", async () => {
    const ctx = await creerContexteTest();
    const autreDepot = join(ctx.racine, "autre");
    await ctx.deps.projets.creer(ctx.racine, "autre", true);
    await git(
      autreDepot,
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@t",
      "commit",
      "--allow-empty",
      "-qm",
      "x",
    );
    const destination = join(ctx.racine, "clone");
    await expect(ctx.deps.equipe.clonerEquipe(autreDepot, destination)).rejects.toMatchObject({
      code: "depot_invalide",
    });
    expect(await existe(destination)).toBe(false);
  });

  it("au démarrage, un dépôt cassé est signalé sans faire tomber le serveur", async () => {
    const { chemin, config } = await equipeCreee();
    await writeFile(join(chemin, "equipe.json"), "{}");
    const service = new ServiceEquipe(
      await ConfigLocale.charger(join(config.fichier, "..")),
      new BusEvenements(),
      cheminCatalogueParDefaut(),
    );
    await service.initialiser();
    expect(service.etat().configuree).toBe(false);
    expect(service.etat().probleme).toContain("equipe.json");
  });
});

describe("agents", () => {
  it("crée un deuxième agent d'une classe avec un identifiant libre, et commite", async () => {
    const { equipe, dernierCommit, evenements } = await equipeCreee();
    const agent = await equipe.creerAgent({
      classe: "analyste",
      nom: "Analyste",
      specialisation: "Paiement en ligne",
    });
    expect(agent.id).toBe("analyste-2"); // « analyste » est déjà pris par l'agent par défaut
    expect(agent.classe.id).toBe("analyste");
    expect(agent.specialisation).toBe("Paiement en ligne");
    expect(await dernierCommit()).toBe("agent(analyste-2): création (classe analyste)");
    expect(evenements.at(-1)).toMatchObject({
      type: "equipe.modifiee",
      cible: "agent",
      cibleId: "analyste-2",
    });
  });

  it("refuse une classe inconnue", async () => {
    const { equipe } = await equipeCreee();
    await expect(equipe.creerAgent({ classe: "astronaute", nom: "X" })).rejects.toMatchObject({
      code: "classe_inconnue",
    });
  });

  it("modifie les réglages, puis revient aux valeurs de la classe", async () => {
    const { equipe, dernierCommit } = await equipeCreee();
    const modifie = await equipe.modifierAgent("designer-ux-ui", {
      surcharges: { modele: "openai/gpt-6-luna", temperature: 0.9 },
      lecons: "# Leçons\n\n## L-001 · Toujours demander la charte",
    });
    expect(modifie.modele).toEqual({ fournisseur: "openai", modele: "gpt-6-luna" });
    expect(modifie.lecons).toContain("L-001");
    expect(await dernierCommit()).toBe("agent(designer-ux-ui): réglages, leçons");

    const reinitialise = await equipe.modifierAgent("designer-ux-ui", { surcharges: {} });
    expect(reinitialise.temperature).toBe(0.6);
    expect(reinitialise.surcharges).toEqual([]);
  });

  it("refuse un modèle mal formé sans rien écrire", async () => {
    const { equipe, chemin } = await equipeCreee();
    const avant = await readFile(join(chemin, "agents/sre.json"), "utf8");
    await expect(
      equipe.modifierAgent("sre", { surcharges: { modele: "pas-de-fournisseur" as never } }),
    ).rejects.toMatchObject({ code: "agent_invalide" });
    expect(await readFile(join(chemin, "agents/sre.json"), "utf8")).toBe(avant);
  });

  it("supprime un agent et ses leçons", async () => {
    const { equipe, chemin, dernierCommit } = await equipeCreee();
    await equipe.modifierAgent("sre", { lecons: "x" });
    await equipe.supprimerAgent("sre");
    expect(await existe(join(chemin, "agents/sre.json"))).toBe(false);
    expect(await existe(join(chemin, "agents/sre.lecons.md"))).toBe(false);
    expect(await dernierCommit()).toBe("agent(sre): suppression");
  });

  it("les modifications lancées en parallèle sont toutes enregistrées", async () => {
    const { equipe, chemin } = await equipeCreee();
    await Promise.all(
      Array.from({ length: 5 }, (_, i) => equipe.creerAgent({ classe: "devops", nom: `Ops ${i}` })),
    );
    expect(equipe.listerAgents()).toHaveLength(19);
    expect(await git(chemin, "status", "--porcelain")).toBe("");
  });
});

describe("classes et gammes", () => {
  it("crée une classe à partir d'une autre, la modifie, refuse de la supprimer si utilisée", async () => {
    const { equipe, dernierCommit } = await equipeCreee();
    const mobile = await equipe.creerClasse({
      id: "developpeur-mobile",
      nom: "Développeur mobile",
      baseeSur: "developpeur-frontend",
    });
    expect(mobile.outils).toContain("shell");
    expect(mobile.ame).toMatch(/^# Développeur mobile/);
    expect(await dernierCommit()).toBe(
      "classe(developpeur-mobile): création à partir de developpeur-frontend",
    );

    const modifiee = await equipe.modifierClasse("developpeur-mobile", {
      config: { temperature: 0.1 },
      ame: "# Développeur mobile\n\n## Mission\nApplications iOS et Android.",
    });
    expect(modifiee.temperature).toBe(0.1);
    expect(await dernierCommit()).toBe("classe(developpeur-mobile): configuration, âme");

    await equipe.creerAgent({ classe: "developpeur-mobile", nom: "Mobile" });
    await expect(equipe.supprimerClasse("developpeur-mobile")).rejects.toMatchObject({
      code: "classe_utilisee",
    });
  });

  it("crée une classe vierge avec un modèle d'âme à compléter", async () => {
    const { equipe } = await equipeCreee();
    const classe = await equipe.creerClasse({ id: "data-engineer", nom: "Data engineer" });
    expect(classe.ame).toContain("## Mission");
    expect(classe.modele).toBe("moyen");
  });

  it("refuse un identifiant de classe invalide ou déjà pris", async () => {
    const { equipe } = await equipeCreee();
    await expect(equipe.creerClasse({ id: "Data Engineer", nom: "X" })).rejects.toMatchObject({
      code: "id_invalide",
    });
    await expect(equipe.creerClasse({ id: "master", nom: "X" })).rejects.toMatchObject({
      code: "classe_existante",
    });
  });

  it("configurer une gamme donne un modèle réel à tous les agents de cette gamme", async () => {
    const { equipe, dernierCommit } = await equipeCreee();
    expect(equipe.agent("analyste").modele).toBeNull();
    await equipe.modifierGammes({ moyen: "openai/gpt-5.6-luna" });
    expect(equipe.agent("analyste").modele).toEqual({
      fournisseur: "openai",
      modele: "gpt-5.6-luna",
    });
    expect(equipe.agent("master").modele).toBeNull(); // gamme « puissant » toujours vide
    expect(await dernierCommit()).toBe("equipe: gammes de modèles (moyen → openai/gpt-5.6-luna)");
  });
});
