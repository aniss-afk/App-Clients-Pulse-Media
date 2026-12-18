import { decalerJour, jourUTC, nombreJours } from '../services/mesures';
import type { VueEnsemble, Tronc } from '../services/vue';
import { attribution, selectionCanaux } from '../services/performances';

export const periodes = {
  jour: 'Aujourd’hui', hier: 'Hier', semaine: '7 derniers jours',
  quatre: '28 derniers jours', trente: '30 derniers jours',
  trois: '90 derniers jours', mois: 'Ce mois-ci',
};
export type Choix = keyof typeof periodes;
const alias: Record<string, Choix> = { '7': 'semaine', '28': 'quatre', '30': 'trente', '90': 'trois' };

export function choixMarque(params: URLSearchParams): Choix {
  const valeur = params.get('vue') ?? params.get('periode') ?? 'jour';
  if (Object.prototype.hasOwnProperty.call(periodes, valeur)) return valeur as Choix;
  return Object.prototype.hasOwnProperty.call(alias, valeur) ? alias[valeur] : 'jour';
}

export function fenetreMarque(choix: Choix, date = jourUTC()) {
  const fin = choix === 'jour' || choix === 'mois' ? date : decalerJour(date, -1);
  const debut = choix === 'mois' ? date.slice(0, 7) + '-01'
    : decalerJour(fin, 1 - ({jour:1,hier:1,semaine:7,quatre:28,trente:30,trois:90})[choix]);
  return {debut, fin, jours:nombreJours({debut,fin})};
}

export const panier = (p: Tronc) => p.commandes && p.commandes > 0 && p.ca != null ? p.ca / p.commandes : null;
export const rendement = (p: Tronc) => p.depense && p.depense > 0 && p.ca != null ? p.ca / p.depense : null;

/** Le premier contact couvre les nouveaux clients identifiés. Le dernier
 * mesure le CA boutique attribué. Aucun chiffre déclaré par une régie. */
export function origines(vue:VueEnsemble,createurs:boolean) {
  const sources=attribution(vue,null,createurs);
  const pc=vue.premier_contact;
  const premier=pc?.nouveaux>0 && pc.vus>0 && pc.vus/pc.nouveaux>=.5 && sources.some(c=>c.clients!=null);
  const dernier=sources.some(c=>c.ca!=null&&c.ca!==0);
  const liste=sources.filter(c=>(dernier&&c.ca!==null&&c.ca!==0)||(premier&&c.clients!==null));
  return {liste,premier,dernier,total:selectionCanaux(liste,false).total};
}

export function projectionMois(vue:VueEnsemble, date=jourUTC()) {
  const o=vue.objectif;
  if (o.ca_mois==null || !o.jour || !o.jours_mois) return null;
  // La journée en cours est partielle. Pour la projection, utiliser le rythme
  // des jours clos et le CA déjà reçu aujourd'hui comme plancher pour ce jour.
  const enCours=vue.fenetre.fin===date;
  const aujourdHui=enCours?vue.serie.find(p=>p.date===vue.fenetre.fin)?.ca??0:0;
  const joursClos=o.jour-(enCours?1:0);
  const moyenne=joursClos>0?(o.ca_mois-aujourdHui)/joursClos:null;
  const couverture=vue.serie.every(p=>!p.date.startsWith(o.mois)||(enCours&&p.date===vue.fenetre.fin)||p.ca!=null);
  return couverture&&moyenne!=null&&joursClos<o.jours_mois
    ?o.ca_mois+(o.jours_mois-o.jour)*moyenne+(enCours?Math.max(0,moyenne-aujourdHui):0):null;
}
