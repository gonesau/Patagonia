export type ColorTokenName =
  | "surface"
  | "card"
  | "card-muted"
  | "content"
  | "content-secondary"
  | "accent"
  | "accent-hover"
  | "on-accent"
  | "brand"
  | "secondary"
  | "signal-success"
  | "signal-warning"
  | "signal-warning-fill"
  | "signal-danger"
  | "signal-info"
  | "separator"
  | "chart-teal"
  | "chart-gold";

/** Mirrors `:root` in index.css; used when CSS variables are not resolvable (tests, first paint). */
const FALLBACK_RGB_CHANNELS: Record<ColorTokenName, string> = {
  surface: "146 199 199",
  card: "255 255 255",
  "card-muted": "146 199 199",
  content: "0 0 0",
  "content-secondary": "16 63 57",
  accent: "16 63 57",
  "accent-hover": "14 56 50",
  "on-accent": "0 0 0",
  brand: "94 165 155",
  secondary: "146 199 199",
  "signal-success": "14 74 44",
  "signal-warning": "92 72 16",
  "signal-warning-fill": "200 168 75",
  "signal-danger": "122 31 26",
  "signal-info": "22 62 107",
  separator: "16 63 57",
  "chart-teal": "14 56 50",
  "chart-gold": "160 128 42",
};

function readRgbChannels(name: ColorTokenName): string {
  if (typeof window === "undefined") {
    return FALLBACK_RGB_CHANNELS[name];
  }
  const value = window.getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
  return value || FALLBACK_RGB_CHANNELS[name];
}

/** Resolves a design token to a CSS color string usable by SVG/canvas libraries (Recharts, FullCalendar). */
export function readColorToken(name: ColorTokenName, alpha = 1): string {
  const channels = readRgbChannels(name);
  return alpha >= 1 ? `rgb(${channels})` : `rgb(${channels} / ${alpha})`;
}
