/**
 * Créer un agent à partir d'une classe (S1-19) : une classe, un nom, une spécialisation
 * facultative. L'agent hérite de tout le reste ; on l'ajuste ensuite dans ses paramètres.
 */
import type { AgentResolu } from "@monequipe/commun";
import { type FormEvent, useEffect, useState } from "react";
import { api, ErreurClient } from "../api/client";
import { Dialogue } from "../composants/Dialogue";
import { magasin, naviguer, useEtat } from "../etat/react";

interface Props {
  ouvert: boolean;
  onFermer: () => void;
  /** Classe proposée à l'ouverture. */
  classe?: string;
}

export function DialogueAgent({ ouvert, onFermer, classe: classeInitiale }: Props) {
  const classes = useEtat((e) => e.classes);
  const gammes = useEtat((e) => e.equipe?.gammes ?? null);
  const [classe, setClasse] = useState(classeInitiale ?? "");
  const [nom, setNom] = useState("");
  const [specialisation, setSpecialisation] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (ouvert) {
      setClasse(classeInitiale ?? "");
      setNom("");
      setSpecialisation("");
      setErreur(null);
    }
  }, [ouvert, classeInitiale]);

  const choisie = classes?.find((c) => c.id === classe);
  const sansModele =
    choisie &&
    !choisie.modele.includes("/") &&
    gammes &&
    !gammes[choisie.modele as keyof typeof gammes];
  const pret = Boolean(choisie) && nom.trim().length > 0 && !envoi;

  const creer = async (e: FormEvent) => {
    e.preventDefault();
    if (!pret) return;
    setEnvoi(true);
    setErreur(null);
    try {
      const agent = await api<AgentResolu>("/api/agents", {
        method: "POST",
        body: JSON.stringify({
          classe,
          nom: nom.trim(),
          ...(specialisation.trim() ? { specialisation: specialisation.trim() } : {}),
        }),
      });
      magasin.alerter("info", `${agent.nom} a rejoint l'équipe.`, 3000);
      onFermer();
      naviguer({ type: "chat", agent: agent.id });
    } catch (err) {
      setErreur(err instanceof ErreurClient ? err.message : String(err));
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Dialogue titre="Nouvel agent" ouvert={ouvert} onFermer={onFermer}>
      <form className="dialogue-corps" onSubmit={creer}>
        <div className="champ">
          <label htmlFor="classe-agent">Classe</label>
          <select id="classe-agent" value={classe} onChange={(e) => setClasse(e.target.value)}>
            <option value="">Choisir un métier…</option>
            {classes?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}
              </option>
            ))}
          </select>
          {choisie && (
            <p className="texte-faible">
              {choisie.description} · gamme {choisie.modele}
              {sansModele && " (pas encore de modèle : à régler dans Fournisseurs et modèles)"}
            </p>
          )}
        </div>
        <div className="champ">
          <label htmlFor="nom-agent">Nom</label>
          <input
            id="nom-agent"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Inès"
            maxLength={60}
          />
        </div>
        <div className="champ">
          <label htmlFor="specialisation-agent">
            Spécialisation <span className="texte-faible">(facultative)</span>
          </label>
          <textarea
            id="specialisation-agent"
            rows={3}
            value={specialisation}
            onChange={(e) => setSpecialisation(e.target.value)}
            placeholder="Ex. : spécialiste du e-commerce et des parcours de paiement."
          />
          <p className="texte-faible">
            Ajoutée à ce que l'agent sait de son métier : elle le distingue des autres agents de la
            même classe.
          </p>
        </div>
        {erreur && <p className="texte-erreur">{erreur}</p>}
        <footer className="dialogue-pied">
          <button type="button" className="bouton" onClick={onFermer}>
            Annuler
          </button>
          <button type="submit" className="bouton bouton-principal" disabled={!pret}>
            {envoi ? "Création…" : "Créer l'agent"}
          </button>
        </footer>
      </form>
    </Dialogue>
  );
}
