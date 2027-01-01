"use client";

import { createPortal } from "react-dom";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, X, type LucideIcon } from "lucide-react";
import type { Direction } from "./navigation";

export type DepthSide = "avant" | "arrière";
export type DepthAvailability = { front: boolean; back: boolean };

const BUTTONS: { direction: Direction; label: string; icon: LucideIcon }[] = [
  { direction: "left", label: "Emplacement à gauche", icon: ChevronLeft },
  { direction: "up", label: "Étagère au-dessus (Maj + flèche haut : arrière)", icon: ChevronUp },
  { direction: "down", label: "Étagère en dessous (Maj + flèche bas : avant)", icon: ChevronDown },
  { direction: "right", label: "Emplacement à droite", icon: ChevronRight },
];

const DEPTH_BUTTONS: {
  direction: "front" | "back";
  side: DepthSide;
  label: string;
  title: string;
  key: "front" | "back";
}[] = [
  { direction: "front", side: "avant", label: "Avant", title: "Rangée avant (Maj + flèche bas)", key: "front" },
  { direction: "back", side: "arrière", label: "Arrière", title: "Rangée arrière (Maj + flèche haut)", key: "back" },
];

/** Pavé tactile à quatre directions et contrôle de profondeur pour parcourir la cave. */
export function DirectionPad({
  onMove,
  disabled = false,
  className = "",
  side = null,
  depth = null,
}: {
  onMove: (direction: Direction) => void;
  disabled?: boolean;
  className?: string;
  side?: DepthSide | null;
  depth?: DepthAvailability | null;
}) {
  return (
    <div
      data-cave-nav
      role="group"
      aria-label="Se déplacer dans la cave"
      className={`flex flex-wrap items-center justify-center gap-1.5 ${className}`}
    >
      <div className="flex items-center gap-1 rounded-full border border-white/10 bg-ink/95 p-1 text-background shadow-[var(--shadow-lg)] backdrop-blur">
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
      {depth && (
        <div
          role="group"
          aria-label="Profondeur : rangée avant ou arrière"
          className="flex items-center gap-0.5 rounded-full border border-white/10 bg-ink/95 p-1 text-background shadow-[var(--shadow-lg)] backdrop-blur"
        >
          {DEPTH_BUTTONS.map((button) => {
            const active = side === button.side;
            const unavailable = !depth[button.key];
            return (
              <button
                key={button.direction}
                type="button"
                onClick={() => onMove(button.direction)}
                disabled={disabled || unavailable || active}
                aria-pressed={active}
                aria-label={button.title}
                title={button.title}
                className={`h-11 rounded-full px-3.5 text-xs font-semibold transition active:scale-95 disabled:cursor-default ${
                  active ? "bg-background text-ink disabled:opacity-100" : "hover:bg-white/15 disabled:opacity-40"
                }`}
              >
                {button.label}
              </button>
            );
          })}
        </div>
      )}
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
  side = null,
  depth = null,
}: {
  label: string;
  onMove: (direction: Direction) => void;
  onClose: () => void;
  side?: DepthSide | null;
  depth?: DepthAvailability | null;
}) {
  return createPortal(
    <div
      data-cave-hud
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[var(--z-modal)] flex justify-center px-3 pb-[calc(var(--tabbar-height)+env(safe-area-inset-bottom)+0.75rem)] lg:pb-5"
    >
      <div className="pointer-events-auto flex max-w-full flex-col items-center gap-2">
        <DirectionPad onMove={onMove} side={side} depth={depth} />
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
