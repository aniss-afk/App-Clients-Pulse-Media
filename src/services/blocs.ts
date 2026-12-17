import { lienShopifySur } from './lienShopify';
import type { OutilMarque, VueEnsemble } from './vue';

export function aRelierParLaMarque(o: OutilMarque): boolean {
  if (o.outil === 'shopify' && !lienShopifySur(o.lien)) return false;
  return !o.gere_agence && o.etat !== 'relie' && (o.etat === 'a_faire' || o.etat === 'plus_tard' || o.reconnecter === true);
}

/** La couverture distingue un zéro mesuré d'une source absente. */
export function blocsDisponibles(vue: VueEnsemble | null) {
  const bilan = vue?.periode;
  const ventes = !!bilan?.jours_ca;
  const canaux = (vue?.canaux ?? []).filter(c => c.depense != null || c.declare != null || (ventes && c.ca !== 0));
  const publicite = canaux.some(c => c.depense != null);
  const declarations = canaux.some(c => c.declare != null);
  const roas = ventes && canaux.some(c => (c.depense ?? 0) > 0);
  const origine = canaux.some(c => (ventes && c.ca !== 0) || (c.declare ?? 0) !== 0) ||
    (!!vue?.premier_contact?.nouveaux && vue.premier_contact.vus / vue.premier_contact.nouveaux >= 0.5);
  const releve = ventes || bilan?.depense != null || canaux.length > 0;
  const courbe = ventes && vue?.serie.some(j => j.ca != null) && vue.serie.some(j => j.ca || j.ca_avant);
  const objectif = !!vue?.objectif?.ca_objectif && vue.objectif.ca_mois != null;
  return { ventes, canaux, publicite, declarations, roas, origine, releve, courbe, objectif };
}
