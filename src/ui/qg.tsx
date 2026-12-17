import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { LOGO_LETTRES, LOGO_POINT, LOGO_VUE } from '../../packages/charte/logoPulse';
import { cn } from '../lib';

/**
 * Les pièces de l'espace marques, reprises de la vue d'ensemble du QG :
 * cartes blanches arrondies sur fond gris, un titre par carte, des
 * lignes séparées par un filet, des écarts en pastilles.
 */

export function Monogramme() {
  return <svg viewBox="0 0 840 820" aria-label="Pulse Media" role="img" className="pm-signe hidden h-6 w-6">
    <svg viewBox="0 0 605 810" width="605" height="810" overflow="hidden"><path d={LOGO_LETTRES} fill="currentColor" /></svg>
    <path d={LOGO_POINT} transform="translate(-5240 0)" className="fill-red" />
  </svg>;
}

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox={LOGO_VUE} className={cn('h-5 w-auto text-ink', className)} role="img" aria-label="Pulse Media">
      <path d={LOGO_LETTRES} fill="currentColor" />
      <path d={LOGO_POINT} className="fill-red" />
    </svg>
  );
}

export function Bloc({ titre, action, children, className }: { titre: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-3 rounded-card bg-paper p-5 sm:px-[22px]', className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-lg font-medium tracking-[-0.01em]">{titre}</h2>
        {action && <div className="ml-auto flex items-center gap-2">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** Deux colonnes, la grande à gauche (2/3 + 1/3) ou à droite (1/3 + 2/3). */
export function Rangee({ sens = 'gauche', children }: { sens?: 'gauche' | 'droite'; children: ReactNode }) {
  return (
    <div className={cn('grid min-w-0 gap-4 empty:hidden [&>*:only-child]:col-span-full', sens === 'gauche' ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]')}>
      {children}
    </div>
  );
}

/** Un écart en % de la valeur d'avant, en pastille : rouge quand ça va mal. */
export function Ecart({ valeur, inverse = false, suffixe }: { valeur: number | null; inverse?: boolean; suffixe?: string }) {
  if (valeur === null || !Number.isFinite(valeur)) return null;
  const r = Math.round(valeur);
  const mauvais = inverse ? r > 0 : r < 0;
  return (
    <span className={cn('whitespace-nowrap rounded-pill px-2 py-px text-xs font-medium tabular-nums', mauvais ? 'bg-red-pale text-red-ink' : r === 0 ? 'bg-inset text-ink-muted' : 'bg-vert-pale text-vert')}>
      {r > 0 ? '+' : r < 0 ? '−' : ''}{Math.abs(r)} %{suffixe ? ` ${suffixe}` : ''}
    </span>
  );
}

export const ecartPct = (maintenant: number | null, avant: number | null) =>
  maintenant === null || avant === null || avant === 0 ? null : ((maintenant - avant) / avant) * 100;

export interface Chiffre { libelle: string; valeur: string; sous?: string; ecart?: number | null; inverse?: boolean }

export function Chiffres({ items }: { items: Chiffre[] }) {
  return (
    <div data-kpis="" role="region" aria-label="Chiffres clés" tabIndex={0}
      className="grid min-w-0 max-w-full snap-x grid-flow-col auto-cols-[minmax(min(78%,182px),1fr)] gap-2.5 overflow-x-auto overscroll-x-contain pb-1 print:grid-flow-row print:grid-cols-3 print:overflow-visible">
      {items.map((c) => (
        <div key={c.libelle} className="min-w-0 snap-start rounded-card bg-paper px-4 py-3.5 last:snap-end">
          <p className="text-sm text-ink-muted">{c.libelle}</p>
          <div className="flex flex-wrap items-center gap-x-1.5">
            <span className="break-words text-[clamp(21px,1.65vw,26px)] font-bold leading-tight tracking-[-0.02em] tabular-nums">{c.valeur}</span>
            <Ecart valeur={c.ecart ?? null} inverse={c.inverse} />
          </div>
          {c.sous && <p className="text-sm text-ink-muted tabular-nums">{c.sous}</p>}
        </div>
      ))}
    </div>
  );
}

/** Une étiquette d'état : noire pour un geste attendu, orange quand ça presse, rouge quand ça ne va pas. */
export function Etiquette({ ton = 'noir', children }: { ton?: 'noir' | 'orange' | 'rouge' | 'gris'; children: ReactNode }) {
  const tons = { noir: 'bg-ink text-paper', orange: 'bg-warning-bg text-warning', rouge: 'bg-red-pale text-red-ink', gris: 'bg-inset text-ink-muted' };
  return <span className={cn('whitespace-nowrap rounded-pill px-2.5 py-0.5 text-xs font-medium', tons[ton])}>{children}</span>;
}

export function Lignes({ children }: { children: ReactNode }) {
  return <div className="flex flex-col divide-y divide-line">{children}</div>;
}

export function Ligne({ titre, sous, fin, vers, avant }: { titre: ReactNode; sous?: ReactNode; fin?: ReactNode; vers?: string; avant?: ReactNode }) {
  const corps = (
    <>
      {avant}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{titre}</span>
        {sous && <span className="block text-sm text-ink-faint">{sous}</span>}
      </span>
      {(fin || vers) && (
        <span className="flex flex-none items-center gap-2 text-sm text-ink-muted tabular-nums">
          {fin}
          {vers && <ChevronRight className="h-[18px] w-[18px]" strokeWidth={1.7} aria-hidden />}
        </span>
      )}
    </>
  );
  const classe = 'flex items-center gap-3 py-3 first:pt-1';
  return vers ? <Link to={vers} className={cn(classe, 'hover:text-ink')}>{corps}</Link> : <div className={classe}>{corps}</div>;
}

/** Un seul message par vue sans contenu, sans cadre. */
export function Vide({ children }: { children: ReactNode }) {
  return <p role="status" className="max-w-prose py-4 text-[15px] leading-relaxed text-ink-muted">{children}</p>;
}

export interface Alerte { titre: string; texte: string; vers: string; action: string }

/** Le bandeau rouge des alertes, comme celui du QG : il n'apparaît que s'il y a une alerte. */
export function BandeauAlertes({ alertes, index, onIndex }: { alertes: Alerte[]; index: number; onIndex: (i: number) => void }) {
  if (!alertes.length) return null;
  const a = alertes[index % alertes.length];
  const pas = (d: number) => onIndex((index + d + alertes.length) % alertes.length);
  const bouton = 'grid h-7 w-7 place-items-center rounded-pill bg-paper/15 text-paper hover:bg-paper/25';
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-box bg-red py-2 pl-4 pr-2 text-sm text-paper">
      <b className="font-bold">{a.titre}</b>
      <span className="order-last w-full sm:order-none sm:w-auto sm:min-w-0 sm:flex-1">{a.texte}</span>
      <span className="ml-auto flex items-center gap-1.5">
        {alertes.length > 1 && (
          <>
            <button type="button" className={bouton} onClick={() => pas(-1)} aria-label="Alerte précédente"><ChevronLeft className="h-4 w-4" aria-hidden /></button>
            <span className="text-[13px] tabular-nums">{(index % alertes.length) + 1} / {alertes.length}</span>
            <button type="button" className={bouton} onClick={() => pas(1)} aria-label="Alerte suivante"><ChevronRight className="h-4 w-4" aria-hidden /></button>
          </>
        )}
        <Link to={a.vers} className="rounded-pill bg-paper/15 px-3.5 py-1.5 hover:bg-paper/25">{a.action}</Link>
      </span>
    </div>
  );
}

export function Titre({ titre, sous, action }: { titre: string; sous?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[clamp(24px,2.1vw,30px)] font-medium leading-tight tracking-[-0.02em]">{titre}</h1>
        {sous && <p className="mt-1 text-sm text-ink-faint">{sous}</p>}
      </div>
      {action}
    </div>
  );
}

export const CHAMP = 'w-full rounded-box border border-line-strong bg-paper px-3 py-2.5 text-[16px] text-ink outline-none focus:border-ink read-only:bg-inset read-only:text-ink-muted placeholder:text-ink-faint';

export function Champ({ libelle, plein = false, children, aide }: { libelle: string; plein?: boolean; children: ReactNode; aide?: ReactNode }) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5 text-sm text-ink-muted', plein && 'sm:col-span-2')}>
      {libelle}
      {children}
      {aide && <span className="text-xs text-ink-faint">{aide}</span>}
    </label>
  );
}
