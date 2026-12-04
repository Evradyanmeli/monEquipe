/**
 * Zone centrale : la vue choisie (accueil, chat, fichier, équipe, paramètres, fournisseurs).
 */
import type { ReactNode } from "react";
import { useEtat } from "../etat/react";
import { VueChat } from "./VueChat";
import { VueEquipe } from "./VueEquipe";
import { VueFichier } from "./VueFichier";
import { VueFournisseurs } from "./VueFournisseurs";
import { VueParametresAgent, VueParametresClasse } from "./VueParametres";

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

export function VueCentrale() {
  const vue = useEtat((e) => e.vue);
  let contenu: ReactNode;
  switch (vue.type) {
    case "accueil":
      contenu = <Accueil />;
      break;
    case "chat":
      contenu = <VueChat agentId={vue.agent} />;
      break;
    case "fichier":
      contenu = <VueFichier key={vue.chemin} chemin={vue.chemin} />;
      break;
    case "equipe":
      contenu = <VueEquipe />;
      break;
    case "agent":
      contenu = <VueParametresAgent agentId={vue.agent} />;
      break;
    case "classe":
      contenu = <VueParametresClasse classeId={vue.classe} />;
      break;
    case "fournisseurs":
      contenu = <VueFournisseurs />;
      break;
  }
  return <main className="colonne-centre">{contenu}</main>;
}
