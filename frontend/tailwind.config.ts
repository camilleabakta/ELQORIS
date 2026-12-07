import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)",
        panel: "var(--panel)",
        line: "var(--border)",
        fg: "var(--text)",
        "fg-2": "var(--text-2)",
        brand: "var(--brand)",
        "on-brand": "var(--on-brand)",
        accent: "var(--accent)",
        sev: {
          critical: "var(--sev-critical)",
          high: "var(--sev-high)",
          medium: "var(--sev-medium)",
          low: "var(--sev-low)",
          info: "var(--sev-info)",
          resolved: "var(--sev-resolved)",
        },
      },
      fontFamily: {
        display: "var(--font-display)",
        sans: "var(--font-body)",
        mono: "var(--font-mono)",
      },
      transitionTimingFunction: { out: "var(--ease-out)" },
      transitionDuration: {
        fast: "var(--dur-fast)",
        base: "var(--dur-base)",
        slow: "var(--dur-slow)",
      },
      ringColor: { DEFAULT: "var(--focus)" },
    },
  },
  plugins: [],
} satisfies Config;
