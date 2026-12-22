import { decalage, type Groupe } from './portefeuille';
import type { Fiche } from './trade';

// Le mode de test est déterminé par le serveur pour chaque dossier.
export function dossiersDuMode(dossiers: Fiche[], tests = false) {
  // Certains anciens essais ne portent que le marqueur interne du serveur.
  return dossiers.filter((f) =>
    (f.test === true || f.details?.test === true || f.details?.usage_interne != null) === tests,
  );
}

const estImportHistorique = (f: Fiche) =>
  f.externe === true && ['make', 'notification', 'shopify'].includes(f.details.source ?? '');

// Un import historique contenait parfois seulement le mot « Vendeur ».
// Ne jamais reconstituer une identité à partir d’une adresse électronique.
export function nomVendeur(f: Fiche) {
  const net = (x: unknown) => typeof x === 'string' ? x.trim().replace(/\s+/gu, ' ') : '';
  const archive = estImportHistorique(f);
  const nom = net(f.details.nom) || net(f.nom);
  const prenom = net(f.details.prenom);
  if (nom && (!archive || nom.toLocaleLowerCase('fr-FR') !== 'vendeur')) {
    if (!prenom || nom === prenom || nom.startsWith(prenom + ' ')) return nom;
    return prenom + ' ' + nom;
  }
  return (archive && net(f.details.nomEquipe)) || net(f.contact) || f.id;
}

// Une tranche de volume déclarée sur le formulaire historique ne vaut pas comptage.
export function volumeValide(f: Fiche) {
  const exact = Number.isSafeInteger(f.details.nombre);
  if (f.externe !== true) return (f.externe === undefined || f.externe === false) && exact;
  // Le premier formulaire Make ne stockait parfois que la tranche. On
  // accepte l'absence du champ sur ces archives sans inventer un décompte.
  const trancheSeule = f.details.nombre === undefined && f.details.source === 'make'
    && typeof f.details.volume === 'string' && ['-20', '20-100', '100-200', '200-500', '500+'].includes(f.details.volume)
    && f.nombreDeclare == null && f.details.nb_ex == null && f.details.nb_ar == null && f.details.nb_autres == null;
  return typeof f.lot === 'string' && !!f.lot.trim() &&
    (exact || f.details.nombre === null || trancheSeule) &&
    (f.details.volume == null || typeof f.details.volume === 'string');
}
export function volumeDeclare(f: Fiche) {
  if (f.externe || (f.details.nb_ex != null && f.details.nb_ar != null && f.lot)) return f.lot;
  return f.details.nombre == null ? 'Volume inconnu' : f.details.nombre.toLocaleString('fr-FR') + ' cartes';
}
export function quantiteDeclaree(f: Fiche) {
  // Les anciens formulaires externes ont parfois enregistré le bas d’une tranche.
  if (f.externe && f.details.volume && f.details.nb_ex == null && f.nombreDeclare == null) return null;
  const n = f.nombreDeclare ?? f.details.nombre;
  return n != null && Number.isSafeInteger(n) && n > 0 ? n : null;
}
export function portVendeur(f: Fiche) {
  const n = quantiteDeclaree(f);
  return n != null ? n < 20 :
    f.externe === true && f.details.source === 'direct' && f.details.volume === '-20' && f.portVendeur === true;
}

// Les tranches historiques ne peuvent pas être additionnées aux quantités déclarées.
export function totauxDeclares(demandes: Fiche[]) {
  let lots = 0, cartes = 0;
  for (const f of dossiersDuMode(demandes)) {
    const n = quantiteDeclaree(f);
    if (n == null) continue;
    lots++;
    cartes += n;
  }
  return { lots, cartes };
}
export function volumesExternes(demandes: Fiche[]) {
  const volumes = new Map<string, number>();
  for (const f of dossiersDuMode(demandes)) {
    if (f.externe && quantiteDeclaree(f) == null) volumes.set(f.lot, (volumes.get(f.lot) ?? 0) + 1);
  }
  return volumes;
}
export const etapesExternes = {
  etiquette: 'Demande reçue',
  attente: 'Étiquette créée',
  transit: 'En transit',
  compter: 'Colis reçu',
} as const;
// L'annulation concerne l’étiquette, pas le dossier. Une réception vérifiée
// ou un passage en transit reste prioritaire sur l’état de l’ancienne étiquette.
export function statutEtiquette(f: Fiche) {
  if (f.etape !== 'attente') return;
  if (f.etatEtiquette === 'annulee') return 'Étiquette annulée';
  if (f.etatEtiquette === 'suspendue') return 'Étiquette suspendue';
}
export function statutExterne(f: Fiche) {
  if (f.externe && f.etape === 'attente' && portVendeur(f)) return 'Fiche prête';
  if (f.externe) return etapesExternes[f.etape as keyof typeof etapesExternes];
}

export const periodesTrade = [
  ['jour', 'Aujourd’hui', 'jour'],
  ['hier', 'Hier', 'hier'],
  ['7', '7 derniers jours', 'semaine'],
  ['28', '28 derniers jours', 'quatre'],
  ['30', '30 derniers jours', 'trente'],
  ['90', '90 derniers jours', 'trois'],
  ['mois', 'Ce mois-ci', 'mois'],
] as const;

export function plageTrade(params: URLSearchParams, date: string, detail: boolean) {
  const periode =
    periodesTrade.find((p) => p[0] === params.get('periode')) ??
    periodesTrade.find((p) => p[2] === params.get('vue')) ??
    periodesTrade[detail ? 3 : 0];
  const [choix, , vue] = periode;
  const au = choix === 'jour' || choix === 'mois' ? date : decalage(date, -1);
  const jours = choix === 'mois' ? Number(au.slice(-2)) : Number(choix) || 1;
  const du = decalage(au, 1 - jours);
  return { choix, vue, du, au, jours };
}
export type PlageTrade = ReturnType<typeof plageTrade>;

// Toutes les dates du portefeuille sont en heure française, y compris au changement d'heure.
const calendrier = new Intl.DateTimeFormat('fr-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const horloge = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  hour: '2-digit',
  minute: '2-digit',
});
export const jourLocal = (iso: string) => calendrier.format(new Date(iso));
export const heureLocale = (iso: string) => horloge.format(new Date(iso));
// Les imports SQL 007 et 008 ont copié la date civile sur la création
// et l’étape initiale. Un vrai point de transport reste horodaté.
export function jourImporte(f: Fiche, instant = f.cree, action = 'demande') {
  if (!estImportHistorique(f) || !['demande', 'etiquette', 'depot', 'reception'].includes(action)) return;
  const creation = Date.parse(f.cree);
  if (!Number.isFinite(creation) || Date.parse(instant) !== creation || creation % 60_000 !== 0) return;
  // Date.parse ignore les décimales au-delà des millisecondes.
  if ([f.cree, instant].some((v) => /\.\d*[1-9]/.test(v)) || heureLocale(f.cree) !== '00:00') return;
  return jourLocal(f.cree);
}

export const dansPlage = (plage: PlageTrade, iso?: string | null) => {
  if (!iso) return false;
  const date = jourLocal(iso);
  return date >= plage.du && date <= plage.au;
};
export function action(f: Fiche, nom: string) {
  return f.historique?.find((e) => e.action === nom)?.date;
}
export function aAccepte(f: Fiche) {
  return f.choix === 'cash' || f.choix === 'trade';
}
export function estRecu(f: Fiche) {
  return f.recu ?? action(f, 'reception');
}
// Les anciennes expéditions sans états individuels conservent leur traitement manuel.
// Un dépôt déclaré et une livraison transporteur ne valent pas réception par l’équipe.
export function lotSuivi(f: Fiche) {
  const colis = f.colis;
  if (!colis || colis.length < 2 || !colis.some((c) => c.etat != null)) return;
  const total = colis.length;
  const livres = colis.filter((c) => c.etat === 'livre').length;
  const transit = colis.filter((c) => c.etat === 'depose').length;
  const attente = colis.filter((c) => c.etat === 'attente').length;
  const anomalies = total - livres - transit - attente;
  const complet = livres === total;
  const etat = anomalies ? 'Suivi à vérifier'
    : complet ? 'Réception à confirmer'
    : livres ? livres + (livres > 1 ? ' livrés sur ' : ' livré sur ') + total
    : transit ? transit + '/' + total + ' en transit'
    : f.depotDeclare ? 'Dépôt déclaré' : 'Dépôt attendu';
  return { colis, total, livres, transit, attente, anomalies, complet, etat };
}

export function lotEnCours(f: Fiche) {
  if (f.etape === 'attente' || f.etape === 'transit') return lotSuivi(f);
}

const etapesTransport = new Map([
  ['dropped', 'Colis déposé'],
  ['accepted', 'Pris en charge'],
  ['in_transit', 'En acheminement'],
  ['sorted', 'Trié par le transporteur'],
  ['customs', 'En douane'],
  ['in_delivery', 'En cours de livraison'],
  ['attempted', 'Tentative de livraison'],
  ['pup', 'En point de retrait'],
  ['delivered', 'Livré · réception à confirmer'],
]);

// L’heure est toujours celle d’un mouvement vérifié. Le transporteur ne
// fournit aucune échéance de livraison fiable dans cette réponse.
export function pointTransport(f: Fiche): { etat: string; date?: string } | undefined {
  if (f.recu || f.etape !== 'transit' || f.etatEtiquette || (f.colis?.length ?? 0) > 1 || f.envoi.aller_2) return;
  const point = f.details.pointTransport;
  const livre = f.envoi.transport === 'Livré · réception à confirmer';
  if (point && point.suivi && point.suivi === f.envoi.aller && Number.isFinite(Date.parse(point.date))
    && (point.phase === 'delivered') === livre) {
    const etat = etapesTransport.get(point.phase);
    if (etat) return { etat, date: point.date };
  }
  // L’événement historique indique l’heure d’enregistrement interne,
  // pas forcément celle du dernier passage du transporteur.
  if (livre) return { etat: f.envoi.transport };
  return;
}

// Un seul état logistique par dossier, même pour plusieurs étiquettes.
// « Livré » vient du transporteur, « Reçu » de la confirmation de l’équipe.
export const etatsColis = {
  demande: 'Demande reçue',
  cree: 'Étiquette créée',
  declare: 'Dépôt déclaré',
  depose: 'Déposé',
  pris: 'Pris en charge',
  transit: 'En transit',
  livre: 'Livré',
  recu: 'Reçu',
  annule: 'Annulé',
  verifier: 'À vérifier',
} as const;
export type EtatColis = keyof typeof etatsColis;

export function etatColis(d: Fiche): EtatColis {
  if (estRecu(d)) return 'recu';
  const lot = lotEnCours(d);
  if (lot) {
    if (lot.colis.every(c => c.etat === 'annule')) return 'annule';
    if (lot.anomalies) return 'verifier';
    if (lot.complet) return 'livre';
    if (lot.livres || lot.transit) return 'transit';
    return d.depotDeclare ? 'declare' : 'cree';
  }
  if (d.etape === 'transit') {
    const point = pointTransport(d);
    if (d.envoi.transport === 'Livré · réception à confirmer' || d.colis?.[0]?.etat === 'livre') return 'livre';
    if (point && d.details.pointTransport?.phase === 'dropped') return 'depose';
    if (point && d.details.pointTransport?.phase === 'accepted') return 'pris';
    return 'transit';
  }
  if (d.etape === 'attente') {
    if (d.etatEtiquette === 'annulee') return 'annule';
    if (d.etatEtiquette === 'suspendue') return 'verifier';
    if (d.depotDeclare) return 'declare';
    if (portVendeur(d)) return 'demande';
    return d.envoi.aller || d.colis?.[0]?.suivi ? 'cree' : 'verifier';
  }
  return d.etape === 'etiquette' ? 'demande' : 'verifier';
}

export function etatExpedition(f: Fiche) {
  if (f.externe && f.etape === 'etiquette') return null;
  const etat = statutEtiquette(f);
  if (etat) {
    const evenement = f.etatEtiquette === 'annulee' ? 'etiquette_annulee' : 'annulation_demandee';
    return { date: action(f, evenement) ?? f.modifie, etat, suivi: f.envoi.aller };
  }
  const lot = lotEnCours(f);
  if (lot) {
    // Une simple interrogation sans mouvement ne fait pas remonter le dossier.
    const date = lot.colis.reduce((dernier, c) => {
      const scan = c.dernierScanLe ?? c.scanLe;
      return scan && Date.parse(scan) > Date.parse(dernier) ? scan : dernier;
    }, f.depotDeclare ?? action(f, 'etiquette') ?? f.cree);
    return { date, etat: lot.etat, suivi: lot.total + ' colis' };
  }
  const point = pointTransport(f);
  if (point) return { date: point.date ?? action(f, 'livraison_transporteur') ?? f.modifie, etat: point.etat, suivi: f.envoi.aller };
  if (f.externe && f.etape === 'attente' && !f.depotDeclare && !f.etiquetteRecue) {
    const date = action(f, 'etiquette') ?? f.historique?.find((h) => h.etat === 'attente')?.date;
    return { date: date ?? f.modifie, etat: portVendeur(f) ? 'Dépôt attendu' : etapesExternes.attente, suivi: f.envoi.aller };
  }
  const derniers: [string | undefined, string, string | undefined][] = [
    [action(f, 'ecarts'), 'Écarts expédiés', f.envoi.ecarts],
    [action(f, 'renvoyer'), 'Retour expédié', f.envoi.retour],
    [estRecu(f), 'Reçu', f.envoi.aller],
    [action(f, 'depot'), 'En transit', f.envoi.aller],
    [f.depotDeclare ?? undefined, 'Dépôt déclaré', f.envoi.aller],
    [f.etiquetteRecue ?? undefined, 'Étiquette reçue', f.envoi.aller],
    [action(f, 'etiquette') ?? action(f, 'fiche_prete'), 'Dépôt attendu', f.envoi.aller],
  ];
  for (const [date, etat, suivi] of derniers) if (date) return { date, etat, suivi };
  return null;
}
export const reglement = (f: Fiche) =>
  f.etape === 'regle' ? f.historique?.find((e) => e.etat === 'regle')?.date : undefined;
export const auReglement = (f: Fiche) => f.etape === 'regle';

// Les offres sont en centimes. Le montant d'un avoir n'est pas le coût de la marchandise échangée.
export function lotRegle(f: Fiche) {
  if (!auReglement(f) || !f.offre || !aAccepte(f)) return null;
  const { lignes } = f.offre;
  const retenues = lignes.filter((l) =>
    l.type === 'fixe' ? l.etat !== 'GD' : l.type === 'cote' && l.cote != null && l.cote > 0,
  );
  const nombre = retenues.reduce((n, l) => n + l.nombre, 0);
  // L'API du portail stocke les montants réellement publiés avec les lignes.
  const offre = f.offre;
  const valeur = f.choix === 'cash' ? offre.cash : offre.trade;
  return {
    retenues,
    nombre,
    valeur: valeur != null && Number.isSafeInteger(valeur) && valeur >= 0 ? valeur : null,
  };
}
export function bilanLots(liste: Fiche[]) {
  const payes = dossiersDuMode(liste).filter(auReglement);
  const lots = payes.map(lotRegle);
  const complets = lots.every((l) => l != null);
  const cartes = complets ? lots.reduce((n, l) => n + l!.nombre, 0) : null;
  const montants = complets && lots.every((l) => l!.valeur != null);
  const somme = (mode: 'cash' | 'trade') =>
    montants ? lots.reduce((n, l, i) => n + (payes[i].choix === mode ? l!.valeur! : 0), 0) / 100 : null;
  const etats = new Map<string, number>();
  if (complets)
    for (const lot of lots)
      for (const l of lot!.retenues) etats.set(l.etat, (etats.get(l.etat) ?? 0) + l.nombre);
  const premieres = payes.every((f) => typeof f.premierReglement === 'boolean')
    ? payes.filter((f) => f.premierReglement).length
    : null;
  return { payes, cartes, etats, virements: somme('cash'), avoirs: somme('trade'), premieres };
}

export const nomsCanaux: Record<string, string> = {
  meta: 'Meta',
  google: 'Google',
  tiktok: 'TikTok',
  pinterest: 'Pinterest',
  email: 'E-mail',
  'e-mail': 'E-mail',
  direct: 'Accès direct',
  organique: 'Organique',
  autre: 'Autres sources',
  emailing: 'E-mail',
  seo: 'Recherche naturelle',
  naturel: 'Recherche naturelle',
  non_identifie: 'Non identifié',
};
export function nomCanal(canal: string) {
  const cle = canal.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(nomsCanaux, cle) ? nomsCanaux[cle] : canal.trim();
}
// L’import peut utiliser l’adresse de contact comme nom de secours.
// La liste et le titre de la fiche restent identifiables par leur référence.
export function nomApercu(f: Fiche) {
  const nom = f.nom.trim();
  if (!nom || nom === f.id || nom === f.contact.trim() || /^vendeur$/i.test(nom) || /[@0-9]/.test(nom)) return;
  return nom;
}

const canauxConnus = new Set(Object.values(nomsCanaux));
export function canalApercu(canal?: string) {
  // details.source décrit le formulaire d’origine, jamais l’acquisition.
  if (typeof canal !== 'string') return;
  const libelle = nomCanal(canal);
  if (canauxConnus.has(libelle) && libelle !== nomsCanaux.non_identifie && libelle !== nomsCanaux.autre) return libelle;
}

export function apercuDemande(f: Fiche) {
  const n = quantiteDeclaree(f);
  const volume = n == null ? volumeDeclare(f) : n === 1 ? '1 carte' : n.toLocaleString('fr-FR') + ' cartes';
  const preference = f.details.mode === 'cash' ? 'Cash' : f.details.mode === 'trade' ? 'Trade' : undefined;
  return { nom: nomApercu(f), volume, canal: canalApercu(f.canal), preference };
}

export type Publicite = ReturnType<typeof campagnes>;
export function campagnes(groupe: Groupe, plage: PlageTrade) {
  const parJour = new Map(groupe.marques[1].jours.map((j) => [j.date, j]));
  const jours = Array.from({ length: plage.jours }, (_, i) => {
    const date = decalage(plage.du, i);
    const j = parJour.get(date);
    const entrees = Object.entries(j?.arrivees_par_canal ?? {}).filter(
      ([, n]) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0,
    );
    const arrivees = entrees.length ? entrees.reduce((s, [, n]) => s + n, 0) : null;
    return {
      date,
      depense: j?.depense ?? null,
      sessions: j?.sessions ?? null,
      ventilation: j?.depenses_par_canal ?? null,
      entrees,
      arrivees,
    };
  });
  const renseignes = jours.filter((j) => j.depense != null);
  const depense = renseignes.length
    ? renseignes.reduce((s, j) => s + Math.round(j.depense! * 100), 0) / 100
    : null;
  const trafic = jours.filter((j) => j.sessions != null);
  const sessions = trafic.length ? trafic.reduce((s, j) => s + j.sessions!, 0) : null;
  const parOrigine = new Map<string, number>();
  const releves = jours.filter((j) => j.arrivees != null);
  for (const jour of releves)
    for (const [nom, n] of jour.entrees) {
      const c = nomCanal(nom);
      parOrigine.set(c, (parOrigine.get(c) ?? 0) + n);
    }
  const arrivees = releves.length ? releves.reduce((s, j) => s + j.arrivees!, 0) : null;
  const canaux = new Map<string, { euros: number; jours: number }>();
  for (const j of renseignes) {
    for (const [nom, montant] of Object.entries(j.ventilation ?? {})) {
      if (typeof montant !== 'number' || !Number.isFinite(montant) || montant < 0 || !nom.trim()) continue;
      const canal = nomCanal(nom);
      const precedent = canaux.get(canal);
      canaux.set(canal, {
        euros: Math.round(((precedent?.euros ?? 0) + montant) * 100) / 100,
        jours: (precedent?.jours ?? 0) + 1,
      });
    }
  }
  // Ne pas présenter une ventilation partielle comme la part du total.
  if (
    depense == null ||
    Math.abs(depense - Array.from(canaux.values()).reduce((s, c) => s + c.euros, 0)) > 0.005
  )
    canaux.clear();
  return {
    jours,
    depense,
    sessions,
    canaux,
    parOrigine,
    arrivees,
    joursArrivees: releves.length,
    joursPub: renseignes.length,
    joursSessions: trafic.length,
  };
}

export type CanalMesure = {
  nom: string;
  arrivees: number | null;
  filtre: string | null;
  leads: number | null;
  acquis: number | null;
  cartes: number | null;
  depense: number | null;
  nouveaux: number | null;
  cpl: number | null;
  cac: number | null;
  rendement: number | null;
  couverture: number;
};
export type Indicateur = 'arrivees' | 'leads' | 'acquis' | 'depense' | 'cartes' | 'rendement' | 'conversion';
export const valeurCanal = (c: CanalMesure, cle: Indicateur) =>
  cle === 'conversion' ? (c.leads && c.acquis != null ? c.acquis / c.leads : null) : c[cle];

export function mesuresCanaux(pub: Publicite, dossiers: Fiche[], etat?: string) {
  const demandes = dossiersDuMode(dossiers);
  const groupes = new Map<string, Fiche[]>();
  if (demandes.some((f) => f.canal?.trim()))
    for (const f of demandes) {
      const nom = f.canal?.trim() ? nomCanal(f.canal) : 'Non identifié';
      const groupe = groupes.get(nom) ?? [];
      groupe.push(f);
      groupes.set(nom, groupe);
    }
  return [...new Set([...groupes.keys(), ...pub.canaux.keys(), ...pub.parOrigine.keys()])].map(
    (nom): CanalMesure => {
      const ds = groupes.get(nom);
      const cout = pub.canaux.get(nom);
      const depense = cout?.euros ?? null;
      const valeur = ds ? bilanLots(ds) : null;
      const nouveaux = valeur?.premieres ?? null;
      const cartes =
        etat && valeur?.cartes != null ? (valeur.etats.get(etat) ?? 0) : (valeur?.cartes ?? null);
      const comparable = depense != null && cout?.jours === pub.jours.length;
      return {
        nom,
        arrivees: pub.parOrigine.get(nom) ?? null,
        filtre: ds?.[0]?.canal?.trim() || null,
        leads: ds?.length ?? null,
        acquis: valeur?.payes.length ?? null,
        cartes,
        depense,
        nouveaux,
        cpl: comparable && ds?.length ? depense / ds.length : null,
        cac: comparable && nouveaux ? depense / nouveaux : null,
        rendement: comparable && depense > 0 && cartes != null ? (100 * cartes) / depense : null,
        couverture: cout?.jours ?? 0,
      };
    },
  );
}
