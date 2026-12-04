/** Classes et agents (S1-19) : chaque métier avec ses agents, et la création d'un agent. */
import { useState } from "react";
import { naviguer, useEtat } from "../etat/react";
import { DialogueAgent } from "../panneaux/DialogueAgent";

export function VueEquipe() {
  const classes = useEtat((e) => e.classes);
  const agents = useEtat((e) => e.agents);
  const equipe = useEtat((e) => e.equipe);
  const [creation, setCreation] = useState<string | null>(null);

  return (
    <>
      <header className="vue-entete">
        <h1 className="vue-titre">Classes et agents</h1>
        {equipe?.configuree && (
          <span className="vue-sous-titre">
            {equipe.classes} classes · {equipe.agents} agents
          </span>
        )}
        <span className="barre-espace" />
        <button
          type="button"
          className="bouton bouton-principal"
          disabled={!equipe?.configuree}
          onClick={() => setCreation("")}
        >
          Nouvel agent
        </button>
      </header>
      <div className="vue-corps">
        {equipe && !equipe.configuree ? (
          <div className="encart">
            <p>Aucune équipe configurée.</p>
          </div>
        ) : classes === null || agents === null ? (
          <p className="message-vide">Chargement…</p>
        ) : (
          <div className="grille-classes">
            {classes.map((c) => {
              const siens = agents.filter((a) => a.classe.id === c.id);
              return (
                <article
                  key={c.id}
                  className="carte carte-classe"
                  style={{ borderTopColor: c.couleur }}
                >
                  <h3>{c.nom}</h3>
                  <p className="texte-faible">{c.description}</p>
                  <ul className="liste">
                    {siens.map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          className="element"
                          onClick={() => naviguer({ type: "agent", agent: a.id })}
                          title={`Paramètres de ${a.nom}`}
                        >
                          <span
                            className="pastille"
                            style={{ background: c.couleur, opacity: a.actif ? 1 : 0.4 }}
                          />
                          <span className="element-texte">{a.nom}</span>
                          {a.surcharges.length > 0 && (
                            <span className="element-detail">réglages propres</span>
                          )}
                          {!a.actif && <span className="element-detail">désactivé</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <footer className="carte-classe-pied">
                    <button
                      type="button"
                      className="lien"
                      onClick={() => naviguer({ type: "classe", classe: c.id })}
                    >
                      Paramètres de la classe
                    </button>
                    <button type="button" className="lien" onClick={() => setCreation(c.id)}>
                      + agent
                    </button>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </div>
      <DialogueAgent
        ouvert={creation !== null}
        onFermer={() => setCreation(null)}
        {...(creation ? { classe: creation } : {})}
      />
    </>
  );
}
