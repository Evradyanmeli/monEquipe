import type { Evenement } from "@monequipe/commun";
import { describe, expect, it, vi } from "vitest";
import { BusEvenements } from "./bus";

describe("BusEvenements", () => {
  it("diffuse aux abonnés avec un id et un horodatage", () => {
    const bus = new BusEvenements();
    const recus: Evenement[] = [];
    bus.abonner((e) => recus.push(e));
    bus.emettre({ type: "projet.retire", projetId: "p1" });
    expect(recus).toHaveLength(1);
    expect(recus[0]).toMatchObject({ type: "projet.retire", projetId: "p1" });
    expect(recus[0]?.id).toBeTruthy();
    expect(recus[0]?.ts).toBeTruthy();
  });

  it("arrête de diffuser après désabonnement", () => {
    const bus = new BusEvenements();
    const abonne = vi.fn();
    const desabonner = bus.abonner(abonne);
    desabonner();
    bus.emettre({ type: "projet.retire", projetId: "p1" });
    expect(abonne).not.toHaveBeenCalled();
    expect(bus.nombreAbonnes).toBe(0);
  });

  it("un abonné en erreur n'empêche pas les autres de recevoir", () => {
    const bus = new BusEvenements();
    const erreurConsole = vi.spyOn(console, "error").mockImplementation(() => {});
    const second = vi.fn();
    bus.abonner(() => {
      throw new Error("boum");
    });
    bus.abonner(second);
    bus.emettre({ type: "projet.retire", projetId: "p1" });
    expect(second).toHaveBeenCalledOnce();
    erreurConsole.mockRestore();
  });
});
