/**
 * L'option créateurs d'une marque (`clients.option_createurs`, réglée par
 * l'agence depuis le QG). Éteinte, l'espace masque la page Créateurs et
 * tout ce qui en vient : profils à choisir, vidéos de créateurs, briefs
 * de tournage, campagnes créateurs et leurs étapes, gestes de l'agence
 * sur les créateurs, notifications qui y mènent, canal « Créateurs »
 * vide. Les créas de l'agence (Studio) restent.
 *
 * Pur : testé dans tests/option-createurs.test.mjs.
 */

/** La page Créateurs et ses sous-adresses. */
export function pageCreateurs(chemin: string): boolean {
  return /^\/createurs(?:[/?#]|$)/.test(chemin);
}

interface PartsCreateurs {
  creations: { source: string }[];
  briefs: unknown[];
  profils: unknown[];
  createurs: unknown[];
  campagnes: unknown[];
  etapes: { campagneId: string | null }[];
  actions: { canal: string }[];
}

/** Les données de l'espace telles que la marque les voit selon son option. */
export function selonOptionCreateurs<D extends PartsCreateurs>(d: D, actif: boolean): D {
  if (actif) return d;
  return {
    ...d,
    creations: d.creations.filter((c) => c.source !== 'createur'),
    briefs: [],
    profils: [],
    createurs: [],
    campagnes: [],
    etapes: d.etapes.filter((e) => !e.campagneId),
    actions: d.actions.filter((a) => a.canal !== 'createurs'),
  };
}

/** Le canal « Créateurs » sort des ventes par canal quand l'option est éteinte et qu'il est vide. */
export function canauxSelonOption<C extends { canal: string; ca: number; declare: number | null; depense: number | null }>(canaux: C[], actif: boolean): C[] {
  if (actif) return canaux;
  return canaux.filter((c) => c.canal !== 'createurs' || c.ca > 0 || (c.declare ?? 0) > 0 || (c.depense ?? 0) > 0);
}

/**
 * Les notifications des créateurs sortent avec l'option : choix de
 * créateurs (page Créateurs), brief de tournage, vidéo de créateur à
 * valider (notifications_calculer : « Vidéo à valider », la créa de
 * l'agence dit « Créa à valider »).
 */
export function notificationCreateurs(n: { type: string; titre: string; lien: string }): boolean {
  return pageCreateurs(n.lien) || n.type === 'selection' || n.type === 'brief' || (n.type === 'crea' && /^Vidéo à valider/.test(n.titre));
}

export function notificationsSelonOption<N extends { type: string; titre: string; lien: string }>(liste: N[], actif: boolean): N[] {
  return actif ? liste : liste.filter((n) => !notificationCreateurs(n));
}
