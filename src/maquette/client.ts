/**
 * Le faux client Supabase de la maquette.
 *
 * Il répond aux seuls appels que fait l'espace marque (from, select,
 * eq, or, order, limit, range, single, maybeSingle, insert, update,
 * rpc, auth, storage) à partir d'un état gardé en mémoire. Les gestes
 * (valider, choisir, répondre) modifient cet état : les écrans se
 * relisent et réagissent comme sur la vraie base. Un rechargement de
 * la page repart de l'état initial.
 *
 * Aucune requête ne sort de la page.
 */
import { USER_ID, catalogue, etatInitial, etatMarqueNeuve, fichiersStudio, mesCreateurs, performanceCreas, portfolio, type Ligne } from './donnees';
import { VIDEO_DEMO } from './images';
import { enregistrerProfil, outilsEtat, renseigner, vueEnsemble } from './vue';

/* `?neuve` : une marque tout juste créée depuis le QG, sans aucune donnée. */
const etat = typeof location !== 'undefined' && new URLSearchParams(location.search).has('neuve') ? etatMarqueNeuve() : etatInitial();
/* `?sans-createurs` : une marque sans l'option créateurs (réglée par l'agence dans le QG). */
if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('sans-createurs')) etat.tables.clients[0].option_createurs = false;

type Erreur = { message: string; code?: string };
type Reponse<T> = { data: T; error: Erreur | null; count?: number | null };

const ok = <T,>(data: T, count?: number | null): Reponse<T> => ({ data, error: null, count });
const echec = (message: string, code?: string): Reponse<null> => ({ data: null, error: { message, code } });
const id = (prefixe: string) => `${prefixe}-${Math.random().toString(36).slice(2, 10)}`;

/* ---------------- Les tables ---------------- */

type Filtre = (l: Ligne) => boolean;

class Requete implements PromiseLike<Reponse<unknown>> {
  private filtres: Filtre[] = [];
  private tris: { col: string; asc: boolean; nullsFirst: boolean }[] = [];
  private limite: number | null = null;
  private plage: [number, number] | null = null;
  private unique: 'single' | 'maybe' | null = null;
  private compter = false;
  private geste: { type: 'insert' | 'update'; valeurs: Ligne } | null = null;

  constructor(private table: string) {}

  select(_colonnes?: string, options?: { count?: string }) {
    if (options?.count === 'exact') this.compter = true;
    return this;
  }
  eq(col: string, val: unknown) {
    this.filtres.push((l) => l[col] === val);
    return this;
  }
  /* Le seul `or` de l'espace garde les temps forts à venir : ceux de la
     maquette le sont tous. */
  or() {
    return this;
  }
  order(col: string, options?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.tris.push({ col, asc: options?.ascending !== false, nullsFirst: options?.nullsFirst ?? false });
    return this;
  }
  limit(n: number) {
    this.limite = n;
    return this;
  }
  range(debut: number, fin: number) {
    this.plage = [debut, fin];
    return this;
  }
  single() {
    this.unique = 'single';
    return this;
  }
  maybeSingle() {
    this.unique = 'maybe';
    return this;
  }
  insert(valeurs: Ligne) {
    this.geste = { type: 'insert', valeurs };
    return this;
  }
  update(valeurs: Ligne) {
    this.geste = { type: 'update', valeurs };
    return this;
  }

  private executer(): Reponse<unknown> {
    const lignes = etat.tables[this.table];
    if (!lignes) return echec(`Table inconnue de la maquette : ${this.table}`, '42P01');

    let resultat: Ligne[];
    if (this.geste?.type === 'insert') {
      const nouvelle: Ligne = { id: id(this.table), cree_le: new Date().toISOString(), reponse: null, ...this.geste.valeurs };
      lignes.unshift(nouvelle);
      resultat = [nouvelle];
    } else if (this.geste?.type === 'update') {
      resultat = lignes.filter((l) => this.filtres.every((f) => f(l)));
      for (const l of resultat) Object.assign(l, this.geste.valeurs);
    } else {
      resultat = lignes.filter((l) => this.filtres.every((f) => f(l)));
    }

    if (this.tris.length) {
      resultat = [...resultat].sort((a, b) => {
        for (const { col, asc, nullsFirst } of this.tris) {
          const x = a[col] as string | number | null | undefined;
          const y = b[col] as string | number | null | undefined;
          if (x === y) continue;
          if (x === null || x === undefined) return nullsFirst ? -1 : 1;
          if (y === null || y === undefined) return nullsFirst ? 1 : -1;
          return (x < y ? -1 : 1) * (asc ? 1 : -1);
        }
        return 0;
      });
    }
    const total = resultat.length;
    if (this.plage) resultat = resultat.slice(this.plage[0], this.plage[1] + 1);
    if (this.limite !== null) resultat = resultat.slice(0, this.limite);
    const copies = resultat.map((l) => ({ ...l }));

    if (this.unique === 'single') {
      return copies.length === 1 ? ok(copies[0]) : echec('JSON object requested, multiple (or no) rows returned', 'PGRST116');
    }
    if (this.unique === 'maybe') return ok(copies[0] ?? null);
    return ok(copies, this.compter ? total : null);
  }

  then<A = Reponse<unknown>, B = never>(
    reussite?: ((r: Reponse<unknown>) => A | PromiseLike<A>) | null,
    rate?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return attendre().then(() => this.executer()).then(reussite, rate);
  }
}

/* Un délai court : assez pour voir un état « en cours », pas assez pour gêner. */
const attendre = () => new Promise<void>((r) => setTimeout(r, 60));

/* ---------------- Les fonctions ---------------- */

function createursEngages(): Ligne[] {
  return etat.engages
    .map((c) => {
      const siennes = etat.videos.filter((v) => v.createur_prenom === c.prenom);
      const publiees = siennes.filter((v) => v.date_publication);
      return {
        creator_id: c.id,
        prenom: c.prenom,
        handle: c.handle,
        reseau: c.reseau,
        abonnes_tranche: c.abonnes,
        univers: c.univers,
        campagnes: new Set(siennes.map((v) => v.campaign_id)).size,
        videos_publiees: publiees.length,
        vues: publiees.reduce((s, v) => s + Number(v.vues), 0),
        ventes: publiees.reduce((s, v) => s + Number(v.ventes), 0),
      };
    })
    .sort((a, b) => b.vues - a.vues);
}

const maintenant = () => new Date().toISOString();

const neuve = !etat.tables.ca_jour.length;
const outilsMarque: Ligne[] = neuve ? [] : [
  { outil: 'shopify', etat: 'relie', identifiant: 'atelier-sauge.myshopify.com', derniere_sync: maintenant() },
  { outil: 'meta', etat: 'relie', identifiant: 'Atelier Sauge · France', derniere_sync: maintenant() },
  { outil: 'klaviyo', etat: 'envoye', gere_agence: true },
];
if (neuve) etat.tables.clients[0].option_createurs = false;
const fiche = () => etat.tables.clients[0];

const FONCTIONS: Record<string, (a: Record<string, unknown>) => unknown> = {
  collegues_marque: () => equipe,
  notifications_marque: () => (etat.tables.ca_jour.length ? notifications : []),
  marquer_notifications_lues: () => { notifications.forEach((n) => { n.lue = true; }); return null; },
  mon_recap_email: () => recap.oui,
  regler_recap_email: (a) => { recap.oui = a.p_oui !== false; return null; },
  annuler_invitation_collegue: (a) => { equipe.invitations = equipe.invitations.filter((i) => i.id !== a.p_id); return true; },
  retirer_collegue: (a) => { equipe.membres = equipe.membres.filter((m) => m.id !== a.p_user || m.moi || m.principal); return true; },
  vue_ensemble_marque: (a) => vueEnsemble(etat.tables, Number(a.p_jours ?? 28)),
  outils_marque_etat: () => outilsEtat(fiche(), outilsMarque),
  renseigner_outil: (a) => { renseigner(fiche(), outilsMarque, a); return null; },
  enregistrer_profil_marque: (a) => { enregistrerProfil(fiche(), etat.tables.objectifs_mois, (a.p ?? {}) as Record<string, unknown>); return null; },
  campagnes_marque: () => etat.campagnes,
  creations_marque: () => etat.videos,
  creas_marque: () => etat.creas,
  createurs_marque: () => createursEngages(),
  briefs_marque: () => etat.briefs,
  selection_marque: () => etat.selection.filter((p) => ['chez_client', 'retour_client'].includes(String(p.etape_selection))),
  suivi_marque: () => etat.suivi,
  club_marque: (a) => neuve ? null : ({ jours: Number(a.p_jours ?? 28), lignes: [
    { jour: '2026-12-16', emplacement: 'popup_pub', affichages: 412, inscriptions: 37 },
    { jour: '2026-12-16', emplacement: 'menu', affichages: 96, inscriptions: 11 },
    { jour: '2026-12-17', emplacement: 'popup_pub', affichages: 388, inscriptions: 29 },
    { jour: '2026-12-17', emplacement: 'banniere_accueil', affichages: 230, inscriptions: 9 },
    { jour: '2026-12-17', emplacement: 'tiroir_panier', affichages: 54, inscriptions: 6 },
    { jour: '2026-12-17', emplacement: 'page_club', affichages: 71, inscriptions: 18 },
  ] }),
  rapports_marque: () => etat.rapports,
  catalogue_marque: () => catalogue(etat),
  mes_createurs_marque: () => mesCreateurs(etat),
  performance_creas_marque: (a) => performanceCreas(String(a.p_debut), String(a.p_fin)),
  /* Le portfolio d'un créateur : la marque ne le voit qu'une fois son choix validé par l'agence. */
  portfolio_videos: (a) => portfolio(etat, String(a.p_creator ?? '')),

  /* La vidéo d'un créateur : validée, ou renvoyée avec un motif. */
  decider_creation_marque: (a) => {
    const v = etat.videos.find((x) => x.id === a.p_contenu);
    if (!v) throw new Error('Création introuvable.');
    if (a.p_valider) Object.assign(v, { statut_marque: 'validee', motif_marque: null });
    else {
      if (!String(a.p_motif ?? '').trim()) throw new Error('Précisez la retouche demandée.');
      Object.assign(v, { statut_marque: 'a_revoir', motif_marque: a.p_motif });
    }
    return null;
  },

  /* Une créa de l'agence, sur la version envoyée. */
  decider_rendu_portail: (a) => decider(a),
  decider_crea_marque: (a) => decider(a),

  portail_decider_brief: (a) => deciderBrief(a),
  decider_brief_marque: (a) => deciderBrief(a),

  trancher_profil: (a) => {
    const p = etat.selection.find((x) => x.participation_id === a.p_participation);
    if (!p) throw new Error('Ce profil ne vous est pas soumis.');
    Object.assign(p, { selection: a.p_retenu ? 'retenu' : 'ecarte', avis_client: a.p_avis || null });
    return null;
  },
  boucler_selection: (a) => {
    const lot = etat.selection.filter((x) => x.campaign_id === a.p_campagne);
    if (!lot.length || lot.some((x) => x.etape_selection !== 'chez_client')) throw new Error('Cette sélection ne vous est pas soumise.');
    const restants = lot.filter((x) => x.selection === null).length;
    if (restants) throw new Error(`Il reste ${restants} profil(s) sans réponse.`);
    for (const x of lot) x.etape_selection = 'retour_client';
    return null;
  },

  choisir_createur: (a) => {
    const deja = etat.choix.find((x) => x.creator_id === a.p_creator && (x.statut === 'demande' || x.statut === 'validee'));
    if (deja) throw new Error('Ce créateur est déjà choisi.');
    const nouveau = {
      choix_id: id('ch'), creator_id: String(a.p_creator), produit: (a.p_produit as string | null) ?? null, note: (a.p_note as string | null) ?? null,
      statut: 'demande' as const, etape: 'choisi', motif: null, cree_le: maintenant(), decide_le: null, envoye_le: null, recu_le: null, vues: 0, ventes: 0,
    };
    etat.choix.unshift(nouveau);
    return nouveau.choix_id;
  },
  annuler_choix_marque: (a) => {
    const i = etat.choix.findIndex((x) => x.choix_id === a.p_choix);
    if (i < 0) throw new Error('Choix introuvable.');
    if (etat.choix[i].statut !== 'demande') throw new Error('Pulse a déjà tranché ce choix.');
    etat.choix.splice(i, 1);
    return null;
  },

  repondre_suivi_marque: (a) => {
    const l = etat.suivi.find((x) => x.id === a.p_id && x.type === a.p_type);
    if (!l) throw new Error('Action introuvable');
    if (l.statut !== 'ouverte') throw new Error('Cette action a déjà reçu une réponse');
    const message = String(a.p_message ?? '').trim() || null;
    if (l.type === 'action' && l.genre === 'a_valider' && (a.p_decision === 'valider' || a.p_decision === 'refuser')) {
      if (a.p_decision === 'refuser' && !message) throw new Error('Expliquez la modification demandée');
      Object.assign(l, { statut: a.p_decision === 'valider' ? 'validee' : 'refusee', reponse: message });
    } else if (l.genre === 'attente_marque' && a.p_decision === 'terminer') {
      Object.assign(l, { statut: 'terminee', reponse: l.type === 'action' ? message : null });
    } else throw new Error('Décision non autorisée pour cette action');
    return null;
  },
};

function decider(a: Record<string, unknown>) {
  const c = etat.creas.find((x) => x.id === a.p_crea);
  if (!c) throw new Error('Créa introuvable.');
  if (a.p_envoi && a.p_envoi !== c.envoyee_client_le) throw new Error('Cette créa a été renvoyée entre-temps : relisez la nouvelle version.');
  if (a.p_decision !== 'validee' && !String(a.p_motif ?? '').trim()) throw new Error('Dites pourquoi, même en une ligne.');
  Object.assign(c, { statut_client: a.p_decision, motif_client: a.p_decision === 'validee' ? null : a.p_motif });
  return null;
}

function deciderBrief(a: Record<string, unknown>) {
  const b = etat.briefs.find((x) => x.campaign_id === a.p_campaign);
  if (!b) throw new Error('Brief introuvable.');
  if (a.p_envoi && a.p_envoi !== b.envoye_client_le) throw new Error('Ce brief a été renvoyé entre-temps : relisez la nouvelle version.');
  Object.assign(b, { statut_client: a.p_decision, motif_client: a.p_decision === 'validee' ? null : a.p_motif });
  return null;
}

/* L'équipe de la marque fictive : deux personnes, une invitation en attente. */
const equipe = {
  membres: [
    { id: 'u-camille', email: 'camille@atelier-sauge.exemple', nom: 'Camille Roux', moi: true, principal: true },
    { id: 'u-hugo', email: 'hugo@atelier-sauge.exemple', nom: 'Hugo Martin', moi: false, principal: false },
  ],
  invitations: [{ id: 'i-lea', email: 'lea@atelier-sauge.exemple', expire_le: new Date(Date.now() + 12 * 864e5).toISOString() }],
};

/* Les notifications de la marque fictive. */
const ilYa = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
const notifications = [
  { id: 'n1', genre: 'a_faire', type: 'crea', titre: 'Vidéo à valider : Ma routine du soir en 60 secondes (Léa)', lien: '/creations', cree_le: ilYa(2), lue: false },
  { id: 'n2', genre: 'a_faire', type: 'brief', titre: 'Brief à valider : Baume nuit Calendula', lien: '/creations', cree_le: ilYa(20), lue: false },
  { id: 'n3', genre: 'a_faire', type: 'selection', titre: 'Créateurs à choisir : Baume nuit Calendula', lien: '/createurs', cree_le: ilYa(30), lue: false },
  { id: 'n4', genre: 'a_faire', type: 'suivi', titre: 'Valider le calendrier des promotions de Noël', lien: '/suivi', cree_le: ilYa(50), lue: true },
  { id: 'n5', genre: 'info', type: 'rapport', titre: 'Le rapport du mois est disponible', lien: '/suivi', cree_le: ilYa(150), lue: true },
];
const recap = { oui: true };

async function rpc(nom: string, args: Record<string, unknown> = {}): Promise<Reponse<unknown>> {
  await attendre();
  const f = FONCTIONS[nom];
  if (!f) return echec(`Could not find the function public.${nom}`, 'PGRST202');
  try {
    /* Une copie : l'écran ne doit pas tenir une référence sur l'état. */
    return ok(JSON.parse(JSON.stringify(f(args) ?? null)));
  } catch (e) {
    return echec((e as Error).message, 'P0001');
  }
}

/* ---------------- La session ---------------- */

type Session = { user: { id: string; email: string }; access_token: string };
type Ecouteur = (evenement: string, session: Session | null) => void;
const ecouteurs = new Set<Ecouteur>();
const SESSION: Session = { user: { id: USER_ID, email: 'camille@atelier-sauge.exemple' }, access_token: 'maquette' };
const session = () => (etat.session ? SESSION : null);
const prevenir = (evenement: string) => ecouteurs.forEach((f) => setTimeout(() => f(evenement, session()), 0));

const auth = {
  getSession: async () => ({ data: { session: session() }, error: null }),
  onAuthStateChange(f: Ecouteur) {
    ecouteurs.add(f);
    return { data: { subscription: { unsubscribe: () => ecouteurs.delete(f) } } };
  },
  /* N'importe quel mot de passe ouvre la maquette. */
  signInWithPassword: async () => {
    await attendre();
    etat.session = true;
    prevenir('SIGNED_IN');
    return { data: { session: SESSION, user: SESSION.user }, error: null };
  },
  signOut: async () => {
    etat.session = false;
    prevenir('SIGNED_OUT');
    return { error: null };
  },
  updateUser: async () => ({ data: { user: SESSION.user }, error: null }),
};

/* ---------------- Les fichiers ---------------- */

const VIDEO = new URL(VIDEO_DEMO, document.baseURI).href;
const STUDIO = fichiersStudio(VIDEO);

/** L'adresse « signée » d'un fichier : un dessin de la maquette, ou la vidéo de démonstration. */
function adresse(bucket: string, chemin: string): string | null {
  if (bucket === 'videos' || bucket === 'portfolio-videos') return VIDEO;
  if (bucket === 'studio') return STUDIO[chemin] ?? null;
  return null;
}

const storage = {
  from(bucket: string) {
    return {
      createSignedUrls: async (chemins: string[]) => ({
        data: chemins.map((path) => ({ path, signedUrl: adresse(bucket, path) ?? '', error: null })),
        error: null,
      }),
      createSignedUrl: async (chemin: string) => {
        const signedUrl = adresse(bucket, chemin);
        return signedUrl ? { data: { signedUrl }, error: null } : { data: null, error: { message: 'Fichier introuvable' } };
      },
    };
  },
};

export const supabase = {
  functions: {
    async invoke(nom:string,{body}:{body:{outil:string;action:string;compte?:string}}) {
      if(nom!=='oauth-connexion/marque')return echec('Action non simulée');
      const marque=String(fiche().nom);
      if(body.action==='lister') return ok({
        comptes:[{id:'123-456-7890',nom:marque+' · France'}],
        catalogue:body.outil==='google'?{
          ga4:[{id:'10001',nom:marque}],search_console:[{id:'site',nom:String(fiche().site)}],
          google_merchant:[{id:'20001',nom:marque+' · Boutique'}]
        }:undefined
      });
      if(body.action==='valider' && body.compte){
        outilsMarque.push({outil:body.outil,etat:'relie',identifiant:body.compte,derniere_sync:maintenant()});
        return ok({relie:true,synchronise:true});
      }
      return ok({});
    },
  },
  from: (table: string) => new Requete(table),
  rpc,
  auth,
  storage,
};
