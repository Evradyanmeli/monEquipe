import type { EtatSante } from "@monequipe/commun";
import { useEffect, useState } from "react";

export function App() {
  const [sante, setSante] = useState<EtatSante | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/sante")
      .then((r) => r.json() as Promise<EtatSante>)
      .then(setSante)
      .catch((e: unknown) => setErreur(String(e)));
  }, []);

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: 24 }}>
      <h1>monEquipe</h1>
      {sante && <p>Orchestrateur joignable (démarré le {sante.demarreLe}).</p>}
      {erreur && <p>Orchestrateur injoignable : {erreur}</p>}
      {!sante && !erreur && <p>Connexion à l'orchestrateur…</p>}
    </main>
  );
}
