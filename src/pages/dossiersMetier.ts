import { noms, type Fiche, type Etape } from '../services/trade';
import { etapesExternes, lotEnCours, portVendeur, statutEtiquette, statutExterne } from '../services/tradeMesures';
import { reponseVendeur, suiviManquant } from '../services/traitementTrade';

const fr = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
const iso = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });
export const date = (v?: string | number) =>
  v != null && Number.isFinite(+new Date(v)) ? fr.format(new Date(v)) : '—';
export const jour = (v?: string) => (v && Number.isFinite(Date.parse(v)) ? iso.format(new Date(v)) : '');
export const ecarts = (d: Fiche) =>
  !d.externe &&
  d.etape === 'regle' &&
  d.details.ecart === 'renvoi' &&
  !d.envoi.ecarts &&
  !!d.offre?.lignes.some((l) => l.type === 'exclu' || (l.type === 'fixe' && l.etat === 'GD'));
export const actif = (d: Fiche) => ecarts(d) || !['regle', 'renvoye'].includes(d.etape);
export const expire = (d: Fiche) => !!d.limite && Date.parse(d.limite) <= Date.now();
export const depuis = (d: Fiche) => d.historique?.find((x) => x.etat === d.etape)?.date || d.modifie;
const heures = (d: Fiche) => Math.max(0, Math.floor((Date.now() - Date.parse(depuis(d))) / 3600000));
export function attente(d: Fiche) {
  const h = heures(d);
  return h >= 48 ? Math.floor(h / 24) + ' j' : h ? h + ' h' : '< 1 h';
}
export function traiter(d: Fiche) {
  const lot = lotEnCours(d);
  if (lot) return lot.complet || lot.anomalies > 0;
  return ecarts(d) ||
    suiviManquant(d) ||
    !!(d.etape === 'attente' && d.depotDeclare) ||
    (d.etape === 'etiquette' && d.details.source !== 'direct') ||
    ['compter', 'publier', 'retour'].includes(d.etape);
}
export const relancer = (d: Fiche) =>
  !d.test && !!d.contact &&
  !expire(d) &&
  // Le vendeur a confirmé qu’il n’enverra pas : plus rien à relancer.
  !d.reponse?.arret &&
  ((d.etape === 'attente' && !lotEnCours(d) && !d.etatEtiquette && !d.depotDeclare && !suiviManquant(d) && heures(d) >= 48) ||
    (['offre', 'fiche'].includes(d.etape) && heures(d) >= 24));
export function statut(d: Fiche) {
  const etiquette = statutEtiquette(d);
  if (etiquette) return etiquette;
  const lot = lotEnCours(d);
  if (lot) return lot.etat;
  if (d.etape === 'attente' && d.depotDeclare) return 'Dépôt à vérifier';
  if (d.etape === 'attente' && d.etiquetteRecue) return 'Étiquette reçue';
  if (d.etape === 'etiquette' && d.details.source === 'direct') return 'Documents en préparation';
  if (d.etape === 'attente' && portVendeur(d)) return 'Dépôt attendu';
  if (d.etape === 'controle') return 'Justificatifs à vérifier';
  if (d.etape === 'retour') {
    const reponse = reponseVendeur(d);
    if (reponse) return reponse;
  }
  if (d.etape === 'publier' && d.lie === false) return 'Adresse à vérifier';
  const externe = statutExterne(d);
  if (externe) return externe;
  if (ecarts(d)) return 'Écarts à renvoyer';
  if (d.etape === 'offre' && expire(d)) return 'Offre expirée';
  if (d.etape === 'fiche' && expire(d)) return 'Délai dépassé';
  if (d.etape === 'regler' && d.credit) return d.credit === 'confirme'
    ? 'Carte cadeau émise' : d.credit === 'reserve' ? 'Émission en cours' : 'Carte cadeau à vérifier';
  if (d.etape === 'regler' && d.choix === 'cash') return 'Virement à enregistrer';
  if (d.etape === 'regler' && d.choix === 'trade') return 'Carte cadeau à émettre';
  return noms[d.etape];
}
export const priorite = (d: Fiche) =>
  suiviManquant(d) ? 'Suivi à compléter'
  : d.etape === 'compter' ? 'Expertise à réaliser'
  : d.etape === 'etiquette' && d.details.source !== 'direct' ? 'Étiquette à enregistrer'
  : d.etape === 'retour' ? 'Retour à préparer'
  : relancer(d)
    ? d.etape === 'offre'
      ? 'Relancer l’offre'
      : d.etape === 'fiche'
        ? 'Demander la fiche'
        : 'Relancer le dépôt'
    : statut(d);
export const evenements: Record<string, string> = {
  demande: 'Demande reçue',
  etiquette: 'Étiquette enregistrée',
  annulation_demandee: 'Étiquette suspendue · annulation demandée',
  etiquette_annulee: 'Étiquette annulée',
  fiche_prete: 'Fiche de reprise prête',
  suivi: 'Numéro de suivi complété',
  etiquette_recue: 'Étiquette reçue par le vendeur',
  depot_declare: 'Dépôt déclaré par le vendeur',
  depot: 'Dépôt confirmé',
  livraison_transporteur: 'Livraison signalée par le transporteur',
  reception: 'Colis reçu',
  fiche: 'Fiche reçue',
  comptage: 'Comptage enregistré',
  publier: 'Offre publiée',
  decision: 'Réponse du vendeur',
  controle: 'Contrôle validé',
  retour: 'Retour décidé',
  renvoyer: 'Retour expédié',
  virement: 'Virement enregistré',
  credit: 'Crédit enregistré',
  carte: 'Carte cadeau émise',
  ecarts: 'Écarts renvoyés',
  expiration: 'Délai expiré',
};
export const initiales = (nom: string) =>
  nom
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();
export const libelles: Record<string, string> = {
  aller: 'Envoi initial',
  retour: 'Retour au vendeur',
  ecarts: 'Renvoi des écarts',
};
export const modes: Record<string, string> = {
  cash: 'Cash · Virement',
  trade: 'Trade · Carte cadeau',
  refus: 'Refus',
  indecis: 'À déterminer',
};
export const priorites: Record<string, string> = {
  actifs: 'En cours',
  actions: 'À traiter',
  relance: 'À relancer',
  tout: 'Tous les dossiers',
  recents: 'Nouvelles demandes',
  clos: 'Terminés',
  ecarts: 'Écarts à renvoyer',
  offres: 'Offres en attente',
  acceptees: 'Offres acceptées',
  refusees: 'Offres refusées',
  sansSuivi: 'Suivi à compléter',
  nonLies: 'Adresse à vérifier',
  reponses: 'Ont dit ce qui les bloque',
};
export function dansFiltre(d: Fiche, filtre: string) {
  switch (filtre) {
    case 'actifs':
      return actif(d);
    case 'clos':
      return !actif(d);
    case 'retour':
      return d.etape === 'retour' || ecarts(d);
    case 'ecarts':
      return ecarts(d);
    case 'actions':
      return traiter(d);
    case 'relance':
      return relancer(d);
    case 'offres':
      return d.etape === 'offre';
    case 'acceptees':
      return d.choix === 'cash' || d.choix === 'trade';
    case 'refusees':
      return d.choix === 'refus';
    case 'sansSuivi':
      return suiviManquant(d);
    case 'nonLies':
      return d.lie === false;
    case 'reponses':
      return !!d.reponse;
    case 'recents':
    case 'tout':
      return true;
    default:
      return filtre.split(',').includes(d.etape);
  }
}
export function libelleGroupe(f: string, dossiers: Fiche[]) {
  if (f === 'compter' && dossiers.some((d) => d.externe && d.etape === f))
    return dossiers.some((d) => !d.externe && d.etape === f) ? 'Réception / expertise' : etapesExternes.compter;
  if (f !== 'etiquette' && f !== 'attente') return null;
  const groupe = dossiers.filter((d) => d.etape === f);
  if (groupe.some(statutEtiquette)) {
    const libelle = statutEtiquette(groupe[0]);
    return libelle && groupe.every((d) => statutEtiquette(d) === libelle) ? libelle : 'Étiquettes et dépôts';
  }
  if (groupe.some(lotEnCours)) return 'Dépôts en cours';
  if (groupe.some(portVendeur)) return f === 'etiquette' ? 'Demandes reçues' : 'Dépôt attendu';
  if (!groupe.some((d) => d.externe)) return null;
  if (groupe.every((d) => d.externe)) return etapesExternes[f];
  return f === 'etiquette' ? 'Demandes reçues' : 'Étiquettes créées';
}
export function libelleFiltre(f: string, dossiers?: Fiche[]) {
  const groupe = dossiers && libelleGroupe(f, dossiers);
  if (groupe) return groupe;
  if (Object.prototype.hasOwnProperty.call(priorites, f)) return priorites[f];
  const cles = f.split(',');
  return cles.every((k) => Object.prototype.hasOwnProperty.call(noms, k))
    ? cles.map((k) => noms[k as Etape]).join(' · ')
    : '';
}
export const normaliser = (s: string) =>
  s
    .toLocaleLowerCase('fr-FR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
