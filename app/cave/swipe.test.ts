import { describe, expect, it } from "vitest";

import { SWIPE_MIN_DISTANCE, swipeDirection } from "./swipe";

describe("balayage tactile", () => {
  it("ignore les mouvements trop courts", () => {
    expect(swipeDirection(0, 0)).toBeNull();
    expect(swipeDirection(SWIPE_MIN_DISTANCE - 1, 0)).toBeNull();
    expect(swipeDirection(20, 20)).toBeNull();
    expect(swipeDirection(30, 30, 60)).toBeNull();
  });

  it("traduit les balayages horizontaux en déplacement de colonne", () => {
    expect(swipeDirection(-80, 10)).toBe("right");
    expect(swipeDirection(80, -10)).toBe("left");
    expect(swipeDirection(-SWIPE_MIN_DISTANCE, 0)).toBe("right");
  });

  it("traduit les balayages verticaux en changement d'étagère", () => {
    expect(swipeDirection(10, -80)).toBe("down");
    expect(swipeDirection(-10, 80)).toBe("up");
    expect(swipeDirection(0, -SWIPE_MIN_DISTANCE)).toBe("down");
  });

  it("choisit l'axe dominant", () => {
    expect(swipeDirection(60, -40)).toBe("left");
    expect(swipeDirection(-40, -60)).toBe("down");
  });
});
