/**
 * Les images de la maquette, dessinées en SVG et servies en `data:`.
 *
 * Aucune photo réelle, aucun fichier distant : la maquette doit
 * s'ouvrir hors ligne, depuis un simple dossier. Chaque image dit ce
 * qu'elle est (« Photo », « Post »), pour qu'on ne la prenne pas pour
 * un vrai contenu.
 */
import videoDemo from './video-demo.webm?url';

const PALETTES = [
  ['#E9DFD0', '#9DB38F'],
  ['#F1E3DA', '#C98F7A'],
  ['#E4E7DC', '#6F8F72'],
  ['#EFE6D8', '#B49A6A'],
  ['#E6E1EA', '#8E7FA3'],
  ['#F2E9DF', '#D2A26B'],
];

const echapper = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const enDonnee = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const palette = (graine: number) => PALETTES[Math.abs(graine) % PALETTES.length];

/** Un portrait : un dégradé et l'initiale. */
export function portrait(prenom: string, graine: number): string {
  const [a, b] = palette(graine);
  return enDonnee(
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">` +
      `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>` +
      `<rect width="240" height="240" fill="url(#g)"/>` +
      `<text x="120" y="146" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="84" font-weight="700" fill="#ffffff" fill-opacity="0.92">${echapper(prenom.charAt(0))}</text>` +
      `</svg>`,
  );
}

/** Une vignette de post : un aplat, une forme et une légende. */
export function post(legende: string, graine: number, largeur = 400, hauteur = 500): string {
  const [a, b] = palette(graine);
  const r = Math.min(largeur, hauteur) * 0.26;
  return enDonnee(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${largeur}" height="${hauteur}" viewBox="0 0 ${largeur} ${hauteur}">` +
      `<rect width="${largeur}" height="${hauteur}" fill="${a}"/>` +
      `<circle cx="${largeur * 0.62}" cy="${hauteur * 0.4}" r="${r}" fill="${b}" fill-opacity="0.85"/>` +
      `<rect x="${largeur * 0.22}" y="${hauteur * 0.32}" width="${largeur * 0.22}" height="${hauteur * 0.34}" rx="14" fill="#ffffff" fill-opacity="0.7"/>` +
      `<text x="${largeur / 2}" y="${hauteur * 0.86}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${Math.round(largeur / 15)}" font-weight="600" fill="#2b2b2b">${echapper(legende)}</text>` +
      `</svg>`,
  );
}

/** Une créa de l'agence : un visuel avec son accroche, au bon format. */
export function affiche(accroche: string, sous: string, graine: number, ratio: string): string {
  const [a, b] = palette(graine);
  const [l, h] = ratio === '1:1' ? [1080, 1080] : ratio === '9:16' ? [1080, 1920] : [1080, 1350];
  const lignes = decouper(accroche, 14);
  return enDonnee(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${h}" viewBox="0 0 ${l} ${h}">` +
      `<rect width="${l}" height="${h}" fill="${a}"/>` +
      `<ellipse cx="${l * 0.5}" cy="${h * 0.66}" rx="${l * 0.34}" ry="${l * 0.3}" fill="${b}" fill-opacity="0.9"/>` +
      `<rect x="${l * 0.36}" y="${h * 0.5}" width="${l * 0.28}" height="${l * 0.34}" rx="36" fill="#ffffff" fill-opacity="0.85"/>` +
      `<text x="${l * 0.5}" y="${h * 0.5 + l * 0.2}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="44" font-weight="700" fill="#4b5a44">SAUGE</text>` +
      lignes
        .map(
          (t, i) =>
            `<text x="${l * 0.5}" y="${h * 0.14 + i * 96}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="84" font-weight="700" fill="#22261f">${echapper(t)}</text>`,
        )
        .join('') +
      `<text x="${l * 0.5}" y="${h * 0.14 + lignes.length * 96 + 20}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="40" fill="#22261f" fill-opacity="0.7">${echapper(sous)}</text>` +
      `</svg>`,
  );
}

function decouper(texte: string, largeur: number): string[] {
  const lignes: string[] = [];
  let ligne = '';
  for (const mot of texte.split(' ')) {
    if ((ligne + ' ' + mot).trim().length > largeur && ligne) {
      lignes.push(ligne);
      ligne = mot;
    } else ligne = (ligne + ' ' + mot).trim();
  }
  if (ligne) lignes.push(ligne);
  return lignes;
}

/** La vidéo de démonstration, servie depuis le dossier de la maquette. */
export const VIDEO_DEMO = videoDemo;
