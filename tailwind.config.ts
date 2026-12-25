import type { Config } from "tailwindcss";

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Themed: these change between light and dark
        ground: token("ground"),
        surface: token("surface"),
        line: token("line"),
        ink: token("ink"),
        soft: token("soft"),
        action: token("action"),
        "on-action": token("on-action"),
        danger: token("danger"),
        // Fixed: signal flag colours never change with the theme
        flag: {
          blue: "#1248A8",
          yellow: "#FFC91F",
          red: "#CF2233",
          navy: "#0D2149",
        },
      },
      fontFamily: {
        sans: ["var(--font-archivo)", "Arial", "sans-serif"],
      },
      fontSize: {
        display: [
          "clamp(2.25rem, 1.35rem + 3.4vw, 4.75rem)",
          { lineHeight: "1.02", letterSpacing: "-0.025em" },
        ],
        title: [
          "clamp(2rem, 1.35rem + 2.6vw, 3.75rem)",
          { lineHeight: "1.06", letterSpacing: "-0.02em" },
        ],
        heading: [
          "clamp(1.375rem, 1.2rem + 0.8vw, 1.875rem)",
          { lineHeight: "1.2", letterSpacing: "-0.01em" },
        ],
        lead: [
          "clamp(1.125rem, 1.05rem + 0.4vw, 1.375rem)",
          { lineHeight: "1.5" },
        ],
        body: ["1.0625rem", { lineHeight: "1.6" }],
        small: ["0.9375rem", { lineHeight: "1.5" }],
      },
      maxWidth: { page: "90rem", text: "38rem" },
      transitionTimingFunction: {
        out: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
