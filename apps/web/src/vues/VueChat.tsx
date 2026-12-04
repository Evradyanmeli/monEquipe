/**
 * Chat avec un agent (S1-20, conception §14.2) : historique rechargé à l'ouverture,
 * réponse en direct, outils et fichiers touchés affichés de façon compacte, interruption.
 */
import type { AgentResolu, EtatChat, MessageChat, OutilUtilise, Projet } from "@monequipe/commun";
import { type KeyboardEvent, memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, ErreurClient } from "../api/client";
import {
  appliquerEvenementChat,
  depuisHistorique,
  type EtatVueChat,
  type OutilDirect,
  type ReponseDirecte,
} from "../etat/chat";
import { formaterCout, formaterDuree, formaterTokens } from "../etat/format";
import { markdownEnHtml } from "../etat/markdown";
import { connexion, naviguer, useEtat } from "../etat/react";

const urlChat = (projet: string, agent: string) =>
  `/api/projets/${encodeURIComponent(projet)}/chats/${encodeURIComponent(agent)}`;

const heure = (ts: string) =>
  new Date(ts).toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

const Markdown = memo(function Markdown({ texte }: { texte: string }) {
  // biome-ignore lint/security/noDangerouslySetInnerHtml: HTML nettoyé par DOMPurify (markdownEnHtml)
  return <div className="markdown" dangerouslySetInnerHTML={{ __html: markdownEnHtml(texte) }} />;
});

function Fichiers({ fichiers }: { fichiers: string[] }) {
  if (fichiers.length === 0) return null;
  return (
    <div className="fichiers-touches">
      {fichiers.map((f) => (
        <button
          key={f}
          type="button"
          className="puce-fichier"
          title={`Ouvrir ${f}`}
          onClick={() => naviguer({ type: "fichier", chemin: f })}
        >
          📄 {f}
        </button>
      ))}
    </div>
  );
}

function Outils({ outils }: { outils: (OutilUtilise | OutilDirect)[] }) {
  if (outils.length === 0) return null;
  const icone = (o: OutilUtilise | OutilDirect) =>
    "etat" in o
      ? o.etat === "en_cours"
        ? "⏳"
        : o.etat === "termine"
          ? "✓"
          : "✗"
      : o.ok
        ? "✓"
        : "✗";
  const echecs = outils.filter((o) => ("etat" in o ? o.etat === "erreur" : !o.ok)).length;
  return (
    <details className="outils">
      <summary>
        🔧 {outils.length} outil{outils.length > 1 ? "s" : ""} utilisé{outils.length > 1 ? "s" : ""}
        {echecs > 0 && <span className="texte-erreur-inline"> · {echecs} en échec</span>}
      </summary>
      <ul>
        {outils.map((o, i) => (
          <li key={"appelId" in o ? o.appelId : i} className="outil-ligne">
            <span className="outil-etat">{icone(o)}</span> <code>{o.outil}</code>
            {o.titre && <span className="texte-faible"> {o.titre}</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}

function Message({ m }: { m: MessageChat }) {
  if (m.role === "utilisateur") {
    return (
      <article className="message message-moi">
        <div className="bulle">{m.texte}</div>
        <footer className="message-meta">
          {heure(m.ts)}
          {m.reprise && (
            <span title="La session de l'agent avait été perdue : il a reçu un résumé de la conversation avec ce message.">
              {" "}
              · conversation reprise
            </span>
          )}
        </footer>
      </article>
    );
  }
  const meta = [
    m.modele,
    m.tokens ? formaterTokens(m.tokens) : null,
    m.cout ? formaterCout(m.cout) : null,
    m.dureeMs !== undefined ? formaterDuree(m.dureeMs) : null,
  ].filter(Boolean);
  return (
    <article className="message message-agent">
      {m.texte && <Markdown texte={m.texte} />}
      {m.erreur && <div className="encart-erreur message-erreur">⚠️ {m.erreur}</div>}
      {m.interrompu && <p className="texte-faible">⏹ Réponse interrompue.</p>}
      <Outils outils={m.outils ?? []} />
      <Fichiers fichiers={m.fichiers ?? []} />
      <footer className="message-meta">
        {heure(m.ts)}
        {meta.length > 0 && ` · ${meta.join(" · ")}`}
      </footer>
    </article>
  );
}

function ReponseEnCours({ r }: { r: ReponseDirecte }) {
  const texte = r.parties
    .map((p) => p.texte.trim())
    .filter(Boolean)
    .join("\n\n");
  const outilActif = r.outils.find((o) => o.etat === "en_cours");
  return (
    <article className="message message-agent message-direct" aria-live="polite">
      {texte ? <Markdown texte={texte} /> : <p className="ecrit">L'agent réfléchit</p>}
      <Outils outils={r.outils} />
      <Fichiers fichiers={r.fichiers} />
      <footer className="message-meta">
        {r.reessai
          ? `⏳ ${r.reessai}`
          : outilActif
            ? `⏳ ${outilActif.outil}${outilActif.titre ? ` · ${outilActif.titre}` : ""}`
            : "en train de répondre…"}
      </footer>
    </article>
  );
}

function Saisie({
  enCours,
  bloque,
  envoyer,
  interrompre,
}: {
  enCours: boolean;
  bloque: string | null;
  envoyer: (texte: string) => Promise<boolean>;
  interrompre: () => void;
}) {
  const [texte, setTexte] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const zone = useRef<HTMLTextAreaElement>(null);

  // La zone de saisie grandit avec le texte (jusqu'à une limite).
  // biome-ignore lint/correctness/useExhaustiveDependencies: recalcul à chaque changement de texte
  useLayoutEffect(() => {
    const el = zone.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [texte]);

  const soumettre = async () => {
    if (!texte.trim() || enCours || envoi || bloque) return;
    setEnvoi(true);
    const ok = await envoyer(texte);
    setEnvoi(false);
    if (ok) setTexte("");
    zone.current?.focus();
  };

  const touche = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Entrée envoie, Maj+Entrée va à la ligne.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void soumettre();
    }
  };

  return (
    <div className="saisie">
      <label className="visuellement-cache" htmlFor="saisie-message">
        Message
      </label>
      <textarea
        id="saisie-message"
        ref={zone}
        rows={1}
        value={texte}
        placeholder={
          bloque ?? "Écris à l'agent… (Entrée pour envoyer, Maj+Entrée pour aller à la ligne)"
        }
        disabled={Boolean(bloque)}
        onChange={(e) => setTexte(e.target.value)}
        onKeyDown={touche}
      />
      {enCours ? (
        <button type="button" className="bouton bouton-danger bouton-saisie" onClick={interrompre}>
          Interrompre
        </button>
      ) : (
        <button
          type="button"
          className="bouton bouton-principal bouton-saisie"
          disabled={!texte.trim() || envoi || Boolean(bloque)}
          onClick={() => void soumettre()}
        >
          Envoyer
        </button>
      )}
    </div>
  );
}

function Conversation({ agent, projet }: { agent: AgentResolu; projet: Projet }) {
  const [etat, setEtat] = useState<EtatVueChat | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const etatConnexion = useEtat((e) => e.connexion);
  const fil = useRef<HTMLDivElement>(null);
  const collerEnBas = useRef(true);

  // Historique à l'ouverture, et après une reconnexion (des messages ont pu arriver).
  useEffect(() => {
    if (etatConnexion !== "connecte") return;
    let annule = false;
    setErreur(null);
    api<EtatChat>(urlChat(projet.id, agent.id)).then(
      (h) => !annule && setEtat(depuisHistorique(h)),
      (e: Error) => !annule && setErreur(e.message),
    );
    return () => {
      annule = true;
    };
  }, [projet.id, agent.id, etatConnexion]);

  // Puis les événements en direct.
  useEffect(
    () =>
      connexion.ecouter((e) =>
        setEtat((courant) =>
          courant
            ? appliquerEvenementChat(courant, e, projet.id, agent.id, projet.chemin)
            : courant,
        ),
      ),
    [projet.id, projet.chemin, agent.id],
  );

  // Suit la fin de la conversation, sauf si je suis remonté lire plus haut.
  useLayoutEffect(() => {
    if (etat && collerEnBas.current) fil.current?.scrollTo({ top: fil.current.scrollHeight });
  }, [etat]);

  const envoyer = async (texte: string): Promise<boolean> => {
    setErreur(null);
    collerEnBas.current = true;
    try {
      await api(urlChat(projet.id, agent.id), {
        method: "POST",
        body: JSON.stringify({ message: texte }),
      });
      return true;
    } catch (e) {
      setErreur(e instanceof ErreurClient ? e.message : String(e));
      return false;
    }
  };

  const interrompre = () => {
    api(`${urlChat(projet.id, agent.id)}/interrompre`, { method: "POST" }).catch((e: Error) =>
      setErreur(e.message),
    );
  };

  const bloque = !agent.actif
    ? `${agent.nom} est désactivé.`
    : !agent.modele
      ? `${agent.nom} n'a pas de modèle : règle d'abord la gamme « ${agent.choixModele} ».`
      : null;

  return (
    <>
      <div
        className="fil"
        ref={fil}
        onScroll={(e) => {
          const el = e.currentTarget;
          collerEnBas.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
        }}
      >
        <div className="fil-contenu">
          {etat === null && !erreur && (
            <p className="message-vide">Chargement de la conversation…</p>
          )}
          {etat?.messages.length === 0 && !etat.enCours && (
            <div className="encart">
              <h2>Nouvelle conversation</h2>
              <p>
                {agent.nom} travaillera dans <strong>{projet.nom}</strong> ({projet.chemin}).
              </p>
            </div>
          )}
          {etat?.messages.map((m) => (
            <Message key={m.id} m={m} />
          ))}
          {etat?.direct && <ReponseEnCours r={etat.direct} />}
        </div>
      </div>
      <div className="pied-chat">
        {erreur && <p className="texte-erreur">{erreur}</p>}
        {!agent.modele && (
          <p className="texte-faible">
            <button
              type="button"
              className="lien"
              onClick={() => naviguer({ type: "fournisseurs" })}
            >
              Régler les gammes de modèles
            </button>
          </p>
        )}
        <Saisie
          enCours={etat?.enCours ?? false}
          bloque={bloque}
          envoyer={envoyer}
          interrompre={interrompre}
        />
      </div>
    </>
  );
}

export function VueChat({ agentId }: { agentId: string }) {
  const agents = useEtat((e) => e.agents);
  const projets = useEtat((e) => e.projets);
  const projetActif = useEtat((e) => e.projetActif);
  const agent = agents?.find((a) => a.id === agentId);
  const projet = projets?.find((p) => p.id === projetActif);

  let contenu: React.ReactNode;
  if (agents === null || projets === null) {
    contenu = <p className="message-vide vue-corps">Chargement…</p>;
  } else if (!agent) {
    contenu = (
      <div className="vue-corps">
        <div className="encart">
          <p>Aucun agent « {agentId} » dans l'équipe.</p>
        </div>
      </div>
    );
  } else if (!projet) {
    contenu = (
      <div className="vue-corps">
        <div className="encart">
          <h2>Aucun projet</h2>
          <p>Un agent travaille toujours dans un projet : ajoute ou choisis un projet à gauche.</p>
        </div>
      </div>
    );
  } else if (projet.etat === "introuvable") {
    contenu = (
      <div className="vue-corps">
        <div className="encart">
          <h2>Dossier introuvable</h2>
          <p>Le dossier du projet n'existe plus : {projet.chemin}</p>
        </div>
      </div>
    );
  } else {
    contenu = <Conversation key={`${projet.id}/${agent.id}`} agent={agent} projet={projet} />;
  }

  const sousTitre = agent
    ? [
        agent.nom !== agent.classe.nom ? agent.classe.nom : null,
        projet ? `dans ${projet.nom}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  return (
    <>
      <header className="vue-entete">
        {agent && <span className="pastille" style={{ background: agent.classe.couleur }} />}
        <h1 className="vue-titre">{agent?.nom ?? agentId}</h1>
        {sousTitre && <span className="vue-sous-titre">{sousTitre}</span>}
        <span className="barre-espace" />
        {agent && (
          <span className="etiquette" title="Modèle utilisé par cet agent">
            {agent.modele ? `${agent.modele.fournisseur}/${agent.modele.modele}` : "aucun modèle"}
          </span>
        )}
      </header>
      {contenu}
    </>
  );
}
