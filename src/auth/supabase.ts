import { createClient } from '@supabase/supabase-js';

/**
 * Le client Supabase de l'espace marque.
 *
 * Même projet que l'espace créateur et que l'espace de gestion : une
 * seule base, une seule table d'identités (`profiles`), un seul jeu de
 * politiques. Ce qu'une marque a le droit de lire est décidé en SQL
 * par `mon_client_id()`, jamais ici — la clé anonyme est publiable par
 * conception, et une requête faite depuis la console du navigateur ne
 * rapporte rien de plus que l'application.
 */
const URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://cnyjtqbjzzgblmxqcbzw.supabase.co';
const CLE =
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNueWp0cWJqenpnYmxteHFjYnp3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgzODExNzEsImV4cCI6MjEwMzk1NzE3MX0.HyI9zHRWAIz0mR12B3-H2jhOCEhafSzYMQfwaGAWlMQ';

/**
 * Chaque espace range sa session sous sa propre clé.
 *
 * Les trois applications parlent au même projet, et la clé de stockage
 * par défaut ne dépend que de la référence du projet : sur une même
 * origine — en local, sur une prévisualisation — elles se marchaient
 * dessus, et se déconnecter d'un côté vidait l'autre.
 */
export const supabase = createClient(URL, CLE, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: 'pulse-marque',
  },
});

/**
 * Se déconnecter, quoi qu'il arrive.
 *
 * `signOut()` révoque le jeton auprès du serveur. Sur une session déjà
 * morte l'appel échoue, la session locale reste, et le bouton n'a l'air
 * de rien faire. Si l'appel échoue, on retire la session locale.
 */
export async function deconnecter(): Promise<void> {
  try {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) throw error;
  } catch {
    try {
      window.localStorage.removeItem('pulse-marque');
    } catch {
      /* Stockage bloqué : il n'y avait rien à vider. */
    }
  }
  window.location.replace('/');
}

/** La politique de confidentialité, servie par le site public. */
export const CONFIDENTIALITE = 'https://bypulsemedia.fr/confidentialite';

export interface Moi {
  id: string;
  email: string;
  nom: string | null;
  role: string | null;
  clientId: string | null;
  /** Le nom de la marque, quand le compte est rattaché à une. */
  marque: string | null;
  /** Une lecture réussie sans fiche est distincte d'un nom vide ou d'une panne. */
  marqueInaccessible?: boolean;
}

/**
 * Qui est connecté, et à quelle marque.
 *
 * On ne se fie pas au rôle : le déclencheur d'inscription pose
 * `client` sur tout nouveau compte, y compris celui d'un créateur.
 * Ce qui ouvre l'espace, c'est le rattachement à une marque —
 * `client_id` — posé par l'agence.
 */
export async function moi(): Promise<Moi | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, nom, role, client_id')
    .eq('id', session.user.id)
    .maybeSingle();
  if (error) throw error;

  const clientId = data?.client_id ?? null;
  let marque: string | null = null;
  let marqueInaccessible = false;
  if (clientId) {
    const { data: c, error: erreurMarque } = await supabase.from('clients').select('nom').eq('id', clientId).maybeSingle();
    marqueInaccessible = !erreurMarque && !c;
    marque = c?.nom ?? null;
  }

  return {
    id: session.user.id,
    email: data?.email ?? session.user.email ?? '',
    nom: data?.nom ?? null,
    role: data?.role ?? null,
    clientId,
    marque,
    marqueInaccessible,
  };
}

/** Traduit les erreurs de Supabase en phrases qu'on peut lire. */
export function messageErreur(brut: string): string {
  const t = brut.toLowerCase();
  if (t.includes('invalid login credentials')) return 'Email ou mot de passe incorrect.';
  if (t.includes('user already registered')) return 'Un compte existe déjà avec cette adresse. Connectez-vous.';
  if (t.includes('password should be at least')) return 'Le mot de passe doit faire au moins 8 caractères.';
  if (t.includes('unable to validate email')) return "Cette adresse n'a pas l'air valide.";
  if (t.includes('rate limit') || t.includes('too many')) return 'Trop de tentatives. Réessayez dans quelques minutes.';
  return brut;
}

/* ---------------- Invitation ---------------- */

export interface Invitation {
  email: string;
  marque: string;
  compteExistant: boolean;
  /** Le contact saisi par l'agence, pour accueillir par le prénom. */
  contact?: string;
  /** Les outils que l'agence demande de relier. */
  outils?: string[];
  /** Invité par un collègue : ni société ni outils à renseigner. */
  collegue?: boolean;
}

export class ErreurInvitation extends Error {
  constructor(message: string, readonly code?: string) { super(message); }
}

async function invitation<T>(corps: Record<string, unknown>, accessToken?: string): Promise<T> {
  const r = await fetch(`${URL}/functions/v1/inviter-client`, {
    method: 'POST',
    headers: { apikey: CLE, Authorization: `Bearer ${accessToken ?? CLE}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corps),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErreurInvitation(d.erreur ?? `Erreur ${r.status}`, d.code);
  return d as T;
}

/** À qui appartient ce lien, ou pourquoi il ne vaut plus rien. */
export const verifierInvitation = (jeton: string) =>
  invitation<Invitation>({ action: 'verifier', jeton });

/** Le mot de passe choisi : le compte est créé et rattaché à la marque. */
export const activerInvitation = (jeton: string, motDePasse: string) =>
  invitation<{ ok: true; email: string }>({ action: 'activer', jeton, motDePasse });

/** Le titulaire confirme l'invitation avec sa propre session. */
export const accepterInvitation = (jeton: string, accessToken: string) =>
  invitation<{ ok: true; email: string }>({ action: 'activer', jeton }, accessToken);

/** Envoie le lien pour choisir un nouveau mot de passe. La réponse est
    la même que le compte existe ou non. */
export async function demanderNouveauMotDePasse(email: string): Promise<void> {
  const r = await fetch(`${URL}/functions/v1/mot-de-passe-oublie`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, espace: 'clients' }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erreur ?? `Erreur ${r.status}`);
}

/** Inviter un collègue dans l'espace de la marque : il reçoit un lien unique. */
export async function inviterCollegue(email: string): Promise<{ resultat: string; destinataire: string }> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new ErreurInvitation('Connectez-vous pour inviter un collègue.');
  return invitation({ action: 'collegue', email }, session.access_token);
}
