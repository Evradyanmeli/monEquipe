/**
 * Zone centrale. Dans ce squelette, chaque vue montre ce qu'elle contiendra et la carte
 * qui la réalisera ; elles seront remplies une à une (S1-17 à S1-23).
 */
import type { ReactNode } from "react";
import { useEtat } from "../etat/react";

function Vue({
  titre,
  sousTitre,
  children,
}: {
  titre: ReactNode;
  sousTitre?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <header className="vue-entete">
        <h1 className="vue-titre">{titre}</h1>
        {sousTitre && <span className="vue-sous-titre">{sousTitre}</span>}
      </header>
      <div className="vue-corps">{children}</div>
    </>
  );
}

function AVenir({ carte, children }: { carte: string; children: ReactNode }) {
  return (
    <div className="encart">
      {children}
      <p>
        <span className="etiquette">arrive avec {carte}</span>
      </p>
    </div>
  );
}

function Accueil() {
  const equipe = useEtat((e) => e.equipe);
  const projets = useEtat((e) => e.projets);
  const agents = useEtat((e) => e.agents);

  if (equipe === null) {
    return (
      <Vue titre="Accueil">
        <p className="message-vide">Chargement…</p>
      </Vue>
    );
  }
  if (!equipe.configuree) {
    return (
      <Vue titre="Bienvenue">
        <div className="encart">
          <h2>Aucune équipe pour l'instant</h2>
          {equipe.probleme ? (
            <p>Le dépôt d'équipe ne peut pas être chargé : {equipe.probleme}</p>
          ) : (
            <p>
              Crée ton équipe (14 classes fournies) ou clone une équipe existante. Le premier
              lancement guidé arrive avec S1-24 ; en attendant : <code>POST /api/equipe</code>.
            </p>
          )}
        </div>
      </Vue>
    );
  }
  return (
    <Vue titre="Accueil">
      <div className="encart">
        <h2>Choisis un agent pour discuter</h2>
        <p>
          {agents?.length ?? 0} agents · {projets?.length ?? 0} projet
          {(projets?.length ?? 0) > 1 ? "s" : ""}
        </p>
        <p>Le projet sélectionné à gauche est celui dans lequel l'agent travaillera.</p>
      </div>
    </Vue>
  );
}

function Chat({ agentId }: { agentId: string }) {
  const agent = useEtat((e) => e.agents?.find((a) => a.id === agentId));
  const projet = useEtat((e) => e.projets?.find((p) => p.id === e.projetActif));
  const agents = useEtat((e) => e.agents);

  if (agents !== null && !agent) {
    return (
      <Vue titre="Agent introuvable">
        <div className="encart">
          <p>Aucun agent « {agentId} » dans l'équipe.</p>
        </div>
      </Vue>
    );
  }
  return (
    <Vue
      titre={
        <>
          {agent && (
            <span
              className="pastille"
              style={{ background: agent.classe.couleur, display: "inline-block", marginRight: 8 }}
            />
          )}
          {agent?.nom ?? agentId}
        </>
      }
      sousTitre={
        agent
          ? [
              agent.nom !== agent.classe.nom ? agent.classe.nom : null,
              projet ? `dans ${projet.nom}` : null,
            ]
              .filter(Boolean)
              .join(" · ")
          : undefined
      }
    >
      <AVenir carte="S1-20">
        <h2>Conversation</h2>
        <p>Messages en direct, outils utilisés et fichiers touchés, bouton interrompre.</p>
        {agent && !agent.modele && (
          <p>
            ⚠️ Cet agent n'a pas encore de modèle : règle la gamme « {String(agent.choixModele)} ».
          </p>
        )}
      </AVenir>
    </Vue>
  );
}

export function VueCentrale() {
  const vue = useEtat((e) => e.vue);
  let contenu: ReactNode;
  switch (vue.type) {
    case "accueil":
      contenu = <Accueil />;
      break;
    case "chat":
      contenu = <Chat agentId={vue.agent} />;
      break;
    case "fichier":
      contenu = (
        <Vue titre={vue.chemin}>
          <AVenir carte="S1-18">
            <h2>Aperçu du fichier</h2>
            <p>Code coloré, Markdown rendu, HTML affiché, images.</p>
          </AVenir>
        </Vue>
      );
      break;
    case "equipe":
      contenu = (
        <Vue titre="Classes et agents">
          <AVenir carte="S1-19, S1-21 et S1-23">
            <h2>Équipe</h2>
            <p>Créer un agent, régler fournisseur et modèle, éditer âmes et leçons.</p>
          </AVenir>
        </Vue>
      );
      break;
    case "fournisseurs":
      contenu = (
        <Vue titre="Fournisseurs et modèles">
          <AVenir carte="S1-22">
            <h2>Fournisseurs</h2>
            <p>Connecter un fournisseur par clé d'API, choisir les modèles des gammes.</p>
          </AVenir>
        </Vue>
      );
      break;
  }
  return <main className="colonne-centre">{contenu}</main>;
}
