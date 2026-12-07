/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        rep: {
          red: '#E31E24',
          redHover: '#B91C1C',
          dark: '#1F2937',
          grayBg: '#F8FAFC',
          borderLight: '#E2E8F0',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        heading: ['Outfit', 'system-ui', 'sans-serif'],
        tech: ['Chakra Petch', 'monospace'],
      },
    },
  },
  plugins: [],
};
