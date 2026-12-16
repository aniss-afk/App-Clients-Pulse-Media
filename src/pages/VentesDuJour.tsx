import { useEffect, useState } from 'react';
import { supabase } from '../auth/supabase';
import { euro, nombre } from '../lib';

type Jour = { date: string; ca: number; commandes: number; maj_le: string };
type Etat = { client: string; jour: Jour | null; erreur: boolean };
const utc = () => new Date().toISOString().slice(0, 10);

// Les rapports restent sur les jours clos. La comptabilité du jour suit l'UTC
// de publier_ca_jour_en_cours. Le signal privé ne transporte aucun montant.
export function VentesDuJour({ client }: { client: string }) {
  const [etat, afficher] = useState<Etat | null>(null);
  useEffect(() => {
    let actif = true;
    let version = 0;
    let minuteur: number;
    let connecte = false;
    async function lire() {
      if (!actif || document.hidden) return;
      const demande = ++version;
      const date = utc();
      try {
        const { data, error } = await supabase.from('ca_jour')
          .select('date,ca,commandes,maj_le').eq('client_id', client)
          .eq('date', date).eq('provisoire', true).maybeSingle();
        if (!actif || demande !== version || date !== utc()) return;
        if (error) throw error;
        if (data && (data.ca == null || data.commandes == null || !Number.isFinite(Number(data.ca))
          || !Number.isInteger(data.commandes) || !Number.isFinite(Date.parse(data.maj_le)))) throw Error();
        afficher({ client, jour: data ? { ...data, ca: Number(data.ca) } : null, erreur: false });
      } catch {
        if (actif && demande === version) afficher({ client, jour: null, erreur: true });
      }
    }
    function reveil() {
      clearTimeout(minuteur);
      if (actif && !document.hidden) minuteur = window.setTimeout(lire, 160);
    }
    const canal = supabase.channel?.('ventes:' + client, { config: { private: true } })
      .on('broadcast', { event: 'ventes' }, reveil)
      .subscribe((statut) => {
        if (!actif) return;
        connecte = statut === 'SUBSCRIBED';
        if (connecte) reveil();
      });
    void lire();
    // Rattrapage en cas de perte du WebSocket, et au changement de jour.
    let prochain = Date.now() + 60000;
    let date = utc();
    const secours = window.setInterval(() => {
      if (date !== utc() || !connecte || Date.now() >= prochain) {
        date = utc();
        prochain = Date.now() + 60000;
        reveil();
      }
    }, 15000);
    window.addEventListener('focus', reveil);
    window.addEventListener('online', reveil);
    document.addEventListener('visibilitychange', reveil);
    return () => {
      actif = false;
      clearTimeout(minuteur);
      clearInterval(secours);
      window.removeEventListener('focus', reveil);
      window.removeEventListener('online', reveil);
      document.removeEventListener('visibilitychange', reveil);
      if (canal) void supabase.removeChannel(canal);
    };
  }, [client]);

  const courant = etat?.client === client ? etat : null;
  const jour = courant?.jour?.date === utc() ? courant.jour : null;
  const date = new Date().toLocaleDateString('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'short' });
  return (
    <section aria-label="Ventes du jour" className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-box border border-line bg-paper px-4 py-3 text-sm print:hidden">
      <div className="mr-auto">
        <h2 className="font-medium">Shopify · {date} UTC</h2>
        <p className="text-xs text-ink-muted">Journée en cours, hors période sélectionnée</p>
      </div>
      <div role="status" className="flex flex-wrap items-center gap-x-5 gap-y-1 tabular-nums">
        {jour ? <>
          <span>CA net <b className="font-semibold">{euro(jour.ca)}</b></span>
          <span>{nombre(jour.commandes)} commande{jour.commandes === 1 ? '' : 's'}</span>
          <span className="text-xs text-ink-muted">Relevé à {new Date(jour.maj_le).toLocaleTimeString('fr-FR')}</span>
        </> : <span className="text-ink-muted">{!courant ? 'Chargement…' : courant.erreur ? 'Relevé indisponible' : 'Premier relevé en attente'}</span>}
      </div>
    </section>
  );
}
