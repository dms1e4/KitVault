import type { Config } from 'tailwindcss';

const withVar = (name: string) => `rgb(var(${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: withVar('--c-canvas'),
        surface: withVar('--c-surface'),
        card: withVar('--c-card'),
        ink: withVar('--c-ink'),
        muted: withVar('--c-muted'),
        line: withVar('--c-line'),
        accent: {
          DEFAULT: withVar('--c-accent'),
          ink: withVar('--c-accent-ink'),
          soft: withVar('--c-accent-soft'),
        },
        danger: withVar('--c-danger'),
        warning: withVar('--c-warning'),
      },
      fontFamily: {
        sans: ['Inter Variable', 'Inter', 'system-ui', 'sans-serif'],
        display: ['Sora Variable', 'Sora', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgb(15 30 22 / 0.04), 0 8px 30px -12px rgb(15 30 22 / 0.12)',
        lift: '0 12px 40px -16px rgb(15 30 22 / 0.28)',
      },
      borderRadius: {
        xl: '1rem',
        '2xl': '1.35rem',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': { from: { opacity: '0', transform: 'scale(.97)' }, to: { opacity: '1', transform: 'scale(1)' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-in': 'fade-in .18s ease-out',
        'slide-up': 'slide-up .24s cubic-bezier(.2,.8,.2,1)',
        'scale-in': 'scale-in .16s ease-out',
      },
    },
  },
  plugins: [],
} satisfies Config;
