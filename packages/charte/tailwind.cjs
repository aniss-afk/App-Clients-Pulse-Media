/*
 * Preset Tailwind de la charte commune (espaces clients et créateurs).
 *
 * Les noms historiques des deux espaces (cream, paper, ink, red-ink,
 * vert…) sont gardés pour ne pas réécrire chaque écran ; ils pointent
 * désormais sur les jetons du QG. Les valeurs viennent de
 * jetons.cjs. Une couleur ne s'écrit jamais en dur dans un espace : `npm run garde:charte` le vérifie.
 *
 * Correspondance avec le QG : la page des espaces prend le gris des
 * panneaux (`cream` = --panel) et les cartes le blanc (`paper` = --card),
 * comme une carte blanche posée sur un panneau gris dans le QG.
 */
const j = require('./jetons.cjs');
const v = (nom) => j[nom];

module.exports = {
  theme: {
    extend: {
      colors: {
        cream: v('panel'),
        paper: v('card'),
        inset: v('sunk'),
        deep: v('line-2'),

        ink: v('ink'),
        'ink-muted': v('ink-2'),
        'ink-faint': v('ink-3'),

        red: v('red'),
        'red-ink': v('red-text'),
        'red-pale': v('red-soft'),
        'red-soft': v('red-pale'),
        'red-dark': v('red-dark'),

        vert: v('ok'),
        'vert-pale': v('ok-soft'),
        'vert-soft': v('ok-soft'),

        line: v('line'),
        'line-strong': v('line-2'),

        success: v('ok'),
        'success-bg': v('ok-soft'),
        warning: v('warn'),
        'warning-bg': v('warn-soft'),
        info: v('ink-2'),
        'info-bg': v('sunk'),

        dark: v('dark'),
        'dark-ink': v('dark-ink'),
        'dark-ink-2': v('dark-ink-2'),
      },
      fontFamily: {
        sans: ['Satoshi', 'Helvetica Neue', 'Arial', 'sans-serif'],
        display: ['Satoshi', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      borderRadius: { panel: '24px', card: '20px', box: '14px', pill: '999px' },
      boxShadow: {
        /* Pas d'ombre sur une carte : le blanc sur gris découpe. */
        card: 'none',
        lift: '0 2px 6px rgba(17, 17, 19, 0.06), 0 24px 60px -18px rgba(17, 17, 19, 0.28)',
      },
    },
  },
};
