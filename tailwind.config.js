/** Brand colors from portfolio-v3/tailwind.config.js. Font: Montserrat only (logo = Montserrat Black). */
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
        mist: '#F3F5F9', // 6.9 new look: the page behind white cards
      },
      fontFamily: {
        body: ['Montserrat', 'sans-serif'], // the panel uses only Montserrat (Bruno, 1.5 review)
      },
      keyframes: {
        'sheet-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%, 60%': { transform: 'translateX(-8px)' },
          '40%, 80%': { transform: 'translateX(8px)' },
        },
      },
      animation: {
        shake: 'shake 0.35s ease-in-out',
        'sheet-up': 'sheet-up 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)',
        'fade-in': 'fade-in 0.2s ease-out',
        'spin-slow': 'spin 2.4s linear infinite',
      },
    },
  },
  plugins: [],
}
