import { encodeSlot, slotLabel, type RackConfig, type SlotPosition } from "@/lib/rack-configs";
import type { RackData, WineRef } from "./types";

export type Direction = "up" | "down" | "left" | "right";

/** Emplacement physique désigné par son casier et son index linéaire (étagère + rangée + colonne). */
export type SlotRef = { rackId: string; slotIndex: number };

type Row = { levelIndex: number; side: "avant" | "arrière"; count: number };

/**
 * Rangées d'un casier dans l'ordre visuel du plan (de haut en bas) :
 * pour chaque étagère, la rangée arrière puis la rangée avant.
 */
function rowsForConfig(config: RackConfig): Row[] {
  const rows: Row[] = [];
  config.levels.forEach(({ front, back }, levelIndex) => {
    if (back > 0) rows.push({ levelIndex, side: "arrière", count: back });
    if (front > 0) rows.push({ levelIndex, side: "avant", count: front });
  });
  return rows;
}

/** Convertit un index linéaire d'emplacement en position lisible (étagère, rangée, colonne). */
export function decodeSlotIndex(config: RackConfig, slotIndex: number): SlotPosition | null {
  if (!Number.isInteger(slotIndex) || slotIndex < 0) return null;
  let offset = 0;
  for (let levelIndex = 0; levelIndex < config.levels.length; levelIndex++) {
    const { front, back } = config.levels[levelIndex];
    if (slotIndex < offset + front) {
      return {
        levelIndex,
        totalLevels: config.levels.length,
        side: "avant",
        col: slotIndex - offset,
        colsInRow: front,
      };
    }
    offset += front;
    if (slotIndex < offset + back) {
      return {
        levelIndex,
        totalLevels: config.levels.length,
        side: "arrière",
        col: slotIndex - offset,
        colsInRow: back,
      };
    }
    offset += back;
  }
  return null;
}

/** Index d'emplacement d'une bouteille dans son casier, ou null si elle n'y est pas rangée. */
export function slotIndexForWine(rack: RackData, wine: WineRef): number | null {
  if (wine.rackRow == null || wine.rackCol == null) return null;
  const total = rack.config.levels.reduce((sum, level) => sum + level.front + level.back, 0);
  const index = wine.rackRow * rack.numCols + wine.rackCol;
  return index >= 0 && index < total ? index : null;
}

/** Emplacement occupé par une bouteille rangée. */
export function slotRefForWine(racks: RackData[], wine: WineRef): SlotRef | null {
  if (!wine.rackId) return null;
  const rack = racks.find((entry) => entry.id === wine.rackId);
  if (!rack) return null;
  const slotIndex = slotIndexForWine(rack, wine);
  return slotIndex == null ? null : { rackId: rack.id, slotIndex };
}

/** Casier et bouteille (ou null si l'emplacement est vide) désignés par une référence. */
export function resolveSlot(racks: RackData[], ref: SlotRef): { rack: RackData; wine: WineRef | null } | null {
  const rack = racks.find((entry) => entry.id === ref.rackId);
  if (!rack || !decodeSlotIndex(rack.config, ref.slotIndex)) return null;
  const wine = rack.wines.find((entry) => slotIndexForWine(rack, entry) === ref.slotIndex) ?? null;
  return { rack, wine };
}

/**
 * Emplacement voisin dans la direction demandée, dans le même casier.
 * Les emplacements vides sont des cibles valides ; aux bords, la sélection ne bouge pas.
 */
export function moveFocus(racks: RackData[], current: SlotRef, direction: Direction): SlotRef | null {
  const rack = racks.find((entry) => entry.id === current.rackId);
  if (!rack) return null;
  const pos = decodeSlotIndex(rack.config, current.slotIndex);
  if (!pos) return null;

  if (direction === "left" || direction === "right") {
    const col = pos.col + (direction === "left" ? -1 : 1);
    if (col < 0 || col >= pos.colsInRow) return null;
    return {
      rackId: rack.id,
      slotIndex: encodeSlot(rack.config, pos.levelIndex, pos.side, col),
    };
  }

  const rows = rowsForConfig(rack.config);
  const rowIndex = rows.findIndex((row) => row.levelIndex === pos.levelIndex && row.side === pos.side);
  if (rowIndex === -1) return null;
  const targetRow = rows[rowIndex + (direction === "up" ? -1 : 1)];
  if (!targetRow) return null;
  // Les rangées peuvent avoir des largeurs différentes : on garde la colonne
  // la plus proche disponible sur la rangée cible.
  const col = Math.min(pos.col, targetRow.count - 1);
  return {
    rackId: rack.id,
    slotIndex: encodeSlot(rack.config, targetRow.levelIndex, targetRow.side, col),
  };
}

/** Libellé court d'un emplacement pour le bandeau de navigation. */
export function describeSlot(rack: RackData, slotIndex: number): string {
  const pos = decodeSlotIndex(rack.config, slotIndex);
  return pos ? slotLabel(pos) : `Emplacement ${slotIndex + 1}`;
}
