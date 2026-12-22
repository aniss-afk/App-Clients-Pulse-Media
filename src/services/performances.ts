import type { Tronc, VueEnsemble } from './vue';
import type { Agregats } from './agregats';
import { titulaire as theLuckyHand } from './rachats';

export const chiffre = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
export const diviser = (n: number | null, base: number | null) =>
  chiffre(n) && chiffre(base) && base > 0 ? n / base : null;

/** Uniquement sur l’accueil mesuré de The Lucky Hand, jamais sur une autre boutique. */
export function pageLecture(pages: Agregats['regard'], choix: string, client: string | null | undefined, cro: boolean) {
  if (!cro || !pages.length) return null;
  const accueil = client === theLuckyHand ? pages.find(p => p.page === '/') : undefined;
  const selection = pages.find(p => p.page === choix) ?? accueil ?? pages[0];
  return { selection, avecCapture: !!accueil && selection === accueil };
}

const cents = (n: number) => Math.round(n * 100);
const somme = (a: number | null, b: number | null) => b === null ? a :
  a === null ? b : (cents(a) + cents(b)) / 100;

/** Même regroupement que ca_canal_jour dans vue_ensemble_marque. */
export function categorie(canal: string) {
  switch (canal) {
    case 'seo': case 'organique': case 'direct': return 'naturel';
    case 'emailing': return 'email';
    case 'autre': return 'non_identifie';
    default: return canal;
  }
}

export type CanalMesure = {
  canal: string;
  depense: number | null;
  ca: number | null;
  commandes: number | null;
  clients: number | null;
};

/** Premier contact pour les nouveaux clients, dernier contact pour le CA boutique.
 * Les ventes déclarées par une régie ne remplacent jamais le CA de la boutique.
 */
export function attribution(vue: VueEnsemble, plus: Agregats | null, createurs: boolean) {
  const sources = new Map<string, CanalMesure>();
  function obtenir(nom: string) {
    const canal = categorie(nom);
    if (!sources.has(canal)) sources.set(canal, {
      canal, depense: null, ca: null, commandes: null, clients: null,
    });
    return sources.get(canal)!;
  }
  const autorise = (nom: string) => !!nom && (nom !== 'createurs' || createurs);
  // Le RPC historique fournit un zéro par défaut sur un canal uniquement publicitaire.
  const repartition = vue.periode.jours_ca > 0 && vue.canaux.some(c => chiffre(c.ca) && c.ca !== 0);
  for (const c of vue.canaux) {
    if (!autorise(c.canal)) continue;
    const ligne = obtenir(c.canal);
    if (repartition && chiffre(c.ca)) ligne.ca = somme(ligne.ca, c.ca);
    if (chiffre(c.depense)) ligne.depense = somme(ligne.depense, c.depense);
  }
  for (const c of vue.premier_contact?.canaux ?? []) {
    if (!autorise(c.canal) || !chiffre(c.clients) || c.clients < 0) continue;
    const ligne = obtenir(c.canal);
    ligne.clients = (ligne.clients ?? 0) + c.clients;
  }
  for (const c of plus?.canaux ?? []) {
    if (!autorise(c.canal) || !chiffre(c.commandes) || c.commandes < 0) continue;
    const ligne = obtenir(c.canal);
    ligne.commandes = (ligne.commandes ?? 0) + c.commandes;
  }
  return [...sources.values()]
    .filter(c => c.ca !== null || c.depense !== null || c.commandes !== null || c.clients !== null)
    .sort((a, b) => (b.ca ?? 0) - (a.ca ?? 0) || (b.depense ?? 0) - (a.depense ?? 0));
}

export function selectionCanaux(canaux: CanalMesure[], publicite: boolean) {
  const lignes = publicite ? canaux.filter(c => c.depense !== null && c.depense > 0) : canaux;
  const total: CanalMesure = { canal: 'total', depense: null, ca: null, commandes: null, clients: null };
  for (const c of lignes) {
    total.depense = somme(total.depense, c.depense);
    total.ca = somme(total.ca, c.ca);
    total.clients = somme(total.clients, c.clients);
    total.commandes = somme(total.commandes, c.commandes);
  }
  // Une part de CA négative ne se représente pas dans une barre de composition.
  const base = lignes.some(c => c.ca !== null && c.ca < 0) ? null : total.ca;
  return { lignes, total, base };
}

type Appareil = Agregats['tunnel'][number];

export function grouperTunnel(tunnel: Appareil[], jours: number) {
  const lignes = tunnel.filter(t => t.visites > 0 && t.jours > 0);
  if (!lignes.length || !jours) return null;
  const sources = new Set(lignes.map(t => t.source));
  const source = sources.size === 1 ? lignes[0].source : 'mixte';
  const cumul = (k: 'visites' | 'paniers' | 'paiements' | 'commandes') =>
    lignes.reduce((total, ligne) => total + ligne[k], 0);
  return {
    jours, source, visites: cumul('visites'), paniers: cumul('paniers'),
    paiements: cumul('paiements'), commandes: cumul('commandes'),
  };
}

/** Décomposition séquentielle du CA, uniquement sur deux fenêtres complètes.
 * Sans sessions Shopify comparables, remplacer trafic + conversion par le volume.
 * Les effets sont calculés en centimes et leur somme est égale à l'écart de CA.
 */
export function ecartsCA(vue: VueEnsemble, plus: Agregats | null) {
  const { periode: a, avant: b, fenetre: { jours } } = vue;
  const complet = (t: Tronc) => t.jours_ca === jours && chiffre(t.ca) && chiffre(t.commandes) && t.commandes > 0;
  if (!complet(a) || !complet(b)) return null;
  const ca0 = cents(b.ca!), ca1 = cents(a.ca!);
  const volume = Math.round(ca0 * a.commandes! / b.commandes!);
  const courant = plus && grouperTunnel(plus.tunnel, plus.jours_tunnel);
  const avant = plus && grouperTunnel(plus.tunnel_avant, plus.jours_tunnel_avant);
  const effets: { nom: string; valeur: number }[] = [];
  if (courant && avant && courant.source === 'shopify' && avant.source === 'shopify'
    && courant.jours === jours && avant.jours === jours
    && courant.commandes === a.commandes && avant.commandes === b.commandes) {
    const trafic = Math.round(ca0 * courant.visites / avant.visites);
    effets.push({ nom: 'Trafic', valeur: (trafic - ca0) / 100 },
      { nom: 'Conversion', valeur: (volume - trafic) / 100 });
  } else {
    effets.push({ nom: 'Commandes', valeur: (volume - ca0) / 100 });
  }
  effets.push({ nom: 'Panier moyen', valeur: (ca1 - volume) / 100 });
  return { delta: (ca1 - ca0) / 100, effets };
}
