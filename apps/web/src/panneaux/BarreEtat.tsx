/** Barre du bas : connexion, outil d'IA, notifications, thème (conception §14.1). */
import type { EtatFournisseurIA } from "@monequipe/commun";
import { useEtat } from "../etat/react";
import { PREFERENCES, type PreferenceTheme, useTheme } from "../theme/theme";

const NOMS_THEME: Record<PreferenceTheme, string> = {
  systeme: "Auto",
  clair: "Clair",
  sombre: "Sombre",
};

function decrireIA(ia: EtatFournisseurIA | undefined): { classe: string; texte: string } {
  switch (ia?.etat) {
    case "pret":
      return { classe: "ok", texte: "opencode prêt" };
    case "demarrage":
      return { classe: "attente", texte: "opencode démarre…" };
    case "erreur":
      return { classe: "erreur", texte: `opencode en erreur : ${ia.message}` };
    case "arrete":
      return { classe: "", texte: "opencode arrêté" };
    default:
      return { classe: "", texte: "opencode : état inconnu" };
  }
}

export function BarreEtat({ basculerJournal }: { basculerJournal: () => void }) {
  const connexion = useEtat((e) => e.connexion);
  const sante = useEtat((e) => e.sante);
  const enCours = useEtat((e) => e.reponsesEnCours.length);
  const [theme, setTheme] = useTheme();

  const injoignable = sante === null && connexion !== "connexion";
  const ia = decrireIA(sante?.ia);

  return (
    <footer className="barre">
      <span className="barre-etat" role="status">
        <span
          className={`pastille ${injoignable ? "erreur" : connexion === "connecte" ? "ok" : "attente"}`}
        />
        {injoignable
          ? "Orchestrateur injoignable"
          : connexion === "connecte"
            ? "Connecté"
            : connexion === "reconnexion"
              ? "Reconnexion…"
              : "Connexion…"}
      </span>
      {!injoignable && sante && (
        <span className="barre-etat" title={sante.ia.etat === "pret" ? sante.ia.url : undefined}>
          <span className={`pastille ${ia.classe}`} />
          {ia.texte}
        </span>
      )}
      <span className="barre-etat">
        🔔{" "}
        {enCours > 0 ? `${enCours} réponse${enCours > 1 ? "s" : ""} en cours` : "Rien en attente"}
      </span>
      <span className="barre-espace" />
      <button type="button" className="bouton-journal" onClick={basculerJournal}>
        Journal
      </button>
      <fieldset className="selecteur-theme">
        <legend className="visuellement-cache">Thème</legend>
        {PREFERENCES.map((p) => (
          <button key={p} type="button" aria-pressed={theme === p} onClick={() => setTheme(p)}>
            {NOMS_THEME[p]}
          </button>
        ))}
      </fieldset>
    </footer>
  );
}
