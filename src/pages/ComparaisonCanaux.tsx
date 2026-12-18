import { Link } from 'react-router-dom';
import { Mail, MousePointer2, ChevronRight, Globe } from 'lucide-react';
import { euro, nombre } from '../lib';
import './comparaison-canaux.css';

import { valeurCanal, type CanalMesure, type Indicateur } from '../services/tradeMesures';
const taux = (v: number, total: number) =>
  total > 0 ? (v / total).toLocaleString('fr-FR', { style: 'percent', maximumFractionDigits: 1 }) : '—';
const arrondi = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const prix = (n: number) => euro(Math.round(n * 100) / 100);

function IconeCanal({ nom }: { nom: string }) {
  if (nom === 'Meta')
    return (
      <svg aria-hidden="true" width="21" height="19" viewBox="0 0 24 20" fill="none">
        <path
          d="M12 9.3C14 6.1 15.6 3.7 18 3.7C21.2 3.7 23 10.1 22.8 13.7C22.7 15.3 21.9 16.4 20.2 16.4C15.9 16.4 12.5 3.7 6.5 3.7C3.6 3.7 1.3 9.5 1.3 13.3C1.3 15.2 2.2 16.4 4 16.4C7.2 16.4 9.4 11.6 12 7.6"
          stroke="#1469E9"
          strokeWidth="2.55"
          strokeLinecap="round"
        />
      </svg>
    );
  if (nom === 'Google')
    return (
      <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24">
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5 5 0 0 1-2.2 3.31v2.77h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.77A6.6 6.6 0 0 1 5.75 14.1H2.07v2.85A11 11 0 0 0 12 23Z"
        />
        <path fill="#FBBC05" d="M5.75 14.1a6.5 6.5 0 0 1 0-4.2V7.04H2.07a11 11 0 0 0 0 9.92Z" />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.07.56 4.21 1.65l3.15-3.15A10.58 10.58 0 0 0 12 1a11 11 0 0 0-9.93 6.04L5.75 9.9A6.6 6.6 0 0 1 12 5.38Z"
        />
      </svg>
    );
  return nom === 'E-mail' ? (
    <Mail size={17} />
  ) : nom === 'Accès direct' ? (
    <MousePointer2 size={17} />
  ) : (
    <Globe size={17} />
  );
}

export function ComparaisonCanaux({
  canaux,
  indicateur,
  famille,
  lien,
  tableau,
}: {
  canaux: CanalMesure[];
  indicateur: Indicateur;
  famille: string;
  lien: (canal: string) => string;
  tableau: boolean;
}) {
  const rendement = indicateur === 'rendement',
    conversion = indicateur === 'conversion';
  const parCarte = rendement || indicateur === 'cartes';
  const titre = {
    arrivees: 'Part des arrivées',
    leads: 'Part des leads',
    acquis: 'Part des lots réglés',
    cartes: 'Part des ' + (famille === 'Cartes' ? 'cartes' : famille),
    depense: 'Part des dépenses',
    rendement: famille + ' / 100 € de pub',
    conversion: 'Lead → lot réglé',
  }[indicateur];
  const mesure = (c: CanalMesure) => valeurCanal(c, indicateur);
  const maximum = Math.max(...canaux.map((c) => mesure(c) ?? 0), 0);
  const base = conversion ? 1 : rendement ? maximum : canaux.reduce((n, c) => n + (mesure(c) ?? 0), 0);
  const pubSeule = canaux.every((c) => c.leads == null);
  const longueur = (n: number | null) => (n == null ? '—' : nombre(n));
  const montant = (n: number | null) => (n == null ? '—' : prix(n));
  const donnees: Record<string, (c: CanalMesure) => string> = {
    Arrivées: (c) => longueur(c.arrivees),
    Dépenses: (c) => montant(c.depense),
    Leads: (c) => longueur(c.leads),
    'Lots réglés': (c) => longueur(c.acquis),
    Conversion: (c) => (c.acquis != null && c.leads != null ? taux(c.acquis, c.leads) : '—'),
    CPL: (c) => montant(c.cpl),
    CAC: (c) => montant(c.cac),
    Nouveaux: (c) => longueur(c.nouveaux),
    [famille]: (c) => longueur(c.cartes),
    'Pour 100 €': (c) => (c.rendement != null ? arrondi(c.rendement) : '—'),
    'Jours relevés': (c) => nombre(c.couverture),
  };
  const colonnes = (
    pubSeule
      ? canaux.some((c) => c.arrivees != null)
        ? ['Arrivées', 'Dépenses']
        : ['Dépenses', 'Jours relevés']
      : tableau
        ? [
            'Arrivées',
            'Dépenses',
            'Leads',
            'CPL',
            'Lots réglés',
            'Nouveaux',
            'CAC',
            famille,
            'Pour 100 €',
            'Conversion',
          ]
        : indicateur === 'arrivees'
          ? ['Arrivées', 'Leads', 'Lots réglés', 'Dépenses']
          : parCarte
            ? ['Dépenses', famille, 'Lots réglés', 'CAC']
            : [
                'Leads',
                'Lots réglés',
                conversion || indicateur === 'depense' ? 'Dépenses' : 'Conversion',
                'CPL',
                'CAC',
              ]
  ).filter((nom) => canaux.some((c) => donnees[nom](c) !== '—'));
  return (
    <div
      className={
        'pm-rank ' +
        (tableau ? 'pm-rank-table ' : '') +
        (pubSeule ? 'pm-only-spend ' : '') +
        (parCarte ? 'pm-rank-cards' : '')
      }
      data-cols={colonnes.length}
      style={{ '--chiffres': colonnes.length } as React.CSSProperties}
    >
      <div className="pm-rank-head">
        <div>Canal</div>
        {!tableau && <div>{titre}</div>}
        {colonnes.map((n) => (
          <div key={n}>{n}</div>
        ))}
      </div>
      {canaux.map((c) => {
        const n = mesure(c);
        const valeur = n == null || !base ? '—' : rendement ? arrondi(n) : taux(n, base);
        const contenu = (
          <>
            <div className="pm-channel">
              <i>
                <IconeCanal nom={c.nom} />
              </i>
              {c.nom}
            </div>
            {!tableau && (
              <div className="pm-rank-plot">
                <div className="pm-axis" aria-hidden="true">
                  {n != null && base > 0 && <div style={{ width: Math.min(100, (n / base) * 100) + '%' }} />}
                </div>
                <b>
                  <span className="sr-only">{titre} </span>
                  {valeur}
                </b>
              </div>
            )}
            {colonnes.map((nom) => (
              <div className="pm-rank-cell" key={nom}>
                <span>{nom}</span>
                {donnees[nom](c)}
              </div>
            ))}
            {c.filtre && <ChevronRight className="pm-rank-next" size={14} aria-hidden="true" />}
          </>
        );
        const leader = maximum > 0 && n === maximum;
        return c.filtre ? (
          <Link key={c.nom} data-leader={leader} to={lien(c.filtre)} className="pm-rank-row">
            {contenu}
          </Link>
        ) : (
          <div key={c.nom} data-leader={leader} className="pm-rank-row">
            {contenu}
          </div>
        );
      })}
    </div>
  );
}

export function Repartition({ lignes }: { lignes: [string, number, string][] }) {
  const total = lignes.reduce((n, [, v]) => n + v, 0);
  return (
    <div className="pm-mix">
      <div className="pm-sum" aria-hidden="true">
        {lignes.map(([nom, v]) => (
          <i key={nom} style={{ flex: v }} />
        ))}
      </div>
      {lignes.map(([nom, v, label]) => (
        <div className="pm-mix-row" key={nom}>
          <i aria-hidden="true" />
          <span>{nom}</span>
          <small>{taux(v, total)}</small>
          <b>{label}</b>
        </div>
      ))}
    </div>
  );
}
