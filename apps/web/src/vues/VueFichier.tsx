/**
 * Aperçu d'un fichier du projet actif (S1-18, conception §14.2) : code coloré, Markdown
 * rendu, page HTML affichée (dans un bac à sable), images.
 */
import type { ApercuFichier, Projet } from "@monequipe/commun";
import { useEffect, useState } from "react";
import { api, ErreurClient } from "../api/client";
import { colorer, dossierDe, urlBrut } from "../etat/fichiers";
import { formaterNombre } from "../etat/format";
import { markdownEnHtml } from "../etat/markdown";
import { connexion, useEtat } from "../etat/react";

type Affichage = "rendu" | "source";

const taille = (octets: number) =>
  octets < 1024
    ? `${octets} o`
    : octets < 1024 ** 2
      ? `${formaterNombre(octets / 1024)} Ko`
      : `${formaterNombre(octets / 1024 ** 2)} Mo`;

function Code({ texte, langage }: { texte: string; langage?: string }) {
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    let annule = false;
    setHtml(null);
    colorer(texte, langage).then(
      (h) => !annule && setHtml(h),
      () => {},
    );
    return () => {
      annule = true;
    };
  }, [texte, langage]);

  const lignes = texte.split("\n").length - (texte.endsWith("\n") ? 1 : 0);
  return (
    <div className="code">
      <pre className="code-numeros" aria-hidden="true">
        {Array.from({ length: Math.max(lignes, 1) }, (_, i) => i + 1).join("\n")}
      </pre>
      {html === null ? (
        <pre className="code-texte">{texte}</pre>
      ) : (
        // biome-ignore lint/security/noDangerouslySetInnerHtml: HTML produit par highlight.js, qui échappe le code
        <pre className="code-texte hljs" dangerouslySetInnerHTML={{ __html: html }} />
      )}
    </div>
  );
}

function Apercu({
  projet,
  f,
  affichage,
}: {
  projet: Projet;
  f: ApercuFichier;
  affichage: Affichage;
}) {
  const brut = urlBrut(projet.id, f.chemin);
  if (f.nature === "image") {
    return (
      <div className="apercu-image">
        <img src={brut} alt={f.nom} />
      </div>
    );
  }
  if (f.nature === "binaire") {
    return (
      <div className="encart">
        <h2>Fichier binaire</h2>
        <p>Pas d'aperçu pour ce type de fichier ({f.mime}).</p>
        <p>
          <a className="bouton" href={brut} target="_blank" rel="noopener noreferrer">
            Ouvrir le fichier brut
          </a>
        </p>
      </div>
    );
  }
  const texte = f.contenu ?? "";
  if (affichage === "rendu" && f.langage === "html") {
    // Double bac à sable : l'attribut `sandbox` ici, et l'en-tête CSP du serveur.
    return (
      <iframe
        className="apercu-html"
        title={`Aperçu de ${f.nom}`}
        src={brut}
        sandbox="allow-scripts allow-forms allow-popups"
      />
    );
  }
  if (affichage === "rendu" && f.langage === "markdown") {
    const dossier = dossierDe(f.chemin);
    // Adresse du dossier du fichier, finie par « / » : base de ses images relatives.
    const base = dossier ? `${urlBrut(projet.id, dossier)}/` : urlBrut(projet.id, "");
    return (
      <div
        className="markdown apercu-markdown"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: HTML nettoyé par DOMPurify (markdownEnHtml)
        dangerouslySetInnerHTML={{ __html: markdownEnHtml(texte, { baseImages: base }) }}
      />
    );
  }
  return <Code texte={texte} {...(f.langage ? { langage: f.langage } : {})} />;
}

export function VueFichier({ chemin }: { chemin: string }) {
  const projet = useEtat((e) => e.projets?.find((p) => p.id === e.projetActif));
  const [fichier, setFichier] = useState<ApercuFichier | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [affichage, setAffichage] = useState<Affichage>("rendu");
  const [version, setVersion] = useState(0);
  const projetId = projet?.id;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` déclenche une relecture
  useEffect(() => {
    if (!projetId) return;
    let annule = false;
    setErreur(null);
    api<ApercuFichier>(
      `/api/projets/${encodeURIComponent(projetId)}/fichier?chemin=${encodeURIComponent(chemin)}`,
    ).then(
      (f) => !annule && setFichier(f),
      (e) => {
        if (annule) return;
        setFichier(null);
        setErreur(e instanceof ErreurClient ? e.message : String(e));
      },
    );
    return () => {
      annule = true;
    };
  }, [projetId, chemin, version]);

  // Un agent vient de modifier ce fichier : on le relit.
  useEffect(
    () =>
      connexion.ecouter((e) => {
        if (
          e.type === "chat.message" &&
          e.projetId === projetId &&
          e.message.fichiers?.includes(chemin)
        ) {
          setVersion((v) => v + 1);
        }
      }),
    [projetId, chemin],
  );

  const aDeuxVues =
    fichier?.nature === "texte" && (fichier.langage === "html" || fichier.langage === "markdown");
  const nomFichier = chemin.split("/").pop() ?? chemin;

  return (
    <>
      <header className="vue-entete">
        <h1 className="vue-titre" title={chemin}>
          {nomFichier}
        </h1>
        <span className="vue-sous-titre">
          {dossierDe(chemin) && `${dossierDe(chemin)}/ · `}
          {projet?.nom}
          {fichier && ` · ${taille(fichier.taille)}`}
        </span>
        <span className="barre-espace" />
        {aDeuxVues && (
          <fieldset className="selecteur-theme">
            <legend className="visuellement-cache">Affichage</legend>
            {(["rendu", "source"] as const).map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={affichage === a}
                onClick={() => setAffichage(a)}
              >
                {a === "rendu" ? (fichier?.langage === "html" ? "Aperçu" : "Rendu") : "Source"}
              </button>
            ))}
          </fieldset>
        )}
        {projet && fichier && fichier.nature !== "binaire" && (
          <a
            className="bouton"
            href={urlBrut(projet.id, chemin)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ouvrir ↗
          </a>
        )}
      </header>
      <div className="vue-corps vue-fichier">
        {!projet && <p className="message-vide">Aucun projet actif.</p>}
        {erreur && (
          <div className="encart">
            <h2>Fichier non disponible</h2>
            <p>{erreur}</p>
          </div>
        )}
        {fichier?.tronque && (
          <p className="avertissement">
            Fichier trop gros : seul le premier Mo est affiché ({taille(fichier.taille)} au total).
          </p>
        )}
        {projet && fichier && <Apercu projet={projet} f={fichier} affichage={affichage} />}
      </div>
    </>
  );
}
