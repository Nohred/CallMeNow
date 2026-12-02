export interface IllustrationProps {
  /** Rendered width in px; height follows the artwork's aspect ratio. */
  size?: number;
  className?: string;
}

/** Shared stroke style: soft navy outline with round joins. */
export const stroke = {
  stroke: "var(--outline)",
  strokeWidth: 2,
  strokeLinejoin: "round",
  strokeLinecap: "round",
} as const;
