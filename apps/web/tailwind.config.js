/** @type {import('tailwindcss').Config} */
// Design language (from the reference poster): monochrome black/white/grey,
// square corners, hard offset block shadows, pastel status cells, and heavy
// display type. The legacy `cream` / `charcoal` / `sage` scales are kept as
// names so existing pages restyle from here — every shade is a CSS variable
// (see src/styles/index.css) so light/dark themes flip them in one place.
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['Source Serif 4', 'Georgia', 'serif'],
        display: ['"Archivo Black"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        surface: 'rgb(var(--surface) / <alpha-value>)',
        raised: 'rgb(var(--raised) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        'ink-muted': 'rgb(var(--ink-muted) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
        'accent-soft': 'rgb(var(--accent-soft) / <alpha-value>)',
        line: 'rgb(var(--line) / <alpha-value>)',
        // shadcn/ui semantic tokens (brand-mapped in styles/index.css)
        background: 'rgb(var(--background) / <alpha-value>)',
        foreground: 'rgb(var(--foreground) / <alpha-value>)',
        card: {
          DEFAULT: 'rgb(var(--card) / <alpha-value>)',
          foreground: 'rgb(var(--card-foreground) / <alpha-value>)',
        },
        popover: {
          DEFAULT: 'rgb(var(--popover) / <alpha-value>)',
          foreground: 'rgb(var(--popover-foreground) / <alpha-value>)',
        },
        primary: {
          DEFAULT: 'rgb(var(--primary) / <alpha-value>)',
          foreground: 'rgb(var(--primary-foreground) / <alpha-value>)',
        },
        secondary: {
          DEFAULT: 'rgb(var(--secondary) / <alpha-value>)',
          foreground: 'rgb(var(--secondary-foreground) / <alpha-value>)',
        },
        muted: {
          DEFAULT: 'rgb(var(--muted) / <alpha-value>)',
          foreground: 'rgb(var(--muted-foreground) / <alpha-value>)',
        },
        destructive: {
          DEFAULT: 'rgb(var(--destructive) / <alpha-value>)',
          foreground: 'rgb(var(--destructive-foreground) / <alpha-value>)',
        },
        border: 'rgb(var(--border) / <alpha-value>)',
        input: 'rgb(var(--input) / <alpha-value>)',
        ring: 'rgb(var(--ring) / <alpha-value>)',
        // Monochrome surface scale (was cream): white -> light grey.
        cream: {
          50: 'rgb(var(--cream-50) / <alpha-value>)',
          100: 'rgb(var(--cream-100) / <alpha-value>)',
          200: 'rgb(var(--cream-200) / <alpha-value>)',
          300: 'rgb(var(--cream-300) / <alpha-value>)',
        },
        // Monochrome ink scale (was charcoal).
        charcoal: {
          50: 'rgb(var(--charcoal-50) / <alpha-value>)',
          100: 'rgb(var(--charcoal-100) / <alpha-value>)',
          300: 'rgb(var(--charcoal-300) / <alpha-value>)',
          400: 'rgb(var(--charcoal-400) / <alpha-value>)',
          500: 'rgb(var(--charcoal-500) / <alpha-value>)',
          600: 'rgb(var(--charcoal-600) / <alpha-value>)',
          700: 'rgb(var(--charcoal-700) / <alpha-value>)',
          800: 'rgb(var(--charcoal-800) / <alpha-value>)',
          900: 'rgb(var(--charcoal-900) / <alpha-value>)',
        },
        // Monochrome accent scale (was sage): panels are greys, the
        // "primary" step (600) is black in light theme, white in dark.
        sage: {
          50: 'rgb(var(--sage-50) / <alpha-value>)',
          100: 'rgb(var(--sage-100) / <alpha-value>)',
          200: 'rgb(var(--sage-200) / <alpha-value>)',
          300: 'rgb(var(--sage-300) / <alpha-value>)',
          400: 'rgb(var(--sage-400) / <alpha-value>)',
          500: 'rgb(var(--sage-500) / <alpha-value>)',
          600: 'rgb(var(--sage-600) / <alpha-value>)',
          700: 'rgb(var(--sage-700) / <alpha-value>)',
          800: 'rgb(var(--sage-800) / <alpha-value>)',
          900: 'rgb(var(--sage-900) / <alpha-value>)',
        },
        // Pastel task-status cells from the reference: urgent pink,
        // done mint, due lemon, waiting sky.
        pastel: {
          pink: 'rgb(var(--pastel-pink) / <alpha-value>)',
          mint: 'rgb(var(--pastel-mint) / <alpha-value>)',
          lemon: 'rgb(var(--pastel-lemon) / <alpha-value>)',
          sky: 'rgb(var(--pastel-sky) / <alpha-value>)',
        },
      },
      boxShadow: {
        // Hard offset block shadows — no blur, like the stacked cards
        // peeking out behind "Task Left" / "Focus Time" in the reference.
        soft: '10px 10px 0 0 rgb(var(--offset))',
        lift: '7px 7px 0 0 rgb(var(--offset-strong))',
        hard: '14px 14px 0 0 rgb(var(--offset-strong))',
      },
      borderRadius: {
        // The reference is built from square blocks; every radius token
        // collapses to 0 (rounded-full is left untouched for dots/avatars).
        DEFAULT: '0px',
        sm: '0px',
        md: '0px',
        lg: '0px',
        xl: '0px',
        '2xl': '0px',
        '3xl': '0px',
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
