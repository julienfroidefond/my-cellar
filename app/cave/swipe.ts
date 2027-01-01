import type { Direction } from "./navigation";

export const SWIPE_MIN_DISTANCE = 44;

/**
 * Direction de navigation correspondant à un balayage tactile.
 * Le doigt vers la gauche fait avancer vers la droite, vers le haut vers le bas.
 */
export function swipeDirection(dx: number, dy: number, minDistance = SWIPE_MIN_DISTANCE): Direction | null {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (Math.max(absX, absY) < minDistance) return null;
  if (absX >= absY) return dx < 0 ? "right" : "left";
  return dy < 0 ? "down" : "up";
}
