/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        silver: "#e2e8f0",
        "silver-dark": "#cbd5e0",
        background: "#0f172a",
        card: "#1e293b",
        border: "#334155",
        accent: "#64748b",
      },
    },
  },
  plugins: [],
}
