/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['Source Serif 4', 'Georgia', 'serif'],
      },
      colors: {
        surface: 'rgb(var(--surface) / <alpha-value>)',
        raised: 'rgb(var(--raised) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        'ink-muted': 'rgb(var(--ink-muted) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
        'accent-soft': 'rgb(var(--accent-soft) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        cream: {
          50: '#FDFCF9',
          100: '#F9F7F1',
          200: '#F1EEE4',
          300: '#E5E1D3',
        },
        charcoal: {
          50: '#F6F6F5',
          100: '#E7E7E5',
          300: '#C2C2BE',
          400: '#8F8F8A',
          600: '#4A4A46',
          800: '#2B2B28',
          900: '#1F1F1C',
        },
        sage: {
          50: '#F3F6F2',
          100: '#E4EBDF',
          200: '#CBD9C3',
          300: '#A8BF9B',
          400: '#83A373',
          500: '#67875A',
          600: '#4F6B45',
          700: '#3E5337',
          800: '#33422D',
          900: '#2A3526',
        },
      },
      boxShadow: {
        soft: '0 1px 3px rgba(31, 31, 28, 0.05), 0 4px 16px rgba(31, 31, 28, 0.04)',
        lift: '0 2px 6px rgba(31, 31, 28, 0.06), 0 8px 24px rgba(31, 31, 28, 0.07)',
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.25rem',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.35s ease-out both',
      },
    },
  },
  plugins: [],
};
