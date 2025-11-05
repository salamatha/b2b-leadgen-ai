/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: ["class"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Arial'],
        serif: ['"Source Serif Pro"', 'ui-serif', 'Georgia'],
      },
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        surface2: "var(--surface-2)",
        border: "var(--border)",
        "muted-border": "var(--muted-border)",
        text: "var(--text)",
        muted: "var(--muted)",
        placeholder: "var(--placeholder)",
        primary: "var(--primary)",
        "primary-600": "var(--primary-600)",
        "primary-50": "var(--primary-50)",
        success: "var(--success)",
        warning: "var(--warning)",
        error: "var(--error)",
        info: "var(--info)",
        brand: {
          900: "#0f172a",
          800: "#111827",
          700: "#1f2937",
          accent: "#f59e0b",
        },
      },
      borderRadius: {
        DEFAULT: "var(--radius)",
        lg: "var(--radius-lg)",
        xl: "1rem",
        "2xl": "1.25rem",
      },
      boxShadow: {
        sm: "var(--shadow-sm)",
        md: "var(--shadow-md)",
        soft: "0 6px 24px rgba(0,0,0,0.08)",
      },
      transitionDuration: {
        fast: "150ms",
        base: "200ms",
      },
    },
  },
  plugins: [],
}
