import { useEffect, useState } from 'react';
import { supabase } from '../auth/supabase';
import { jourUTC } from '../services/mesures';

/** Shopify publie un signal privé sans montant. La relecture du même agrégat
 * alimente les KPI et les graphiques sans juxtaposer deux chiffres d'affaires. */
export function useJourUTC() {
  const [date, changer] = useState(() => jourUTC());
  useEffect(() => {
    const miseAJour = () => changer(jourUTC());
    const timer = window.setInterval(miseAJour, 15000);
    window.addEventListener('focus', miseAJour);
    document.addEventListener('visibilitychange', miseAJour);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', miseAJour);
      document.removeEventListener('visibilitychange', miseAJour);
    };
  }, []);
  return date;
}

export function useSignalVentes(client: string | null | undefined, relire: () => Promise<void>) {
  useEffect(() => {
    if (!client) return;
    let actif = true;
    let minuteur: number | undefined;
    let abonne = false;
    function reveil() {
      if (!actif || document.hidden) return;
      window.clearTimeout(minuteur);
      minuteur = window.setTimeout(() => { if (actif) void relire(); }, 160);
    }
    const canal = supabase.channel?.('ventes:' + client, { config: { private: true } })
      .on('broadcast', { event: 'ventes' }, reveil)
      .subscribe((statut) => {
        if (!actif) return;
        abonne = statut === 'SUBSCRIBED';
        if (abonne) reveil();
      });
    // Rattrapage si le signal n'arrive pas. Le hook useReleve gère le focus.
    let prochain = Date.now() + 60000;
    const secours = window.setInterval(() => {
      if (!abonne || Date.now() >= prochain) {
        prochain = Date.now() + 60000;
        reveil();
      }
    }, 15000);
    window.addEventListener('online', reveil);
    return () => {
      actif = false;
      window.clearTimeout(minuteur);
      window.clearInterval(secours);
      window.removeEventListener('online', reveil);
      if (canal) void supabase.removeChannel(canal);
    };
  }, [client, relire]);
}
