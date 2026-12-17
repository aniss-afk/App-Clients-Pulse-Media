import { supabase } from '../auth/supabase';

/**
 * Ce que l'espace marques lit et écrit pour sa vue d'ensemble, ses
 * outils et sa fiche. Tout passe par des fonctions de la base qui ne
 * rendent que des agrégats de la marque connectée (migration
 * 20261207130000_espace_marques_refonte) : jamais de table brute de
 * l'agence.
 */

export interface Tronc {
  jours_ca: number;
  ca: number | null;
  commandes: number | null;
  nouveaux_clients: number | null;
  depense: number | null;
}

export type CanalVue = 'meta' | 'google' | 'tiktok' | 'pinterest' | 'email' | 'createurs' | 'naturel' | 'non_identifie';

export interface VueEnsemble {
  fenetre: { debut: string; fin: string; jours: number };
  periode: Tronc;
  avant: Tronc;
  canaux: { canal: CanalVue; ca: number; declare: number | null; depense: number | null }[];
  serie: { date: string; ca: number | null; ca_avant: number | null }[];
  premier_contact: { nouveaux: number; vus: number; canaux: { canal: string; clients: number }[] };
  objectif: { mois: string; ca_objectif: number | null; ca_mois: number | null; jour: number; jours_mois: number };
  stock_faible: { produit: string; stock: number; jours: number }[];
}

export const NOM_CANAL_VUE: Record<string, string> = {
  meta: 'Meta', google: 'Google', tiktok: 'TikTok', pinterest: 'Pinterest', email: 'E-mail',
  createurs: 'Créateurs', naturel: 'Naturel et direct', non_identifie: 'Non identifié',
  organique: 'Naturel', direct: 'Direct', seo: 'Recherche naturelle', autre: 'Autre',
};

export async function lireVueEnsemble(jours: number): Promise<VueEnsemble> {
  const { data, error } = await supabase.rpc('vue_ensemble_marque', { p_jours: jours });
  if (error) throw new Error(error.message);
  return data as VueEnsemble;
}

/* ---------------- Outils ---------------- */

export type Outil = 'shopify' | 'meta' | 'google' | 'tiktok' | 'pinterest' | 'klaviyo';
export type EtatOutil = 'a_faire' | 'plus_tard' | 'envoye' | 'relie';

export interface OutilMarque {
  outil: Outil;
  etat: EtatOutil;
  identifiant: string | null;
  derniere_sync?: string | null;
  reconnecter?: boolean;
  gere_agence?: boolean;
  /** Shopify : le lien d'installation de l'app de la marque, préparé par l'agence. */
  lien?: string | null;
}

/** Un lien d'installation n'est suivi que s'il mène chez Shopify. */
export function lienShopifySur(lien: string | null | undefined): string | null {
  if (!lien) return null;
  try {
    const u = new URL(lien);
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && /(^|\.)(shopify\.com|myshopify\.com)$/.test(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

/** Ce que la marque fait pour chaque outil : un identifiant à donner, ou une invitation à envoyer. */
export const OUTILS: Record<Outil, { nom: string; detail: string; champ: string | null; exemple: string; lettre: string }> = {
  shopify: { nom: 'Shopify', detail: 'Ventes, clients, stock', champ: 'Adresse de la boutique', exemple: 'votre-boutique.myshopify.com', lettre: 'S' },
  meta: { nom: 'Meta', detail: 'Facebook et Instagram : publicités', champ: 'ID du compte publicitaire', exemple: 'act_123456789', lettre: 'M' },
  google: { nom: 'Google', detail: 'Ads, Analytics, Search Console et Merchant Center', champ: 'ID client Google Ads', exemple: '123-456-7890', lettre: 'G' },
  tiktok: { nom: 'TikTok', detail: 'Publicités et Spark Ads', champ: 'ID du compte annonceur', exemple: '7123456789012345678', lettre: 'T' },
  pinterest: { nom: 'Pinterest', detail: 'Publicités', champ: 'ID du compte publicitaire', exemple: '549755885175', lettre: 'P' },
  klaviyo: { nom: 'Klaviyo', detail: 'Invitez contact@bypulsemedia.fr comme utilisateur (rôle Analyste)', champ: null, exemple: '', lettre: 'K' },
};

export async function lireOutils(): Promise<OutilMarque[]> {
  const { data, error } = await supabase.rpc('outils_marque_etat');
  if (error) throw new Error(error.message);
  return (data as OutilMarque[] | null) ?? [];
}

export async function renseignerOutil(outil: Outil, identifiant: string | null, plusTard = false): Promise<void> {
  const { error } = await supabase.rpc('renseigner_outil', { p_outil: outil, p_identifiant: identifiant, p_plus_tard: plusTard });
  if (error) throw new Error(error.message);
}

/* ---------------- Fiche et facturation ---------------- */

export interface ProfilMarque {
  nom: string;
  contact: string;
  telephone: string;
  site: string;
  raison_sociale: string;
  siret: string;
  tva_intracom: string;
  adresse_facturation: string;
  email_facturation: string;
  taux_marge: string;
  objectif_mois: string;
  budget_mois: string;
}

export async function lireProfil(clientId: string): Promise<ProfilMarque> {
  const { data, error } = await supabase
    .from('clients')
    .select('nom, contact, telephone, site, raison_sociale, siret, tva_intracom, adresse_facturation, email_facturation, taux_marge_brute')
    .eq('id', clientId).maybeSingle();
  if (error) throw new Error(error.message);
  const mois = new Date().toISOString().slice(0, 7);
  const { data: o } = await supabase.from('objectifs_mois').select('ca_objectif, budget_pub').eq('client_id', clientId).eq('mois', mois).maybeSingle();
  const c = (data ?? {}) as Record<string, unknown>;
  const t = (v: unknown) => (v === null || v === undefined ? '' : String(v));
  const marge = c.taux_marge_brute === null || c.taux_marge_brute === undefined ? '' : String(Math.round(Number(c.taux_marge_brute) * 1000) / 10);
  const obj = (o ?? {}) as Record<string, unknown>;
  return {
    nom: t(c.nom), contact: t(c.contact), telephone: t(c.telephone), site: t(c.site),
    raison_sociale: t(c.raison_sociale), siret: t(c.siret), tva_intracom: t(c.tva_intracom),
    adresse_facturation: t(c.adresse_facturation), email_facturation: t(c.email_facturation),
    taux_marge: marge, objectif_mois: t(obj.ca_objectif), budget_mois: t(obj.budget_pub),
  };
}

/** N'envoie que les champs donnés : un champ absent garde sa valeur en base. */
export async function enregistrerProfil(champs: Partial<ProfilMarque>): Promise<void> {
  const propre = Object.fromEntries(Object.entries(champs).map(([k, v]) => [k, typeof v === 'string' ? v.replace(/[^\S\n]+/g, ' ').trim() : v]));
  for (const k of ['taux_marge', 'objectif_mois', 'budget_mois']) {
    if (typeof propre[k] === 'string') propre[k] = (propre[k] as string).replace(/[^\d,.]/g, '').replace(',', '.');
  }
  const { error } = await supabase.rpc('enregistrer_profil_marque', { p: propre });
  if (error) throw new Error(error.message);
}

/* ---------------- SIRET ---------------- */

/** TVA intracommunautaire française, calculée depuis le SIREN (clé = (12 + 3 × (SIREN mod 97)) mod 97). */
export function tvaDepuisSiren(siren: string): string | null {
  if (!/^\d{9}$/.test(siren)) return null;
  const cle = (12 + 3 * (Number(siren) % 97)) % 97;
  return `FR${String(cle).padStart(2, '0')}${siren}`;
}

export interface Entreprise { raison_sociale: string; adresse: string }

/**
 * Préremplit la société depuis l'annuaire public (API Recherche
 * d'entreprises, gratuite et sans clé). Une panne ou un SIRET inconnu
 * ne bloque rien : les champs restent à saisir.
 */
export async function chercherSiret(siret: string): Promise<Entreprise | null> {
  const n = siret.replace(/\D/g, '');
  if (n.length !== 14) return null;
  try {
    const r = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${n}&per_page=1`);
    if (!r.ok) return null;
    const d = await r.json();
    const e = d?.results?.[0];
    if (!e) return null;
    const etab = (e.matching_etablissements ?? []).find((x: { siret?: string }) => x.siret === n) ?? e.siege ?? {};
    return { raison_sociale: String(e.nom_raison_sociale ?? e.nom_complet ?? ''), adresse: String(etab.adresse ?? '') };
  } catch {
    return null;
  }
}

/* ---------------- Équipe ---------------- */

export interface Membre { id: string; email: string; nom: string | null; moi: boolean; principal: boolean }
export interface InvitationEnAttente { id: string; email: string; expire_le: string }

/** Les personnes qui ont accès à l'espace, et les invitations en attente. */
export async function lireEquipe(): Promise<{ membres: Membre[]; invitations: InvitationEnAttente[] }> {
  const { data, error } = await supabase.rpc('collegues_marque');
  if (error) throw new Error(error.message);
  return { membres: data?.membres ?? [], invitations: data?.invitations ?? [] };
}

export async function annulerInvitationCollegue(id: string): Promise<void> {
  const { data, error } = await supabase.rpc('annuler_invitation_collegue', { p_id: id });
  if (error || !data) throw new Error('Cette invitation ne peut plus être annulée.');
}

export async function retirerCollegue(id: string): Promise<void> {
  const { data, error } = await supabase.rpc('retirer_collegue', { p_user: id });
  if (error || !data) throw new Error('Cet accès ne peut pas être retiré.');
}

/* ---------------- Notifications ---------------- */

export interface Notification { id: string; genre: 'a_faire' | 'info'; type: string; titre: string; lien: string; cree_le: string; lue: boolean }

/** Ce qui attend la marque, et l'info des 30 derniers jours (migration 20261207170000). */
export async function lireNotifications(): Promise<Notification[]> {
  const { data, error } = await supabase.rpc('notifications_marque');
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? data as Notification[] : [];
}

export async function marquerNotificationsLues(): Promise<void> {
  await supabase.rpc('marquer_notifications_lues');
}

export async function lireRecapEmail(): Promise<boolean> {
  const { data, error } = await supabase.rpc('mon_recap_email');
  if (error) throw new Error(error.message);
  return data !== false;
}

export async function reglerRecapEmail(oui: boolean): Promise<void> {
  const { error } = await supabase.rpc('regler_recap_email', { p_oui: oui });
  if (error) throw new Error('Le réglage n’a pas pu être enregistré.');
}
