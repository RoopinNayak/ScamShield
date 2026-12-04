/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#191B2D',
          light: '#23263F',
          dark: '#111321',
        },
        scam: {
          DEFAULT: '#E63950',
          light: '#FDF2F4',
        },
        safe: {
          DEFAULT: '#299E91',
          light: '#EFFAF8',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
