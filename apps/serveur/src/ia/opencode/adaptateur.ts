/**
 * Adaptateur opencode (S1-08, conception §12.2).
 *
 * - un seul `opencode serve`, lancé par l'orchestrateur avec une configuration générée ;
 * - un seul abonnement au flux **global** d'événements, qui couvre tous les dossiers ;
 * - chaque session travaille dans le dossier d'un projet ;
 * - le modèle et le contexte composé sont passés à chaque message.
 */
import { createServer } from "node:net";
import type { AgentResolu, EtatFournisseurIA, EvenementIA, RefSession } from "@monequipe/commun";
import {
  createOpencodeClient,
  createOpencodeServer,
  type OpencodeClient,
} from "@opencode-ai/sdk/v2";
import { ErreurMetier } from "../../erreurs";
import type { DefinitionEquipe, Envoi, FournisseurIA } from "../fournisseur";
import { genererConfiguration, nomAgentOpencode } from "./configuration";
import { TraducteurEvenements } from "./evenements";

export interface OptionsOpencode {
  /** Port d'`opencode serve` ; par défaut, un port libre. */
  port?: number;
  /** Délai maximal de démarrage. */
  delaiDemarrageMs?: number;
}

/** Demande au système un port TCP libre sur 127.0.0.1 (opencode ignore `--port=0`). */
export function portLibre(): Promise<number> {
  return new Promise((resolve, reject) => {
    const serveur = createServer();
    serveur.unref();
    serveur.on("error", reject);
    serveur.listen(0, "127.0.0.1", () => {
      const adresse = serveur.address();
      serveur.close(() =>
        typeof adresse === "object" && adresse
          ? resolve(adresse.port)
          : reject(new Error("port introuvable")),
      );
    });
  });
}

function detailErreur(erreur: unknown): string {
  const e = erreur as { name?: string; data?: { message?: string } } | undefined;
  return e?.data?.message ?? e?.name ?? JSON.stringify(erreur);
}

export class FournisseurOpencode implements FournisseurIA {
  private serveur?: { url: string; close(): void };
  private clientCourant?: OpencodeClient;
  private flux?: AbortController;
  private etatCourant: EtatFournisseurIA = { etat: "arrete" };
  private configurationCourante?: string;
  private readonly ecouteurs = new Set<(e: EvenementIA) => void>();
  private traducteur = new TraducteurEvenements();

  /** Sessions en train de travailler : on ne redémarre pas sous leurs pieds. */
  private readonly occupees = new Set<string>();
  private redemarrageEnAttente?: DefinitionEquipe;
  /** Démarrages, arrêts et redémarrages s'exécutent un par un. */
  private operations: Promise<unknown> = Promise.resolve();

  constructor(private readonly options: OptionsOpencode = {}) {}

  etat(): EtatFournisseurIA {
    return this.etatCourant;
  }

  demarrer(definition: DefinitionEquipe): Promise<void> {
    return this.enSerie(() => this.lancer(definition));
  }

  reconfigurer(definition: DefinitionEquipe): Promise<void> {
    return this.enSerie(async () => {
      if (!this.serveur) return this.lancer(definition);
      if (JSON.stringify(genererConfiguration(definition)) === this.configurationCourante) {
        this.redemarrageEnAttente = undefined;
        return;
      }
      if (this.occupees.size > 0) {
        // Appliqué dès que la dernière session occupée aura fini (voir `diffuser`).
        this.redemarrageEnAttente = definition;
        return;
      }
      await this.relancer(definition);
    });
  }

  arreter(): Promise<void> {
    return this.enSerie(async () => this.couper());
  }

  async creerSession(agent: AgentResolu, dossier: string, titre: string): Promise<RefSession> {
    const r = await (await this.client()).session.create({
      directory: dossier,
      title: titre,
      agent: nomAgentOpencode(agent.id),
    });
    if (!r.data) throw this.erreurAppel("création de session", r.error);
    return { id: r.data.id, dossier };
  }

  async sessionExiste(session: RefSession): Promise<boolean> {
    const r = await (await this.client()).session.get({
      sessionID: session.id,
      directory: session.dossier,
    });
    if (r.data) return true;
    if (r.response?.status === 404) return false;
    throw this.erreurAppel("lecture de session", r.error);
  }

  async envoyer(session: RefSession, envoi: Envoi): Promise<void> {
    const { agent } = envoi;
    if (!agent.modele) {
      throw new ErreurMetier(
        "modele_non_configure",
        `${agent.nom} n'a pas de modèle : choisis-en un dans ses paramètres, ou associe un modèle à la gamme « ${agent.choixModele} ».`,
        409,
      );
    }
    const client = await this.client();
    this.occupees.add(session.id);
    const r = await client.session.promptAsync({
      sessionID: session.id,
      directory: session.dossier,
      agent: nomAgentOpencode(agent.id),
      model: { providerID: agent.modele.fournisseur, modelID: agent.modele.modele },
      system: envoi.contexte,
      parts: [{ type: "text", text: envoi.message }],
    });
    if (r.error) {
      this.occupees.delete(session.id);
      throw this.erreurAppel("envoi du message", r.error);
    }
  }

  async interrompre(session: RefSession): Promise<void> {
    const r = await (await this.client()).session.abort({
      sessionID: session.id,
      directory: session.dossier,
    });
    if (r.error) throw this.erreurAppel("interruption", r.error);
  }

  abonner(ecouteur: (e: EvenementIA) => void): () => void {
    this.ecouteurs.add(ecouteur);
    return () => this.ecouteurs.delete(ecouteur);
  }

  // ── Interne ─────────────────────────────────────────────────────────────────

  private enSerie<T>(operation: () => Promise<T>): Promise<T> {
    const suite = this.operations.then(operation, operation);
    this.operations = suite.catch(() => undefined);
    return suite;
  }

  /** Attend une éventuelle opération en cours (redémarrage) et renvoie le client. */
  private async client(): Promise<OpencodeClient> {
    await this.operations;
    if (!this.clientCourant) {
      const detail = this.etatCourant.etat === "erreur" ? ` (${this.etatCourant.message})` : "";
      throw new ErreurMetier("ia_indisponible", `opencode n'est pas démarré${detail}.`, 503);
    }
    return this.clientCourant;
  }

  private erreurAppel(action: string, erreur: unknown): ErreurMetier {
    return new ErreurMetier("erreur_ia", `opencode, ${action} : ${detailErreur(erreur)}`, 502);
  }

  private async lancer(definition: DefinitionEquipe): Promise<void> {
    const config = genererConfiguration(definition);
    this.etatCourant = { etat: "demarrage" };
    try {
      const port = this.options.port ?? (await portLibre());
      this.serveur = await createOpencodeServer({
        port,
        timeout: this.options.delaiDemarrageMs ?? 30_000,
        config,
      });
    } catch (e) {
      const message =
        (e as NodeJS.ErrnoException).code === "ENOENT"
          ? "la commande opencode est introuvable (est-elle installée et dans le PATH ?)"
          : (e as Error).message;
      this.etatCourant = { etat: "erreur", message };
      throw new ErreurMetier(
        "ia_indisponible",
        `Impossible de démarrer opencode : ${message}`,
        503,
      );
    }
    this.clientCourant = createOpencodeClient({ baseUrl: this.serveur.url });
    this.configurationCourante = JSON.stringify(config);
    this.redemarrageEnAttente = undefined;
    this.ecouter(this.clientCourant);
    this.etatCourant = { etat: "pret", url: this.serveur.url };
  }

  private couper(): void {
    this.flux?.abort();
    this.flux = undefined;
    this.serveur?.close();
    this.serveur = undefined;
    this.clientCourant = undefined;
    this.configurationCourante = undefined;
    this.occupees.clear();
    this.etatCourant = { etat: "arrete" };
  }

  private async relancer(definition: DefinitionEquipe): Promise<void> {
    this.couper();
    // Laisse le temps au processus précédent de libérer ses ressources.
    await new Promise((r) => setTimeout(r, 200));
    await this.lancer(definition);
  }

  /** Lit le flux global jusqu'à l'arrêt ; le client SSE se reconnecte de lui-même. */
  private ecouter(client: OpencodeClient): void {
    const controle = new AbortController();
    this.flux = controle;
    this.traducteur = new TraducteurEvenements();
    void (async () => {
      while (!controle.signal.aborted) {
        try {
          const { stream } = await client.global.event({ signal: controle.signal });
          for await (const evenement of stream) {
            for (const e of this.traducteur.traduire(evenement)) this.diffuser(e);
          }
        } catch {
          // Coupure du flux : on se réabonne, sauf si l'arrêt est demandé.
        }
        if (!controle.signal.aborted) await new Promise((r) => setTimeout(r, 500));
      }
    })();
  }

  private diffuser(evenement: EvenementIA): void {
    if (evenement.type === "statut" && evenement.etat === "occupe")
      this.occupees.add(evenement.session);
    if (evenement.type === "fin") this.occupees.delete(evenement.session);

    for (const ecouteur of this.ecouteurs) {
      try {
        ecouteur(evenement);
      } catch (e) {
        console.error("Écouteur d'événements IA en erreur :", e);
      }
    }

    const enAttente = this.redemarrageEnAttente;
    if (evenement.type === "fin" && enAttente && this.occupees.size === 0) {
      void this.reconfigurer(enAttente).catch((e) => console.error("Redémarrage d'opencode :", e));
    }
  }
}
