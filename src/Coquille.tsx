import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { BarChart3, Clapperboard, LayoutGrid, LogOut, Menu as IconeMenu, Plug, Route, Users, X } from 'lucide-react';
import { DonneesProvider, useDonnees } from './donnees';
import { deconnecter } from './auth/supabase';
import { useMoi } from './auth/Porte';
import { aRelierParLaMarque } from './services/blocs';
import { lireOutils } from './services/vue';
import { Logo, Monogramme } from './ui/qg';
import { Cloche } from './ui/Cloche';
import { cn } from './lib';

/**
 * La coquille de l'espace marques, sur le modèle du QG : un menu gris à
 * gauche (logo, marque, pages, compte en pied), le contenu dans un
 * panneau gris où se posent les cartes blanches. Sous md, comme au QG :
 * une barre fixe (logo, cloche, « Menu ») et le menu des pages dans un
 * tiroir à gauche.
 */

function Pastille({ n }: { n: number }) {
  if (!n) return null;
  return <span className="ml-auto rounded-pill bg-red px-[7px] text-xs font-bold leading-5 text-paper tabular-nums">{n}</span>;
}

function Menu({ tiroir = false, onFermer }: { tiroir?: boolean; onFermer?: () => void }) {
  const moi = useMoi();
  const { creations, briefs, profils, marque, suivi } = useDonnees();
  const createurs = marque?.optionCreateurs === true;
  const [outilsAFaire, setOutilsAFaire] = useState(0);
  const { pathname, search } = useLocation();
  const periode = new URLSearchParams(search).get('periode');
  useEffect(() => {
    let actif = true;
    const lire = () => void lireOutils().then(l => {
      if (actif) setOutilsAFaire(l.filter(aRelierParLaMarque).length);
    }).catch(() => { if (actif) setOutilsAFaire(0); });
    lire();
    window.addEventListener('pulse:outils', lire);
    return () => { actif = false; window.removeEventListener('pulse:outils', lire); };
  }, [pathname]);

  const aValider = creations.filter((c) => c.statut === 'a_valider').length + briefs.filter((b) => b.statut === 'a_valider').length;
  const aTrancher = profils.filter((p) => p.etape === 'chez_client' && p.choix === null).length;
  const nom = moi?.marque ?? 'Mon espace';
  const pages = [
    { vers: '/', nom: 'Vue d’ensemble', Icone: LayoutGrid, n: 0, fin: true },
    { vers: '/performance', nom: 'Performances', Icone: BarChart3, n: 0 },
    { vers: '/creations', nom: 'Créations', Icone: Clapperboard, n: aValider },
    { vers: '/createurs', nom: 'Créateurs', Icone: Users, n: aTrancher },
    { vers: '/suivi', nom: 'Suivi', Icone: Route, n: suivi.filter(l => l.statut === 'ouverte').length },
    { vers: '/outils', nom: 'Vos outils', Icone: Plug, n: outilsAFaire },
  ].filter((p) => createurs || p.vers !== '/createurs');
  const lien = ({ isActive }: { isActive: boolean }) =>
    cn('group flex flex-none items-center gap-3 whitespace-nowrap rounded-box px-3 py-2.5 font-medium',
      tiroir && 'min-h-11',
      isActive ? 'bg-paper text-ink [&_svg]:text-red' : 'text-ink-muted hover:text-ink');

  /* Au tiroir, le menu prend la forme du bureau (colonne, pied de compte) ; à partir de md, il est la colonne de gauche. */
  return (
    <aside className={cn('print:hidden min-w-0 rounded-card bg-inset',
      tiroir ? 'flex h-full flex-col gap-1.5 rounded-none px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))]'
        : 'hidden pm-rail md:flex md:sticky md:top-4 md:h-[calc(100svh-32px)] md:flex-col md:flex-nowrap md:items-stretch md:gap-1.5 md:rounded-panel md:px-3 md:py-4')}>
      <div className="pm-entete flex items-center gap-2 px-2.5 py-1 md:pb-3.5">
        <Monogramme />
        <Logo className="h-[16px]" />
        {tiroir
          ? <button type="button" onClick={onFermer} aria-label="Fermer le menu" title="Fermer" className="ml-auto grid h-10 w-10 place-items-center rounded-pill text-ink-muted hover:bg-paper hover:text-ink"><X className="h-[18px] w-[18px]" strokeWidth={1.7} aria-hidden /></button>
          : <Cloche className="md:ml-auto" createurs={createurs} />}
      </div>
      <div className={cn('flex items-center gap-2.5 rounded-box border border-line bg-paper px-3 py-2 font-medium md:ml-0 md:mb-2.5', tiroir && 'mb-2.5')}>
        <span className="grid h-[26px] w-[26px] flex-none place-items-center rounded-lg bg-ink text-xs font-bold text-paper">{nom.slice(0, 2).toUpperCase()}</span>
        <span className="truncate">{nom}</span>
      </div>
      <nav aria-label="Pages" className={cn('flex w-full gap-1 md:min-h-0 md:flex-col md:overflow-y-auto', tiroir && 'min-h-0 flex-col overflow-y-auto')}>
        {pages.map((p) => (
          <NavLink key={p.vers} to={periode && ['/', '/performance'].includes(p.vers) ? p.vers + '?periode=' + encodeURIComponent(periode) : p.vers}
            aria-label={p.nom + (p.n ? ' (' + p.n + ')' : '')} onClick={e => { if (e.detail) e.currentTarget.blur(); onFermer?.(); }} end={p.fin} className={lien}>
            <p.Icone className="h-[18px] w-[18px] flex-none" strokeWidth={1.7} aria-hidden />
            {p.nom}
            <Pastille n={p.n} />
          </NavLink>
        ))}
      </nav>
      <div className="pm-profil mt-auto flex items-center gap-1 border-t border-line-strong px-1 pt-3.5">
        <NavLink to="/reglages" aria-label="Réglages" onClick={onFermer} className={({ isActive }) => cn('flex min-w-0 flex-1 items-center gap-2.5 rounded-box px-1.5 py-1.5 text-sm', isActive && 'bg-paper')}>
          <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-pill bg-paper text-[12.5px] font-bold text-ink-muted">
            {(moi?.nom ?? moi?.email ?? '?').slice(0, 2).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate">{moi?.nom ?? moi?.email}</span>
            <span className="block text-[12.5px] text-ink-faint">Réglages</span>
          </span>
        </NavLink>
        <button type="button" onClick={() => void deconnecter()} title="Se déconnecter" aria-label="Se déconnecter" className={cn('grid h-[34px] w-[34px] flex-none place-items-center rounded-pill text-ink-muted hover:bg-paper hover:text-ink', tiroir && 'h-10 w-10')}>
          <LogOut className="h-[17px] w-[17px]" strokeWidth={1.7} aria-hidden />
        </button>
      </div>
    </aside>
  );
}

/** Sous md : la barre fixe et le tiroir des pages (un <dialog> modal : Échap et clic sur le fond le ferment). */
function BarreMobile() {
  const { marque } = useDonnees();
  const [ouvert, setOuvert] = useState(false);
  const dialogue = useRef<HTMLDialogElement>(null);
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    const d = dialogue.current;
    if (!d) return;
    if (ouvert && !d.open) d.showModal();
    if (!ouvert && d.open) d.close();
  }, [ouvert]);
  useEffect(() => { setOuvert(false); }, [pathname]);
  return (
    <>
      <div className="print:hidden sticky top-0 z-30 flex items-center gap-2 bg-paper px-4 pb-2 pt-[max(8px,env(safe-area-inset-top))] md:hidden">
        <Logo className="h-[18px]" />
        <Cloche className="ml-auto" createurs={marque?.optionCreateurs === true} />
        <button type="button" onClick={() => setOuvert(true)} aria-haspopup="dialog" aria-expanded={ouvert}
          className="flex h-10 items-center gap-1.5 rounded-pill bg-inset px-3.5 text-sm font-medium text-ink">
          <IconeMenu className="h-4 w-4" strokeWidth={1.8} aria-hidden />Menu
        </button>
      </div>
      <dialog ref={dialogue} aria-label="Menu de l’espace" onClose={() => setOuvert(false)}
        onClick={(e) => { if (e.target === e.currentTarget) setOuvert(false); }}
        className="fixed inset-y-0 left-0 right-auto m-0 h-[100dvh] max-h-none w-[min(288px,88vw)] max-w-none overflow-hidden rounded-r-panel bg-inset p-0 text-ink backdrop:bg-[var(--overlay)] md:hidden">
        {ouvert && <Menu tiroir onFermer={() => setOuvert(false)} />}
      </dialog>
    </>
  );
}

export function Coquille() {
  return (
    <DonneesProvider>
      <div className="grid min-h-screen grid-cols-[minmax(0,1fr)] content-start bg-paper text-ink pm-shell md:grid-cols-[232px_minmax(0,1fr)] md:gap-4 md:p-4">
        <BarreMobile />
        <Menu />
        <main className="pm-main flex min-w-0 flex-col gap-4 rounded-panel bg-inset px-3.5 pb-10 pt-5 max-md:min-h-[calc(100svh-56px)] max-md:rounded-b-none sm:p-6 lg:p-7">
          <Outlet />
        </main>
      </div>
    </DonneesProvider>
  );
}
