/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "ui-sans-serif", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
      },
      colors: {
        tealbrand: {
          50: "#E8F5F3",
          100: "#C8E6E2",
          500: "#14877E",
          600: "#0F766E",
          700: "#0B5E58",
          800: "#10343B",
          900: "#0A2227",
        },
        gold: {
          50: "#F8F2E8",
          100: "#EFE2CE",
          400: "#D1AA73",
          500: "#C2955B",
          600: "#A67B43",
          700: "#8D6531",
        },
        navy: {
          700: "#0F766E",
          800: "#10343B",
          900: "#132A2E",
        },
        sand: {
          50: "#F7F5F0",
          100: "#E6E0D6",
          200: "#D6CEC1",
        },
      },
    },
  },
  plugins: [],
};
