import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        cream: "#fbf8f1",
        paper: "#f4ede0",
        sand: "#e8dec8",
        ink: "#1a1a1a",
        muted: "#6b6354",
        accent: "#b35a1f",
        accentSoft: "#e6a86b",
        line: "#d8cdb4",
      },
      fontFamily: {
        serif: ['"Source Serif 4"', "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;
