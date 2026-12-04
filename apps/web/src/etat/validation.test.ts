import { describe, expect, it } from "vitest";
import { problemeNom } from "./validation";

describe("problemeNom (mêmes règles que le serveur)", () => {
  it("accepte un nom de dossier ordinaire, y compris avec espaces, accents ou point initial", () => {
    for (const nom of ["boutique", "Mon projet", "Café 2", ".outils", ""]) {
      expect(problemeNom(nom)).toBeNull();
    }
  });

  it("refuse les caractères interdits, les noms réservés et les noms trop longs", () => {
    for (const nom of ["a/b", "a\\b", "a:b", "quoi?", "<x>", "a|b", ".", ".."]) {
      expect(problemeNom(nom)).not.toBeNull();
    }
    expect(problemeNom("x".repeat(101))).toContain("100");
  });
});
