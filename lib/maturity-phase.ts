export type MaturityPhase = "too-early" | "soon" | "ready" | "nearing-end" | "past";

export type MaturityPhaseMeta = {
  key: MaturityPhase;
  eyebrow: string;
  title: string;
  description: string;
  color: string;
  background: string;
};

/** Phases de maturité, de la plus urgente à la plus lointaine. */
export const MATURITY_PHASES: MaturityPhaseMeta[] = [
  { key: "nearing-end", eyebrow: "À ouvrir", title: "À boire bientôt", description: "La fenêtre se referme dans les deux ans.", color: "#a24d1f", background: "rgba(177,90,40,0.12)" },
  { key: "ready", eyebrow: "À ouvrir", title: "À l’apogée", description: "À déguster dès maintenant.", color: "#a01e35", background: "rgba(192,25,59,0.10)" },
  { key: "soon", eyebrow: "À surveiller", title: "Bientôt prêt", description: "Moins de deux ans avant le début de la fenêtre.", color: "#8f5c14", background: "rgba(184,122,44,0.14)" },
  { key: "too-early", eyebrow: "En cave", title: "Trop tôt", description: "Plus de deux ans avant le début de la fenêtre.", color: "#46604e", background: "rgba(81,106,88,0.13)" },
  { key: "past", eyebrow: "À ne pas attendre", title: "À dépasser", description: "À ouvrir sans tarder.", color: "#62505a", background: "rgba(107,88,98,0.13)" },
];

export function getMaturityPhase(from: number, until: number, currentYear: number): MaturityPhase {
  if (currentYear > until) return "past";
  if (currentYear >= until - 2) return "nearing-end";
  if (currentYear >= from) return "ready";
  if (currentYear >= from - 2) return "soon";
  return "too-early";
}
