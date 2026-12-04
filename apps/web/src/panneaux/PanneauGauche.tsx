/** Colonne de gauche : projets, puis équipe (conception §14.1). */
import { agentOccupe } from "../etat/magasin";
import { choisirProjet, naviguer, useEtat } from "../etat/react";

function PanneauProjets() {
  const projets = useEtat((e) => e.projets);
  const actif = useEtat((e) => e.projetActif);

  return (
    <section className="section" aria-labelledby="titre-projets">
      <div className="section-entete">
        <span id="titre-projets">Projets</span>
        <button
          type="button"
          className="bouton-icone"
          disabled
          title="Ajouter un projet (arrive avec S1-17)"
          aria-label="Ajouter un projet"
        >
          +
        </button>
      </div>
      {projets === null ? (
        <p className="message-vide">Chargement…</p>
      ) : projets.length === 0 ? (
        <p className="message-vide">Aucun projet pour l'instant.</p>
      ) : (
        <ul className="liste">
          {projets.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="element"
                aria-current={p.id === actif}
                onClick={() => choisirProjet(p.id)}
                title={p.chemin}
              >
                <span aria-hidden="true">{p.etat === "introuvable" ? "⚠️" : "📁"}</span>
                <span className="element-texte">{p.nom}</span>
                {p.etat === "cloture" && <span className="element-detail">clôturé</span>}
                {p.etat === "introuvable" && <span className="element-detail">introuvable</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PanneauEquipe() {
  const equipe = useEtat((e) => e.equipe);
  const agents = useEtat((e) => e.agents);
  const vue = useEtat((e) => e.vue);
  const reponsesEnCours = useEtat((e) => e.reponsesEnCours);

  return (
    <section className="section" aria-labelledby="titre-equipe">
      <div className="section-entete">
        <span id="titre-equipe">Équipe</span>
        <button
          type="button"
          className="bouton-icone"
          disabled
          title="Créer un agent (arrive avec S1-19)"
          aria-label="Créer un agent"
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
              <li key={a.id}>
                <button
                  type="button"
                  className="element"
                  aria-current={vue.type === "chat" && vue.agent === a.id}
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
              </li>
            );
          })}
        </ul>
      )}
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
              aria-current={vue.type === "equipe"}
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
