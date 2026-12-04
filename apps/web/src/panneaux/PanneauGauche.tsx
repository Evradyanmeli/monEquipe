/** Colonne de gauche : projets, puis équipe (conception §14.1). */
import { useState } from "react";
import { agentOccupe } from "../etat/magasin";
import { naviguer, useEtat } from "../etat/react";
import { DialogueAgent } from "./DialogueAgent";
import { PanneauProjets } from "./PanneauProjets";

function PanneauEquipe() {
  const equipe = useEtat((e) => e.equipe);
  const agents = useEtat((e) => e.agents);
  const vue = useEtat((e) => e.vue);
  const reponsesEnCours = useEtat((e) => e.reponsesEnCours);
  const [creation, setCreation] = useState(false);

  return (
    <section className="section" aria-labelledby="titre-equipe">
      <div className="section-entete">
        <span id="titre-equipe">Équipe</span>
        <button
          type="button"
          className="bouton-icone"
          disabled={!equipe?.configuree}
          title="Créer un agent"
          aria-label="Créer un agent"
          onClick={() => setCreation(true)}
        >
          +
        </button>
      </div>
      {equipe && !equipe.configuree ? (
        <p className="message-vide">Aucune équipe configurée.</p>
      ) : agents === null ? (
        <p className="message-vide">Chargement…</p>
      ) : (
        <ul className="liste">
          {agents.map((a) => {
            const occupe = agentOccupe(reponsesEnCours, a.id);
            return (
              <li key={a.id} className="ligne-projet">
                <button
                  type="button"
                  className="element"
                  aria-current={(vue.type === "chat" || vue.type === "agent") && vue.agent === a.id}
                  onClick={() => naviguer({ type: "chat", agent: a.id })}
                  title={`${a.nom} · ${a.classe.nom}${a.modele ? "" : " · aucun modèle"}`}
                  style={{ opacity: a.actif ? 1 : 0.5 }}
                >
                  <span className="pastille" style={{ background: a.classe.couleur }} />
                  <span className="element-texte">
                    {a.nom}
                    {a.nom !== a.classe.nom && (
                      <span className="element-detail"> · {a.classe.nom}</span>
                    )}
                  </span>
                  {occupe && (
                    <span role="img" title="En train de répondre" aria-label="En train de répondre">
                      ⏳
                    </span>
                  )}
                  {!a.modele && (
                    <span role="img" title="Aucun modèle : à régler" aria-label="Aucun modèle">
                      ⚠️
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className="bouton-icone bouton-retirer"
                  title={`Paramètres de ${a.nom}`}
                  aria-label={`Paramètres de ${a.nom}`}
                  onClick={() => naviguer({ type: "agent", agent: a.id })}
                >
                  ⚙
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <DialogueAgent ouvert={creation} onFermer={() => setCreation(false)} />
    </section>
  );
}

export function PanneauGauche() {
  const vue = useEtat((e) => e.vue);
  return (
    <nav className="colonne colonne-gauche" aria-label="Projets et équipe">
      <button
        type="button"
        className="marque element"
        onClick={() => naviguer({ type: "accueil" })}
        style={{ width: "auto" }}
      >
        <span className="marque-logo" aria-hidden="true">
          ◆
        </span>
        monEquipe
      </button>
      <PanneauProjets />
      <PanneauEquipe />
      <div className="pied-gauche">
        <ul className="liste">
          <li>
            <button
              type="button"
              className="element"
              aria-current={vue.type === "equipe" || vue.type === "classe"}
              onClick={() => naviguer({ type: "equipe" })}
            >
              <span aria-hidden="true">👥</span>
              <span className="element-texte">Classes et agents</span>
            </button>
          </li>
          <li>
            <button
              type="button"
              className="element"
              aria-current={vue.type === "fournisseurs"}
              onClick={() => naviguer({ type: "fournisseurs" })}
            >
              <span aria-hidden="true">🔌</span>
              <span className="element-texte">Fournisseurs et modèles</span>
            </button>
          </li>
        </ul>
      </div>
    </nav>
  );
}
