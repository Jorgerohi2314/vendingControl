/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          'Segoe UI',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Roboto',
          'sans-serif',
        ],
      },
      colors: {
        brand: {
          50: '#fbf7ee',
          100: '#f6ecd6',
          200: '#ecd7ab',
          300: '#dfbb76',
          400: '#d19c47',
          500: '#c48328',
          600: '#a9681f',
          700: '#88501d',
          800: '#71411f',
          900: '#60371e',
        },
      },
      boxShadow: {
        soft: '0 1px 2px rgba(28, 25, 23, 0.04), 0 8px 24px -12px rgba(28, 25, 23, 0.18)',
      },
    },
  },
  plugins: [],
}
