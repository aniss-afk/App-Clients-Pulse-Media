/**
 * Les données de la maquette : une marque fictive, « Atelier Sauge ».
 *
 * Rien ne vient de la base : ni nom de client, ni chiffre réel. Les
 * dates sont posées par rapport au jour où la page s'ouvre, pour que
 * « les 30 derniers jours » soient toujours remplis. Les chiffres sont
 * tirés d'un générateur à graine fixe : la même page montre les mêmes
 * chiffres d'un chargement à l'autre.
 *
 * Les lignes ont la forme exacte de ce que rendent les tables et les
 * fonctions de la base (colonnes en snake_case), pour que les services
 * de l'application les lisent sans rien savoir de la maquette.
 */
import { affiche, portrait, post } from './images';

export type Ligne = Record<string, unknown>;

/* ---------------- Dates ---------------- */

const JOUR = 86_400_000;
const aujourdhui = () => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
/** Le jour J + n, en AAAA-MM-JJ (UTC, comme l'application). */
export const j = (n: number) => new Date(aujourdhui().getTime() + n * JOUR).toISOString().slice(0, 10);
/** Un instant du jour J + n, à l'heure dite. */
export const t = (n: number, heure = 10) => new Date(aujourdhui().getTime() + n * JOUR + heure * 3_600_000).toISOString();

/** La prochaine date d'un jour fixe du calendrier (mois de 1 à 12). */
function prochaine(mois: number, jour: number): string {
  const a = aujourdhui();
  let d = new Date(Date.UTC(a.getUTCFullYear(), mois - 1, jour));
  if (d.getTime() < a.getTime()) d = new Date(Date.UTC(a.getUTCFullYear() + 1, mois - 1, jour));
  return d.toISOString().slice(0, 10);
}
const plusJours = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * JOUR).toISOString().slice(0, 10);

/* ---------------- Hasard à graine fixe ---------------- */

function generateur(graine: number) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/* ---------------- La marque et le compte ---------------- */

export const CLIENT_ID = '00000000-0000-4000-8000-00000000c11e';
export const USER_ID = '00000000-0000-4000-8000-0000000000a1';

const clients: Ligne[] = [
  {
    id: CLIENT_ID,
    nom: 'Atelier Sauge',
    contact: 'Camille Roux',
    email: 'camille@atelier-sauge.exemple',
    site: 'atelier-sauge.exemple',
    telephone: '06 00 00 00 00',
    secteur: 'Cosmétiques solides',
    depuis: j(-210),
    outils_demandes: ['shopify', 'meta', 'google', 'klaviyo'],
    raison_sociale: 'Atelier Sauge SAS',
    siret: null,
    tva_intracom: null,
    adresse_facturation: null,
    email_facturation: null,
    taux_marge_brute: 0.62,
    option_createurs: true,
  },
];

const profiles: Ligne[] = [
  { id: USER_ID, email: 'camille@atelier-sauge.exemple', nom: 'Camille Roux', role: 'client', client_id: CLIENT_ID },
];

/* ---------------- Les chiffres jour par jour ---------------- */

const HISTOIRE_J = 200;

function chiffres() {
  const hasard = generateur(20261207);
  const metriques: Ligne[] = [];
  const ca: Ligne[] = [];
  for (let n = HISTOIRE_J; n >= 1; n--) {
    const date = j(-n);
    const jourSemaine = new Date(`${date}T00:00:00Z`).getUTCDay();
    /* Une montée lente sur la période, un dimanche plus fort, un peu de bruit. */
    const tendance = 0.78 + 0.3 * ((HISTOIRE_J - n) / HISTOIRE_J);
    const semaine = jourSemaine === 0 ? 1.18 : jourSemaine === 6 ? 1.08 : jourSemaine === 2 ? 0.92 : 1;
    const bruit = () => 0.85 + hasard() * 0.3;

    const plateformes = [
      { plateforme: 'meta', base: 58, cpm: 7.5, ctr: 0.014, cr: 0.022, roas: 4.4 },
      { plateforme: 'google', base: 26, cpm: 11, ctr: 0.032, cr: 0.035, roas: 5.1 },
      { plateforme: 'tiktok', base: 13, cpm: 4.2, ctr: 0.009, cr: 0.012, roas: 1.9 },
    ];
    let depenseJour = 0;
    for (const p of plateformes) {
      const depense = Math.round(p.base * tendance * bruit() * 100) / 100;
      const impressions = Math.round((depense / p.cpm) * 1000 * bruit());
      const clics = Math.round(impressions * p.ctr * bruit());
      const conversions = Math.max(0, Math.round(clics * p.cr * bruit()));
      metriques.push({
        plateforme: p.plateforme,
        date,
        depense,
        impressions,
        clics,
        conversions,
        revenu_attribue: Math.round(depense * p.roas * bruit() * 100) / 100,
      });
      depenseJour += depense;
    }
    const commandes = Math.max(3, Math.round((depenseJour * 4.3 * semaine * bruit()) / 33));
    ca.push({
      date,
      ca: Math.round(commandes * (30 + hasard() * 7) * 100) / 100,
      commandes,
      nouveaux_clients: Math.round(commandes * (0.58 + hasard() * 0.12)),
    });
  }
  return { metriques, ca };
}

/* ---------------- Campagnes créateurs ---------------- */

const CAMP_COFFRET = '00000000-0000-4000-8000-0000000ca001';
const CAMP_SHAMPOING = '00000000-0000-4000-8000-0000000ca002';
const CAMP_BAUME = '00000000-0000-4000-8000-0000000ca003';

const campagnes: Ligne[] = [
  { id: CAMP_COFFRET, produit: 'Coffret Rituel du soir', prix_ttc: 39, debut: j(-25), fin: j(20), statut: 'active', videos_attendues: 8, videos_livrees: 7, createurs_engages: 6 },
  { id: CAMP_SHAMPOING, produit: 'Shampoing solide Romarin', prix_ttc: 14.9, debut: j(-110), fin: j(-50), statut: 'terminee', videos_attendues: 3, videos_livrees: 3, createurs_engages: 3 },
  { id: CAMP_BAUME, produit: 'Baume nuit Calendula', prix_ttc: 24, debut: j(12), fin: j(55), statut: 'a_venir', videos_attendues: 6, videos_livrees: 0, createurs_engages: 0 },
];

/* Les créateurs engagés : les mêmes personnes d'une liste à l'autre. */
const ENGAGES = [
  { id: 'cr-lea', prenom: 'Léa', handle: '@lea.routines', reseau: 'tiktok', abonnes: '10 k – 50 k', univers: 'Soin, routines' },
  { id: 'cr-ines', prenom: 'Inès', handle: '@ines.au.naturel', reseau: 'instagram', abonnes: '5 k – 10 k', univers: 'Zéro déchet' },
  { id: 'cr-margaux', prenom: 'Margaux', handle: '@margaux.slow', reseau: 'tiktok', abonnes: '50 k – 100 k', univers: 'Lifestyle' },
  { id: 'cr-sofia', prenom: 'Sofia', handle: '@sofia.peau', reseau: 'instagram', abonnes: '10 k – 50 k', univers: 'Peau sensible' },
  { id: 'cr-chloe', prenom: 'Chloé', handle: '@chloe.boucles', reseau: 'tiktok', abonnes: '10 k – 50 k', univers: 'Cheveux bouclés' },
  { id: 'cr-anais', prenom: 'Anaïs', handle: '@anais.sensible', reseau: 'tiktok', abonnes: '10 k – 50 k', univers: 'Peau sensible' },
  { id: 'cr-jade', prenom: 'Jade', handle: '@jade.minimaliste', reseau: 'instagram', abonnes: '1 k – 5 k', univers: 'Minimalisme' },
];
const qui = (id: string) => ENGAGES.find((c) => c.id === id)!;

/** Les vidéos des créateurs (fonction creations_marque). */
function videos(): Ligne[] {
  const v = (
    id: string,
    campagne: string,
    createur: string,
    titre: string,
    angle: string,
    depose: number,
    etat: { statut?: string; motif?: string; publie?: number; vues?: number; ventes?: number; lien?: string },
  ): Ligne => {
    const c = qui(createur);
    return {
      id,
      campaign_id: campagne,
      titre,
      angle,
      cree_le: t(depose, 9),
      statut_marque: etat.statut ?? 'a_valider',
      motif_marque: etat.motif ?? null,
      date_publication: etat.publie === undefined ? null : t(etat.publie, 18),
      vues: etat.vues ?? 0,
      ventes: etat.ventes ?? 0,
      /* Une livraison arrive par fichier privé ou par lien ; publiée, le lien est celui du post. */
      fichier: etat.lien ? null : `videos/${id}.webm`,
      url_publication: etat.publie === undefined ? etat.lien ?? null : `https://www.${c.reseau}.com/${c.handle}`,
      plateforme: c.reseau,
      createur_prenom: c.prenom,
      createur_handle: c.handle,
      createur_reseau: c.reseau,
    };
  };
  return [
    v('vd-01', CAMP_COFFRET, 'cr-lea', 'Ma routine du soir en 60 secondes', 'Routine filmée, du lavabo au lit', -1, {}),
    v('vd-02', CAMP_COFFRET, 'cr-ines', 'Le coffret que j’offre à ma sœur', 'Idée cadeau de Noël', -2, { lien: 'https://videos.atelier-sauge.exemple/livraison/coffret-ines' }),
    v('vd-03', CAMP_COFFRET, 'cr-jade', 'Pourquoi j’ai arrêté les crèmes en pot', 'Moins d’emballages', -4, {
      statut: 'a_revoir',
      motif: 'Le prix dit à l’oral n’est plus le bon : 39 € et non 35 €.',
    }),
    v('vd-04', CAMP_COFFRET, 'cr-margaux', 'Le rituel en trois gestes', 'Démonstration produit', -3, { statut: 'validee' }),
    v('vd-05', CAMP_COFFRET, 'cr-margaux', 'Déballage du coffret', 'Découverte, premier avis', -14, { statut: 'validee', publie: -12, vues: 48_200, ventes: 37 }),
    v('vd-06', CAMP_COFFRET, 'cr-sofia', 'Ma peau après deux semaines', 'Avant / après', -8, { statut: 'validee', publie: -6, vues: 21_900, ventes: 14 }),
    v('vd-10', CAMP_COFFRET, 'cr-anais', 'J’ai testé le coffret sur peau réactive', 'Test honnête, peau sensible', -24, { statut: 'validee', publie: -21, vues: 31_400, ventes: 19 }),
    v('vd-07', CAMP_SHAMPOING, 'cr-lea', 'Le shampoing qui dure trois mois', 'Économie à l’usage', -84, { statut: 'validee', publie: -80, vues: 63_500, ventes: 52 }),
    v('vd-08', CAMP_SHAMPOING, 'cr-chloe', 'Test sur cheveux bouclés', 'Preuve sur un cas difficile', -74, { statut: 'validee', publie: -70, vues: 18_400, ventes: 11 }),
    v('vd-09', CAMP_SHAMPOING, 'cr-ines', 'Un flacon de moins dans la salle de bain', 'Moins d’emballages', -64, { statut: 'validee', publie: -60, vues: 9_800, ventes: 6 }),
  ];
}

/** Les créas de l'agence envoyées à la marque (fonction creas_marque). */
function creasStudio(): Ligne[] {
  return [
    {
      id: 'st-01', code: 'SAU-024', concept: 'Le soir, trois gestes', angle: 'Simplicité du rituel', format: 'statique', ratio: '4:5',
      fichiers: ['studio/st-01-1.svg'], apercu: 'studio/st-01-1.svg', envoyee_client_le: t(-1, 11), statut_client: 'a_valider', motif_client: null, en_ligne: false,
    },
    {
      id: 'st-02', code: 'SAU-025', concept: 'Ce qu’il y a dans le coffret', angle: 'Idée cadeau, contenu détaillé', format: 'carrousel', ratio: '1:1',
      fichiers: ['studio/st-02-1.svg', 'studio/st-02-2.svg', 'studio/st-02-3.svg', 'studio/st-02-4.svg'], apercu: 'studio/st-02-1.svg',
      envoyee_client_le: t(-2, 15), statut_client: 'a_valider', motif_client: null, en_ligne: false,
    },
    {
      id: 'st-03', code: 'SAU-019', concept: 'Ce que disent nos clientes', angle: 'Avis clients', format: 'statique', ratio: '4:5',
      fichiers: ['studio/st-03-1.svg'], apercu: 'studio/st-03-1.svg', envoyee_client_le: t(-20, 10), statut_client: 'validee', motif_client: null, en_ligne: true,
    },
    {
      id: 'st-04', code: 'SAU-021', concept: 'Le coffret, ouvert', angle: 'Plans filmés du produit', format: 'video', ratio: '9:16',
      fichiers: ['studio/st-04.webm'], apercu: 'studio/st-04-apercu.svg', envoyee_client_le: t(-15, 10), statut_client: 'validee', motif_client: null, en_ligne: true,
    },
    {
      id: 'st-05', code: 'SAU-022', concept: 'Une peau plus jeune en 7 nuits', angle: 'Résultat rapide', format: 'statique', ratio: '4:5',
      fichiers: ['studio/st-05-1.svg'], apercu: 'studio/st-05-1.svg', envoyee_client_le: t(-9, 10), statut_client: 'refusee',
      motif_client: 'On ne promet pas de rajeunir : trop médical pour nous.', en_ligne: false,
    },
  ];
}

/** Les fichiers du bucket `studio`, dessinés. */
export function fichiersStudio(video: string): Record<string, string> {
  return {
    'studio/st-01-1.svg': affiche('Le soir, trois gestes.', 'Coffret Rituel du soir · 39 €', 0, '4:5'),
    'studio/st-02-1.svg': affiche('Ce qu’il y a dans le coffret', '1 / 4', 2, '1:1'),
    'studio/st-02-2.svg': affiche('Le nettoyant solide', '2 / 4 · 3 mois d’usage', 2, '1:1'),
    'studio/st-02-3.svg': affiche('Le baume nuit', '3 / 4 · Calendula', 2, '1:1'),
    'studio/st-02-4.svg': affiche('La pochette en coton', '4 / 4 · Prête à offrir', 2, '1:1'),
    'studio/st-03-1.svg': affiche('« Ma peau ne tiraille plus le matin. »', 'Avis vérifié · Coffret Rituel du soir', 3, '4:5'),
    'studio/st-04-apercu.svg': affiche('Le coffret, ouvert', 'Vidéo · 15 s', 4, '9:16'),
    'studio/st-04.webm': video,
    'studio/st-05-1.svg': affiche('Une peau plus jeune en 7 nuits', 'Baume nuit Calendula', 1, '4:5'),
  };
}

/** Les chiffres de diffusion des créas de l'agence, pour une période (performance_creas_marque). */
export function performanceCreas(debut: string, fin: string): Ligne[] {
  const jours = Math.max(1, Math.round((Date.parse(fin) - Date.parse(debut)) / JOUR) + 1);
  const ligne = (id: string, code: string, titre: string, format: string, apercu: string, parJour: number, cpa: number, roas: number, enLigne: boolean, debutDiff: number) => {
    /* Une créa ne dépense qu'à partir de sa mise en ligne. */
    const actifs = Math.max(0, Math.min(jours, Math.round((Date.parse(fin) - Date.parse(j(debutDiff))) / JOUR) + 1));
    if (actifs <= 0) return null;
    const depense = Math.round(parJour * actifs * 100) / 100;
    const achats = Math.round(depense / cpa);
    return {
      id, code, titre, format, apercu, depense, impressions: Math.round(depense * 135), achats,
      cout_achat: achats ? Math.round((depense / achats) * 100) / 100 : null, roas,
      commandes: Math.round(achats * 0.8), ca_relie: Math.round(depense * roas * 0.85), en_ligne: enLigne,
    };
  };
  return [
    ligne('st-03', 'SAU-019', 'Ce que disent nos clientes', 'statique', 'studio/st-03-1.svg', 14.5, 11.8, 3.6, true, -18),
    ligne('st-04', 'SAU-021', 'Le coffret, ouvert', 'video', 'studio/st-04-apercu.svg', 19.2, 9.4, 4.3, true, -13),
    ligne('st-00', 'SAU-012', 'Livraison offerte dès 35 €', 'statique', 'studio/st-03-1.svg', 6.1, 18.2, 1.7, false, -60),
  ].filter((x): x is NonNullable<typeof x> => x !== null);
}

/* ---------------- Les briefs ---------------- */

const briefs: Ligne[] = [
  {
    campaign_id: CAMP_BAUME,
    produit: 'Baume nuit Calendula',
    angles: [
      { titre: 'La peau qui tiraille au réveil', pourquoi: 'C’est le premier motif d’achat cité dans les avis.' },
      { titre: 'Un seul geste le soir', pourquoi: 'Les clientes disent manquer de temps, pas d’envie.' },
    ],
    hooks: [
      { texte: 'Ma peau tiraillait tous les matins. Voilà ce que j’ai changé.' },
      { texte: 'Le seul produit que je mets avant de dormir.' },
      { texte: 'J’ai testé un baume solide pendant 14 nuits.' },
    ],
    structure: [
      { etape: 'Accroche face caméra', duree: '0–3 s' },
      { etape: 'Le problème, en une phrase', duree: '3–8 s' },
      { etape: 'Le geste, filmé de près', duree: '8–20 s' },
      { etape: 'Le résultat au réveil et le prix', duree: '20–30 s' },
    ],
    interdits: [
      { quoi: 'Promettre un effet « anti-âge »', pourquoi: 'Allégation santé non autorisée.' },
      { quoi: 'Montrer un autre produit de soin', pourquoi: 'On ne mélange pas les marques.' },
    ],
    statut_client: 'a_valider',
    motif_client: null,
    envoye_client_le: t(-1, 16),
  },
  {
    campaign_id: CAMP_COFFRET,
    produit: 'Coffret Rituel du soir',
    angles: [{ titre: 'Idée cadeau' }],
    hooks: [{ texte: 'Le cadeau que je me suis offert en premier.' }],
    structure: [{ etape: 'Déballage', duree: '0–10 s' }],
    interdits: [],
    statut_client: 'validee',
    motif_client: null,
    envoye_client_le: t(-32, 10),
  },
];

/* ---------------- La sélection de créateurs (selection_marque) ---------------- */

function selection(): Ligne[] {
  const p = (n: number, prenom: string, ville: string, bio: string, univers: string[], abonnes: string, reseaux: Ligne[], argument: string): Ligne => ({
    participation_id: `pa-0${n}`,
    campaign_id: CAMP_BAUME,
    campagne: 'Baume nuit Calendula',
    etape_selection: 'chez_client',
    prenom,
    ville,
    bio,
    photo: portrait(prenom, n + 1),
    univers,
    abonnes_tranche: abonnes,
    reseaux,
    exemples: [
      { url: `https://www.tiktok.com/@exemple-${n}/video/1`, reseau: 'tiktok' },
      { url: `https://www.instagram.com/reel/exemple-${n}/`, reseau: 'instagram' },
    ],
    argument,
    selection: null,
    avis_client: null,
  });
  return [
    p(1, 'Nora', 'Lyon', 'Peau sèche, routines du soir, tests honnêtes sur deux semaines.', ['Soin', 'Routines'], '10 k – 50 k',
      [{ reseau: 'tiktok', handle: '@nora.soir', url: null, abonnes: 24_300, verifie: false }, { reseau: 'instagram', handle: '@nora.soir', url: null, abonnes: 8_100, verifie: false }],
      'Ses vidéos de routine du soir gardent l’attention jusqu’au bout (62 % de vues complètes).'),
    p(2, 'Élise', 'Nantes', 'Maman de deux enfants, zéro déchet sans prise de tête.', ['Zéro déchet', 'Famille'], '5 k – 10 k',
      [{ reseau: 'instagram', handle: '@elise.simple', url: null, abonnes: 7_400, verifie: false }],
      'Une audience qui achète : ses codes promo convertissent deux fois mieux que la moyenne.'),
    p(3, 'Yasmine', 'Lille', 'Esthéticienne, conseils de peau en 30 secondes.', ['Soin', 'Expertise'], '50 k – 100 k',
      [{ reseau: 'tiktok', handle: '@yasmine.peau', url: null, abonnes: 71_000, verifie: true }],
      'Le bon profil pour expliquer le geste, avec la légitimité du métier.'),
    p(4, 'Manon', 'Bordeaux', 'Slow life, salle de bain minimaliste, avant / après.', ['Lifestyle', 'Minimalisme'], '10 k – 50 k',
      [{ reseau: 'instagram', handle: '@manon.lente', url: null, abonnes: 15_800, verifie: false }, { reseau: 'tiktok', handle: '@manon.lente', url: null, abonnes: 4_200, verifie: false }],
      'Ses formats avant / après tiennent bien en publicité.'),
  ];
}

/* ---------------- Le catalogue (catalogue_marque, mes_createurs_marque) ---------------- */

interface FicheCatalogue {
  id: string;
  prenom: string;
  ville: string;
  bio: string;
  univers: string[];
  formats: string[];
  themes: string[];
  reseaux: { reseau: string; abonnes: number; verifie: boolean; engagement: number }[];
  vuesMoyennes: number;
  rythme: number;
  score: number;
  raisons: { texte: string; points: number }[];
  handle: string;
}

const CATALOGUE: FicheCatalogue[] = [
  { id: 'ca-01', prenom: 'Lou', ville: 'Montpellier', bio: 'Routines de peau simples, produits solides, tests sur la durée.', univers: ['Soin', 'Zéro déchet'], formats: ['Routine', 'Avant / après'], themes: ['soin', 'routine du soir', 'zéro déchet'],
    reseaux: [{ reseau: 'instagram', abonnes: 18_400, verifie: false, engagement: 6.2 }, { reseau: 'tiktok', abonnes: 9_100, verifie: false, engagement: 8.4 }], vuesMoyennes: 12_600, rythme: 3.5, score: 92,
    raisons: [{ texte: 'Ses posts parlent de soin et de produits solides', points: 30 }, { texte: 'Taille dans la cible', points: 18 }, { texte: 'Engagement au-dessus de la moyenne', points: 14 }], handle: 'lou.routines' },
  { id: 'ca-02', prenom: 'Anaïs', ville: 'Paris', bio: 'Peau sensible et réactive. Je teste, je dis ce que j’en pense.', univers: ['Soin', 'Peau sensible'], formats: ['Face caméra', 'Test'], themes: ['peau sensible', 'avis produit'],
    reseaux: [{ reseau: 'tiktok', abonnes: 42_000, verifie: true, engagement: 7.1 }], vuesMoyennes: 31_000, rythme: 4.2, score: 88,
    raisons: [{ texte: 'Ses tests produits sont très regardés', points: 26 }, { texte: 'Audience féminine 25-40 ans', points: 16 }], handle: 'anais.sensible' },
  { id: 'ca-03', prenom: 'Camélia', ville: 'Toulouse', bio: 'Cosmétique maison, ingrédients et étiquettes décortiqués.', univers: ['Soin', 'Ingrédients'], formats: ['Tutoriel', 'Face caméra'], themes: ['ingrédients', 'cosmétique naturelle'],
    reseaux: [{ reseau: 'instagram', abonnes: 6_900, verifie: false, engagement: 9.3 }], vuesMoyennes: 5_400, rythme: 2.1, score: 81,
    raisons: [{ texte: 'Ses posts parlent d’ingrédients naturels', points: 24 }, { texte: 'Très fort engagement', points: 18 }, { texte: 'Publie peu souvent', points: -6 }], handle: 'camelia.formule' },
  { id: 'ca-04', prenom: 'Hugo', ville: 'Rennes', bio: 'Barbe, cheveux, salle de bain sans plastique.', univers: ['Soin homme', 'Zéro déchet'], formats: ['Routine', 'Humour'], themes: ['soin homme', 'barbe'],
    reseaux: [{ reseau: 'tiktok', abonnes: 27_500, verifie: false, engagement: 5.4 }, { reseau: 'youtube', abonnes: 3_200, verifie: false, engagement: 3.1 }], vuesMoyennes: 19_800, rythme: 3.0, score: 74,
    raisons: [{ texte: 'Ouvre la marque à une audience masculine', points: 16 }, { texte: 'Formats humour qui tiennent en pub', points: 12 }, { texte: 'Audience surtout masculine', points: -8 }], handle: 'hugo.barbe' },
  { id: 'ca-05', prenom: 'Salomé', ville: 'Marseille', bio: 'Slow beauty, lumière naturelle, gestes lents.', univers: ['Lifestyle', 'Soin'], formats: ['Ambiance', 'Routine'], themes: ['slow beauty', 'routine'],
    reseaux: [{ reseau: 'instagram', abonnes: 112_000, verifie: true, engagement: 2.4 }], vuesMoyennes: 54_000, rythme: 5.0, score: 69,
    raisons: [{ texte: 'Très belle image', points: 14 }, { texte: 'Grande portée', points: 12 }, { texte: 'Engagement faible pour sa taille', points: -10 }], handle: 'salome.lente' },
  { id: 'ca-06', prenom: 'Maëlys', ville: 'Strasbourg', bio: 'Étudiante, petits budgets, astuces qui marchent.', univers: ['Petits budgets', 'Soin'], formats: ['Liste', 'Face caméra'], themes: ['bons plans', 'routine'],
    reseaux: [{ reseau: 'tiktok', abonnes: 3_800, verifie: false, engagement: 11.2 }], vuesMoyennes: 4_100, rythme: 6.0, score: 66,
    raisons: [{ texte: 'Publie très souvent', points: 12 }, { texte: 'Très fort engagement', points: 16 }, { texte: 'Petite audience', points: -6 }], handle: 'maelys.astuces' },
  { id: 'ca-07', prenom: 'Clara', ville: 'Lille', bio: 'Maman, routines express, produits pour toute la famille.', univers: ['Famille', 'Soin'], formats: ['Routine', 'Avant / après'], themes: ['famille', 'routine express'],
    reseaux: [{ reseau: 'instagram', abonnes: 22_600, verifie: false, engagement: 4.8 }], vuesMoyennes: 9_900, rythme: 2.8, score: 78,
    raisons: [{ texte: 'Ses routines express collent au coffret', points: 20 }, { texte: 'Taille dans la cible', points: 18 }], handle: 'clara.express' },
  { id: 'ca-08', prenom: 'Romane', ville: 'Annecy', bio: 'Montagne, peau qui tiraille, soins qui tiennent au froid.', univers: ['Outdoor', 'Soin'], formats: ['Test', 'Ambiance'], themes: ['froid', 'peau sèche'],
    reseaux: [{ reseau: 'instagram', abonnes: 14_100, verifie: false, engagement: 5.9 }, { reseau: 'tiktok', abonnes: 6_300, verifie: false, engagement: 7.0 }], vuesMoyennes: 8_700, rythme: 2.4, score: 84,
    raisons: [{ texte: 'Ses posts parlent de peau sèche en hiver', points: 28 }, { texte: 'Bon moment pour le baume nuit', points: 12 }], handle: 'romane.altitude' },
];

const LEGENDES = ['Routine', 'Test 14 j', 'Avant / après', 'Déballage', 'Avis', 'Geste'];

function ligneCatalogue(c: FicheCatalogue, i: number, monChoix: string | null): Ligne {
  const ig = c.reseaux.find((r) => r.reseau === 'instagram');
  const valide = monChoix === 'validee';
  return {
    creator_id: c.id,
    prenom: c.prenom,
    ville: c.ville,
    bio: c.bio,
    photo: portrait(c.prenom, i),
    univers: c.univers,
    langues: ['Français'],
    formats: c.formats,
    reseaux: c.reseaux,
    exemples: [],
    instagram: {
      meilleurs: [0, 1, 2].map((k) => ({
        image: post(LEGENDES[(i + k) % LEGENDES.length], i + k),
        vues: Math.round(c.vuesMoyennes * (1.6 - k * 0.35)),
        likes: Math.round(c.vuesMoyennes * 0.08),
        reel: k !== 1,
        lien: valide ? `https://www.instagram.com/${c.handle}/` : null,
      })),
      themes: c.themes,
      /* Le compte n'arrive qu'une fois le choix validé par l'agence. */
      handle: valide ? c.handle : null,
      abonnes: ig?.abonnes ?? null,
      taux_engagement: ig ? ig.engagement / 100 : null,
      vues_moyennes: c.vuesMoyennes,
      posts_par_semaine: c.rythme,
    },
    score: c.score,
    raisons: c.raisons,
    mon_choix: monChoix,
  };
}

/** Les choix de la marque, en mémoire : la source des deux listes. */
export interface Choix {
  choix_id: string;
  creator_id: string;
  produit: string | null;
  note: string | null;
  statut: 'demande' | 'validee' | 'refusee';
  etape: string;
  motif: string | null;
  cree_le: string;
  decide_le: string | null;
  envoye_le: string | null;
  recu_le: string | null;
  vues: number;
  ventes: number;
}

const choix: Choix[] = [
  { choix_id: 'ch-01', creator_id: 'ca-07', produit: 'Coffret Rituel du soir', note: null, statut: 'demande', etape: 'choisi', motif: null, cree_le: t(-1, 14), decide_le: null, envoye_le: null, recu_le: null, vues: 0, ventes: 0 },
  { choix_id: 'ch-02', creator_id: 'ca-01', produit: 'Coffret Rituel du soir', note: null, statut: 'validee', etape: 'recu', motif: null, cree_le: t(-26, 10), decide_le: t(-25, 10), envoye_le: t(-23, 10), recu_le: t(-19, 10), vues: 0, ventes: 0 },
  { choix_id: 'ch-03', creator_id: 'ca-02', produit: 'Coffret Rituel du soir', note: null, statut: 'validee', etape: 'publiee', motif: null, cree_le: t(-40, 10), decide_le: t(-39, 10), envoye_le: t(-37, 10), recu_le: t(-34, 10), vues: 31_400, ventes: 19 },
  { choix_id: 'ch-04', creator_id: 'ca-08', produit: 'Baume nuit Calendula', note: null, statut: 'validee', etape: 'envoye', motif: null, cree_le: t(-6, 10), decide_le: t(-5, 10), envoye_le: t(-2, 10), recu_le: null, vues: 0, ventes: 0 },
  { choix_id: 'ch-05', creator_id: 'ca-05', produit: 'Coffret Rituel du soir', note: null, statut: 'refusee', etape: 'refuse', motif: 'Son audience est trop large pour ce produit : on garde le budget pour deux profils plus engagés.', cree_le: t(-12, 10), decide_le: t(-11, 10), envoye_le: null, recu_le: null, vues: 0, ventes: 0 },
];

/** portfolio_videos(p_creator) : rien avant validation du choix par l'agence. */
export function portfolio(etat: { choix: Choix[] }, createur: string): Ligne[] {
  const valide = etat.choix.some((x) => x.creator_id === createur && x.statut === 'validee');
  const c = CATALOGUE.find((x) => x.id === createur);
  if (!valide || !c) return [];
  return [
    { id: `${c.id}-pf-1`, titre: `${c.formats[0] ?? 'Routine'} filmée pour une marque de soin`, url: null, chemin: `${c.id}/pf-1.webm`, cree_le: t(-40) },
    { id: `${c.id}-pf-2`, titre: 'Test produit sur deux semaines', url: null, chemin: `${c.id}/pf-2.webm`, cree_le: t(-75) },
    { id: `${c.id}-pf-3`, titre: 'Sa vidéo la plus vue', url: `https://www.instagram.com/${c.handle}/`, chemin: null, cree_le: t(-120) },
  ];
}

/** catalogue_marque() : le choix en cours de chaque créateur se lit dans `choix`. */
export function catalogue(etat: { choix: Choix[] }): Ligne[] {
  return CATALOGUE.map((c, i) => {
    const en = etat.choix.find((x) => x.creator_id === c.id && (x.statut === 'demande' || x.statut === 'validee'));
    return ligneCatalogue(c, i, en ? en.statut : null);
  });
}

/** mes_createurs_marque(). */
export function mesCreateurs(etat: { choix: Choix[] }): Ligne[] {
  return etat.choix.map((x) => {
    const i = CATALOGUE.findIndex((c) => c.id === x.creator_id);
    const c = CATALOGUE[i];
    return {
      choix_id: x.choix_id,
      creator_id: x.creator_id,
      prenom: c?.prenom ?? '',
      photo: c ? portrait(c.prenom, i) : null,
      produit: x.produit,
      statut: x.statut,
      etape: x.etape,
      motif: x.motif,
      cree_le: x.cree_le,
      decide_le: x.decide_le,
      instagram: { handle: x.statut === 'validee' ? c?.handle ?? null : null },
      envoye_le: x.envoye_le,
      recu_le: x.recu_le,
      vues: x.vues,
      ventes: x.ventes,
    };
  });
}

/* ---------------- Suivi, rapports, journal ---------------- */

const suivi: Ligne[] = [
  { id: 'su-01', type: 'action', titre: 'Valider le calendrier des promotions de Noël', detail: '−15 % sur le coffret du 12 au 24 décembre.\nUn e-mail le 12, une relance le 19.', echeance: j(3), statut: 'ouverte', genre: 'a_valider', reponse: null },
  { id: 'su-02', type: 'action', titre: 'Nous envoyer 6 baumes pour les créateurs', detail: 'À l’adresse de l’agence, avant le départ de la campagne.', echeance: j(6), statut: 'ouverte', genre: 'attente_marque', reponse: null },
  { id: 'su-03', type: 'relance', titre: 'Partager l’accès au Merchant Center', detail: null, echeance: j(2), statut: 'ouverte', genre: 'attente_marque', reponse: null },
  { id: 'su-04', type: 'action', titre: 'Nouvelle fiche du coffret', detail: 'Photos du contenu, avis en haut de page.', echeance: j(-9), statut: 'validee', genre: 'a_valider', reponse: 'Parfait pour nous.' },
  { id: 'su-05', type: 'action', titre: 'Envoyer les photos produit en haute définition', detail: null, echeance: j(-21), statut: 'terminee', genre: 'attente_marque', reponse: null },
];

function rapportsPublies(): Ligne[] {
  const a = aujourdhui();
  const debutMoisPrec = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
  const finMoisPrec = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 0)).toISOString().slice(0, 10);
  return [
    {
      id: 'ra-01', periode: 'hebdo', debut: j(-7), fin: j(-1), drive_url: null, cree_le: t(0, 8),
      contenu: 'Semaine portée par le coffret : la vidéo de Margaux reste la meilleure créa du compte.\n\nOn a déplacé 20 % du budget TikTok vers Meta, où le coût par achat est deux fois plus bas.\n\nLa semaine prochaine : départ des promotions de Noël, si vous validez le calendrier.',
    },
    {
      id: 'ra-02', periode: 'mensuel', debut: debutMoisPrec, fin: finMoisPrec, drive_url: null, cree_le: t(-5, 9),
      contenu: 'Le mois a fini au-dessus de l’objectif de chiffre d’affaires.\n\nLes vidéos de créateurs font désormais la moitié des achats attribués sur Meta.\n\nÀ surveiller : le coût par clic sur Google remonte depuis deux semaines.',
    },
  ];
}

const actions: Ligne[] = [
  { id: 'ac-01', date: j(-1), canal: 'meta', action: 'Mise en pub de la vidéo « Ma peau après deux semaines »', raison: 'Son taux d’accroche organique est le meilleur du mois.', resultat: null },
  { id: 'ac-02', date: j(-3), canal: 'tiktok', action: 'Budget TikTok réduit de 20 %', raison: 'Coût par achat deux fois plus haut que sur Meta.', resultat: 'Même nombre d’achats pour 18 € de moins par jour.' },
  { id: 'ac-03', date: j(-6), canal: 'google', action: 'Ajout de mots-clés « coffret cadeau soin »', raison: 'Les recherches cadeau montent avant Noël.', resultat: null },
  { id: 'ac-04', date: j(-9), canal: 'boutique', action: 'Nouvelle fiche du coffret en ligne', raison: 'La fiche précédente ne montrait pas le contenu.', resultat: 'Ajouts au panier en hausse de 22 % sur la fiche.' },
  { id: 'ac-05', date: j(-13), canal: 'createurs', action: 'Six créateurs engagés sur le coffret', raison: 'Préparer les vidéos avant les fêtes.', resultat: null },
  { id: 'ac-06', date: j(-18), canal: 'meta', action: 'Nouvelle campagne d’acquisition « Coffret »', raison: 'Séparer le coffret des produits seuls pour lire son coût par achat.', resultat: 'Coût par achat de 11,40 € la première semaine.' },
  { id: 'ac-07', date: j(-27), canal: 'compte', action: 'Objectifs de décembre posés avec vous', raison: 'Point mensuel.', resultat: null },
  { id: 'ac-08', date: j(-44), canal: 'meta', action: 'Arrêt de la créa « Livraison offerte dès 35 € »', raison: 'Elle s’usait : coût par achat en hausse de 40 % en deux semaines.', resultat: null },
];

const etapes: Ligne[] = [
  { id: 'et-01', campaign_id: CAMP_SHAMPOING, date: j(-110), titre: 'Lancement de la campagne shampoing', detail: 'Trois créateurs, trois vidéos.', statut: 'fait' },
  { id: 'et-02', campaign_id: CAMP_COFFRET, date: j(-25), titre: 'Départ de la campagne coffret', detail: 'Produits envoyés aux créateurs.', statut: 'fait' },
  { id: 'et-03', campaign_id: CAMP_COFFRET, date: j(-2), titre: 'Réception des vidéos du coffret', detail: 'Sept vidéos sur huit reçues.', statut: 'en_cours' },
  { id: 'et-04', campaign_id: null, date: j(5), titre: 'Promotions de Noël', detail: 'Sous réserve de votre validation du calendrier.', statut: 'a_venir' },
  { id: 'et-05', campaign_id: CAMP_BAUME, date: j(12), titre: 'Départ de la campagne baume nuit', detail: 'Après votre sélection des créateurs.', statut: 'a_venir' },
  { id: 'et-06', campaign_id: null, date: j(30), titre: 'Bilan des fêtes', detail: 'Ce qui a marché, ce qu’on garde pour janvier.', statut: 'a_venir' },
];

function tempsForts(): Ligne[] {
  const noel = prochaine(12, 25);
  const soldes = prochaine(1, 7);
  const valentin = prochaine(2, 14);
  return [
    { id: 'tf-01', titre: 'Noël', date: noel, debut: plusJours(noel, -20), fin: noel, type: 'fete' },
    { id: 'tf-02', titre: 'Soldes d’hiver', date: soldes, debut: soldes, fin: plusJours(soldes, 27), type: 'soldes' },
    { id: 'tf-03', titre: 'Saint-Valentin', date: valentin, debut: valentin, fin: null, type: 'fete' },
  ];
}

function objectifs(): Ligne[] {
  const a = aujourdhui();
  const mois = (decalage: number) => new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + decalage, 1)).toISOString().slice(0, 10);
  return [
    { mois: mois(0), ca_objectif: 14_500, budget_pub: 3_300, ca_sur_pub_cible: 4.2, cout_achat_cible: 12 },
    { mois: mois(-1), ca_objectif: 12_000, budget_pub: 2_900, ca_sur_pub_cible: 4, cout_achat_cible: 13 },
  ];
}

const demandes: Ligne[] = [
  { id: 'de-01', client_id: CLIENT_ID, texte: 'Est-ce qu’on peut mettre le coffret en avant pour la fête des pères aussi ?', statut: 'prise_en_compte', reponse: null, cree_le: t(-2, 9) },
  { id: 'de-02', client_id: CLIENT_ID, texte: 'Pouvez-vous retirer la mention « livraison 48 h » des pubs ? Notre transporteur a du retard.', statut: 'traitee', reponse: 'C’est fait sur les trois annonces concernées, le jour même.', cree_le: t(-16, 11) },
];

const documents: Ligne[] = [
  { id: 'do-01', nom: 'Contrat d’accompagnement', type: 'contrat', date: j(-210), fichier: null },
  { id: 'do-02', nom: 'Brief de la campagne coffret', type: 'brief', date: j(-32), fichier: null },
];

/* ---------------- L'état complet ---------------- */

export function etatInitial() {
  const { metriques, ca } = chiffres();
  return {
    session: true,
    tables: {
      profiles,
      clients: clients.map((c) => ({ ...c })),
      demandes: demandes.map((d) => ({ ...d })),
      documents,
      temps_forts: tempsForts(),
      objectifs_mois: objectifs(),
      metriques_jour: metriques,
      ca_jour: ca,
      etapes_roadmap: etapes,
      actions_agence: actions,
    } as Record<string, Ligne[]>,
    campagnes,
    videos: videos(),
    creas: creasStudio(),
    briefs: briefs.map((b) => ({ ...b })),
    selection: selection(),
    choix: choix.map((c) => ({ ...c })),
    suivi: suivi.map((s) => ({ ...s })),
    rapports: rapportsPublies(),
    engages: ENGAGES,
  };
}

export type Etat = ReturnType<typeof etatInitial>;

/**
 * Une marque neuve, telle que le QG la crée depuis un lead gagné (« Passer
 * en client ») : la fiche, les outils demandés, la facturation saisie, et
 * aucune donnée encore (ni chiffres, ni créas, ni demandes). Sert à
 * vérifier que chaque écran garde ses blocs avec leur ligne « Vide ».
 * Maquette seulement : `?neuve` dans l'adresse.
 */
export function etatMarqueNeuve(): Etat {
  const e = etatInitial();
  const vider = <T,>(v: T): T => (Array.isArray(v) ? ([] as unknown as T) : v);
  const tables = Object.fromEntries(Object.entries(e.tables).map(([k, v]) => [k, ['profiles', 'temps_forts'].includes(k) ? v : []])) as Record<string, Ligne[]>;
  tables.clients = [{
    ...clients[0], nom: 'Maison Alba', contact: 'Camille Roux', email: 'camille@example.com', site: 'maison-alba.example',
    telephone: null, secteur: null, depuis: j(0), outils_demandes: ['shopify', 'meta'], raison_sociale: null, siret: null,
  }];
  return {
    ...e, tables,
    campagnes: vider(e.campagnes), videos: vider(e.videos), creas: vider(e.creas), briefs: vider(e.briefs),
    selection: vider(e.selection), choix: vider(e.choix), suivi: vider(e.suivi), rapports: vider(e.rapports), engages: vider(e.engages),
  };
}
