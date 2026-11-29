export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        darkBg: "#08090f",
        cardBg: "rgba(13, 17, 28, 0.75)",
        primary: {
          DEFAULT: "#10b981",
          hover: "#059669",
        },
        secondary: {
          DEFAULT: "#06b6d4",
          hover: "#0891b2",
        },
        danger: {
          DEFAULT: "#ef4444",
          hover: "#dc2626",
        },
        warning: {
          DEFAULT: "#f59e0b",
          hover: "#d97706",
        },
        grayText: "#94a3b8",
      },
      fontFamily: {
        sans: ["Outfit", "Inter", "sans-serif"],
        mono: ["Fira Code", "Courier New", "monospace"],
      },
    },
  },
  plugins: [],
}
