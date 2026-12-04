/** Colonne de droite : ce que la plateforme fait, en direct (journal d'équipe en S2-10). */
import { useEffect, useRef } from "react";
import { useEtat } from "../etat/react";

const heure = (ts: string) =>
  new Date(ts).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

export function Journal() {
  const lignes = useEtat((e) => e.journal);
  const fin = useRef<HTMLLIElement>(null);

  // Suit les nouveaux événements, comme un terminal.
  useEffect(() => {
    if (lignes.length > 0) fin.current?.scrollIntoView({ block: "end" });
  }, [lignes]);

  return (
    <aside className="colonne colonne-droite" aria-labelledby="titre-journal">
      <div className="section-entete" style={{ padding: "14px 16px 8px" }}>
        <span id="titre-journal">Journal en direct</span>
      </div>
      {lignes.length === 0 ? (
        <p className="message-vide" style={{ padding: "0 16px" }}>
          Rien pour l'instant. Les actions de l'équipe apparaîtront ici en direct.
        </p>
      ) : (
        <ol className="journal" aria-live="polite">
          {lignes.map((l, i) => (
            <li
              key={l.id}
              ref={i === lignes.length - 1 ? fin : undefined}
              className={l.alerte ? "journal-alerte" : undefined}
            >
              <time className="journal-heure" dateTime={l.ts}>
                {heure(l.ts)}
              </time>
              <span aria-hidden="true">{l.icone}</span>
              <span>{l.texte}</span>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
