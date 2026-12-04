/** Projets connus de cette machine, projet actif, ajout et retrait (S1-17). */
import type { Projet } from "@monequipe/commun";
import { useState } from "react";
import { api, ErreurClient } from "../api/client";
import { choisirProjet, magasin, useEtat } from "../etat/react";
import { Arbre } from "./Arbre";
import { DialogueProjet } from "./DialogueProjet";

async function retirer(p: Projet) {
  const ok = window.confirm(
    `Retirer « ${p.nom} » de la liste ?\n\nAucun fichier n'est supprimé : le dossier et son historique restent dans ${p.chemin}, et le projet peut être rajouté plus tard.`,
  );
  if (!ok) return;
  try {
    await api(`/api/projets/${encodeURIComponent(p.id)}`, { method: "DELETE" });
  } catch (e) {
    magasin.alerter(
      "erreur",
      `Projet non retiré : ${e instanceof ErreurClient ? e.message : String(e)}`,
    );
  }
}

export function PanneauProjets() {
  const projets = useEtat((e) => e.projets);
  const actif = useEtat((e) => e.projetActif);
  const [ajout, setAjout] = useState(false);
  // Cliquer sur le projet déjà actif relit son arborescence.
  const [lecture, setLecture] = useState(0);

  return (
    <section className="section" aria-labelledby="titre-projets">
      <div className="section-entete">
        <span id="titre-projets">Projets</span>
        <button
          type="button"
          className="bouton-icone"
          title="Ajouter un projet"
          aria-label="Ajouter un projet"
          onClick={() => setAjout(true)}
        >
          +
        </button>
      </div>
      {projets === null ? (
        <p className="message-vide">Chargement…</p>
      ) : projets.length === 0 ? (
        <div className="message-vide">
          <p style={{ margin: "0 0 6px" }}>Aucun projet pour l'instant.</p>
          <button type="button" className="bouton" onClick={() => setAjout(true)}>
            Ajouter un projet
          </button>
        </div>
      ) : (
        <ul className="liste">
          {projets.map((p) => (
            <li key={p.id}>
              <div className="ligne-projet">
                <button
                  type="button"
                  className="element"
                  aria-current={p.id === actif}
                  onClick={() => (p.id === actif ? setLecture((n) => n + 1) : choisirProjet(p.id))}
                  title={
                    p.id === actif ? `${p.chemin}\n(cliquer pour relire les fichiers)` : p.chemin
                  }
                >
                  <span aria-hidden="true">{p.etat === "introuvable" ? "⚠️" : "📁"}</span>
                  <span className="element-texte">{p.nom}</span>
                  {p.etat === "cloture" && <span className="element-detail">clôturé</span>}
                  {p.etat === "introuvable" && <span className="element-detail">introuvable</span>}
                </button>
                <button
                  type="button"
                  className="bouton-icone bouton-retirer"
                  title={`Retirer ${p.nom} de la liste`}
                  aria-label={`Retirer ${p.nom} de la liste`}
                  onClick={() => void retirer(p)}
                >
                  ✕
                </button>
              </div>
              {p.id === actif && p.etat !== "introuvable" && (
                <Arbre key={`${p.id}-${lecture}`} projet={p} />
              )}
            </li>
          ))}
        </ul>
      )}
      <DialogueProjet ouvert={ajout} onFermer={() => setAjout(false)} />
    </section>
  );
}
