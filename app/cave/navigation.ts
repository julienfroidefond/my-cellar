import { encodeSlot, slotLabel, type RackConfig, type SlotPosition } from "@/lib/rack-configs";
import type { RackData, WineRef } from "./types";

export type Direction = "up" | "down" | "left" | "right" | "front" | "back";

/** Emplacement physique désigné par son casier et son index linéaire (étagère + rangée + colonne). */
export type SlotRef = { rackId: string; slotIndex: number };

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
 * Haut/bas changent d'étagère en conservant la profondeur ; avant/arrière changent
 * de rangée sur la même étagère.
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

  if (direction === "front" || direction === "back") {
    const side = direction === "front" ? "avant" : "arrière";
    if (pos.side === side) return null;
    const level = rack.config.levels[pos.levelIndex];
    const count = side === "avant" ? level.front : level.back;
    if (count <= 0) return null;
    // Les rangées avant et arrière peuvent avoir des largeurs différentes :
    // on garde la colonne la plus proche disponible sur la rangée cible.
    const col = Math.min(pos.col, count - 1);
    return {
      rackId: rack.id,
      slotIndex: encodeSlot(rack.config, pos.levelIndex, side, col),
    };
  }

  // Haut/bas : étagère voisine, en restant sur la même profondeur quand elle
  // existe (sinon on bascule sur la profondeur disponible de cette étagère).
  const step = direction === "up" ? -1 : 1;
  for (let levelIndex = pos.levelIndex + step; levelIndex >= 0 && levelIndex < rack.config.levels.length; levelIndex += step) {
    const level = rack.config.levels[levelIndex];
    const sameSideCount = pos.side === "avant" ? level.front : level.back;
    const otherSide = pos.side === "avant" ? "arrière" : "avant";
    const otherSideCount = pos.side === "avant" ? level.back : level.front;
    const side = sameSideCount > 0 ? pos.side : otherSide;
    const count = sameSideCount > 0 ? sameSideCount : otherSideCount;
    if (count <= 0) continue;
    const col = Math.min(pos.col, count - 1);
    return {
      rackId: rack.id,
      slotIndex: encodeSlot(rack.config, levelIndex, side, col),
    };
  }
  return null;
}

/** Libellé court d'un emplacement pour le bandeau de navigation. */
export function describeSlot(rack: RackData, slotIndex: number): string {
  const pos = decodeSlotIndex(rack.config, slotIndex);
  return pos ? slotLabel(pos) : `Emplacement ${slotIndex + 1}`;
}
