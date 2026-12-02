/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bone: '#F4F0E8',
        paper: '#FAF8F4',
        sand: '#E3DACB',
        stone: '#6F675E',
        ink: '#1C1B19',
        charcoal: '#2A2826',
        clay: { DEFAULT: '#8A5A3F', light: '#B98A6B' },
        moss: '#5E6650',
      },
      fontFamily: {
        display: ['"Jost Variable"', 'Futura', 'system-ui', 'sans-serif'],
        brand: ['"Tenor Sans"', '"Jost Variable"', 'system-ui', 'sans-serif'],
        sans: ['"Montserrat Variable"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      letterSpacing: { label: '0.22em' },
      maxWidth: { site: '88rem' },
      transitionTimingFunction: { arch: 'cubic-bezier(0.65, 0, 0.35, 1)', out: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    },
  },
  plugins: [],
}
