/** Brand tokens copied from portfolio-v3/tailwind.config.js */
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        crimson: '#A0153E',
        plum: '#5C0E40',
        signal: '#FE214D',
        navy: '#01224D',
        paper: '#FFFEFE',
      },
      fontFamily: {
        display: ['Anton', 'sans-serif'],
        body: ['Montserrat', 'sans-serif'],
        editorial: ['Trykker', 'serif'],
      },
    },
  },
  plugins: [],
}
