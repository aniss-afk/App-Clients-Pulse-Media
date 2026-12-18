import { supabase } from '../auth/supabase';

export interface TunnelMarque {
  appareil: 'mobile' | 'ordinateur' | 'tablette';
  visites: number;
  paniers: number;
  paiements: number;
  commandes: number;
  jours: number;
  source: 'shopify' | 'pixel' | 'mixte';
}

export interface Agregats {
  tunnel: TunnelMarque[];
  tunnel_avant: TunnelMarque[];
  jours_tunnel: number;
  jours_tunnel_avant: number;
  retention: {
    acheteurs: number;
    recurrents: number;
    commandes: number;
    commandes_recurrentes: number;
    ca_recurrent: number;
    delai_median_jours: number | null;
  } | null;
  canaux: { canal: string; commandes: number; nouveaux: number }[];
  pages: { page: string; sessions: number; achats: number }[];
  recherches: { terme: string; nombre: number }[];
  regard: { page: string; vues: number; atteint_25: number; atteint_50: number; atteint_75: number; atteint_90: number }[];
}

/** Les dates reprennent la fenêtre de la vue. La base détermine seule la marque autorisée. */
export async function lireAgregats(debut: string, fin: string): Promise<Agregats> {
  const { data, error } = await supabase.rpc('agregats_marque', { p_debut: debut, p_fin: fin });
  if (error || !data) throw new Error('Agrégats indisponibles.');
  return data as Agregats;
}
