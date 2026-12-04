/**
 * Paramètres d'un agent ou d'une classe (S1-21, conception §14.4). Chaque enregistrement
 * est commité dans le dépôt d'expérience (historique des versions de l'équipe).
 */
import type { AgentResolu, Classe } from "@monequipe/commun";
import { type ReactNode, useState } from "react";
import { api, ErreurClient } from "../api/client";
import { FormulaireReglages } from "../composants/FormulaireReglages";
import { magasin, naviguer, useEtat } from "../etat/react";
import {
  calculerSurcharges,
  problemesLimites,
  type Reglages,
  reglagesAgent,
  reglagesClasse,
  reglagesModifies,
} from "../etat/reglages";

const message = (e: unknown) => (e instanceof ErreurClient ? e.message : String(e));

function Page({
  entete,
  children,
  pied,
}: {
  entete: ReactNode;
  children: ReactNode;
  pied: ReactNode;
}) {
  return (
    <>
      <header className="vue-entete">{entete}</header>
      <div className="vue-corps">
        <div className="page">{children}</div>
      </div>
      <footer className="pied-formulaire">{pied}</footer>
    </>
  );
}

function PiedEnregistrer({
  modifie,
  valide,
  envoi,
  enregistrer,
  annuler,
}: {
  modifie: boolean;
  valide: boolean;
  envoi: boolean;
  enregistrer: () => void;
  annuler: () => void;
}) {
  return (
    <div className="pied-formulaire-contenu">
      <span className="texte-faible">
        {modifie ? "Modifications non enregistrées." : "Enregistré dans l'historique de l'équipe."}
      </span>
      <span className="barre-espace" />
      <button type="button" className="bouton" disabled={!modifie || envoi} onClick={annuler}>
        Annuler les modifications
      </button>
      <button
        type="button"
        className="bouton bouton-principal"
        disabled={!modifie || !valide || envoi}
        onClick={enregistrer}
      >
        {envoi ? "Enregistrement…" : "Enregistrer"}
      </button>
    </div>
  );
}

// ── Agent ─────────────────────────────────────────────────────────────────────

function FormulaireAgent({ agent }: { agent: AgentResolu }) {
  const classe = reglagesClasse(agent.classe);
  const initial = reglagesAgent(agent);
  const [nom, setNom] = useState(agent.nom);
  const [specialisation, setSpecialisation] = useState(agent.specialisation ?? "");
  const [actif, setActif] = useState(agent.actif);
  const [reglages, setReglages] = useState<Reglages>(initial);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const modifie =
    nom.trim() !== agent.nom ||
    specialisation.trim() !== (agent.specialisation ?? "") ||
    actif !== agent.actif ||
    reglagesModifies(initial, reglages).length > 0;
  const valide =
    nom.trim().length > 0 && Object.keys(problemesLimites(reglages.limites)).length === 0;

  const annuler = () => {
    setNom(agent.nom);
    setSpecialisation(agent.specialisation ?? "");
    setActif(agent.actif);
    setReglages(initial);
    setErreur(null);
  };

  const enregistrer = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      await api(`/api/agents/${encodeURIComponent(agent.id)}`, {
        method: "PATCH",
        // Seulement ce qui a changé : le message de commit le reflète.
        body: JSON.stringify({
          ...(nom.trim() !== agent.nom ? { nom: nom.trim() } : {}),
          ...(specialisation.trim() !== (agent.specialisation ?? "")
            ? { specialisation: specialisation.trim() || null }
            : {}),
          ...(actif !== agent.actif ? { actif } : {}),
          ...(reglagesModifies(initial, reglages).length > 0
            ? { surcharges: calculerSurcharges(classe, reglages) }
            : {}),
        }),
      });
      magasin.alerter("info", `Paramètres de ${nom.trim()} enregistrés.`, 3000);
    } catch (e) {
      setErreur(message(e));
    } finally {
      setEnvoi(false);
    }
  };

  const supprimer = async () => {
    if (
      !window.confirm(
        `Supprimer ${agent.nom} de l'équipe ?\n\nSes leçons propres seront supprimées (elles restent dans l'historique git de l'équipe).`,
      )
    )
      return;
    try {
      await api(`/api/agents/${encodeURIComponent(agent.id)}`, { method: "DELETE" });
      naviguer({ type: "equipe" });
    } catch (e) {
      setErreur(message(e));
    }
  };

  return (
    <Page
      entete={
        <>
          <span className="pastille" style={{ background: agent.classe.couleur }} />
          <h1 className="vue-titre">Paramètres · {agent.nom}</h1>
          <button
            type="button"
            className="lien vue-sous-titre"
            onClick={() => naviguer({ type: "classe", classe: agent.classe.id })}
          >
            classe {agent.classe.nom}
          </button>
          <span className="barre-espace" />
          <button
            type="button"
            className="bouton"
            onClick={() => naviguer({ type: "chat", agent: agent.id })}
          >
            Discuter
          </button>
        </>
      }
      pied={
        <PiedEnregistrer
          modifie={modifie}
          valide={valide}
          envoi={envoi}
          enregistrer={() => void enregistrer()}
          annuler={annuler}
        />
      }
    >
      {erreur && <div className="encart-erreur">{erreur}</div>}
      <section className="carte section-reglage">
        <h3>Identité</h3>
        <div className="champ">
          <label htmlFor="nom">Nom</label>
          <input id="nom" value={nom} maxLength={60} onChange={(e) => setNom(e.target.value)} />
        </div>
        <div className="champ">
          <label htmlFor="specialisation">Spécialisation</label>
          <textarea
            id="specialisation"
            rows={3}
            value={specialisation}
            onChange={(e) => setSpecialisation(e.target.value)}
            placeholder="Ce qui distingue cet agent des autres de sa classe."
          />
        </div>
        <label className="case">
          <input type="checkbox" checked={actif} onChange={(e) => setActif(e.target.checked)} />
          Actif{" "}
          <span className="texte-faible">
            (un agent désactivé ne reçoit plus de messages ni de tâches)
          </span>
        </label>
      </section>
      <FormulaireReglages valeurs={reglages} onChange={setReglages} reference={classe} />
      <section className="carte section-reglage zone-danger">
        <h3>Supprimer l'agent</h3>
        <p className="texte-faible">
          Ses conversations restent dans les projets ; sa configuration reste dans l'historique de
          l'équipe.
        </p>
        <button type="button" className="bouton bouton-danger" onClick={() => void supprimer()}>
          Supprimer {agent.nom}
        </button>
      </section>
    </Page>
  );
}

export function VueParametresAgent({ agentId }: { agentId: string }) {
  const agents = useEtat((e) => e.agents);
  const agent = agents?.find((a) => a.id === agentId);
  if (agents === null) return <p className="message-vide vue-corps">Chargement…</p>;
  if (!agent) {
    return (
      <div className="vue-corps">
        <div className="encart">
          <p>Aucun agent « {agentId} » dans l'équipe.</p>
        </div>
      </div>
    );
  }
  // Remonté après chaque enregistrement (nouvelles valeurs du serveur).
  const version = JSON.stringify([
    agent.nom,
    agent.specialisation,
    agent.actif,
    reglagesAgent(agent),
    agent.classe.modele,
    agent.classe.temperature,
  ]);
  return <FormulaireAgent key={version} agent={agent} />;
}

// ── Classe ────────────────────────────────────────────────────────────────────

function FormulaireClasse({ classe }: { classe: Classe }) {
  // Sélection de la liste telle quelle : un filtre dans le sélecteur créerait un nouveau
  // tableau à chaque lecture, et React redessinerait sans fin.
  const tous = useEtat((e) => e.agents);
  const agents = (tous ?? []).filter((a) => a.classe.id === classe.id);
  const initial = reglagesClasse(classe);
  const [nom, setNom] = useState(classe.nom);
  const [description, setDescription] = useState(classe.description);
  const [reglages, setReglages] = useState<Reglages>(initial);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const modifie =
    nom.trim() !== classe.nom ||
    description.trim() !== classe.description ||
    reglagesModifies(initial, reglages).length > 0;
  const valide =
    nom.trim().length > 0 && Object.keys(problemesLimites(reglages.limites)).length === 0;

  const annuler = () => {
    setNom(classe.nom);
    setDescription(classe.description);
    setReglages(initial);
    setErreur(null);
  };

  const enregistrer = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      await api(`/api/classes/${encodeURIComponent(classe.id)}`, {
        method: "PUT",
        body: JSON.stringify({
          config: { nom: nom.trim(), description: description.trim(), ...reglages },
        }),
      });
      magasin.alerter("info", `Classe ${nom.trim()} enregistrée.`, 3000);
    } catch (e) {
      setErreur(message(e));
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Page
      entete={
        <>
          <span className="pastille" style={{ background: classe.couleur }} />
          <h1 className="vue-titre">Classe · {classe.nom}</h1>
          <span className="vue-sous-titre">{classe.phase}</span>
        </>
      }
      pied={
        <PiedEnregistrer
          modifie={modifie}
          valide={valide}
          envoi={envoi}
          enregistrer={() => void enregistrer()}
          annuler={annuler}
        />
      }
    >
      {erreur && <div className="encart-erreur">{erreur}</div>}
      <p className="texte-doux">
        Ces réglages s'appliquent à tous les agents de la classe, sauf à ceux qui les ont redéfinis.
      </p>
      <section className="carte section-reglage">
        <h3>Agents de cette classe</h3>
        {agents.length === 0 ? (
          <p className="texte-faible">Aucun agent.</p>
        ) : (
          <ul className="liste">
            {agents.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  className="element"
                  onClick={() => naviguer({ type: "agent", agent: a.id })}
                >
                  <span className="element-texte">{a.nom}</span>
                  <span className="element-detail">
                    {a.surcharges.length === 0
                      ? "suit la classe"
                      : `${a.surcharges.length} réglage${a.surcharges.length > 1 ? "s" : ""} propre${a.surcharges.length > 1 ? "s" : ""}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="carte section-reglage">
        <h3>Identité</h3>
        <div className="champ">
          <label htmlFor="nom-classe">Nom</label>
          <input id="nom-classe" value={nom} onChange={(e) => setNom(e.target.value)} />
        </div>
        <div className="champ">
          <label htmlFor="description-classe">Description</label>
          <textarea
            id="description-classe"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        {classe.ecriture_limitee_a && (
          <p className="texte-faible">
            Écriture limitée à : {classe.ecriture_limitee_a.join(", ")}
          </p>
        )}
      </section>
      <FormulaireReglages valeurs={reglages} onChange={setReglages} />
    </Page>
  );
}

export function VueParametresClasse({ classeId }: { classeId: string }) {
  const classes = useEtat((e) => e.classes);
  const classe = classes?.find((c) => c.id === classeId);
  if (classes === null) return <p className="message-vide vue-corps">Chargement…</p>;
  if (!classe) {
    return (
      <div className="vue-corps">
        <div className="encart">
          <p>Aucune classe « {classeId} ».</p>
        </div>
      </div>
    );
  }
  const version = JSON.stringify([classe.nom, classe.description, reglagesClasse(classe)]);
  return <FormulaireClasse key={version} classe={classe} />;
}
