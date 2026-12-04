/** Fenêtre modale, sur l'élément `<dialog>` natif (focus, Échap et accessibilité gérés). */
import { type ReactNode, useEffect, useRef } from "react";

interface Props {
  titre: string;
  ouvert: boolean;
  onFermer: () => void;
  children: ReactNode;
}

export function Dialogue({ titre, ouvert, onFermer, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ouvert && !d.open) d.showModal();
    if (!ouvert && d.open) d.close();
  }, [ouvert]);

  return (
    <dialog ref={ref} className="dialogue" aria-labelledby="titre-dialogue" onClose={onFermer}>
      <header className="dialogue-entete">
        <h2 id="titre-dialogue">{titre}</h2>
        <button type="button" className="bouton-icone" aria-label="Fermer" onClick={onFermer}>
          ✕
        </button>
      </header>
      {ouvert && children}
    </dialog>
  );
}
