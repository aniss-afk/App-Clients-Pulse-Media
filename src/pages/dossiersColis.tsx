import { useState } from 'react';
import { HelpCircle, Clock, Copy, PackageCheck, TicketX, Truck } from 'lucide-react';
import type { Colis, Fiche } from '../services/trade';
import { lotSuivi } from '../services/tradeMesures';
import { date } from './dossiersMetier';

type Lot = NonNullable<ReturnType<typeof lotSuivi>>;

export function Copier({ texte }: { texte: string }) {
  const [etat, modifier] = useState('');
  return (
    <button
      className="df-text"
      aria-label={'Copier ' + texte}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texte);
          modifier('Copié');
        } catch {
          modifier('Copie indisponible');
        }
        window.setTimeout(() => modifier(''), 1800);
      }}
    >
      {texte} {etat || <Copy size={14} />}
    </button>
  );
}

export function BilanColis({ lot, declare }: { lot: Lot; declare: boolean }) {
  const { livres, transit, total, attente, anomalies } = lot;
  return (
    <div className="df-colis-bilan">
      <b>{livres} colis {livres > 1 ? 'livrés' : 'livré'} sur {total}</b>
      <div className="df-colis-barre" aria-hidden="true">
        <span style={{ width: (100 * livres / total) + '%' }} />
        <span style={{ width: (100 * transit / total) + '%' }} />
      </div>
      {!lot.complet && <small>{[
        transit && transit + ' en transit',
        attente && attente + (declare ? ' sans scan' : ' en attente de dépôt'),
        anomalies && anomalies + ' à vérifier',
      ].filter(Boolean).join(' · ')}</small>}
    </div>
  );
}

const etats = {
  attente: ['Dépôt attendu', Clock],
  depose: ['En transit', Truck],
  livre: ['Livré', PackageCheck],
  annule: ['Étiquette annulée', TicketX],
  inconnu: ['Suivi à vérifier', HelpCircle],
} as const;

function LigneColis({ colis, declare }: { colis: Colis; declare: boolean }) {
  const [libelle, Icone] = colis.etat && Object.prototype.hasOwnProperty.call(etats, colis.etat)
    ? etats[colis.etat] : etats.inconnu;
  const scan = colis.dernierScanLe ?? colis.scanLe;
  const controle = !scan && colis.controleLe;
  return (
    <li data-etat={colis.etat}>
      <div>
        <b>Colis {colis.rang}</b> · {colis.plafond && 'jusqu’à '}{colis.nombre.toLocaleString('fr-FR')} {colis.nombre > 1 ? 'cartes' : 'carte'}
        <Copier texte={colis.suivi} />
      </div>
      <div>
        <b><Icone size={16} aria-hidden />{declare && colis.etat === 'attente' ? 'En attente de scan' : libelle}</b>
        {scan && <small>Dernier scan · {date(scan)}</small>}
        {controle && <small>Vérifié le {date(controle)}</small>}
      </div>
    </li>
  );
}

export function SuiviColis({ d, lot }: { d: Fiche; lot: Lot }) {
  return (
    <>
      <BilanColis lot={lot} declare={!!d.depotDeclare} />
      <ol className="df-colis-liste" aria-label="Suivi de chaque colis">
        {lot.colis.map((c) => <LigneColis key={c.rang} colis={c} declare={!!d.depotDeclare} />)}
      </ol>
      {!d.recu && lot.anomalies > 0 && <p>Vérifiez les numéros concernés dans Sendcloud avant de contacter le vendeur.</p>}
    </>
  );
}
