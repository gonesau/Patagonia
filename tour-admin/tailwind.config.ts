import type { Config } from "tailwindcss";

const SYSTEM_SANS_FALLBACK = ["-apple-system", "system-ui", "Segoe UI", "Roboto", "sans-serif"];
const BODY_FONT_STACK = SYSTEM_SANS_FALLBACK;
const HEADING_FONT_STACK = SYSTEM_SANS_FALLBACK;

function token(name: string): string {
  return `rgb(var(--color-${name}) / <alpha-value>)`;
}

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: token("surface"),
        card: token("card"),
        "card-muted": token("card-muted"),
        content: token("content"),
        "content-secondary": token("content-secondary"),
        accent: token("accent"),
        "accent-hover": token("accent-hover"),
        "on-accent": token("on-accent"),
        brand: token("brand"),
        separator: token("separator"),
        "signal-success": token("signal-success"),
        "signal-warning": token("signal-warning"),
        "signal-warning-fill": token("signal-warning-fill"),
        "signal-danger": token("signal-danger"),
        "signal-info": token("signal-info"),
        secondary: token("secondary"),
        sidebar: token("sidebar"),
        "sidebar-hover": token("sidebar-hover"),
        "on-sidebar": token("on-sidebar"),
      },
      fontFamily: {
        heading: HEADING_FONT_STACK,
        body: BODY_FONT_STACK,
        sans: BODY_FONT_STACK,
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      fontSize: {
        xs: ["0.9375rem", { lineHeight: "1.35" }],
        sm: ["1rem", { lineHeight: "1.45" }],
      },
      boxShadow: {
        soft: "0 4px 18px rgba(14, 56, 50, 0.12)",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0", transform: "translateY(-4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        fadeIn: "fadeIn 0.2s ease-out both",
      },
    },
  },
  plugins: [],
} satisfies Config;
