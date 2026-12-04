/**
 * Fournisseurs et gammes (S1-22, conception §14.2) : je connecte un fournisseur par clé
 * d'API, et je choisis le modèle réel de chaque gamme (puissant / moyen / léger).
 */
import type { Gamme, ResumeFournisseur } from "@monequipe/commun";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { api, ErreurClient } from "../api/client";
import { ChoixModele } from "../composants/ChoixModele";
import { connexion, magasin, useEtat } from "../etat/react";

const GAMMES: { id: Gamme; nom: string; usage: string }[] = [
  {
    id: "puissant",
    nom: "Puissant",
    usage: "Raisonnement exigeant : master, architecte, relecture.",
  },
  { id: "moyen", nom: "Moyen", usage: "Le gros du travail : analyse, conception, développement." },
  { id: "leger", nom: "Léger", usage: "Tâches simples et répétitives, à moindre coût." },
];

const message = (e: unknown) =>
  e instanceof ErreurClient || e instanceof Error ? e.message : String(e);

function Gammes() {
  const gammes = useEtat((e) => e.equipe?.gammes ?? null);
  const agents = useEtat((e) => e.agents);
  const [enCours, setEnCours] = useState<Gamme | null>(null);

  if (!gammes) {
    return <p className="message-vide">Les gammes apparaîtront une fois l'équipe créée.</p>;
  }

  const changer = async (gamme: Gamme, nom: string, valeur: string | null) => {
    setEnCours(gamme);
    try {
      await api("/api/equipe/gammes", { method: "PUT", body: JSON.stringify({ [gamme]: valeur }) });
      magasin.alerter("info", `Gamme « ${nom} » : ${valeur ?? "aucun modèle"}.`, 3000);
    } catch (e) {
      magasin.alerter("erreur", `Gamme non modifiée : ${message(e)}`);
    } finally {
      setEnCours(null);
    }
  };

  return (
    <div className="cartes">
      {GAMMES.map((g) => {
        const nb = agents?.filter((a) => a.choixModele === g.id).length ?? 0;
        return (
          <div key={g.id} className="carte carte-gamme">
            <div>
              <h3>
                {g.nom}{" "}
                <span className="etiquette">
                  {nb} agent{nb > 1 ? "s" : ""}
                </span>
                {!gammes[g.id] && nb > 0 && (
                  <span className="etiquette etiquette-attention">à régler</span>
                )}
              </h3>
              <p className="texte-doux">{g.usage}</p>
            </div>
            <ChoixModele
              valeur={gammes[g.id]}
              permettreAucun
              desactive={enCours === g.id}
              onChoisir={(v) => void changer(g.id, g.nom, v)}
            />
          </div>
        );
      })}
    </div>
  );
}

function LigneFournisseur({ f }: { f: ResumeFournisseur }) {
  const [saisie, setSaisie] = useState(false);
  const [cle, setCle] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const appeler = async (methode: "POST" | "DELETE") => {
    setEnCours(true);
    setErreur(null);
    try {
      await api(`/api/fournisseurs/${encodeURIComponent(f.id)}/connexion`, {
        method: methode,
        ...(methode === "POST" ? { body: JSON.stringify({ cle }) } : {}),
      });
      setSaisie(false);
      setCle("");
    } catch (e) {
      setErreur(message(e));
    } finally {
      setEnCours(false);
    }
  };

  const connecter = (e: FormEvent) => {
    e.preventDefault();
    if (cle.trim()) void appeler("POST");
  };

  return (
    <li className="ligne-fournisseur">
      <div className="ligne-fournisseur-entete">
        <span className={`pastille ${f.connecte ? "ok" : ""}`} />
        <span className="ligne-fournisseur-nom">{f.nom}</span>
        <span className="texte-faible">
          {f.modeles} modèle{f.modeles > 1 ? "s" : ""}
          {f.connecte && f.connexion === "environnement" && " · par variable d'environnement"}
          {f.connecte && f.connexion === "configuration" && " · par la configuration d'opencode"}
        </span>
        <span className="barre-espace" />
        {f.connecte && f.connexion === "cle" && (
          <button
            type="button"
            className="bouton"
            disabled={enCours}
            onClick={() => void appeler("DELETE")}
          >
            Déconnecter
          </button>
        )}
        {!f.connecte && f.accepteCle && !saisie && (
          <button type="button" className="bouton" onClick={() => setSaisie(true)}>
            Connecter
          </button>
        )}
        {!f.connecte && !f.accepteCle && (
          <span className="texte-faible" title="Ce fournisseur se connecte par un compte">
            par compte : <code>opencode auth login</code>
          </span>
        )}
      </div>
      {saisie && (
        <form className="formulaire-cle" onSubmit={connecter}>
          <label className="visuellement-cache" htmlFor={`cle-${f.id}`}>
            Clé d'API {f.nom}
          </label>
          <input
            id={`cle-${f.id}`}
            type="password"
            autoComplete="off"
            // biome-ignore lint/a11y/noAutofocus: la saisie vient d'être demandée
            autoFocus
            placeholder={f.variablesEnv[0] ? `Clé d'API (${f.variablesEnv[0]})` : "Clé d'API"}
            value={cle}
            onChange={(e) => setCle(e.target.value)}
          />
          <button
            type="submit"
            className="bouton bouton-principal"
            disabled={enCours || !cle.trim()}
          >
            {enCours ? "Vérification…" : "Enregistrer"}
          </button>
          <button type="button" className="bouton" onClick={() => setSaisie(false)}>
            Annuler
          </button>
        </form>
      )}
      {saisie && (
        <p className="texte-faible">
          La clé est confiée à opencode, qui la range avec ses autres clés ; la plateforme ne la
          conserve pas.
        </p>
      )}
      {erreur && <p className="texte-erreur">{erreur}</p>}
    </li>
  );
}

function Fournisseurs() {
  const fournisseurs = useEtat((e) => e.fournisseurs);
  const [recherche, setRecherche] = useState("");

  const { connectes, trouves } = useMemo(() => {
    const liste = fournisseurs ?? [];
    const terme = recherche.trim().toLowerCase();
    return {
      connectes: liste.filter((f) => f.connecte),
      trouves: terme
        ? liste.filter(
            (f) => !f.connecte && (f.nom.toLowerCase().includes(terme) || f.id.includes(terme)),
          )
        : [],
    };
  }, [fournisseurs, recherche]);

  if (fournisseurs === null) return <p className="message-vide">Chargement…</p>;
  const autres = fournisseurs.length - connectes.length;

  return (
    <>
      <h3 className="sous-section">Connectés</h3>
      {connectes.length === 0 ? (
        <p className="message-vide">Aucun fournisseur connecté.</p>
      ) : (
        <ul className="liste-fournisseurs">
          {connectes.map((f) => (
            <LigneFournisseur key={f.id} f={f} />
          ))}
        </ul>
      )}
      <h3 className="sous-section">Connecter un autre fournisseur</h3>
      <input
        type="search"
        className="champ-recherche"
        placeholder={`Rechercher parmi ${autres} fournisseurs (Anthropic, Mistral, OpenRouter…)`}
        aria-label="Rechercher un fournisseur"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
      />
      {recherche.trim() && trouves.length === 0 && (
        <p className="message-vide">Aucun fournisseur ne correspond.</p>
      )}
      {trouves.length > 0 && (
        <ul className="liste-fournisseurs">
          {trouves.slice(0, 30).map((f) => (
            <LigneFournisseur key={f.id} f={f} />
          ))}
        </ul>
      )}
      {trouves.length > 30 && (
        <p className="texte-faible">{trouves.length - 30} autres : précise la recherche.</p>
      )}
    </>
  );
}

export function VueFournisseurs() {
  const erreur = useEtat((e) => e.erreurFournisseurs);
  const iaPrete = useEtat((e) => e.sante?.ia.etat === "pret");

  // Charge à l'ouverture, et réessaie quand opencode devient prêt.
  useEffect(() => {
    if (iaPrete) void connexion.charger("fournisseurs");
  }, [iaPrete]);

  return (
    <>
      <header className="vue-entete">
        <h1 className="vue-titre">Fournisseurs et modèles</h1>
      </header>
      <div className="vue-corps">
        <div className="page">
          <section>
            <h2>Gammes de modèles</h2>
            <p className="texte-doux">
              Chaque classe utilise une gamme. Changer le modèle d'une gamme change celui de tous
              ses agents, dès leur message suivant.
            </p>
            <Gammes />
          </section>
          <section>
            <h2>Fournisseurs</h2>
            {erreur && !iaPrete ? (
              <div className="encart-erreur">
                <p>Impossible de lister les fournisseurs : {erreur}</p>
                <p className="texte-faible">La liste se chargera dès qu'opencode sera prêt.</p>
              </div>
            ) : erreur ? (
              <div className="encart-erreur">
                <p>{erreur}</p>
                <button
                  type="button"
                  className="bouton"
                  onClick={() => void connexion.charger("fournisseurs")}
                >
                  Réessayer
                </button>
              </div>
            ) : (
              <Fournisseurs />
            )}
          </section>
        </div>
      </div>
    </>
  );
}
