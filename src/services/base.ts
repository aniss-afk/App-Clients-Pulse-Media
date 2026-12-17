import { supabase } from '../auth/supabase';
import { lireHistorique } from './pagination';
import { lienVideoExterne } from './lienVideo';
import type {
  PerformanceCrea,
  BriefMarque,
  TempsFort,
  ObjectifMois,
  ActionAgence,
  CaJour,
  Campagne,
  Canal,
  Creation,
  Createur,
  Profil,
  Demande,
  Document,
  Etape,
  Marque,
  MetriqueJour,
  Plateforme,
  StatutCampagne,
  StatutCreation,
  StatutDemande,
  StatutEtape,
  TypeDocument,
} from './espaceClient';

/**
 * Les lectures réelles de l'espace marque.
 *
 * Un seul projet Supabase pour les trois espaces, les mêmes tables, et
 * la même frontière : ce qu'une marque peut lire est décidé par
 * `mon_client_id()` dans les politiques de la base. Rien ici ne filtre
 * par `client_id` — ce serait un filtre de confort qu'on croirait être
 * une protection.
 *
 * Les fonctions créations, sélection, suivi et rapports servent des
 * objets limités à cette marque. Elles retirent le dossier privé des
 * créateurs et le contenu interne de l'agence.
 */

const jour = (v: string | null) => (v ?? '').slice(0, 10);
const num = (v: unknown) => Number(v ?? 0);

/* Vignette de remplacement tant qu'il n'y a pas de fichier. Tirée de
   l'identifiant plutôt que du hasard : la même création garde la même
   teinte d'un chargement à l'autre. */
const TEINTES = ['var(--line-2)', 'var(--sunk)', 'var(--red-soft)'];
const teinte = (id: string) =>
  TEINTES[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % TEINTES.length];

export async function marque(): Promise<Marque | null> {
  const colonnes = 'id, nom, contact, email, site, telephone, secteur, depuis';
  let { data, error } = await supabase
    .from('clients')
    .select(`${colonnes}, option_createurs`)
    .limit(1)
    .maybeSingle();
  /* Base sans la colonne (migration option_createurs pas encore passée) : l'espace reste tel qu'avant, créateurs compris. */
  if (error?.code === '42703') ({ data, error } = await supabase.from('clients').select(colonnes).limit(1).maybeSingle());
  if (error) throw new Error(error.message);
  if (!data) throw new Error('Aucune marque accessible.');
  return {
    id: data.id,
    nom: data.nom ?? '',
    contact: data.contact ?? '',
    email: data.email ?? '',
    site: data.site ?? '',
    telephone: data.telephone ?? '',
    secteur: data.secteur ?? '',
    depuis: jour(data.depuis),
    optionCreateurs: (data as { option_createurs?: boolean }).option_createurs ?? true,
  };
}

export async function campagnes(): Promise<Campagne[] | null> {
  const { data, error } = await supabase.rpc('campagnes_marque');
  if (error) throw new Error(error.message);
  if (!data) return [];
  return (data as Record<string, unknown>[]).map((c) => ({
    id: String(c.id),
    produit: String(c.produit ?? ''),
    prixTtc: c.prix_ttc === null ? null : num(c.prix_ttc),
    debut: jour(c.debut as string),
    fin: jour(c.fin as string),
    statut: (c.statut as StatutCampagne) ?? 'active',
    videosAttendues: num(c.videos_attendues),
    videosLivrees: num(c.videos_livrees),
    createursEngages: num(c.createurs_engages),
  }));
}

export async function creations(): Promise<Creation[] | null> {
  /* Une fonction et non la vue `contenus_marque` : le prénom et le
     compte du créateur vivent dans `creators`, sur laquelle la marque
     n'a aucune politique de lecture. Une vue en `security_invoker` y
     perdrait les lignes ; la fonction porte le filtre par marque. */
  const { data, error } = await supabase.rpc('creations_marque');
  if (error) throw new Error(error.message);
  if (!data) return [];
  return (data as Record<string, any>[]).map((c) => ({
    id: c.id,
    source: 'createur' as const,
    apercu: null,
    fichiers: [],
    format: 'video',
    ratio: '9:16',
    campagneId: c.campaign_id,
    titre: c.titre ?? '',
    angle: c.angle ?? '',
    teinte: teinte(c.id),
    /* La durée n'est pas en base : elle vit dans le fichier vidéo. Un
       tiret plutôt qu'un nombre inventé. */
    duree: '—',
    deposeLe: jour(c.cree_le),
    /* Une création publiée n'attend plus rien de la marque : son état
       vient de la date de publication, pas d'un second champ à tenir
       à jour. */
    statut: (c.date_publication
      ? 'en_ligne'
      : (c.statut_marque as StatutCreation) ?? 'a_valider') as StatutCreation,
    motif: c.motif_marque,
    publieeLe: c.date_publication ? jour(c.date_publication) : null,
    vues: num(c.vues),
    ventes: num(c.ventes),
    fichier: c.fichier ?? null,
    lien: lienVideoExterne(c.url_publication),
    createur: c.createur_prenom ?? null,
    compte: c.createur_handle ?? null,
    reseau: c.createur_reseau ?? null,
  }));
}

/* Les créas de l'agence envoyées à la marque (fonction creas_marque :
   seulement les créas gardées et envoyées, sans rien de la fabrication). */
const FORMATS: Record<string, string> = { statique: 'Image', carrousel: 'Carrousel', video: 'Vidéo', script: 'Script', brief: 'Brief' };

export async function creasStudio(): Promise<Creation[] | null> {
  const { data, error } = await supabase.rpc('creas_marque');
  if (error) throw new Error(error.message);
  if (!data) return [];
  return (data as Record<string, any>[]).map((c) => {
    const fichiers: string[] = Array.isArray(c.fichiers) ? c.fichiers.filter(Boolean) : [];
    const cartes = c.format === 'carrousel' && fichiers.length > 1 ? ` · ${fichiers.length} cartes` : '';
    return {
      id: c.id,
      source: 'studio' as const,
      campagneId: '',
      titre: c.concept ?? c.code ?? '',
      angle: c.angle ?? '',
      teinte: teinte(c.id),
      duree: (FORMATS[c.format] ?? c.format ?? '') + cartes,
      deposeLe: jour(c.envoyee_client_le),
      envoi: c.envoyee_client_le ?? null,
      statut: (c.en_ligne ? 'en_ligne' : c.statut_client ?? 'a_valider') as StatutCreation,
      motif: c.motif_client ?? null,
      publieeLe: null,
      vues: 0,
      ventes: 0,
      fichier: c.format === 'video' ? fichiers[0] ?? null : null,
      lien: null,
      createur: null,
      compte: null,
      reseau: null,
      apercu: c.apercu ?? fichiers[0] ?? null,
      fichiers,
      format: c.format ?? null,
      ratio: c.ratio ?? null,
    };
  });
}

/* La décision porte sur la version relue (date d'envoi) : un renvoi entre-temps la refuse.
   Base pas encore à jour (fonction absente, PGRST202) : l'ancienne fonction, sans contrôle de version. */
async function deciderSurVersion(nouvelle: string, args: Record<string, unknown>, ancienne: string, repli: Record<string, unknown>): Promise<void> {
  if (args.p_envoi) {
    const { error } = await supabase.rpc(nouvelle, args);
    if (!error) return;
    if (error.code !== 'PGRST202') throw new Error(error.message);
  }
  const { error } = await supabase.rpc(ancienne, repli);
  if (error) throw new Error(error.message);
}

export async function deciderCreaStudio(id: string, decision: 'validee' | 'a_revoir' | 'refusee', motif?: string, envoi?: string | null): Promise<void> {
  const commun = { p_crea: id, p_decision: decision, p_motif: motif ?? null };
  await deciderSurVersion('decider_rendu_portail', { ...commun, p_envoi: envoi ?? null }, 'decider_crea_marque', commun);
}

export async function createurs(): Promise<Createur[] | null> {
  const { data, error } = await supabase.rpc('createurs_marque');
  if (error) throw new Error(error.message);
  if (!data) return [];
  return (data as Record<string, any>[]).map((c) => ({
    id: String(c.creator_id),
    prenom: String(c.prenom ?? ''),
    compte: c.handle ?? null,
    reseau: c.reseau ?? null,
    abonnes: c.abonnes_tranche ?? null,
    univers: c.univers ?? null,
    campagnes: num(c.campagnes),
    videosPubliees: num(c.videos_publiees),
    vues: num(c.vues),
    ventes: num(c.ventes),
  }));
}

export async function etapes(): Promise<Etape[] | null> {
  const { data, error } = await supabase
    .from('etapes_roadmap')
    .select('id, campaign_id, date, titre, detail, statut')
    .order('date');
  if (error) throw new Error(error.message);
  if (!data) return [];
  return data.map((e) => ({
    id: e.id,
    campagneId: e.campaign_id,
    date: jour(e.date),
    titre: e.titre ?? '',
    detail: e.detail ?? '',
    statut: (e.statut as StatutEtape) ?? 'a_venir',
  }));
}

export async function metriques(): Promise<MetriqueJour[] | null> {
  const data = await lireHistorique((debut, fin) => supabase
    .from('metriques_jour')
    .select('plateforme, date, depense, impressions, clics, conversions, revenu_attribue', { count: 'exact' })
    .order('date').order('plateforme').range(debut, fin));
  return data.map((m) => ({
    plateforme: (m.plateforme as Plateforme) ?? 'meta',
    date: jour(m.date),
    depense: num(m.depense),
    impressions: num(m.impressions),
    clics: num(m.clics),
    conversions: num(m.conversions),
    revenuAttribue: num(m.revenu_attribue),
  }));
}

export async function ca(): Promise<CaJour[] | null> {
  const data = await lireHistorique((debut, fin) => supabase
    .from('ca_jour')
    .select('date, ca, commandes, nouveaux_clients', { count: 'exact' })
    .order('date').range(debut, fin));
  return data.map((c) => ({
    date: jour(c.date),
    ca: num(c.ca),
    commandes: num(c.commandes),
    nouveauxClients: c.nouveaux_clients == null ? null : num(c.nouveaux_clients),
  }));
}

export async function actions(): Promise<ActionAgence[] | null> {
  const { data, error } = await supabase
    .from('actions_agence')
    .select('id, date, canal, action, raison, resultat')
    .order('date', { ascending: false });
  if (error) throw new Error(error.message);
  if (!data) return [];
  return data.map((a) => ({
    id: a.id,
    date: jour(a.date),
    canal: (a.canal as Canal) ?? 'compte',
    action: a.action ?? '',
    raison: a.raison ?? '',
    resultat: a.resultat,
  }));
}

export async function demandes(): Promise<Demande[] | null> {
  const { data, error } = await supabase
    .from('demandes')
    .select('id, texte, statut, reponse, cree_le')
    .order('cree_le', { ascending: false });
  if (error) throw new Error(error.message);
  if (!data) return [];
  return data.map((d) => ({
    id: d.id,
    date: jour(d.cree_le),
    texte: d.texte ?? '',
    statut: d.statut === 'nouvelle' ? 'envoyee' : (d.statut as StatutDemande),
    reponse: d.reponse,
  }));
}

/* Les briefs des campagnes créateurs envoyés à la marque (briefs_marque). */
export async function briefs(): Promise<BriefMarque[] | null> {
  const { data, error } = await supabase.rpc('briefs_marque');
  if (error) throw new Error(error.message);
  if (!data) return [];
  const liste = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  return (data as Record<string, any>[]).map((b) => ({
    campagneId: b.campaign_id,
    produit: b.produit ?? '',
    angles: liste(b.angles),
    hooks: liste(b.hooks),
    structure: liste(b.structure),
    interdits: liste(b.interdits),
    statut: b.statut_client,
    motif: b.motif_client ?? null,
    envoyeLe: jour(b.envoye_client_le),
    envoi: b.envoye_client_le ?? null,
  }));
}

export async function deciderBrief(campagneId: string, decision: 'validee' | 'a_revoir', motif?: string, envoi?: string | null): Promise<void> {
  const commun = { p_campaign: campagneId, p_decision: decision, p_motif: motif ?? null };
  await deciderSurVersion('portail_decider_brief', { ...commun, p_envoi: envoi ?? null }, 'decider_brief_marque', commun);
}

/* Les chiffres de diffusion des créas de l'agence (performance_creas_marque). */
export async function performanceCreas(debut: string, fin: string): Promise<PerformanceCrea[] | null> {
  const { data, error } = await supabase.rpc('performance_creas_marque', { p_debut: debut, p_fin: fin });
  if (error) throw new Error(error.message);
  if (!data) return [];
  const nb = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return (data as Record<string, any>[]).map((p) => ({
    id: p.id,
    code: p.code,
    titre: p.titre ?? p.code,
    format: p.format ?? null,
    apercu: p.apercu ?? null,
    depense: Number(p.depense ?? 0),
    impressions: nb(p.impressions),
    achats: nb(p.achats),
    coutAchat: nb(p.cout_achat),
    roas: nb(p.roas),
    commandes: nb(p.commandes),
    caRelie: nb(p.ca_relie),
    enLigne: Boolean(p.en_ligne),
  }));
}

/* Les temps forts à venir : ceux de la marque et ceux de tout le
   calendrier (client_id nul : soldes, fêtes). La règle temps_forts_marque
   filtre côté base. */
export async function tempsForts(): Promise<TempsFort[] | null> {
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('temps_forts')
    .select('id, titre, date, debut, fin, type')
    .or(`fin.gte.${aujourdhui},and(fin.is.null,debut.gte.${aujourdhui}),and(fin.is.null,debut.is.null,date.gte.${aujourdhui})`)
    .order('debut', { ascending: true, nullsFirst: false });
  if (error) throw new Error(error.message);
  if (!data) return [];
  return data.map((t) => ({
    id: t.id,
    titre: t.titre ?? '',
    debut: jour(t.debut ?? t.date),
    fin: t.fin ? jour(t.fin) : null,
    type: t.type ?? null,
  }));
}

/* L'objectif du mois, posé par l'agence (objectifs_mois, lecture marque). */
export async function objectifs(): Promise<ObjectifMois[] | null> {
  const { data, error } = await supabase
    .from('objectifs_mois')
    .select('mois, ca_objectif, budget_pub, ca_sur_pub_cible, cout_achat_cible')
    .order('mois', { ascending: false })
    .limit(12);
  if (error) throw new Error(error.message);
  if (!data) return [];
  const nb = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return data.map((o) => ({
    mois: String(o.mois).slice(0, 7),
    caObjectif: nb(o.ca_objectif),
    budgetPub: nb(o.budget_pub),
    retourCible: nb(o.ca_sur_pub_cible),
    coutAchatCible: nb(o.cout_achat_cible),
  }));
}

export async function documents(): Promise<Document[] | null> {
  const { data, error } = await supabase
    .from('documents')
    .select('id, nom, type, date, fichier')
    .order('date', { ascending: false });
  if (error) throw new Error(error.message);
  if (!data) return [];
  return data.map((d) => ({
    id: d.id,
    nom: d.nom ?? '',
    type: (d.type as TypeDocument) ?? 'rapport',
    date: jour(d.date),
    url: d.fichier,
  }));
}

/* ---------------- Écritures ---------------- */

export async function validerCreation(id: string): Promise<void> {
  const { error } = await supabase.rpc('decider_creation_marque', { p_contenu: id, p_valider: true });
  if (error) throw new Error(error.message);
}

export async function demanderRevision(id: string, motif: string): Promise<void> {
  const { error } = await supabase.rpc('decider_creation_marque', { p_contenu: id, p_valider: false, p_motif: motif });
  if (error) throw new Error(error.message);
}

export async function envoyerDemande(texte: string): Promise<Demande | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Non connecté');
  const { data: profil } = await supabase
    .from('profiles')
    .select('client_id')
    .eq('id', session.user.id)
    .maybeSingle();
  if (!profil?.client_id) throw new Error('Aucune marque rattachée.');

  const { data, error } = await supabase
    .from('demandes')
    .insert({ client_id: profil.client_id, texte, statut: 'nouvelle' })
    .select('id, texte, statut, reponse, cree_le')
    .single();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('La demande n’a pas été enregistrée.');
  return {
    id: data.id,
    date: jour(data.cree_le),
    texte: data.texte ?? '',
    statut: data.statut === 'nouvelle' ? 'envoyee' : (data.statut as StatutDemande),
    reponse: data.reponse,
  };
}

/* ------------------------------------------------------------------ */
/* La sélection des créateurs                                          */
/* ------------------------------------------------------------------ */

export async function profils(): Promise<Profil[] | null> {
  const { data, error } = await supabase.rpc('selection_marque');
  if (error) throw new Error(error.message);
  if (!data) return [];
  return (data as Record<string, any>[]).map((r) => ({
    participationId: String(r.participation_id),
    campagneId: String(r.campaign_id),
    campagne: String(r.campagne ?? ''),
    etape: (r.etape_selection === 'retour_client' ? 'retour_client' : 'chez_client') as Profil['etape'],
    prenom: String(r.prenom ?? ''),
    ville: r.ville ?? null,
    bio: r.bio ?? null,
    photo: r.photo ?? null,
    univers: (r.univers ?? []) as string[],
    abonnes: r.abonnes_tranche ?? null,
    reseaux: (r.reseaux ?? []) as Profil['reseaux'],
    exemples: (r.exemples ?? []) as Profil['exemples'],
    argument: r.argument ?? null,
    choix: (r.selection === 'retenu' || r.selection === 'ecarte' ? r.selection : null) as Profil['choix'],
    avis: r.avis_client ?? null,
  }));
}

export async function trancherProfil(participationId: string, retenu: boolean, avis: string | null): Promise<void> {
  const { error } = await supabase.rpc('trancher_profil', {
    p_participation: participationId,
    p_retenu: retenu,
    p_avis: avis,
  });
  if (error) throw new Error(error.message);
}

export async function bouclerSelection(campagneId: string): Promise<void> {
  const { error } = await supabase.rpc('boucler_selection', { p_campagne: campagneId });
  if (error) throw new Error(error.message);
}

export async function suivi() {
  const { data, error } = await supabase.rpc('suivi_marque');
  if (error) throw new Error(error.message);
  return data ?? [];
}
export async function rapports() {
  const { data, error } = await supabase.rpc('rapports_marque');
  if (error) throw new Error(error.message);
  return data ?? [];
}
export async function repondreSuivi(type: string, id: string, decision: string, message?: string) {
  const { error } = await supabase.rpc('repondre_suivi_marque', { p_type: type, p_id: id, p_decision: decision, p_message: message ?? null });
  if (error) throw new Error(error.message);
}
