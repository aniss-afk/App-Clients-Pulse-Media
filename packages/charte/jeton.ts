/**
 * Lit un jeton de la charte au moment du rendu, pour les endroits où une
 * classe ne passe pas (attributs SVG d'un graphique, par exemple).
 * charte.css est chargé avant le premier rendu : la valeur est là.
 */
export type NomJeton =
  | 'page' | 'panel' | 'card' | 'sunk'
  | 'ink' | 'ink-2' | 'ink-3' | 'line' | 'line-2'
  | 'red' | 'red-light' | 'red-pale' | 'red-dark' | 'red-deep' | 'red-text' | 'red-soft'
  | 'ok' | 'ok-soft' | 'warn' | 'warn-soft' | 'dark';

export function jeton(nom: NomJeton): string {
  if (typeof document === 'undefined') return `var(--${nom})`;
  return getComputedStyle(document.documentElement).getPropertyValue(`--${nom}`).trim() || `var(--${nom})`;
}
