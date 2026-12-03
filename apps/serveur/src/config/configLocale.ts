/**
 * Configuration propre à cette machine (conception §3.3) : jamais versionnée.
 * Emplacement : `~/.config/monequipe/local.json`, ou `$MONEQUIPE_CONFIG_DIR/local.json`.
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { ecrireJson, lireJsonSiExiste } from "../fs/fichiers";

const schemaProjetConnu = z.object({
  id: z.string().min(1),
  chemin: z.string().min(1),
  ajouteLe: z.string(),
});

const schemaConfigLocale = z.object({
  version: z.literal(1),
  /** Chemin du dépôt d'expérience de l'équipe ; `null` tant qu'il n'est pas créé. */
  depotEquipe: z.string().nullable(),
  projets: z.array(schemaProjetConnu),
});

export type ProjetConnu = z.infer<typeof schemaProjetConnu>;
export type DonneesConfigLocale = z.infer<typeof schemaConfigLocale>;

export function dossierConfigParDefaut(): string {
  return process.env.MONEQUIPE_CONFIG_DIR ?? join(homedir(), ".config", "monequipe");
}

function valeursParDefaut(): DonneesConfigLocale {
  return { version: 1, depotEquipe: null, projets: [] };
}

export class ConfigLocale {
  private constructor(
    readonly fichier: string,
    private donnees: DonneesConfigLocale,
  ) {}

  /** Charge la configuration, ou part des valeurs par défaut si le fichier n'existe pas. */
  static async charger(dossier = dossierConfigParDefaut()): Promise<ConfigLocale> {
    const fichier = join(dossier, "local.json");
    const brut = await lireJsonSiExiste(fichier);
    if (brut === undefined) return new ConfigLocale(fichier, valeursParDefaut());
    const resultat = schemaConfigLocale.safeParse(brut);
    if (!resultat.success) {
      throw new Error(
        `Configuration locale invalide (${fichier}) : ${z.prettifyError(resultat.error)}`,
      );
    }
    return new ConfigLocale(fichier, resultat.data);
  }

  get valeurs(): Readonly<DonneesConfigLocale> {
    return this.donnees;
  }

  /**
   * Applique une modification et l'enregistre immédiatement. Les modifications sont
   * exécutées l'une après l'autre, pour qu'aucune n'en écrase une autre.
   */
  modifier(modification: (d: DonneesConfigLocale) => void): Promise<void> {
    const suivante = this.file.then(async () => {
      const copie = structuredClone(this.donnees);
      modification(copie);
      const valide = schemaConfigLocale.parse(copie);
      await ecrireJson(this.fichier, valide);
      this.donnees = valide;
    });
    // La file continue même si cette modification échoue.
    this.file = suivante.catch(() => {});
    return suivante;
  }

  private file: Promise<void> = Promise.resolve();
}
