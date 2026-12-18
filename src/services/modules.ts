import { notificationCreateurs } from './optionCreateurs';

export const aucun = {
  createurs: false, studio: false, rapports: false, cro: false,
  club: false, multimarque: false, rachats: false,
};
export type Droits = typeof aucun;
export function modules(valeur: unknown): Droits {
  const d = { ...aucun };
  if (!valeur || typeof valeur !== 'object') return d;
  for (const k of Object.keys(d) as (keyof Droits)[]) d[k] = (valeur as Droits)[k] === true;
  d.rachats = d.rachats && d.multimarque;
  return d;
}

export function visible(d: Droits, chemin: string) {
  switch (chemin.split(/[?#]/)[0].toLowerCase().split('/')[1]) {
    case 'createurs': return d.createurs;
    case 'creations': return d.createurs || d.studio;
    case 'rapports': return d.rapports;
    case 'portefeuille': return d.multimarque && (!/^\/portefeuille\/boutique\/dossiers(?:[/?#]|$)/i.test(chemin) || d.rachats);
    case 'rachats': return d.rachats;
    default: return true;
  }
}

export function notificationVisible(d: Droits, n: { type: string; titre: string; lien: string }) {
  if (!visible(d, n.lien) || (n.type === 'rapport' && !d.rapports)) return false;
  if (notificationCreateurs(n)) return d.createurs;
  return n.type !== 'crea' || d.studio;
}
