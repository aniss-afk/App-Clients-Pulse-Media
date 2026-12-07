/**
 * Le module `auth/supabase.ts`, version maquette.
 *
 * `vite build --mode maquette` remplace le vrai module par celui-ci
 * (voir vite.config.ts) : mêmes exports, même logique, mais le client
 * est le faux client en mémoire. Rien ne part vers Supabase ni
 * ailleurs. En mode normal, ce fichier n'est importé par personne et
 * n'entre pas dans le build.
 */
import { supabase } from './client';
import type { Invitation as InvitationReelle, Moi as MoiReel } from '../auth/supabase';

export { supabase };
export type Moi = MoiReel;
export type Invitation = InvitationReelle;

/** Se déconnecter : la porte affiche l'écran de connexion, n'importe quel mot de passe rouvre. */
export async function deconnecter(): Promise<void> {
  await supabase.auth.signOut();
  window.location.hash = '#/';
}

export const CONFIDENTIALITE = 'https://bypulsemedia.fr/confidentialite';

export async function moi(): Promise<Moi | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const { data, error } = await supabase.from('profiles').select('id, email, nom, role, client_id').eq('id', session.user.id).maybeSingle();
  if (error) throw error;
  const profil = data as { email?: string; nom?: string; role?: string; client_id?: string } | null;
  const clientId = profil?.client_id ?? null;
  let marque: string | null = null;
  if (clientId) {
    const { data: c } = await supabase.from('clients').select('nom').eq('id', clientId).maybeSingle();
    marque = (c as { nom?: string } | null)?.nom ?? null;
  }
  return {
    id: session.user.id,
    email: profil?.email ?? session.user.email ?? '',
    nom: profil?.nom ?? null,
    role: profil?.role ?? null,
    clientId,
    marque,
  };
}

export function messageErreur(brut: string): string {
  return brut;
}

export class ErreurInvitation extends Error {
  constructor(message: string, readonly code?: string) { super(message); }
}

/* Deux liens d'invitation de démonstration : `#/invitation/nouveau`
   (première venue, on choisit un mot de passe) et
   `#/invitation/existant` (compte déjà inscrit, on accepte l'accès). */
export const verifierInvitation = async (_jeton: string): Promise<Invitation> => ({
  email: 'camille@atelier-sauge.exemple',
  marque: 'Atelier Sauge',
  contact: 'Camille Roux',
  compteExistant: false,
  outils: ['shopify', 'meta', 'google', 'klaviyo'],
});

export const activerInvitation = async (_jeton: string, _motDePasse: string) => ({
  ok: true as const,
  email: 'camille@atelier-sauge.exemple',
});

export const accepterInvitation = async (_jeton: string, _accessToken: string) => ({
  ok: true as const,
  email: 'camille@atelier-sauge.exemple',
});

export async function demanderNouveauMotDePasse(_email: string): Promise<void> {
  /* Rien ne part : la maquette ne connaît pas d'adresse. */
}

/** Maquette : l'invitation part en mémoire, rien n'est envoyé. */
export async function inviterCollegue(email: string): Promise<{ resultat: string; destinataire: string }> {
  return { resultat: 'envoye', destinataire: email.trim().toLowerCase() };
}
