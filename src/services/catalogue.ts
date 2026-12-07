/**
 * Le catalogue des créateurs, côté marque : la lecture des lignes.
 *
 * Module pur (aucun appel réseau) : il traduit ce que renvoient
 * `catalogue_marque()` et `mes_createurs_marque()` (migration
 * 20261121170000_catalogue_marque.sql), et porte les filtres, le tri et
 * les phrases du suivi. Les appels vivent dans `catalogueBase.ts`.
 * Testé par scripts/test-catalogue.ts.
 *
 * Ce qui n'arrive pas ici ne peut pas s'afficher : on ne lit que les
 * clés connues. Le compte Instagram (`handle`) et les liens vers les
 * posts n'existent dans la réponse qu'une fois le choix validé par
 * l'agence ; l'e-mail, le téléphone, l'adresse et la date de naissance
 * n'y sont jamais.
 */

/* ---------------- Types ---------------- */

export type MonChoix = 'demande' | 'validee';

export interface Raison {
  texte: string;
  points: number;
}

/** Un de ses meilleurs posts (ou une vidéo d'exemple). */
export interface Contenu {
  /** Adresse, ou chemin dans le bucket privé `createurs` (à signer). */
  image: string | null;
  vues: number | null;
  likes: number | null;
  reel: boolean;
  /** Le lien du post : seulement après validation. */
  lien: string | null;
}

export interface ReseauCreateur {
  reseau: string;
  abonnes: number | null;
  verifie: boolean;
  /** Entre 0 et 1. */
  engagement: number | null;
}

export interface CreateurCatalogue {
  id: string;
  prenom: string;
  ville: string | null;
  bio: string | null;
  /** Adresse, ou chemin dans le bucket privé `createurs` (à signer). */
  photo: string | null;
  univers: string[];
  langues: string[];
  formats: string[];
  /** Ce dont parlent ses posts, lu sur son Instagram. */
  themes: string[];
  reseaux: ReseauCreateur[];
  contenus: Contenu[];
  /** Son compte Instagram, seulement après validation par l'agence. */
  compte: string | null;
  abonnes: number | null;
  /** Entre 0 et 1. */
  engagement: number | null;
  vuesMoyennes: number | null;
  /** Posts par semaine. */
  rythme: number | null;
  score: number | null;
  raisons: Raison[];
  monChoix: MonChoix | null;
}

export type Etape = 'choisi' | 'valide' | 'envoye' | 'recu' | 'video' | 'publiee' | 'refuse';

export interface ChoixSuivi {
  id: string;
  creatorId: string;
  prenom: string;
  photo: string | null;
  produit: string | null;
  /** demande, validee, refusee. */
  statut: string;
  etape: Etape;
  /** La raison du refus, écrite par l'agence. */
  motif: string | null;
  choisiLe: string;
  decideLe: string | null;
  compte: string | null;
  envoyeLe: string | null;
  recuLe: string | null;
  vues: number;
  ventes: number;
}

/* ---------------- Lecture prudente ---------------- */

type Brut = Record<string, unknown>;

const texte = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const nb = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
const textes = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.map(texte).filter((x): x is string => !!x))] : [];
const objets = (v: unknown): Brut[] =>
  Array.isArray(v) ? v.filter((x): x is Brut => !!x && typeof x === 'object' && !Array.isArray(x)) : [];
const objet = (v: unknown): Brut | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Brut) : null);

/** Une image montrable telle quelle : une adresse https ou une image en ligne. */
export const estAdresse = (s: string) => /^(https:\/\/|data:image\/)/.test(s);
/** Un chemin du bucket `createurs` : seuls les chemins `ig/…` se signent pour une marque. */
export const estChemin = (s: string) => s.startsWith('ig/');

/** Une image utilisable (adresse ou chemin signable), sinon null. */
const image = (v: unknown): string | null => {
  const s = texte(v);
  return s && (estAdresse(s) || estChemin(s)) ? s : null;
};

const ETAPES_CONNUES: Etape[] = ['choisi', 'valide', 'envoye', 'recu', 'video', 'publiee', 'refuse'];

/* ---------------- Les lignes ---------------- */

/** Une ligne de `catalogue_marque()`. */
export function lireCreateur(r: Brut): CreateurCatalogue {
  const ig = objet(r.instagram);
  const reseaux: ReseauCreateur[] = objets(r.reseaux)
    .map((x) => {
      const engagement = nb(x.engagement);
      return {
        reseau: (texte(x.reseau) ?? '').toLowerCase(),
        abonnes: nb(x.abonnes),
        verifie: x.verifie === true,
        /* En % dans creator_reseaux, entre 0 et 1 dans le relevé. */
        engagement: engagement === null ? null : engagement / 100,
      };
    })
    .filter((x) => x.reseau);

  const meilleurs: Contenu[] = objets(ig?.meilleurs).map((m) => ({
    image: image(m.image),
    vues: nb(m.vues),
    likes: nb(m.likes),
    reel: m.reel === true,
    lien: texte(m.lien)?.startsWith('https://') ? texte(m.lien) : null,
  }));
  /* Sans relevé Instagram, ses vidéos d'exemple, si elles ont une vignette. */
  const exemples: Contenu[] = objets(r.exemples)
    .map((e) => ({ image: image(e.vignette), vues: null, likes: null, reel: true, lien: texte(e.url)?.startsWith('https://') ? texte(e.url) : null }))
    .filter((e) => e.image);

  const plusGros = [...reseaux].sort((a, b) => (b.abonnes ?? -1) - (a.abonnes ?? -1))[0];
  const photo = image(r.photo);
  const choix = texte(r.mon_choix);

  return {
    id: String(r.creator_id ?? ''),
    prenom: texte(r.prenom) ?? '',
    ville: texte(r.ville),
    bio: texte(r.bio),
    /* Sa photo de profil d'abord (celle qu'il a choisie), sinon celle de son Instagram. */
    photo: photo && estAdresse(photo) ? photo : image(ig?.photo) ?? photo,
    univers: textes(r.univers),
    langues: textes(r.langues),
    formats: textes(r.formats),
    themes: textes(ig?.themes),
    reseaux,
    contenus: (meilleurs.length ? meilleurs : exemples).slice(0, 3),
    compte: texte(ig?.handle),
    abonnes: nb(ig?.abonnes) ?? plusGros?.abonnes ?? null,
    engagement: nb(ig?.taux_engagement) ?? plusGros?.engagement ?? null,
    vuesMoyennes: nb(ig?.vues_moyennes),
    rythme: nb(ig?.posts_par_semaine),
    score: nb(r.score),
    raisons: objets(r.raisons)
      .map((x) => ({ texte: texte(x.texte) ?? '', points: nb(x.points) ?? 0 }))
      .filter((x) => x.texte),
    monChoix: choix === 'demande' || choix === 'validee' ? choix : null,
  };
}

export const lireCatalogue = (lignes: unknown): CreateurCatalogue[] =>
  objets(lignes).map(lireCreateur).filter((c) => c.id && c.prenom);

/** Une ligne de `mes_createurs_marque()`. */
export function lireChoix(r: Brut): ChoixSuivi {
  const ig = objet(r.instagram);
  const etape = texte(r.etape) as Etape | null;
  const photo = image(r.photo);
  return {
    id: String(r.choix_id ?? ''),
    creatorId: String(r.creator_id ?? ''),
    prenom: texte(r.prenom) ?? '',
    photo: photo && estAdresse(photo) ? photo : image(ig?.photo) ?? photo,
    produit: texte(r.produit),
    statut: texte(r.statut) ?? 'demande',
    etape: etape && ETAPES_CONNUES.includes(etape) ? etape : 'choisi',
    motif: texte(r.motif),
    choisiLe: texte(r.cree_le) ?? '',
    decideLe: texte(r.decide_le),
    compte: texte(ig?.handle),
    envoyeLe: texte(r.envoye_le),
    recuLe: texte(r.recu_le),
    vues: nb(r.vues) ?? 0,
    ventes: nb(r.ventes) ?? 0,
  };
}

export const lireSuivi = (lignes: unknown): ChoixSuivi[] =>
  objets(lignes).map(lireChoix).filter((c) => c.id);

/* ---------------- Chiffres ---------------- */

const nombre = (n: number) => n.toLocaleString('fr-FR');

/** « 823 », « 1,6 k », « 20 k », « 1,3 M » : abrégé, avec sa décimale. */
export const abrege = (n: number | null) => {
  if (n === null) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M`;
  if (n >= 1_000) return `${(n / 1_000).toLocaleString('fr-FR', { maximumFractionDigits: n >= 100_000 ? 0 : 1 })} k`;
  return nombre(Math.round(n));
};

/** « 9,6 % », à partir d'un taux entre 0 et 1. */
export const taux = (x: number | null) =>
  x === null ? '—' : `${(x * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;

/** « 2,3/sem. » */
export const rythme = (x: number | null) =>
  x === null ? '—' : `${x.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}/sem.`;

/** Ce qu'on lit en bas d'une vignette : ses vues, sinon ses j'aime. */
export const libelleContenu = (c: Contenu) =>
  c.vues !== null ? `${abrege(c.vues)} vues` : c.likes !== null ? `${abrege(c.likes)} j’aime` : null;

/* ---------------- Le score et ses raisons ---------------- */

/** Ce qui fait monter le score, du plus fort au plus faible. */
export const raisonsPour = (raisons: Raison[]) =>
  raisons.filter((r) => r.points > 0).sort((a, b) => b.points - a.points).map((r) => r.texte);

/** Ce qui le fait baisser : à dire en orange. */
export const raisonsContre = (raisons: Raison[]) => raisons.filter((r) => r.points < 0).map((r) => r.texte);

export const raisonPrincipale = (raisons: Raison[]) => raisonsPour(raisons)[0] ?? null;

/** « Ses posts parlent d’art · taille dans la cible » : une phrase, pas une liste. */
export const phraseRaisons = (liste: string[]) =>
  liste.map((t, i) => (i === 0 ? t : t.charAt(0).toLowerCase() + t.slice(1))).join(' · ');

/* ---------------- Filtres et tri ---------------- */

export const TAILLES = [
  { cle: 'nano', min: 0, max: 1_000, nom: 'Moins de 1 k' },
  { cle: 'micro', min: 1_000, max: 5_000, nom: '1 k à 5 k' },
  { cle: 'petit', min: 5_000, max: 20_000, nom: '5 k à 20 k' },
  { cle: 'moyen', min: 20_000, max: 100_000, nom: '20 k à 100 k' },
  { cle: 'grand', min: 100_000, max: Infinity, nom: 'Plus de 100 k' },
] as const;
export type Taille = (typeof TAILLES)[number]['cle'];

export function tailleDe(abonnes: number | null): Taille | null {
  if (abonnes === null || !Number.isFinite(abonnes) || abonnes < 0) return null;
  return TAILLES.find((t) => abonnes >= t.min && abonnes < t.max)?.cle ?? null;
}

const NOMS_RESEAUX: Record<string, string> = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };
export const nomReseau = (r: string) => NOMS_RESEAUX[r] ?? r.charAt(0).toUpperCase() + r.slice(1);

export interface Filtres {
  univers: string[];
  tailles: Taille[];
  reseaux: string[];
  formats: string[];
}

export const FILTRES_VIDES: Filtres = { univers: [], tailles: [], reseaux: [], formats: [] };

export const filtresActifs = (f: Filtres) =>
  f.univers.length + f.tailles.length + f.reseaux.length + f.formats.length > 0;

/** Les valeurs présentes dans le catalogue, les plus fréquentes d'abord. */
export function optionsFiltres(liste: CreateurCatalogue[]) {
  const compter = (valeurs: string[][]) => {
    const n = new Map<string, number>();
    for (const v of valeurs) for (const x of new Set(v)) n.set(x, (n.get(x) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).map(([x]) => x);
  };
  const presentes = new Set(liste.map((c) => tailleDe(c.abonnes)).filter(Boolean));
  return {
    univers: compter(liste.map((c) => c.univers)),
    tailles: TAILLES.filter((t) => presentes.has(t.cle)).map((t) => t.cle) as Taille[],
    reseaux: compter(liste.map((c) => c.reseaux.map((r) => r.reseau))),
    formats: compter(liste.map((c) => c.formats)),
  };
}

/** Dans un même filtre, un créateur passe s'il a l'une des valeurs ; entre filtres, il doit tout passer. */
export function filtrer(liste: CreateurCatalogue[], f: Filtres): CreateurCatalogue[] {
  const un = (choisis: string[], siens: string[]) => !choisis.length || choisis.some((x) => siens.includes(x));
  return liste.filter((c) => {
    const t = tailleDe(c.abonnes);
    return (
      un(f.univers, c.univers) &&
      (!f.tailles.length || (t !== null && f.tailles.includes(t))) &&
      un(f.reseaux, c.reseaux.map((r) => r.reseau)) &&
      un(f.formats, c.formats)
    );
  });
}

export type Tri = 'pertinence' | 'abonnes' | 'engagement' | 'vues';

export const TRIS: { cle: Tri; nom: (marque: string) => string }[] = [
  { cle: 'pertinence', nom: (m) => (m ? `Les plus pertinents pour ${m}` : 'Les plus pertinents') },
  { cle: 'abonnes', nom: () => 'Les plus suivis' },
  { cle: 'engagement', nom: () => 'Les plus engagés' },
  { cle: 'vues', nom: () => 'Les plus vus' },
];

/** Du plus fort au plus faible, les inconnus en dernier ; à égalité, l'ordre du serveur. */
export function trier(liste: CreateurCatalogue[], tri: Tri): CreateurCatalogue[] {
  const valeur = (c: CreateurCatalogue) =>
    tri === 'pertinence' ? c.score : tri === 'abonnes' ? c.abonnes : tri === 'engagement' ? c.engagement : c.vuesMoyennes;
  return liste
    .map((c, i) => ({ c, i, v: valeur(c) }))
    .sort((a, b) => (a.v === null ? 1 : 0) - (b.v === null ? 1 : 0) || (b.v ?? 0) - (a.v ?? 0) || a.i - b.i)
    .map((x) => x.c);
}

/* ---------------- Le suivi ---------------- */

export const ETAPES: { cle: Exclude<Etape, 'refuse'>; nom: string }[] = [
  { cle: 'choisi', nom: 'Choisi' },
  { cle: 'valide', nom: 'Validé par Pulse' },
  { cle: 'envoye', nom: 'Produit envoyé' },
  { cle: 'recu', nom: 'Reçu' },
  { cle: 'video', nom: 'Vidéo' },
  { cle: 'publiee', nom: 'Publiée' },
];

/** 1 à 6 ; 0 pour un choix refusé. */
export const rangEtape = (e: Etape) => ETAPES.findIndex((x) => x.cle === e) + 1;

/** Au-delà, une vidéo qui n'arrive pas après réception du produit se signale. */
export const DELAI_VIDEO_J = 14;

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** Le jour, à Paris, d'un instant ou d'une date. */
export function jourParis(v: string | Date): string {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = typeof v === 'string' ? new Date(v) : v;
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

const ecartJours = (avant: string, apres: string) =>
  Math.round((Date.parse(`${apres}T00:00:00Z`) - Date.parse(`${avant}T00:00:00Z`)) / 86_400_000);

/** « aujourd’hui », « hier », « le 18 nov. » */
export function quand(v: string | null, maintenant: Date = new Date()): string {
  const j = v ? jourParis(v) : '';
  if (!j) return '';
  const n = ecartJours(j, jourParis(maintenant));
  if (n === 0) return 'aujourd’hui';
  if (n === 1) return 'hier';
  const [, m, d] = j.split('-').map(Number);
  return `le ${d === 1 ? '1er' : d} ${MOIS[m - 1]}`;
}

export type Alerte = 'orange' | 'rouge' | null;

/** La phrase à droite d'une ligne du suivi. Orange ou rouge seulement quand quelque chose cloche. */
export function noteSuivi(c: ChoixSuivi, maintenant: Date = new Date()): { texte: string; alerte: Alerte } {
  const neutre = (texte: string) => ({ texte, alerte: null as Alerte });
  switch (c.etape) {
    case 'refuse':
      return { texte: 'Refusé par Pulse', alerte: 'rouge' };
    case 'choisi':
      return neutre(`Choisi ${quand(c.choisiLe, maintenant)}`.trim());
    case 'valide':
      return neutre(c.decideLe ? `Validé ${quand(c.decideLe, maintenant)}` : 'Validé par Pulse');
    case 'envoye':
      return neutre(c.envoyeLe ? `Envoyé ${quand(c.envoyeLe, maintenant)}` : 'Produit envoyé');
    case 'recu': {
      if (!c.recuLe) return neutre('Produit reçu');
      const n = ecartJours(jourParis(c.recuLe), jourParis(maintenant));
      return n > DELAI_VIDEO_J
        ? { texte: `Vidéo attendue depuis ${n} j`, alerte: 'orange' }
        : neutre(`Reçu ${quand(c.recuLe, maintenant)}`);
    }
    case 'video':
      return neutre('Vidéo reçue');
    case 'publiee': {
      if (!c.vues && !c.ventes) return neutre('Publiée');
      return neutre(`${abrege(c.vues)} vues · ${nombre(c.ventes)} vente${c.ventes > 1 ? 's' : ''}`);
    }
  }
}
