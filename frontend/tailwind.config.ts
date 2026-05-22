import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: "#fafafa",
          card: "#ffffff",
          border: "rgba(226, 232, 240, 0.5)",
          hover: "#f8fafc",
        },
        text: {
          primary: "#1d1d1f",
          secondary: "#6b7280",
          muted: "#9ca3af",
        },
        accent: {
          DEFAULT: "#0ea5e9",
          hover: "#0284c7",
          subtle: "rgba(14, 165, 233, 0.08)",
          ring: "rgba(14, 165, 233, 0.25)",
        },
        success: {
          DEFAULT: "#10b981",
          subtle: "rgba(16, 185, 129, 0.08)",
        },
        danger: {
          DEFAULT: "#ef4444",
          subtle: "rgba(239, 68, 68, 0.08)",
        },
        warning: {
          DEFAULT: "#f59e0b",
          subtle: "rgba(245, 158, 11, 0.08)",
        },
      },
      fontFamily: {
        sans: ["-apple-system", "BlinkMacSystemFont", "SF Pro Text", "SF Pro Display", "PingFang SC", "Microsoft YaHei", "sans-serif"],
        mono: ["SF Mono", "JetBrains Mono", "Menlo", "monospace"],
      },
      borderRadius: {
        card: "2rem",
        "2xl": "1rem",
      },
      boxShadow: {
        card: "0 20px 40px -15px rgba(0, 0, 0, 0.05)",
        "card-hover": "0 24px 48px -16px rgba(14, 165, 233, 0.1)",
        subtle: "0 1px 3px rgba(0, 0, 0, 0.04)",
      },
      animation: {
        "fade-in": "fadeIn 0.25s cubic-bezier(0.25, 1, 0.5, 1)",
        "slide-up": "slideUp 0.3s cubic-bezier(0.25, 1, 0.5, 1)",
        "slide-down": "slideDown 0.25s cubic-bezier(0.25, 1, 0.5, 1)",
        "scale-in": "scaleIn 0.2s cubic-bezier(0.25, 1, 0.5, 1)",
        "pulse-subtle": "pulseSubtle 3s ease-in-out infinite",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        slideDown: {
          "0%": { opacity: "0", transform: "translateY(-8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        scaleIn: {
          "0%": { transform: "scale(0.96)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        pulseSubtle: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.75" },
        },
      },
      transitionTimingFunction: {
        spring: "cubic-bezier(0.25, 1, 0.5, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
