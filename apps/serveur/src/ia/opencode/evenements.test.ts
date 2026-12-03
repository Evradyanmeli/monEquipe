import type { GlobalEvent } from "@opencode-ai/sdk/v2";
import { describe, expect, it } from "vitest";
import { TraducteurEvenements } from "./evenements";

const evt = (type: string, properties: object) =>
  ({ directory: "/projet", payload: { id: "evt", type, properties } }) as unknown as GlobalEvent;

const partieTexte = (id: string) =>
  evt("message.part.updated", {
    sessionID: "s1",
    time: 0,
    part: { id, sessionID: "s1", messageID: "m1", type: "text", text: "" },
  });

const partieOutil = (status: string, extra: object = {}) =>
  evt("message.part.updated", {
    sessionID: "s1",
    time: 0,
    part: {
      id: "p-outil",
      sessionID: "s1",
      messageID: "m1",
      type: "tool",
      callID: "appel-1",
      tool: "write",
      state: {
        status,
        input: { filePath: "/projet/bonjour.txt" },
        time: { start: 0, end: 1 },
        ...extra,
      },
    },
  });

const assistant = (completed?: number, extra: object = {}) =>
  evt("message.updated", {
    sessionID: "s1",
    info: {
      id: "m1",
      sessionID: "s1",
      role: "assistant",
      time: { created: 0, ...(completed ? { completed } : {}) },
      providerID: "openai",
      modelID: "gpt-5.6-luna",
      cost: 0.0012,
      tokens: { input: 100, output: 20, reasoning: 5, cache: { read: 800, write: 0 } },
      ...extra,
    },
  });

describe("TraducteurEvenements", () => {
  it("diffuse les morceaux de texte, mais pas ceux du raisonnement", () => {
    const t = new TraducteurEvenements();
    t.traduire(partieTexte("p-texte"));
    t.traduire(
      evt("message.part.updated", {
        sessionID: "s1",
        time: 0,
        part: { id: "p-raison", sessionID: "s1", messageID: "m1", type: "reasoning", text: "" },
      }),
    );
    const delta = (partID: string) =>
      t.traduire(
        evt("message.part.delta", {
          sessionID: "s1",
          messageID: "m1",
          partID,
          field: "text",
          delta: "Bon",
        }),
      );
    expect(delta("p-texte")).toEqual([
      { type: "texte", session: "s1", messageId: "m1", partieId: "p-texte", delta: "Bon" },
    ]);
    expect(delta("p-raison")).toEqual([]);
  });

  it("suit un appel d'outil sans doublon et donne le fichier écrit", () => {
    const t = new TraducteurEvenements();
    expect(t.traduire(partieOutil("pending"))).toEqual([]);
    expect(t.traduire(partieOutil("running"))).toMatchObject([{ type: "outil", etat: "en_cours" }]);
    expect(t.traduire(partieOutil("running"))).toEqual([]);
    expect(t.traduire(partieOutil("completed", { title: "bonjour.txt", output: "" }))).toEqual([
      {
        type: "outil",
        session: "s1",
        messageId: "m1",
        appelId: "appel-1",
        outil: "write",
        etat: "termine",
        titre: "bonjour.txt",
        fichiers: ["/projet/bonjour.txt"],
      },
    ]);
  });

  it("signale un outil en erreur", () => {
    const t = new TraducteurEvenements();
    expect(t.traduire(partieOutil("error", { error: "refusé" }))).toMatchObject([
      { etat: "erreur", erreur: "refusé" },
    ]);
  });

  it("émet la consommation d'un message une seule fois, quand il est terminé", () => {
    const t = new TraducteurEvenements();
    expect(t.traduire(assistant())).toEqual([]);
    expect(t.traduire(assistant(5))).toEqual([
      {
        type: "message_termine",
        session: "s1",
        messageId: "m1",
        modele: { fournisseur: "openai", modele: "gpt-5.6-luna" },
        tokens: { entree: 100, sortie: 20, raisonnement: 5, cacheLu: 800, cacheEcrit: 0 },
        cout: 0.0012,
      },
    ]);
    expect(t.traduire(assistant(6))).toEqual([]);
  });

  it("remonte l'erreur d'un modèle refusé", () => {
    const t = new TraducteurEvenements();
    const [e] = t.traduire(
      assistant(5, {
        error: { name: "APIError", data: { message: "model not supported", isRetryable: false } },
      }),
    );
    expect(e).toMatchObject({ erreur: { nom: "APIError", message: "model not supported" } });
  });

  it("traduit les états de session : occupé, nouvel essai (quota), fin", () => {
    const t = new TraducteurEvenements();
    const statut = (status: object) =>
      t.traduire(evt("session.status", { sessionID: "s1", status }));
    expect(statut({ type: "busy" })).toEqual([{ type: "statut", session: "s1", etat: "occupe" }]);
    expect(statut({ type: "busy" })).toEqual([]);
    expect(statut({ type: "retry", attempt: 3, message: "free_tier_limit", next: 0 })).toEqual([
      { type: "statut", session: "s1", etat: "reessai", tentative: 3, motif: "free_tier_limit" },
    ]);
    expect(statut({ type: "idle" })).toEqual([{ type: "fin", session: "s1" }]);
  });

  it("traduit erreurs de session et demandes de permission, ignore le reste", () => {
    const t = new TraducteurEvenements();
    expect(
      t.traduire(
        evt("session.error", {
          sessionID: "s1",
          error: { name: "MessageAbortedError", data: { message: "Aborted" } },
        }),
      ),
    ).toEqual([{ type: "erreur", session: "s1", nom: "MessageAbortedError", message: "Aborted" }]);
    expect(
      t.traduire(
        evt("permission.asked", {
          id: "perm-1",
          sessionID: "s1",
          permission: "bash",
          patterns: ["rm -rf build"],
          metadata: {},
          always: [],
        }),
      ),
    ).toEqual([
      {
        type: "permission",
        session: "s1",
        demandeId: "perm-1",
        permission: "bash",
        motifs: ["rm -rf build"],
      },
    ]);
    expect(t.traduire(evt("catalog.updated", {}))).toEqual([]);
    expect(t.traduire(evt("server.connected", {}))).toEqual([]);
  });

  it("donne les fichiers écrits par apply_patch (modèles OpenAI)", () => {
    const t = new TraducteurEvenements();
    const [e] = t.traduire(
      evt("message.part.updated", {
        sessionID: "s1",
        time: 0,
        part: {
          id: "p-patch",
          sessionID: "s1",
          messageID: "m1",
          type: "tool",
          callID: "appel-patch",
          tool: "apply_patch",
          state: {
            status: "completed",
            input: {
              patchText: "*** Begin Patch\n*** Add File: bonjour.txt\n+salut\n*** End Patch",
            },
            output: "",
            title: "Success. Updated the following files:\nA bonjour.txt",
            metadata: {
              files: [
                { filePath: "/projet/bonjour.txt", relativePath: "bonjour.txt", type: "add" },
                { filePath: "/projet/src/a.ts", relativePath: "src/a.ts", type: "update" },
              ],
            },
            time: { start: 0, end: 1 },
          },
        },
      }),
    );
    expect(e).toMatchObject({
      outil: "apply_patch",
      fichiers: ["/projet/bonjour.txt", "/projet/src/a.ts"],
    });
  });
});
