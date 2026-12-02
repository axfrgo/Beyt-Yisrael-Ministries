/** @type {import('tailwindcss').Config} */
const config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        midnight: "rgb(var(--c-primary) / <alpha-value>)",
        "midnight-deep": "rgb(var(--c-primary-dark) / <alpha-value>)",
        gold: "rgb(var(--c-accent) / <alpha-value>)",
        "gold-soft": "rgb(var(--c-accent-soft) / <alpha-value>)",
        parchment: "rgb(var(--c-paper) / <alpha-value>)",
        ink: "rgb(var(--c-ink) / <alpha-value>)",
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        scripture: ["Iowan Old Style", "Palatino Linotype", "Palatino", "Georgia", "serif"],
      },
      letterSpacing: {
        widest: "0.22em",
      },
      boxShadow: {
        soft: "0 24px 60px -32px rgba(15, 20, 36, 0.45)",
        card: "0 1px 2px rgba(15, 20, 36, 0.04), 0 16px 40px -30px rgba(15, 20, 36, 0.35)",
      },
    },
  },
  plugins: [],
};

export default config;
