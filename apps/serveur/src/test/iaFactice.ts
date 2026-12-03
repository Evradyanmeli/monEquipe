import type { AgentResolu, EvenementIA, RefSession } from "@monequipe/commun";
import type { Envoi, FournisseurIA } from "../ia/fournisseur";

/**
 * Outil d'IA factice pour les tests : enregistre les appels, et laisse le test
 * jouer les événements d'une réponse avec `emettre`.
 */
export class IAFactice implements FournisseurIA {
  readonly sessionsCreees: { agent: string; dossier: string; titre: string }[] = [];
  readonly envois: { session: RefSession; envoi: Envoi }[] = [];
  readonly interruptions: RefSession[] = [];
  /** Sessions qu'« opencode » connaît encore. */
  readonly sessions = new Set<string>();
  /** Erreur levée par le prochain `envoyer`. */
  erreurEnvoi?: Error;
  private readonly ecouteurs = new Set<(e: EvenementIA) => void>();
  private compteur = 0;

  etat() {
    return { etat: "pret" as const, url: "http://factice" };
  }
  async demarrer() {}
  async reconfigurer() {}
  async arreter() {}

  async creerSession(agent: AgentResolu, dossier: string, titre: string): Promise<RefSession> {
    const id = `ses_${++this.compteur}`;
    this.sessions.add(id);
    this.sessionsCreees.push({ agent: agent.id, dossier, titre });
    return { id, dossier };
  }
  async sessionExiste(session: RefSession) {
    return this.sessions.has(session.id);
  }
  async envoyer(session: RefSession, envoi: Envoi) {
    const erreur = this.erreurEnvoi;
    this.erreurEnvoi = undefined;
    if (erreur) throw erreur;
    this.envois.push({ session, envoi });
  }
  async interrompre(session: RefSession) {
    this.interruptions.push(session);
  }

  async fournisseurs() {
    return [];
  }
  async modeles() {
    return [];
  }
  async connecter(): Promise<never> {
    throw new Error("non prévu dans ce test");
  }
  async deconnecter(): Promise<never> {
    throw new Error("non prévu dans ce test");
  }

  abonner(ecouteur: (e: EvenementIA) => void) {
    this.ecouteurs.add(ecouteur);
    return () => this.ecouteurs.delete(ecouteur);
  }

  /** Joue des événements, comme s'ils venaient d'opencode. */
  emettre(...evenements: EvenementIA[]) {
    for (const e of evenements) for (const ecouteur of this.ecouteurs) ecouteur(e);
  }

  /** Session du dernier message envoyé. */
  get derniereSession(): string {
    const s = this.envois.at(-1)?.session.id;
    if (!s) throw new Error("aucun message envoyé");
    return s;
  }
}
