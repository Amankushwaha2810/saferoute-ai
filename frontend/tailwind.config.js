/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#050a18',
          900: '#091124',
          850: '#0d1730',
          800: '#111e3d',
          700: '#1a2b52',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 30px rgba(6, 182, 212, 0.16)',
        danger: '0 0 28px rgba(239, 68, 68, 0.25)',
      },
    },
  },
  plugins: [],
};
