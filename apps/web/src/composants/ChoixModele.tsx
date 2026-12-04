/**
 * Choix d'un modèle : fournisseur connecté, puis modèle (prix, contexte, capacités).
 * Utilisé pour les gammes (S1-22) et pour les paramètres d'agent (S1-21).
 */
import type { ModeleIA } from "@monequipe/commun";
import { useEffect, useId, useState } from "react";
import { formaterNombre, formaterPrix, libelleModele } from "../etat/format";
import { chargerModeles, separerModele } from "../etat/modeles";
import { connexion, useEtat } from "../etat/react";

interface Props {
  /** `fournisseur/modèle`, ou `null` si aucun. */
  valeur: string | null;
  onChoisir: (valeur: string | null) => void;
  /** Propose « aucun modèle » (une gamme peut rester vide). */
  permettreAucun?: boolean;
  desactive?: boolean;
}

export function ChoixModele({ valeur, onChoisir, permettreAucun, desactive }: Props) {
  const fournisseurs = useEtat((e) => e.fournisseurs);
  const actuel = valeur ? separerModele(valeur) : null;
  const [fournisseur, setFournisseur] = useState(actuel?.fournisseur ?? "");
  const [modeles, setModeles] = useState<ModeleIA[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const id = useId();

  useEffect(() => {
    if (fournisseurs === null) void connexion.charger("fournisseurs");
  }, [fournisseurs]);

  // Suit la valeur venue de l'extérieur (rechargement, autre onglet).
  useEffect(() => {
    setFournisseur(actuel?.fournisseur ?? "");
  }, [actuel?.fournisseur]);

  useEffect(() => {
    if (!fournisseur) {
      setModeles(null);
      return;
    }
    let annule = false;
    setModeles(null);
    setErreur(null);
    chargerModeles(fournisseur).then(
      (m) => !annule && setModeles(m),
      (e: Error) => !annule && setErreur(e.message),
    );
    return () => {
      annule = true;
    };
  }, [fournisseur]);

  const connectes = (fournisseurs ?? []).filter((f) => f.connecte);
  // Le fournisseur actuel reste proposé même s'il n'est plus connecté.
  const options =
    actuel && !connectes.some((f) => f.id === actuel.fournisseur)
      ? [...connectes, { id: actuel.fournisseur, nom: `${actuel.fournisseur} (non connecté)` }]
      : connectes;
  const choisi = modeles?.find(
    (m) => m.id === actuel?.modele && fournisseur === actuel?.fournisseur,
  );

  return (
    <div className="choix-modele">
      <div className="choix-modele-ligne">
        <label className="visuellement-cache" htmlFor={`${id}-f`}>
          Fournisseur
        </label>
        <select
          id={`${id}-f`}
          value={fournisseur}
          disabled={desactive}
          onChange={(e) => {
            setFournisseur(e.target.value);
            if (!e.target.value && permettreAucun) onChoisir(null);
          }}
        >
          <option value="">{permettreAucun ? "— aucun modèle —" : "Fournisseur…"}</option>
          {options.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nom}
            </option>
          ))}
        </select>
        <label className="visuellement-cache" htmlFor={`${id}-m`}>
          Modèle
        </label>
        <select
          id={`${id}-m`}
          value={fournisseur === actuel?.fournisseur ? (actuel?.modele ?? "") : ""}
          disabled={desactive || !fournisseur || modeles === null}
          onChange={(e) => e.target.value && onChoisir(`${fournisseur}/${e.target.value}`)}
        >
          <option value="">
            {!fournisseur ? "Modèle…" : modeles === null ? "Chargement…" : "Choisir un modèle…"}
          </option>
          {/* Un modèle actuel absent du catalogue reste affiché. */}
          {actuel && fournisseur === actuel.fournisseur && modeles && !choisi && (
            <option value={actuel.modele}>{actuel.modele} (hors catalogue)</option>
          )}
          {modeles?.map((m) => (
            <option key={m.id} value={m.id}>
              {libelleModele(m)}
            </option>
          ))}
        </select>
      </div>
      {erreur && <p className="texte-erreur">{erreur}</p>}
      {choisi && (
        <p className="choix-modele-detail">
          {formaterPrix(choisi)}
          {choisi.prix.entree > 0 && " par million de tokens (entrée / sortie)"} · contexte{" "}
          {formaterNombre(choisi.contexte)} ·{" "}
          {choisi.raisonnement ? "raisonne" : "sans raisonnement"} ·{" "}
          {choisi.images ? "lit les images" : "texte seul"}
        </p>
      )}
    </div>
  );
}
