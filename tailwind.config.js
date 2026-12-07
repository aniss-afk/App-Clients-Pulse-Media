/** @type {import('tailwindcss').Config} */
import charte from './packages/charte/tailwind.cjs';

/* Couleurs, police, rayons et ombres : la charte commune (packages/charte). */
export default {
  presets: [charte],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {

      fontSize: {
        micro: ['11px', { lineHeight: '1.3', letterSpacing: '0.05em' }],
        xs: ['12px', { lineHeight: '1.45' }],
        sm: ['13px', { lineHeight: '1.5' }],
        base: ['14px', { lineHeight: '1.55' }],
        md: ['15px', { lineHeight: '1.55' }],
        lg: ['17px', { lineHeight: '1.4' }],
        xl: ['20px', { lineHeight: '1.3' }],
        '2xl': ['24px', { lineHeight: '1.2' }],
        '3xl': ['30px', { lineHeight: '1.1' }],
      },

      /* `backwards`, pas `forwards` : un transform gardé après l'animation
         ferait de l'élément le repère des calques `fixed` qu'il contient
         (fiches, panneaux coupés dans le `main` de la Coquille). */
      animation: { rise: 'rise 0.4s cubic-bezier(0.16, 1, 0.3, 1) backwards' },
      keyframes: {
        rise: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
