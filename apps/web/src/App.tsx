/** Disposition générale : 3 colonnes et barre du bas (conception §14.1). */
import { useEffect, useState } from "react";
import { connexion, magasin, suivreAdresse, useEtat } from "./etat/react";
import { BarreEtat } from "./panneaux/BarreEtat";
import { Journal } from "./panneaux/Journal";
import { PanneauGauche } from "./panneaux/PanneauGauche";
import { VueCentrale } from "./vues/VueCentrale";

function Alertes() {
  const alertes = useEtat((e) => e.alertes);
  if (alertes.length === 0) return null;
  return (
    <div className="alertes" role="alert">
      {alertes.map((a) => (
        <div key={a.id} className={`alerte alerte-${a.niveau}`}>
          <p>{a.texte}</p>
          <button
            type="button"
            className="bouton-icone"
            aria-label="Fermer"
            onClick={() => magasin.fermerAlerte(a.id)}
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

export function App() {
  const [journalOuvert, setJournalOuvert] = useState(false);

  useEffect(() => {
    const arreterAdresse = suivreAdresse();
    const arreterConnexion = connexion.demarrer();
    return () => {
      arreterAdresse();
      arreterConnexion();
    };
  }, []);

  return (
    <div className={`disposition${journalOuvert ? " journal-ouvert" : ""}`}>
      <PanneauGauche />
      <VueCentrale />
      <Journal />
      <BarreEtat basculerJournal={() => setJournalOuvert((o) => !o)} />
      <Alertes />
    </div>
  );
}
