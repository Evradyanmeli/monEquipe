/**
 * Réglages d'une classe ou d'un agent (S1-21, conception §14.4) : modèle, température,
 * outils, permissions, limites. Pour un agent, chaque section dit si elle est héritée de
 * la classe ou propre à l'agent, avec un bouton pour revenir à la valeur de la classe.
 */
import {
  type DecisionPermission,
  GAMMES,
  type Gamme,
  type Limites,
  OUTILS,
  type Outil,
  type ResultatTestModele,
} from "@monequipe/commun";
import { type ReactNode, useState } from "react";
import { api, ErreurClient } from "../api/client";
import { formaterCout, formaterDuree } from "../etat/format";
import { useEtat } from "../etat/react";
import {
  type CleReglage,
  memeReglage,
  modeleReel,
  problemesLimites,
  type Reglages,
} from "../etat/reglages";
import { ChoixModele } from "./ChoixModele";

const NOMS_OUTILS: Record<Outil, string> = {
  lire: "Lire des fichiers",
  lister: "Lister des dossiers",
  chercher: "Chercher dans les fichiers",
  ecrire: "Créer des fichiers",
  modifier: "Modifier des fichiers",
  shell: "Lancer des commandes",
  web: "Consulter le web",
};

const NOMS_GAMMES: Record<Gamme, string> = { puissant: "Puissant", moyen: "Moyen", leger: "Léger" };

const NOMS_LIMITES: Record<keyof Limites, [string, string]> = {
  etapes_max_par_tache: ["Étapes au plus par tâche", "Au-delà, l'agent doit conclure."],
  ajustements_max: ["Ajustements au plus", "Au-delà, la tâche est bloquée et remonte au master."],
  budget_tokens_par_tache: ["Budget de tokens par tâche", "Au-delà, la tâche est bloquée."],
};

const DECISIONS: Record<DecisionPermission, string> = {
  autoriser: "Autoriser",
  demander: "Me demander",
  refuser: "Refuser",
};

interface Props {
  valeurs: Reglages;
  onChange: (v: Reglages) => void;
  /** Réglages de la classe, pour un agent (hérité / surchargé). Absent pour une classe. */
  reference?: Reglages;
}

function Section({
  titre,
  cle,
  props,
  children,
}: {
  titre: string;
  cle: CleReglage;
  props: Props;
  children: ReactNode;
}) {
  const { valeurs, reference, onChange } = props;
  const herite = reference ? memeReglage(valeurs, reference, cle) : null;
  return (
    <section className="carte section-reglage">
      <header className="section-reglage-entete">
        <h3>{titre}</h3>
        {herite === true && <span className="etiquette">hérité de la classe</span>}
        {herite === false && (
          <>
            <span className="etiquette etiquette-accent">propre à cet agent</span>
            <button
              type="button"
              className="lien"
              onClick={() =>
                reference && onChange({ ...valeurs, [cle]: structuredClone(reference[cle]) })
              }
              title="Revenir à la valeur de la classe"
            >
              ⟲ réinitialiser
            </button>
          </>
        )}
      </header>
      {children}
    </section>
  );
}

function TesterModele({ modele }: { modele: string | null }) {
  const [resultat, setResultat] = useState<ResultatTestModele | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const tester = async () => {
    if (!modele) return;
    setEnCours(true);
    setResultat(null);
    setErreur(null);
    try {
      setResultat(
        await api<ResultatTestModele>("/api/modeles/tester", {
          method: "POST",
          body: JSON.stringify({ modele }),
        }),
      );
    } catch (e) {
      setErreur(e instanceof ErreurClient ? e.message : String(e));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div className="tester-modele">
      <button
        type="button"
        className="bouton"
        disabled={!modele || enCours}
        onClick={() => void tester()}
      >
        {enCours ? "Test en cours…" : "Tester ce modèle"}
      </button>
      {resultat?.ok && (
        <span className="texte-succes" role="status">
          ✓ {resultat.modele} répond (« {resultat.reponse} ») en {formaterDuree(resultat.dureeMs)}
          {resultat.cout ? ` · ${formaterCout(resultat.cout)}` : ""}
        </span>
      )}
      {resultat && !resultat.ok && (
        <span className="texte-erreur-inline" role="status">
          ✗ {resultat.modele} : {resultat.erreur}
        </span>
      )}
      {erreur && <span className="texte-erreur-inline">✗ {erreur}</span>}
    </div>
  );
}

export function FormulaireReglages(props: Props) {
  const { valeurs, onChange } = props;
  const gammes = useEtat((e) => e.equipe?.gammes ?? null);
  const parGamme = !valeurs.modele.includes("/");
  const reel = modeleReel(valeurs.modele, gammes);
  const problemes = problemesLimites(valeurs.limites);
  const changer = <K extends CleReglage>(cle: K, v: Reglages[K]) =>
    onChange({ ...valeurs, [cle]: v });

  return (
    <div className="formulaire-reglages">
      <Section titre="Modèle" cle="modele" props={props}>
        <div className="choix-type-modele" role="radiogroup" aria-label="Type de choix du modèle">
          <label className="case">
            <input
              type="radio"
              name="type-modele"
              checked={parGamme}
              onChange={() =>
                changer(
                  "modele",
                  props.reference && !props.reference.modele.includes("/")
                    ? props.reference.modele
                    : "moyen",
                )
              }
            />
            Une gamme <span className="texte-faible">(suit le modèle choisi pour la gamme)</span>
          </label>
          <label className="case">
            <input
              type="radio"
              name="type-modele"
              checked={!parGamme}
              onChange={() => reel && changer("modele", reel as Reglages["modele"])}
              disabled={parGamme && !reel}
            />
            Un modèle précis
          </label>
        </div>
        {parGamme ? (
          <div className="champ">
            <label className="visuellement-cache" htmlFor="gamme">
              Gamme
            </label>
            <select
              id="gamme"
              value={valeurs.modele}
              onChange={(e) => changer("modele", e.target.value as Gamme)}
            >
              {GAMMES.map((g) => (
                <option key={g} value={g}>
                  {NOMS_GAMMES[g]} → {gammes?.[g] ?? "aucun modèle"}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <ChoixModele
            valeur={valeurs.modele}
            onChoisir={(v) => v && changer("modele", v as Reglages["modele"])}
          />
        )}
        {!reel && (
          <p className="texte-erreur">
            Cette gamme n'a pas encore de modèle : l'agent ne pourra pas répondre.
          </p>
        )}
        <TesterModele modele={reel} />
      </Section>

      <Section titre="Température" cle="temperature" props={props}>
        <div className="ligne-curseur">
          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={valeurs.temperature}
            aria-label="Température"
            onChange={(e) => changer("temperature", Number(e.target.value))}
          />
          <output>{valeurs.temperature.toFixed(2)}</output>
        </div>
        <p className="texte-faible">
          Basse : réponses constantes et précises. Haute : plus de variété. Certains modèles de
          raisonnement imposent la leur et ignorent ce réglage.
        </p>
      </Section>

      <Section titre="Outils" cle="outils" props={props}>
        <div className="grille-cases">
          {OUTILS.map((o) => (
            <label key={o} className="case">
              <input
                type="checkbox"
                checked={valeurs.outils.includes(o)}
                onChange={(e) =>
                  changer(
                    "outils",
                    e.target.checked
                      ? [...valeurs.outils, o]
                      : valeurs.outils.filter((x) => x !== o),
                  )
                }
              />
              {NOMS_OUTILS[o]}
            </label>
          ))}
        </div>
        <p className="texte-faible">
          Un outil décoché n'est même pas présenté au modèle (moins de tokens).
        </p>
      </Section>

      <Section titre="Permissions" cle="permissions" props={props}>
        <div className="champ champ-ligne">
          <label htmlFor="hors-projet">Fichiers hors du dossier du projet</label>
          <select
            id="hors-projet"
            value={valeurs.permissions.hors_projet}
            onChange={(e) =>
              changer("permissions", { hors_projet: e.target.value as DecisionPermission })
            }
          >
            {(Object.keys(DECISIONS) as DecisionPermission[]).map((d) => (
              <option key={d} value={d}>
                {DECISIONS[d]}
              </option>
            ))}
          </select>
        </div>
      </Section>

      <Section titre="Limites" cle="limites" props={props}>
        <div className="grille-limites">
          {(Object.keys(NOMS_LIMITES) as (keyof Limites)[]).map((k) => (
            <div key={k} className="champ">
              <label htmlFor={`limite-${k}`}>{NOMS_LIMITES[k][0]}</label>
              <input
                id={`limite-${k}`}
                type="number"
                min={k === "ajustements_max" ? 0 : 1}
                step={k === "budget_tokens_par_tache" ? 10_000 : 1}
                value={Number.isNaN(valeurs.limites[k]) ? "" : valeurs.limites[k]}
                onChange={(e) =>
                  changer("limites", { ...valeurs.limites, [k]: e.target.valueAsNumber })
                }
              />
              {problemes[k] ? (
                <p className="texte-erreur">{problemes[k]}</p>
              ) : (
                <p className="texte-faible">{NOMS_LIMITES[k][1]}</p>
              )}
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
