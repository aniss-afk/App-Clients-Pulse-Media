import type { Compte, Service } from './regies';

type Sources = {
  comptes?: Compte[];
  catalogue?: Partial<Record<Service, Compte[]>>;
  alertes?: string[];
};

/** Une reconnexion n'offre aucun choix. Toute source ambiguë bloque la confirmation. */
export function sourcesReconnexion({ comptes, catalogue = {}, alertes }: Sources) {
  if (alertes?.length || !Array.isArray(comptes) || comptes.length > 1) return null;
  if (Object.keys(catalogue).some(k => !['ga4', 'search_console', 'google_merchant'].includes(k))) return null;
  const selection: Partial<Record<Service, string>> = {};
  const lignes: { service: Service | 'ads'; source: Compte }[] = [];
  if (comptes.length) lignes.push({ service: 'ads', source: comptes[0] });
  for (const service of ['ga4', 'search_console', 'google_merchant'] as const) {
    const liste = catalogue[service];
    if (!liste) continue;
    if (!Array.isArray(liste) || liste.length !== 1 || !liste[0]) return null;
    selection[service] = liste[0].id;
    lignes.push({ service, source: liste[0] });
  }
  if (!lignes.length || lignes.some(({ source }) => typeof source?.id !== 'string' || !source.id.trim()
    || typeof source.nom !== 'string')) return null;
  return { compte: comptes[0]?.id, selection, lignes };
}
