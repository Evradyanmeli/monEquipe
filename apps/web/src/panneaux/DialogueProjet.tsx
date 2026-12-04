/**
 * Ajouter un projet (S1-17, conception §14.3) : un nouveau dossier, ou un dossier
 * existant (son historique `.monequipe/` est rechargé s'il en a un).
 */
import type { DemandeAjoutProjet, Projet } from "@monequipe/commun";
import { type FormEvent, useState } from "react";
import { api, ErreurClient } from "../api/client";
import { Dialogue } from "../composants/Dialogue";
import { SelecteurDossier } from "../composants/SelecteurDossier";
import { choisirProjet, magasin } from "../etat/react";
import { problemeNom } from "../etat/validation";

type Mode = "nouveau" | "existant";

export function DialogueProjet({ ouvert, onFermer }: { ouvert: boolean; onFermer: () => void }) {
  const [mode, setMode] = useState<Mode>("nouveau");
  const [dossier, setDossier] = useState<string | null>(null);
  const [nom, setNom] = useState("");
  const [initGit, setInitGit] = useState(true);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const changerMode = (m: Mode) => {
    setMode(m);
    setErreur(null);
    // Nouveau dossier : git proposé ; dossier existant : on ne touche à rien par défaut.
    setInitGit(m === "nouveau");
  };

  const fermer = () => {
    setErreur(null);
    setNom("");
    onFermer();
  };

  const probleme = mode === "nouveau" ? problemeNom(nom) : null;
  const pret = Boolean(dossier) && !envoi && (mode === "existant" || (nom.trim() && !probleme));

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    if (!pret || !dossier) return;
    setEnvoi(true);
    setErreur(null);
    const demande: DemandeAjoutProjet =
      mode === "nouveau"
        ? { mode, parent: dossier, nom: nom.trim(), initGit }
        : { mode, chemin: dossier, initGit };
    try {
      const projet = await api<Projet>("/api/projets", {
        method: "POST",
        body: JSON.stringify(demande),
      });
      choisirProjet(projet.id);
      magasin.alerter("info", `Projet « ${projet.nom} » ajouté.`, 3000);
      fermer();
    } catch (err) {
      setErreur(err instanceof ErreurClient ? err.message : String(err));
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Dialogue titre="Ajouter un projet" ouvert={ouvert} onFermer={fermer}>
      <form className="dialogue-corps" onSubmit={valider}>
        <div className="onglets" role="tablist" aria-label="Type de projet">
          {(["nouveau", "existant"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              className="onglet"
              onClick={() => changerMode(m)}
            >
              {m === "nouveau" ? "Nouveau projet" : "Dossier existant"}
            </button>
          ))}
        </div>

        <p className="texte-doux">
          {mode === "nouveau"
            ? "Choisis le dossier dans lequel créer le projet :"
            : "Choisis le dossier du projet. S'il a déjà été mené avec l'équipe (📘), son historique est repris."}
        </p>
        <SelecteurDossier chemin={dossier} onChanger={setDossier} />

        {mode === "nouveau" && (
          <div className="champ">
            <label htmlFor="nom-projet">Nom du projet</label>
            <input
              id="nom-projet"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              placeholder="boutique"
              spellCheck={false}
            />
            {probleme ? (
              <p className="texte-erreur">{probleme}</p>
            ) : (
              nom.trim() &&
              dossier && (
                <p className="texte-faible">
                  Sera créé dans {dossier.replace(/\/$/, "")}/{nom.trim()}
                </p>
              )
            )}
          </div>
        )}

        <label className="case">
          <input type="checkbox" checked={initGit} onChange={(e) => setInitGit(e.target.checked)} />
          {mode === "nouveau"
            ? "Initialiser un dépôt git (recommandé : la plateforme commite le travail validé)"
            : "Initialiser un dépôt git s'il n'y en a pas"}
        </label>

        {erreur && <p className="texte-erreur">{erreur}</p>}
        <footer className="dialogue-pied">
          <button type="button" className="bouton" onClick={fermer}>
            Annuler
          </button>
          <button type="submit" className="bouton bouton-principal" disabled={!pret}>
            {envoi ? "Ajout…" : mode === "nouveau" ? "Créer le projet" : "Ajouter ce dossier"}
          </button>
        </footer>
      </form>
    </Dialogue>
  );
}
