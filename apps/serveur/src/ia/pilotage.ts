/**
 * Relie l'outil d'IA au reste de l'orchestrateur : démarrage avec l'équipe, puis
 * reconfiguration à chaque modification de l'équipe (ajout d'agent, outils, permissions…).
 * L'adaptateur ne redémarre que si sa configuration générée change vraiment.
 */

import type { ServiceEquipe } from "../equipe/serviceEquipe";
import type { BusEvenements } from "../evenements/bus";
import type { DefinitionEquipe, FournisseurIA } from "./fournisseur";

function definition(equipe: ServiceEquipe): DefinitionEquipe | undefined {
  if (!equipe.etat().configuree) return undefined;
  const registre = equipe.registre;
  return { agents: registre.listerAgents(), equipe: registre.equipe };
}

/**
 * Démarre l'outil d'IA si une équipe est configurée. N'échoue pas : un problème est
 * visible dans `ia.etat()` (et donc dans `/api/sante`).
 * Renvoie la fonction qui arrête le suivi des modifications.
 */
export async function piloterIA(
  ia: FournisseurIA,
  equipe: ServiceEquipe,
  bus: BusEvenements,
  delaiRegroupementMs = 300,
): Promise<() => void> {
  const appliquer = async () => {
    const def = definition(equipe);
    if (!def) return;
    try {
      await ia.reconfigurer(def);
    } catch (e) {
      console.error(`⚠ Outil d'IA : ${(e as Error).message}`);
    }
  };

  // Plusieurs modifications rapprochées (création d'équipe, rafale d'édition) → une seule.
  let minuteur: NodeJS.Timeout | undefined;
  const desabonner = bus.abonner((e) => {
    if (e.type !== "equipe.modifiee") return;
    clearTimeout(minuteur);
    minuteur = setTimeout(() => void appliquer(), delaiRegroupementMs);
  });

  await appliquer();
  return () => {
    clearTimeout(minuteur);
    desabonner();
  };
}
