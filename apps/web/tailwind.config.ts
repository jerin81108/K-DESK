import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#FAFAFC',
        navy: '#14143A',
        indigo: {
          primary: '#4B4FBF',
          deep: '#2E2F8F',
          lavender: '#DEDCF0',
        },
        callout: '#FFF3B0',
        ink: '#111111',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '20px',
      },
    },
  },
  plugins: [],
};

export default config;
