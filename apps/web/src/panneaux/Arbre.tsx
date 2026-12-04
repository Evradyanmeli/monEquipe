/**
 * Arborescence du projet actif (S1-18), sous son nom dans la colonne de gauche.
 * Chargée dossier par dossier ; rafraîchie quand un agent touche des fichiers du projet.
 */
import type { ContenuDossier, EntreeArbre, Projet } from "@monequipe/commun";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ErreurClient } from "../api/client";
import { ancetres } from "../etat/fichiers";
import { connexion, naviguer, useEtat } from "../etat/react";

type EtatDossier = ContenuDossier | { erreur: string };

const ICONES: Record<string, string> = {
  md: "📝",
  html: "🌐",
  htm: "🌐",
  png: "🖼️",
  jpg: "🖼️",
  jpeg: "🖼️",
  gif: "🖼️",
  svg: "🖼️",
  webp: "🖼️",
  json: "🧾",
};
const icone = (e: EntreeArbre) =>
  e.type === "dossier" ? "📁" : (ICONES[e.nom.split(".").pop()?.toLowerCase() ?? ""] ?? "📄");

export function Arbre({ projet }: { projet: Projet }) {
  const vue = useEtat((e) => e.vue);
  const [dossiers, setDossiers] = useState<Record<string, EtatDossier>>({});
  const [ouverts, setOuverts] = useState<Set<string>>(() => new Set([""]));
  const charges = useRef(new Set<string>());

  const charger = useCallback(
    async (chemin: string) => {
      charges.current.add(chemin);
      try {
        const contenu = await api<ContenuDossier>(
          `/api/projets/${encodeURIComponent(projet.id)}/arbre?chemin=${encodeURIComponent(chemin)}`,
        );
        setDossiers((d) => ({ ...d, [chemin]: contenu }));
      } catch (e) {
        const erreur = e instanceof ErreurClient ? e.message : String(e);
        setDossiers((d) => ({ ...d, [chemin]: { erreur } }));
      }
    },
    [projet.id],
  );

  // Nouveau projet actif : on repart de la racine.
  useEffect(() => {
    charges.current = new Set();
    setDossiers({});
    setOuverts(new Set([""]));
    void charger("");
  }, [charger]);

  // Fichier ouvert (depuis le chat par exemple) : on déplie son chemin.
  const fichierOuvert = vue.type === "fichier" ? vue.chemin : null;
  useEffect(() => {
    if (!fichierOuvert) return;
    const aOuvrir = ancetres(fichierOuvert);
    setOuverts((o) => new Set([...o, ...aOuvrir]));
    for (const d of aOuvrir) if (!charges.current.has(d)) void charger(d);
  }, [fichierOuvert, charger]);

  // Un agent a touché des fichiers de ce projet : on relit les dossiers déjà chargés.
  useEffect(
    () =>
      connexion.ecouter((e) => {
        if (e.type === "chat.message" && e.projetId === projet.id && e.message.fichiers?.length) {
          for (const d of charges.current) void charger(d);
        }
      }),
    [projet.id, charger],
  );

  const basculer = (chemin: string) => {
    setOuverts((o) => {
      const n = new Set(o);
      if (n.has(chemin)) n.delete(chemin);
      else {
        n.add(chemin);
        if (!charges.current.has(chemin)) void charger(chemin);
      }
      return n;
    });
  };

  const rendre = (chemin: string, profondeur: number) => {
    const d = dossiers[chemin];
    const retrait = { paddingLeft: 10 + profondeur * 14 };
    if (!d)
      return (
        <li className="arbre-info" style={retrait}>
          Chargement…
        </li>
      );
    if ("erreur" in d)
      return (
        <li className="arbre-info texte-erreur" style={retrait}>
          {d.erreur}
        </li>
      );
    return (
      <>
        {d.entrees.length === 0 && profondeur > 0 && (
          <li className="arbre-info" style={retrait}>
            vide
          </li>
        )}
        {d.entrees.map((e) => {
          const ouvert = e.type === "dossier" && ouverts.has(e.chemin);
          const bloque = e.horsProjet === true;
          return (
            <li key={e.chemin}>
              <button
                type="button"
                className="element arbre-element"
                style={retrait}
                disabled={bloque}
                aria-expanded={e.type === "dossier" ? ouvert : undefined}
                aria-current={fichierOuvert === e.chemin}
                title={bloque ? "Lien vers l'extérieur du projet : non ouvert" : e.chemin}
                onClick={() =>
                  e.type === "dossier"
                    ? basculer(e.chemin)
                    : naviguer({ type: "fichier", chemin: e.chemin })
                }
              >
                <span className="arbre-chevron" aria-hidden="true">
                  {e.type === "dossier" ? (ouvert ? "▾" : "▸") : ""}
                </span>
                <span aria-hidden="true">{icone(e)}</span>
                <span className="element-texte">{e.nom}</span>
                {e.lien && <span className="element-detail">{bloque ? "↗ externe" : "↗"}</span>}
              </button>
              {ouvert && <ul className="liste">{rendre(e.chemin, profondeur + 1)}</ul>}
            </li>
          );
        })}
        {d.tronque && (
          <li className="arbre-info" style={retrait}>
            … liste coupée (trop d'entrées)
          </li>
        )}
      </>
    );
  };

  return (
    <div className="arbre">
      <ul className="liste" aria-label={`Fichiers de ${projet.nom}`}>
        {rendre("", 1)}
      </ul>
    </div>
  );
}
