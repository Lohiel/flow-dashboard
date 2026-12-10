/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        tokyo: {
          bg: '#1a1b26',
          bgDark: '#16161e',
          bgHighlight: '#292e42',
          fg: '#c0caf5',
          comment: '#565f89',
          blue: '#7aa2f7',
          cyan: '#7dcfff',
          green: '#9ece6a',
          magenta: '#bb9af7',
          orange: '#ff9e64',
          red: '#f7768e',
          yellow: '#e0af68',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
