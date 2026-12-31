import { BellOff, MessageCircleQuestion } from 'lucide-react';
import type { Fiche } from '../services/trade';
import { date } from './dossiersMetier';

// Réponses à « Qu’est-ce qui te bloque ? », envoyées par le vendeur en un clic.
export const raisons: Record<string, string> = {
  temps: 'Pas encore eu le temps',
  imprimante: 'Pas d’imprimante',
  depot: 'Point de dépôt trop loin',
  prix: 'Doute sur le prix',
  confiance: 'N’ose pas envoyer ses cartes',
  avis: 'A changé d’avis',
  autre: 'Autre chose',
};
export const libelleReponse = (d: Fiche) => d.reponse && (raisons[d.reponse.raison] ?? raisons.autre);

export function LigneReponse({ d }: { d: Fiche }) {
  if (!d.reponse || d.etape !== 'attente') return null;
  return (
    <small className="df-reponse-ligne">
      <MessageCircleQuestion size={13} />
      {d.reponse.arret ? 'N’enverra pas ses cartes' : libelleReponse(d)}
      {d.reponse.doute && ' · à confirmer'}
    </small>
  );
}

export function ReponseBlocage({ d }: { d: Fiche }) {
  if (!d.reponse) return null;
  return (
    <section className="df-reponse" aria-label="Ce qui bloque le vendeur">
      <small>Ce qui le bloque · {date(d.reponse.date)}</small>
      <b>{libelleReponse(d)}</b>
      {d.reponse.message && <p>« {d.reponse.message} »</p>}
      {d.reponse.arret && <small><BellOff size={13} />A demandé l’arrêt des rappels</small>}
      {d.reponse.doute && <small>À confirmer : plusieurs réponses ouvertes d’affilée depuis l’e-mail.</small>}
    </section>
  );
}

export function BilanReponses({ ds, actif, choisir }: { ds: Fiche[]; actif: boolean; choisir: () => void }) {
  const reponses = ds.filter((d) => d.reponse);
  if (!reponses.length) return null;
  const compte = Object.entries(raisons)
    .map(([cle, titre]) => [titre, reponses.filter((d) => libelleReponse(d) === raisons[cle]).length] as const)
    .filter(([, n]) => n)
    .sort((a, b) => b[1] - a[1]);
  return (
    <section className="df-bilan" aria-label="Ce qui bloque les vendeurs">
      <b>Ce qui bloque les vendeurs</b>
      <ul>{compte.map(([titre, n]) => <li key={titre}>{titre} <b>{n}</b></li>)}</ul>
      <button className="df-text" type="button" aria-pressed={actif} onClick={choisir}>
        {actif ? 'Revenir aux dossiers en cours' : 'Voir ' + (reponses.length > 1 ? 'les ' + reponses.length + ' réponses' : 'la réponse')}
      </button>
    </section>
  );
}
