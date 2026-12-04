/**
 * Sélecteur de dossiers du PC (conception §14.3) : le navigateur ne peut pas ouvrir la
 * boîte de dialogue du système, c'est le serveur qui liste les dossiers.
 * Le dossier choisi est celui qu'on est en train de regarder.
 */
import type { ContenuDossierSysteme } from "@monequipe/commun";
import { type KeyboardEvent, useEffect, useState } from "react";
import { api } from "../api/client";

interface Props {
  /** Dossier affiché ; `null` : le dossier personnel. */
  chemin: string | null;
  onChanger: (chemin: string) => void;
}

export function SelecteurDossier({ chemin, onChanger }: Props) {
  const [contenu, setContenu] = useState<ContenuDossierSysteme | null>(null);
  const [caches, setCaches] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [saisie, setSaisie] = useState(chemin ?? "");

  useEffect(() => {
    let annule = false;
    setErreur(null);
    const params = new URLSearchParams({
      ...(chemin ? { chemin } : {}),
      ...(caches ? { caches: "1" } : {}),
    });
    api<ContenuDossierSysteme>(`/api/systeme/dossiers?${params}`).then(
      (c) => {
        if (annule) return;
        setContenu(c);
        setSaisie(c.chemin);
        // Le dossier personnel est résolu par le serveur : on le remonte.
        if (c.chemin !== chemin) onChanger(c.chemin);
      },
      (e: Error) => !annule && setErreur(e.message),
    );
    return () => {
      annule = true;
    };
  }, [chemin, caches, onChanger]);

  const aller = () => {
    if (saisie.trim()) onChanger(saisie.trim());
  };

  // Pas de <form> ici : le sélecteur est souvent placé dans un formulaire (imbrication
  // interdite en HTML). Entrée dans le champ va au dossier, sans soumettre l'englobant.
  const touche = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      aller();
    }
  };

  return (
    <div className="selecteur-dossier">
      <div className="selecteur-dossier-barre">
        <button
          type="button"
          className="bouton"
          disabled={!contenu?.parent}
          onClick={() => contenu?.parent && onChanger(contenu.parent)}
          title="Dossier parent"
          aria-label="Dossier parent"
        >
          ↑
        </button>
        <label className="visuellement-cache" htmlFor="chemin-dossier">
          Chemin du dossier
        </label>
        <input
          id="chemin-dossier"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          spellCheck={false}
          placeholder="/home/moi/projets"
          onKeyDown={touche}
        />
        <button type="button" className="bouton" onClick={aller}>
          Aller
        </button>
      </div>
      {erreur && <p className="texte-erreur">{erreur}</p>}
      <ul className="selecteur-dossier-liste" aria-label="Sous-dossiers">
        {contenu?.dossiers.length === 0 && <li className="message-vide">Aucun sous-dossier.</li>}
        {contenu?.dossiers.map((d) => (
          <li key={d.chemin}>
            <button type="button" className="element" onClick={() => onChanger(d.chemin)}>
              <span aria-hidden="true">{d.estProjet ? "📘" : "📁"}</span>
              <span className="element-texte">{d.nom}</span>
              {d.estProjet && <span className="element-detail">projet monEquipe</span>}
            </button>
          </li>
        ))}
        {contenu?.tronque && <li className="message-vide">Liste coupée : trop de dossiers.</li>}
      </ul>
      <label className="case">
        <input type="checkbox" checked={caches} onChange={(e) => setCaches(e.target.checked)} />
        Afficher les dossiers cachés
      </label>
    </div>
  );
}
