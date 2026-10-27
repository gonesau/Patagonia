import type { Config } from "tailwindcss";

function token(name: string): string {
  return `rgb(var(--color-${name}) / <alpha-value>)`;
}

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        dark: {
          900: "#0e3832",
          800: "#103f39",
        },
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
        primary: token("accent"),
        secondary: token("secondary"),
        success: token("signal-success"),
        warning: token("signal-warning"),
        danger: token("signal-danger"),
        neutral: token("content-secondary"),
        border: token("separator"),
        textLight: "#f0fafa",
        textDark: token("content"),
      },
      fontFamily: {
        heading: ["Sora", "Inter", "sans-serif"],
        body: ["Inter", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      boxShadow: {
        soft: "0 4px 18px rgba(14, 56, 50, 0.08)",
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
