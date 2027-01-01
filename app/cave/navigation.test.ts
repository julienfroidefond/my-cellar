import { describe, expect, it } from "vitest";

import {
  decodeSlotIndex,
  describeSlot,
  moveFocus,
  resolveSlot,
  slotIndexForWine,
  slotRefForWine,
} from "./navigation";
import type { RackData, WineRef } from "./types";

const config = {
  levels: [
    { front: 3, back: 2 },
    { front: 4, back: 0 },
  ],
};

const twoDepthConfig = {
  levels: [
    { front: 3, back: 2 },
    { front: 3, back: 2 },
  ],
};

function wine(overrides: Partial<WineRef>): WineRef {
  return {
    id: "slot-wine",
    vintageId: "vintage-1",
    wineId: "wine-1",
    name: "Cuvée",
    producer: null,
    color: "rouge",
    vintage: 2020,
    quantity: 1,
    totalInCellar: 1,
    appellation: null,
    region: null,
    imageUrl: null,
    drinkFrom: null,
    drinkUntil: null,
    maturityPhase: null,
    maturityManual: false,
    rackId: "rack-1",
    rackRow: null,
    rackCol: null,
    ...overrides,
  };
}

const rack: RackData = {
  id: "rack-1",
  name: "A",
  config,
  numCols: 4,
  wines: [wine({ id: "wine-slot", rackRow: 0, rackCol: 0 })],
};

const twoDepthRack: RackData = {
  id: "rack-1",
  name: "A",
  config: twoDepthConfig,
  numCols: 3,
  wines: [],
};

describe("navigation dans un casier", () => {
  it("décode les emplacements dans l'ordre étagère avant puis arrière", () => {
    expect(decodeSlotIndex(config, 0)).toMatchObject({ levelIndex: 0, side: "avant", col: 0 });
    expect(decodeSlotIndex(config, 2)).toMatchObject({ levelIndex: 0, side: "avant", col: 2 });
    expect(decodeSlotIndex(config, 3)).toMatchObject({ levelIndex: 0, side: "arrière", col: 0 });
    expect(decodeSlotIndex(config, 5)).toMatchObject({ levelIndex: 1, side: "avant", col: 0 });
    expect(decodeSlotIndex(config, 9)).toBeNull();
    expect(decodeSlotIndex(config, -1)).toBeNull();
  });

  it("se déplace horizontalement sans sortir de la rangée", () => {
    const from = { rackId: "rack-1", slotIndex: 1 };
    expect(moveFocus([rack], from, "left")).toEqual({ rackId: "rack-1", slotIndex: 0 });
    expect(moveFocus([rack], from, "right")).toEqual({ rackId: "rack-1", slotIndex: 2 });
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 0 }, "left")).toBeNull();
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 2 }, "right")).toBeNull();
    // La rangée arrière reste une rangée distincte.
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 3 }, "right")).toEqual({ rackId: "rack-1", slotIndex: 4 });
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 4 }, "right")).toBeNull();
  });

  it("change de rangée avant/arrière sans changer d'étagère", () => {
    // Avant colonne 1 → arrière colonne 1.
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 1 }, "back")).toEqual({ rackId: "rack-1", slotIndex: 4 });
    // Retour vers l'avant, même colonne.
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 4 }, "front")).toEqual({ rackId: "rack-1", slotIndex: 1 });
    // Rangée arrière plus courte : la colonne est bornée.
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 2 }, "back")).toEqual({ rackId: "rack-1", slotIndex: 4 });
    // Déjà sur la rangée demandée ou rangée absente.
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 4 }, "back")).toBeNull();
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 0 }, "front")).toBeNull();
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 6 }, "back")).toBeNull();
  });

  it("monte et descend entre les étagères à profondeur égale", () => {
    // Avant étagère du haut → avant étagère du bas (colonne 1).
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 1 }, "down")).toEqual({ rackId: "rack-1", slotIndex: 6 });
    // Avant étagère du bas, colonne 3 → rangée au-dessus plus courte (colonne 2).
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 8 }, "up")).toEqual({ rackId: "rack-1", slotIndex: 2 });
    // La profondeur est conservée quand elle existe sur l'étagère voisine.
    expect(moveFocus([twoDepthRack], { rackId: "rack-1", slotIndex: 3 }, "down")).toEqual({ rackId: "rack-1", slotIndex: 8 });
    expect(moveFocus([twoDepthRack], { rackId: "rack-1", slotIndex: 8 }, "up")).toEqual({ rackId: "rack-1", slotIndex: 3 });
    // Sans rangée arrière sur l'étagère voisine, bascule sur la rangée disponible.
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 4 }, "down")).toEqual({ rackId: "rack-1", slotIndex: 6 });
    // Bords haut et bas.
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 3 }, "up")).toBeNull();
    expect(moveFocus([rack], { rackId: "rack-1", slotIndex: 5 }, "down")).toBeNull();
  });

  it("résout les bouteilles et les emplacements vides", () => {
    expect(slotIndexForWine(rack, rack.wines[0])).toBe(0);
    expect(slotIndexForWine(rack, wine({ rackRow: 9, rackCol: 0 }))).toBeNull();
    expect(slotRefForWine([rack], rack.wines[0])).toEqual({ rackId: "rack-1", slotIndex: 0 });
    expect(resolveSlot([rack], { rackId: "rack-1", slotIndex: 0 })?.wine?.id).toBe("wine-slot");
    expect(resolveSlot([rack], { rackId: "rack-1", slotIndex: 1 })?.wine).toBeNull();
    expect(resolveSlot([rack], { rackId: "rack-1", slotIndex: 42 })).toBeNull();
    expect(resolveSlot([rack], { rackId: "missing", slotIndex: 0 })).toBeNull();
  });

  it("décrit un emplacement pour l'interface", () => {
    expect(describeSlot(rack, 0)).toBe("Étagère 2 · avant · pos. 1");
    expect(describeSlot(rack, 8)).toBe("Étagère 1 · avant · pos. 4");
    expect(describeSlot(rack, 99)).toBe("Emplacement 100");
  });
});
