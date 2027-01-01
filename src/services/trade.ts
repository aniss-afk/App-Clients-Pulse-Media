import { useCallback, useEffect, useRef, useState } from 'react';
import { useMoi } from '../auth/Porte';
import { supabase } from '../auth/supabase';
import { useModules } from '../Modules';
import { dossiersActifs, urlEquipe } from './rachats';
import { dossiersDuMode, nomVendeur, volumeValide } from './tradeMesures';
import { verifierOperation, peutExaminer, referenceValide } from './traitementTrade';
export { peutExaminer, piecesRequises, referenceValide } from './traitementTrade';

// Projections publiques de l’API dédiée Trade or Cash (src/commun/metier.ts).
// Les valeurs monétaires de ce contrat sont en centimes. Le serveur
// recalcule et valide systématiquement chaque proposition à sa réception.
export type Etape =
  | 'etiquette'
  | 'attente'
  | 'transit'
  | 'fiche'
  | 'compter'
  | 'publier'
  | 'offre'
  | 'controle'
  | 'regler'
  | 'regle'
  | 'retour'
  | 'renvoye';
export type Choix = 'trade' | 'cash' | 'refus';
export type Ligne = {
  libelle: string;
  nombre: number;
  cote: number | null;
  etat: 'NM' | 'EX' | 'GD';
  type: 'cote' | 'fixe' | 'exclu';
};
export type Offre = {
  version: number;
  date?: number;
  fin?: number;
  trade?: number;
  cash?: number;
  lignes: Ligne[];
};
export type Dossier = {
  id: string;
  nom: string;
  etape: Etape;
  lot: string;
  offre?: Offre;
  choix?: Choix;
  retour?: string;
};
export const euros = (n: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n / 100);
export function calcul(lignes: Ligne[]) {
  let trade = 0,
    cash = 0,
    devis = false,
    reprises = 0;
  const detail = lignes.map((l) => {
    if (!Number.isSafeInteger(l.nombre) || l.nombre <= 0 || l.nombre > 100000)
      throw Error('Quantité invalide');
    if (l.type === 'cote' && l.cote === null) devis = true;
    const base = l.cote ?? 0;
    if (!Number.isSafeInteger(base) || base < 0 || base > 10000000) throw Error('Cote invalide');
    const prix =
      l.type === 'fixe'
        ? l.etat === 'GD'
          ? 0
          : 100
        : l.type === 'exclu'
          ? 0
          : Math.round((base * { NM: 100, EX: 70, GD: 40 }[l.etat]) / 100);
    const virement = Math.round((prix * 80) / 100);
    if (virement > 25000) devis = true;
    trade += prix * l.nombre;
    cash += virement * l.nombre;
    if (prix > 0) reprises += l.nombre;
    return { ...l, trade: prix * l.nombre, cash: virement * l.nombre };
  });
  if (!Number.isSafeInteger(trade) || !Number.isSafeInteger(cash)) throw Error('Montant invalide');
  return {
    trade,
    cash,
    reprises,
    detail,
    devis: devis || cash > 100000 || trade === 0,
  };
}

export type Colis = {
  plafond?: boolean;
  rang: number;
  nombre: number;
  poids_g: number;
  suivi: string;
  etat?: 'attente' | 'depose' | 'livre' | 'annule' | 'inconnu';
  scanLe?: string;
  controleLe?: string;
  dernierScanLe?: string;
};

export type Fiche = Dossier & {
  uid: string;
  externe?: boolean;
  nombreDeclare?: number;
  portVendeur?: boolean;
  colis?: Colis[];
  test?: boolean;
  lie?: boolean;
  canal?: string;
  rev: number;
  premier: boolean;
  premierReglement?: boolean;
  depotDeclare?: string;
  etiquetteRecue?: string;
  etatEtiquette?: 'suspendue' | 'annulee';
  reponse?: { raison: string; message?: string; date: string; arret?: boolean; doute?: boolean };
  modifie: string;
  recu?: string;
  historique?: { action: string; date: string; etat: string }[];
  credit?: string | null;
  details: {
    nom: string;
    prenom?: string;
    nomEquipe?: string;
    usage_interne?: string | null;
    test?: boolean;
    complement?: string;
    tel?: string;
    pointTransport?: { phase: string; date: string; suivi: string };
    cp: string;
    ville: string;
    adresse: string;
    ecart: string | null;
    mode: string;
    nombre: number | null;
    source?: string;
    nb_ex?: number;
    nb_ar?: number;
    nb_autres?: number;
    volume?: string | null;
  };
  contact: string;
  envoi: Record<string, string>;
  motif?: string;
  cree: string;
  limite?: string;
};
export type Equipe = {
  role: 'operation' | 'finance' | 'responsable';
  dossiers: Fiche[];
  creditActif?: boolean;
  justificatifsActifs?: boolean;
  carteActive?: boolean;
};
export const noms: Record<Etape, string> = {
  etiquette: 'Étiquette à préparer',
  attente: 'Dépôt attendu',
  transit: 'En transit',
  fiche: 'Fiche manquante',
  compter: 'À compter',
  publier: 'Offre à publier',
  offre: 'Réponse attendue',
  controle: 'À vérifier',
  regler: 'À régler',
  regle: 'Réglé',
  retour: 'Retour à préparer',
  renvoye: 'Retour expédié',
};

export type Operation =
  | { action: 'etiquette' | 'suivi' | 'renvoyer' | 'ecarts'; suivi: string }
  | { action: 'fiche' | 'depot' | 'publier' | 'credit' }
  | { action: 'reception'; fiche: boolean }
  | { action: 'comptage'; lignes: Ligne[]; video: true }
  | { action: 'controle'; verifie: true }
  | { action: 'retour'; motif: string }
  | { action: 'virement'; reference: string };

const indisponible = 'Le service de traitement des dossiers est momentanément indisponible.';
const interdit = 'Votre compte ne dispose pas des droits nécessaires pour consulter les dossiers.';
class ErreurDossier extends Error {}

function equipe(valeur: unknown): Equipe {
  const x = valeur as Equipe;
  if (
    !x ||
    !['operation', 'finance', 'responsable'].includes(x.role) ||
    (x.creditActif !== undefined && typeof x.creditActif !== 'boolean') ||
    (x.justificatifsActifs !== undefined && typeof x.justificatifsActifs !== 'boolean') ||
    (x.carteActive !== undefined && typeof x.carteActive !== 'boolean') ||
    !Array.isArray(x.dossiers) ||
    !x.dossiers.every(
      (d) =>
        d &&
        typeof d.id === 'string' &&
        typeof d.uid === 'string' &&
        typeof d.nom === 'string' &&
        typeof d.contact === 'string' &&
        (d.test === undefined || typeof d.test === 'boolean') &&
        (d.lie === undefined || typeof d.lie === 'boolean') &&
        Number.isInteger(d.rev) &&
        Object.prototype.hasOwnProperty.call(noms, d.etape) &&
        d.envoi &&
        d.details &&
        volumeValide(d) &&
        Number.isFinite(Date.parse(d.cree)) &&
        Number.isFinite(Date.parse(d.modifie)) &&
        (!d.historique || Array.isArray(d.historique)) &&
        (!d.offre || Array.isArray(d.offre.lignes)),
    )
  ) {
    throw new ErreurDossier('Les dossiers reçus sont incomplets. Réessayez dans quelques instants.');
  }
  const dossiers = dossiersDuMode(x.dossiers);
  for (const d of dossiers) if (d.offre) calcul(d.offre.lignes);
  return { ...x, dossiers: dossiers.map(d => ({ ...d, nom: nomVendeur(d) })) };
}

// Ne jamais rediriger le jeton vers une URL fournie par le client ou déduite d’un dossier.
async function requeteEquipe(user: string, signal: AbortSignal, chemin: string, corps?: object) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token || session.user.id !== user)
    throw new ErreurDossier('Reconnectez-vous à votre espace.');
  return fetch(urlEquipe + chemin, {
    signal,
    method: corps ? 'POST' : 'GET',
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    headers: {
      Authorization: 'Bearer ' + session.access_token,
      ...(corps ? { 'Content-Type': 'application/json' } : {}),
    },
    body: corps ? JSON.stringify(corps) : undefined,
  });
}

const uuid = (x: unknown): x is string =>
  typeof x === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
function cheminFiche(d: Fiche) {
  if (!uuid(d.uid)) throw new ErreurDossier('Référence de dossier incorrecte.');
  return '/' + d.uid;
}
async function appel(user: string, signal: AbortSignal, commande?: { fiche: Fiche; operation: Operation }) {
  const r = await requeteEquipe(user, signal,
    commande ? cheminFiche(commande.fiche) : '?site=1',
    commande && { rev: commande.fiche.rev, operation: commande.operation });
  if (!r.ok) {
    if (r.status === 401 || r.status === 403) throw new ErreurDossier(interdit);
    if (r.status === 409)
      throw new ErreurDossier(
        'Ce dossier a changé ou l’opération a déjà été enregistrée. Vérifiez le journal avant de poursuivre.',
      );
    if (r.status === 400) throw new ErreurDossier('Le service a refusé la saisie. Vérifiez les champs.');
    if (r.status === 429)
      throw new ErreurDossier('Trop de demandes rapprochées. Patientez avant d’actualiser.');
    throw new ErreurDossier(indisponible);
  }
  return r.json();
}

const typesPieces = ['identite', 'recto', 'verso', 'rib'] as const;
export type Piece = { type: (typeof typesPieces)[number]; version: string; date: string };
export type EtatPieces = { disponible: boolean; pieces: Piece[]; documentsAVerifier?: boolean };
export type Versions = Partial<Record<Piece['type'], string>>;
export type Reglement = { action: 'controle' | 'virement' | 'carte'; versions: Versions; reference?: string };
export function actionReglement(equipe: Equipe, d: Fiche, nouvelleVersion = false): Reglement['action'] | null {
  if (!peutExaminer(equipe, d) || !d.offre || d.credit) return null;
  if (d.choix !== 'cash' && d.choix !== 'trade') return null;
  const total = calcul(d.offre.lignes);
  if (total.devis || total[d.choix] <= 0 ||
      (d.offre[d.choix] != null && d.offre[d.choix] !== total[d.choix])) return null;
  if (d.etape === 'controle' || nouvelleVersion) return 'controle';
  if (d.choix === 'cash') return 'virement';
  return equipe.carteActive === true ? 'carte' : null;
}

function validerPieces(x: EtatPieces): EtatPieces {
  if (!x || typeof x.disponible !== 'boolean' || !Array.isArray(x.pieces) ||
    (x.documentsAVerifier !== undefined && typeof x.documentsAVerifier !== 'boolean') ||
    new Set(x.pieces.map(p => p?.type)).size !== x.pieces.length ||
    x.pieces.some(p => !p || !typesPieces.includes(p.type) || !uuid(p.version) ||
      typeof p.date !== 'string' || !Number.isFinite(Date.parse(p.date))))
    throw new ErreurDossier('Impossible de vérifier les justificatifs.');
  return x;
}

// Seules les références des versions examinées accompagnent la décision.
// Le serveur valide les consultations et calcule le montant depuis l’offre.
function decision(e: Equipe, d: Fiche, r: Reglement) {
  // Le serveur vérifie le changement de versions en cas de second contrôle.
  if (r.action !== actionReglement(e, d, r.action === 'controle')) throw new ErreurDossier(interdit);
  const versions: Versions = {};
  const v = r.versions;
  if (uuid(v.identite)) versions.identite = v.identite;
  else if (uuid(v.recto) && uuid(v.verso)) {
    versions.recto = v.recto;
    versions.verso = v.verso;
  } else throw new ErreurDossier('Vérifiez la pièce d’identité.');
  if (d.choix === 'cash') {
    if (!uuid(v.rib)) throw new ErreurDossier('Vérifiez le RIB.');
    versions.rib = v.rib;
  }
  const demande = { rev: d.rev, action: r.action, versions };
  if (r.action === 'controle' && d.choix === 'trade' && e.carteActive === true)
    return { ...demande, emettreCarte: true };
  if (r.action !== 'virement') return demande;
  const reference = r.reference?.trim() ?? '';
  if (!referenceValide(reference)) throw new ErreurDossier('Référence de virement incorrecte.');
  return { ...demande, reference };
}

async function verifierReponse(r: Response) {
  if (r.ok) return;
  if (r.status === 401 || r.status === 403) throw new ErreurDossier(interdit);
  const erreur = await r.json().catch(() => null);
  const message = erreur?.erreur;
  if (r.status === 503 && message === 'Aucune carte émise. Vérifiez la connexion et les droits Shopify.')
    throw new ErreurDossier(message);
  if (r.status === 502) throw new ErreurDossier('Émission à vérifier dans Shopify. Ne créez aucune autre carte pour ce dossier.');
  if (r.status < 500 && typeof message === 'string' && message.length > 0 && message.length < 240)
    throw new ErreurDossier(message);
  if (r.status === 409)
    throw new ErreurDossier('Le dossier ou une pièce a changé. Actualisez le dossier et vérifiez les justificatifs.');
  throw new ErreurDossier('Résultat non confirmé. Consultez le journal avant toute nouvelle tentative.');
}

async function lirePieces(user: string, d: Fiche, signal: AbortSignal) {
  const r = await requeteEquipe(user, signal, cheminFiche(d) + '/justificatifs');
  await verifierReponse(r);
  return validerPieces(await r.json());
}

async function obtenirPiece(user: string, d: Fiche, piece: Piece, signal: AbortSignal) {
  if (!typesPieces.includes(piece.type) || !uuid(piece.version) || (piece.type === 'rib' && d.choix !== 'cash'))
    throw new ErreurDossier(interdit);
  const r = await requeteEquipe(user, signal,
    cheminFiche(d) + '/justificatifs/' + piece.type + '?version=' + piece.version);
  await verifierReponse(r);
  const type = r.headers.get('Content-Type')?.split(';')[0].trim();
  const extension = type === 'image/png' ? 'png' : type === 'image/jpeg' ? 'jpg' : type === 'application/pdf' ? 'pdf' : null;
  if (!extension) throw new ErreurDossier('Format de pièce non reconnu.');
  const fichier = await r.blob();
  if (!fichier.size || signal.aborted) throw new ErreurDossier('Téléchargement interrompu.');
  return { fichier, nom: piece.type + '.' + extension };
}

// Suivi des SMS de rappel. Une adresse absente veut dire que le serveur ne le
// propose pas encore : l’encart reste alors simplement masqué.
export type SuiviSMS = {
  actif: boolean;
  total: number;
  jour: number;
  max: number;
  attente: number;
  prochain: string | null;
  service: 'absent' | 'ok' | 'acces' | 'indisponible';
  credits: number | null;
  envois: {
    dossier: string;
    rappel: string;
    date: string;
    envoye: boolean;
    reception: 'recu' | 'echec' | 'attente' | null;
    cause: string | null;
  }[];
  reponses: { dossier: string | null; texte: string; date: string }[];
};
async function obtenirSMS(user: string, signal: AbortSignal): Promise<SuiviSMS | null> {
  const r = await requeteEquipe(user, signal, '/sms');
  if (r.status === 404) return null;
  await verifierReponse(r);
  const x = (await r.json()) as SuiviSMS;
  if (!x || ![x.total, x.jour, x.max, x.attente].every(Number.isInteger) || typeof x.actif !== 'boolean' ||
    !['absent', 'ok', 'acces', 'indisponible'].includes(x.service) ||
    (x.credits !== null && !Number.isFinite(x.credits)) ||
    !Array.isArray(x.envois) || !x.envois.every((e) => e && typeof e.dossier === 'string' && typeof e.envoye === 'boolean') ||
    !Array.isArray(x.reponses) || !x.reponses.every((m) => m && typeof m.texte === 'string'))
    throw new ErreurDossier(indisponible);
  return x;
}

type Lecture = { identite: string; data: Equipe | null; erreur: string; chargement: boolean };
export function useTrade() {
  const moi = useMoi();
  const droits = useModules();
  const autorise = !!moi && dossiersActifs(moi.clientId, droits);
  const configure = autorise;
  const identite = configure ? moi.id : '';
  const [lecture, changer] = useState<Lecture | null>(null);
  const active = useRef<AbortController | null>(null);
  const busy = useRef(false);
  const actualiser = useCallback(async () => {
    active.current?.abort();
    if (!identite) {
      changer(null);
      return;
    }
    const requete = new AbortController();
    active.current = requete;
    const delai = window.setTimeout(() => requete.abort(), 18000);
    changer((x) => ({
      identite,
      data: x?.identite === identite ? x.data : null,
      erreur: '',
      chargement: true,
    }));
    try {
      const data = equipe(await appel(identite, requete.signal));
      if (active.current === requete) changer({ identite, data, erreur: '', chargement: false });
    } catch (e) {
      if (active.current === requete)
        changer({
          identite,
          data: null,
          erreur: e instanceof ErreurDossier ? e.message : indisponible,
          chargement: false,
        });
    } finally {
      window.clearTimeout(delai);
    }
  }, [identite]);
  useEffect(() => {
    if (!identite) {
      changer(null);
      return;
    }
    void actualiser();
    const relire = () => {
      if (!document.hidden && !busy.current) void actualiser();
    };
    const timer = window.setInterval(relire, 30000);
    document.addEventListener('visibilitychange', relire);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', relire);
      active.current?.abort();
      active.current = null;
    };
  }, [identite, actualiser]);
  const courant = identite && lecture?.identite === identite ? lecture : null;
  const data = courant?.data ?? null;
  function autoriserFiche(fiche: Fiche) {
    const d = data?.dossiers.find(x => x.uid === fiche.uid);
    if (!identite || !data || !d || d.rev !== fiche.rev || busy.current || !peutExaminer(data, d))
      throw new ErreurDossier(interdit);
    return d;
  }
  const justificatifs = (fiche: Fiche, signal: AbortSignal) =>
    lirePieces(identite, autoriserFiche(fiche), signal);
  const lireSMS = useCallback((signal: AbortSignal) => obtenirSMS(identite, signal), [identite]);
  const consulter = (fiche: Fiche, piece: Piece, signal: AbortSignal) =>
    obtenirPiece(identite, autoriserFiche(fiche), piece, signal);

  const appliquer = async (fiche: Fiche, operation: Operation | Reglement) => {
    const dossier = data?.dossiers.find((d) => d.uid === fiche.uid);
    if (
      !identite ||
      !data ||
      !dossier ||
      busy.current ||
      courant?.chargement ||
      dossier.rev !== fiche.rev ||
      dossier.test !== fiche.test
    )
      throw new ErreurDossier('Actualisez le dossier avant de poursuivre.');
    if (!('versions' in operation)) {
      const refus = verifierOperation(dossier, operation);
      if (refus) throw new ErreurDossier(refus);
    }
    busy.current = true;
    const controleur = new AbortController();
    const delai = window.setTimeout(() => controleur.abort(), 45000);
    try {
      if ('versions' in operation) {
        const commande = decision(data, dossier, operation);
        const reponse = await requeteEquipe(
          identite, controleur.signal, cheminFiche(dossier) + '/reglement', commande,
        );
        await verifierReponse(reponse);
        const retour = await reponse.json();
        if (retour?.ok !== true) throw new Error();
      } else {
        const retour = await appel(identite, controleur.signal, { fiche, operation });
        if (retour?.ok !== true) throw new Error();
      }
    } catch (e) {
      throw e instanceof ErreurDossier
        ? e
        : new ErreurDossier(
            'Résultat non confirmé. Consultez le journal avant toute nouvelle tentative.',
          );
    } finally {
      window.clearTimeout(delai);
      busy.current = false;
      if (active.current) await actualiser();
    }
  };
  return {
    autorise,
    configure,
    data,
    chargement: configure && (!courant || courant.chargement),
    erreur: courant?.erreur ?? '',
    actualiser,
    justificatifs,
    consulter,
    lireSMS,
    appliquer,
  };
}
