/*
 * Les jetons de couleur de la charte, en clair. Même liste et mêmes
 * valeurs que charte.css et que la classe `.qg` du QG : le test
 * tests/charte-commune.test.mjs les compare. Le preset Tailwind les lit
 * ici (et non par var(--…)) pour que les opacités `bg-ink/10` marchent.
 */
module.exports = {
  page: '#FFFFFF',
  panel: '#F5F5F6',
  card: '#FFFFFF',
  sunk: '#F5F5F6',
  ink: '#111113',
  'ink-2': '#5E5E68',
  'ink-3': '#9B9BA4',
  line: '#ECECEF',
  'line-2': '#DCDCE1',
  red: '#D7263D',
  'red-light': '#EE8E9B',
  'red-pale': '#F8CDD3',
  'red-dark': '#A81B2E',
  'red-deep': '#6B0F1C',
  'red-text': '#B71D32',
  'red-soft': '#FCECEE',
  hatch: '#B97F88',
  ok: '#1E8A52',
  'ok-soft': '#E8F6EE',
  warn: '#C96A06',
  'warn-soft': '#FFF3E2',
  dark: '#21080D',
  'dark-ink': '#FFFFFF',
  'dark-ink-2': '#EBB9C0',
  stage: '#161618',
  'stage-2': '#232326',
};
