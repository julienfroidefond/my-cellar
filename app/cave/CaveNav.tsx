"use client";

import { createPortal } from "react-dom";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, X, type LucideIcon } from "lucide-react";
import type { Direction } from "./navigation";

const BUTTONS: { direction: Direction; label: string; icon: LucideIcon }[] = [
  { direction: "left", label: "Emplacement à gauche", icon: ChevronLeft },
  { direction: "up", label: "Emplacement au-dessus", icon: ChevronUp },
  { direction: "down", label: "Emplacement en dessous", icon: ChevronDown },
  { direction: "right", label: "Emplacement à droite", icon: ChevronRight },
];

/** Pavé tactile à quatre directions pour parcourir les emplacements de la cave. */
export function DirectionPad({
  onMove,
  disabled = false,
  className = "",
}: {
  onMove: (direction: Direction) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div
      data-cave-nav
      role="group"
      aria-label="Se déplacer dans la cave"
      className={`flex items-center gap-1 rounded-full border border-white/10 bg-ink/95 p-1 text-background shadow-[var(--shadow-lg)] backdrop-blur ${className}`}
    >
      {BUTTONS.map(({ direction, label, icon: Icon }) => (
        <button
          key={direction}
          type="button"
          onClick={() => onMove(direction)}
          disabled={disabled}
          aria-label={label}
          title={label}
          className="grid h-11 w-11 place-items-center rounded-full transition hover:bg-white/15 active:scale-90 disabled:opacity-40"
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

/**
 * Bandeau affiché quand la navigation s'arrête sur un emplacement vide :
 * la modale n'a plus de bouteille à montrer, mais le pavé reste disponible
 * pour continuer vers une bouteille ou un autre vide.
 */
export function EmptySlotHud({
  label,
  onMove,
  onClose,
}: {
  label: string;
  onMove: (direction: Direction) => void;
  onClose: () => void;
}) {
  return createPortal(
    <div
      data-cave-hud
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[var(--z-modal)] flex justify-center px-3 pb-[calc(var(--tabbar-height)+env(safe-area-inset-bottom)+0.75rem)] lg:pb-5"
    >
      <div className="pointer-events-auto flex max-w-full flex-col items-center gap-2">
        <DirectionPad onMove={onMove} />
        <div className="flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-ink/95 px-3.5 py-2 text-xs font-medium text-background shadow-[var(--shadow-lg)] backdrop-blur">
          <span
            className="h-2 w-2 shrink-0 rounded-full border border-dashed border-background/60"
            aria-hidden="true"
          />
          <span role="status" className="truncate">{label}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Quitter la navigation"
            className="-mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors hover:bg-white/15"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
