import { dateCourte, nombre } from '../lib';
import type { Lien } from './regies';

type Resume = { periode?: string; valeur: string };

function jour(iso: unknown): iso is string {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso;
}

function quantite(n: unknown, nom: string) {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
    ? nombre(n) + ' ' + nom + (n > 1 ? 's' : '') : null;
}

/** Un zéro mesuré est un résultat. Seul un relevé vérifié vide l'indique explicitement. */
export function resumeGoogle(lien: Lien | { plateforme: 'google_ads'; statut: 'actif' }, resultat: unknown): Resume {
  if (lien.statut === 'pause') return { valeur: 'En pause' };
  const defaut = { valeur: lien.statut === 'actif' ? 'Relevé indisponible'
    : lien.statut === 'a_tester' ? 'Premier relevé en attente' : 'Accès à vérifier' };
  if (!resultat || typeof resultat !== 'object') return defaut;
  const r = resultat as Record<string, unknown>;
  if (!jour(r.du) || !jour(r.au) || r.du > r.au) return defaut;
  const annee = r.du.slice(0, 4) !== r.au.slice(0, 4);
  const periode = (r.du === r.au ? '' : dateCourte(r.du) + (annee ? ' ' + r.du.slice(0, 4) : '') + ' – ')
    + dateCourte(r.au) + ' ' + r.au.slice(0, 4);
  if (r.vide === true) return { periode, valeur: 'Aucune donnée sur cette période' };
  if (lien.statut !== 'actif') return defaut;
  let valeur;
  if (lien.plateforme === 'ga4') valeur = quantite(r.sessions, 'session');
  if (lien.plateforme === 'search_console' || lien.plateforme === 'google_ads') {
    valeur = [quantite(r.clics, 'clic'), quantite(r.impressions, 'impression')].filter(Boolean).join(' · ');
  }
  if (lien.plateforme === 'google_merchant') {
    valeur = quantite(r.produits, 'produit');
    if (valeur) {
      valeur += typeof r.produits === 'number' && r.produits > 1 ? ' actifs' : ' actif';
      if (typeof r.pays === 'string' && /^[A-Z]{2}$/.test(r.pays)) valeur += ' · ' + r.pays;
    }
  }
  return valeur ? { periode, valeur } : defaut;
}
