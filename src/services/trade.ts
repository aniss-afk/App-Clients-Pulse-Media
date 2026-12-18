import { useCallback, useEffect, useRef, useState } from 'react';
import { useMoi } from '../auth/Porte';
import { supabase } from '../auth/supabase';
import { useModules } from '../Modules';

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

export type Fiche = Dossier & {
  uid: string;
  canal?: string;
  rev: number;
  premier: boolean;
  premierReglement?: boolean;
  depotDeclare?: string;
  etiquetteRecue?: string;
  modifie: string;
  recu?: string;
  historique?: { action: string; date: string; etat: string }[];
  credit?: string;
  details: {
    nom: string;
    cp: string;
    ville: string;
    adresse: string;
    ecart: string;
    mode: string;
    nombre: number;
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
  creditActif: boolean;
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
  | { action: 'etiquette' | 'renvoyer' | 'ecarts'; suivi: string }
  | { action: 'fiche' | 'depot' | 'publier' | 'credit' }
  | { action: 'reception'; fiche: boolean }
  | { action: 'comptage'; lignes: Ligne[]; video: true }
  | { action: 'controle'; verifie: true }
  | { action: 'retour'; motif: string }
  | { action: 'virement'; reference: string };

const origine = 'https://vendeur.tradeorcash.fr';
const apiDispo = import.meta.env.VITE_TOC_API === origine;
const parent = 'ef878789-580e-41b0-abfe-c7928b525ea3';
const indisponible = 'Le service de traitement des dossiers est momentanément indisponible.';
const interdit = 'Votre compte ne dispose pas des droits nécessaires pour consulter les dossiers.';
class ErreurDossier extends Error {}

function equipe(valeur: unknown): Equipe {
  const x = valeur as Equipe;
  if (
    !x ||
    !['operation', 'finance', 'responsable'].includes(x.role) ||
    typeof x.creditActif !== 'boolean' ||
    !Array.isArray(x.dossiers) ||
    !x.dossiers.every(
      (d) =>
        d &&
        typeof d.id === 'string' &&
        typeof d.uid === 'string' &&
        typeof d.nom === 'string' &&
        typeof d.contact === 'string' &&
        Number.isInteger(d.rev) &&
        Object.prototype.hasOwnProperty.call(noms, d.etape) &&
        d.envoi &&
        d.details &&
        Number.isSafeInteger(d.details.nombre) &&
        Number.isFinite(Date.parse(d.cree)) &&
        Number.isFinite(Date.parse(d.modifie)) &&
        (!d.historique || Array.isArray(d.historique)) &&
        (!d.offre || Array.isArray(d.offre.lignes)),
    )
  ) {
    throw new ErreurDossier('Les dossiers reçus sont incomplets. Réessayez dans quelques instants.');
  }
  for (const d of x.dossiers) if (d.offre) calcul(d.offre.lignes);
  return x;
}

// Ne jamais rediriger le jeton vers une URL fournie par le client ou déduite d’un dossier.
async function appel(user: string, signal: AbortSignal, commande?: { fiche: Fiche; operation: Operation }) {
  if (!apiDispo) throw new ErreurDossier(indisponible);
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token || session.user.id !== user)
    throw new ErreurDossier('Reconnectez-vous à votre espace.');
  if (commande && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(commande.fiche.uid))
    throw new ErreurDossier('Référence de dossier incorrecte.');
  const r = await fetch(origine + '/api/equipe' + (commande ? '/' + commande.fiche.uid : ''), {
    signal,
    method: commande ? 'POST' : 'GET',
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    headers: {
      Authorization: 'Bearer ' + session.access_token,
      ...(commande ? { 'Content-Type': 'application/json' } : {}),
    },
    body: commande ? JSON.stringify({ rev: commande.fiche.rev, operation: commande.operation }) : undefined,
  });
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

type Lecture = { identite: string; data: Equipe | null; erreur: string; chargement: boolean };
export function useTrade() {
  const moi = useMoi();
  const droits = useModules();
  const autorise = !!moi && moi.clientId === parent && droits.rachats && droits.multimarque;
  const configure = autorise && apiDispo;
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
    const timer = window.setInterval(relire, 120000);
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
  const appliquer = async (fiche: Fiche, operation: Operation) => {
    if (
      !identite ||
      !data ||
      busy.current ||
      courant?.chargement ||
      !data.dossiers.some((d) => d.uid === fiche.uid && d.rev === fiche.rev)
    )
      throw new ErreurDossier('Actualisez le dossier avant de poursuivre.');
    if (['controle', 'virement', 'credit'].includes(operation.action) && data.role === 'operation')
      throw new ErreurDossier('Cette étape nécessite un accès financier.');
    if (operation.action === 'credit' && (!data.creditActif || fiche.credit))
      throw new ErreurDossier('Crédit indisponible. Contrôlez le rapprochement dans Shopify.');
    busy.current = true;
    const controleur = new AbortController();
    const delai = window.setTimeout(() => controleur.abort(), 45000);
    try {
      const retour = await appel(identite, controleur.signal, { fiche, operation });
      if (retour?.ok !== true) throw new Error();
    } catch (e) {
      throw e instanceof ErreurDossier
        ? e
        : new ErreurDossier(
            'Résultat non confirmé. Consultez le journal et vérifiez le règlement éventuel avant toute nouvelle tentative.',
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
    appliquer,
  };
}
