/**
 * Traduction du flux d'événements d'opencode en `EvenementIA` (conception §12.2).
 * Le flux d'opencode contient beaucoup d'événements sans intérêt pour nous (catalogue,
 * LSP, plugins…) : tout ce qui n'est pas traduit est ignoré.
 */
import type { EvenementIA } from "@monequipe/commun";
import type { AssistantMessage, GlobalEvent, Part } from "@opencode-ai/sdk/v2";

/** Outils d'opencode qui créent ou modifient le fichier de leur champ `filePath`. */
const OUTILS_ECRITURE = new Set(["write", "edit"]);

/**
 * Fichiers écrits par un appel d'outil terminé. Selon le modèle, opencode écrit avec
 * `write` / `edit` (chemin dans l'entrée) ou avec `apply_patch` (modèles OpenAI :
 * chemins dans `metadata.files`, constaté sur opencode 1.19.6).
 */
function fichiersEcrits(part: Extract<Part, { type: "tool" }>): string[] | undefined {
  const chemin = part.state.input.filePath;
  if (OUTILS_ECRITURE.has(part.tool) && typeof chemin === "string") return [chemin];
  const metadata = "metadata" in part.state ? part.state.metadata : undefined;
  const fichiers = (metadata as { files?: { filePath?: unknown }[] } | undefined)?.files;
  if (!Array.isArray(fichiers)) return undefined;
  const chemins = fichiers.flatMap((f) => (typeof f?.filePath === "string" ? [f.filePath] : []));
  return chemins.length > 0 ? chemins : undefined;
}

/** Ensemble borné : on oublie les plus anciennes entrées au-delà de `taille`. */
class MemoireBornee<V> {
  private readonly valeurs = new Map<string, V>();
  constructor(private readonly taille = 5000) {}
  get(cle: string) {
    return this.valeurs.get(cle);
  }
  set(cle: string, valeur: V) {
    this.valeurs.delete(cle);
    this.valeurs.set(cle, valeur);
    if (this.valeurs.size > this.taille) {
      const plusAncienne = this.valeurs.keys().next().value;
      if (plusAncienne !== undefined) this.valeurs.delete(plusAncienne);
    }
  }
}

function messageErreur(erreur: unknown): { nom: string; message: string } {
  const e = erreur as { name?: string; data?: { message?: string } } | undefined;
  return {
    nom: e?.name ?? "Erreur",
    message: e?.data?.message ?? "Erreur inconnue de l'outil d'IA",
  };
}

export class TraducteurEvenements {
  /** Type de chaque partie de message, pour ne diffuser que les deltas de texte. */
  private readonly typesParties = new MemoireBornee<Part["type"]>();
  /** Dernier état diffusé de chaque appel d'outil, pour éviter les doublons. */
  private readonly etatsOutils = new MemoireBornee<string>();
  private readonly messagesTermines = new MemoireBornee<true>();
  private readonly statuts = new MemoireBornee<string>();

  traduire(evenement: GlobalEvent): EvenementIA[] {
    const e = evenement.payload;
    switch (e.type) {
      case "message.part.updated":
        return this.partie(e.properties.part);

      case "message.part.delta": {
        const p = e.properties;
        if (p.field !== "text" || this.typesParties.get(p.partID) !== "text") return [];
        return [
          {
            type: "texte",
            session: p.sessionID,
            messageId: p.messageID,
            partieId: p.partID,
            delta: p.delta,
          },
        ];
      }

      case "message.updated": {
        const info = e.properties.info;
        if (info.role !== "assistant" || !info.time.completed) return [];
        if (this.messagesTermines.get(info.id)) return [];
        this.messagesTermines.set(info.id, true);
        return [messageTermine(info)];
      }

      case "session.status": {
        const { sessionID: session, status } = e.properties;
        // opencode répète « busy » à chaque étape : on ne diffuse que les changements.
        const precedent = this.statuts.get(session);
        this.statuts.set(session, status.type);
        if (status.type === "idle") return [{ type: "fin", session }];
        if (status.type === "busy") {
          return precedent === "busy" ? [] : [{ type: "statut", session, etat: "occupe" }];
        }
        return [
          {
            type: "statut",
            session,
            etat: "reessai",
            tentative: status.attempt,
            motif: status.message,
          },
        ];
      }

      case "session.error":
        return [
          {
            type: "erreur",
            ...(e.properties.sessionID ? { session: e.properties.sessionID } : {}),
            ...messageErreur(e.properties.error),
          },
        ];

      case "permission.asked": {
        const p = e.properties;
        return [
          {
            type: "permission",
            session: p.sessionID,
            demandeId: p.id,
            permission: p.permission,
            motifs: p.patterns,
          },
        ];
      }

      default:
        return [];
    }
  }

  private partie(part: Part): EvenementIA[] {
    this.typesParties.set(part.id, part.type);
    if (part.type !== "tool" || part.state.status === "pending") return [];

    const etat =
      part.state.status === "running"
        ? "en_cours"
        : part.state.status === "completed"
          ? "termine"
          : "erreur";
    if (this.etatsOutils.get(part.callID) === etat) return [];
    this.etatsOutils.set(part.callID, etat);

    const fichiers = etat === "termine" ? fichiersEcrits(part) : undefined;
    const titre = "title" in part.state ? part.state.title : undefined;
    return [
      {
        type: "outil",
        session: part.sessionID,
        messageId: part.messageID,
        appelId: part.callID,
        outil: part.tool,
        etat,
        ...(titre ? { titre } : {}),
        ...(fichiers ? { fichiers } : {}),
        ...(part.state.status === "error" ? { erreur: part.state.error } : {}),
      },
    ];
  }
}

function messageTermine(info: AssistantMessage): EvenementIA {
  return {
    type: "message_termine",
    session: info.sessionID,
    messageId: info.id,
    modele: { fournisseur: info.providerID, modele: info.modelID },
    tokens: {
      entree: info.tokens.input,
      sortie: info.tokens.output,
      raisonnement: info.tokens.reasoning,
      cacheLu: info.tokens.cache.read,
      cacheEcrit: info.tokens.cache.write,
    },
    cout: info.cost,
    ...(info.error ? { erreur: messageErreur(info.error) } : {}),
  };
}
