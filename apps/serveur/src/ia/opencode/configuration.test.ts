import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { cheminCatalogueParDefaut, creerDepot } from "../../equipe/depot";
import { Registre } from "../../equipe/registre";
import {
  genererConfiguration,
  nomAgentOpencode,
  PROMPT_BASE,
  permissionsAgent,
} from "./configuration";

let registre: Registre;

beforeAll(async () => {
  const depot = join(await mkdtemp(join(tmpdir(), "monequipe-config-oc-")), "equipe");
  await creerDepot(depot, cheminCatalogueParDefaut());
  registre = await Registre.charger(depot);
});

describe("permissionsAgent", () => {
  it("interdit tout d'abord, puis ouvre seulement les outils de la classe", () => {
    const p = permissionsAgent(registre.agent("developpeur-backend"), registre.equipe);
    expect(Object.keys(p)[0]).toBe("*");
    expect(p["*"]).toBe("deny");
    for (const cle of ["read", "list", "glob", "grep", "edit", "bash", "webfetch", "websearch"]) {
      expect(p[cle], cle).toBeDefined();
    }
    expect(p.task).toBeUndefined();
    expect(p.external_directory).toBe("ask");
    expect(p.doom_loop).toBe("ask");
  });

  it("limite l'écriture du master à .monequipe/ et docs/, sans shell", () => {
    const p = permissionsAgent(registre.agent("master"), registre.equipe);
    expect(p.edit).toEqual({ "*": "deny", ".monequipe/*": "allow", "docs/*": "allow" });
    expect(p.bash).toBeUndefined();
    expect(p.webfetch).toBeUndefined();
  });

  it("fait confirmer les commandes dangereuses, la règle générale d'abord", () => {
    const p = permissionsAgent(registre.agent("devops"), registre.equipe);
    const bash = p.bash as Record<string, string>;
    expect(Object.keys(bash)[0]).toBe("*");
    expect(bash["*"]).toBe("allow");
    expect(bash["rm -rf*"]).toBe("ask");
    expect(bash["git push*"]).toBe("ask");
  });

  it("garde la protection des fichiers .env en lecture", () => {
    const p = permissionsAgent(registre.agent("analyste"), registre.equipe);
    expect(p.read).toMatchObject({ "*": "allow", "*.env": "ask" });
  });

  it("traduit la permission hors projet de l'agent", () => {
    const agent = {
      ...registre.agent("analyste"),
      permissions: { hors_projet: "autoriser" as const },
    };
    expect(permissionsAgent(agent, registre.equipe).external_directory).toBe("allow");
  });
});

describe("genererConfiguration", () => {
  it("produit un agent opencode par agent de l'équipe, préfixé", () => {
    const config = genererConfiguration({
      agents: registre.listerAgents(),
      equipe: registre.equipe,
    });
    const agents = config.agent ?? {};
    expect(Object.keys(agents)).toHaveLength(14);
    const master = agents[nomAgentOpencode("master")];
    expect(master).toMatchObject({
      mode: "primary",
      prompt: PROMPT_BASE,
      temperature: 0.3,
      steps: 30,
    });
    expect(config.autoupdate).toBe(false);
  });

  it("ne dépend pas du modèle : en changer ne redémarre pas opencode", () => {
    const agent = registre.agent("sre");
    const config = (modele: string) =>
      JSON.stringify(
        genererConfiguration({
          agents: [{ ...agent, modele: { fournisseur: "openai", modele } }],
          equipe: registre.equipe,
        }),
      );
    expect(config("gpt-5.6-luna")).toBe(config("gpt-6-sol"));
  });

  it("est déterministe (sert à savoir s'il faut redémarrer)", () => {
    const def = { agents: registre.listerAgents(), equipe: registre.equipe };
    expect(JSON.stringify(genererConfiguration(def))).toBe(
      JSON.stringify(genererConfiguration(def)),
    );
  });
});
