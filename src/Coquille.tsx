import { useModules } from './Modules';
import { visible } from './services/modules';
import { dossiersActifs } from './services/rachats';
import { usePortefeuille, Portefeuille, ChoixMarque } from './pages/Portefeuille';
import { createContext, useContext, useEffect } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeft, BarChart3, Settings2, Clapperboard, LayoutGrid, LogOut, FolderOpen, Users } from 'lucide-react';
import { DonneesProvider, useDonnees } from './donnees';
import { deconnecter } from './auth/supabase';
import { useMoi } from './auth/Porte';
import { parametrePeriode } from './pages/Portefeuille';
import { Logo } from './ui/qg';
import { Cloche } from './ui/Cloche';
import { cn } from './lib';

/**
 * La coquille de l'espace marques, sur le modèle du QG : un menu gris à
 * gauche (logo, marque, pages, compte en pied), le contenu dans un
 * panneau gris où se posent les cartes blanches. Au téléphone, le menu
 * passe en barre au-dessus du contenu.
 */

const Espace = createContext<ReturnType<typeof usePortefeuille> | null>(null);
function Pastille({ n }: { n: number }) {
  if (!n) return null;
  return <span className="ml-auto rounded-pill bg-red px-[7px] text-xs font-bold leading-5 text-paper tabular-nums">{n}</span>;
}

function Menu() {
  const moi = useMoi();
  const etat = useContext(Espace)!;
  const { pathname, search } = useLocation();
  const racine = pathname.replace(/\/(performance|dossiers)$/, '');
  const { creations, briefs, profils } = useDonnees();
  const periode = parametrePeriode(search, etat.combine ? pathname : undefined);
  const aValider = creations.filter((c) => c.statut === 'a_valider').length + briefs.filter((b) => b.statut === 'a_valider').length;
  const aTrancher = profils.filter((p) => p.etape === 'chez_client' && p.choix === null).length;
  const nom = moi?.marque ?? 'Mon espace';
  const droits = useModules();
  const avecDossiers = (racine === '/portefeuille/boutique' || (etat.combine && racine === '/portefeuille/ensemble')) && dossiersActifs(moi?.clientId, droits);
  const titreSecondaire = etat.combine && racine === '/portefeuille/boutique'
    ? (avecDossiers ? 'Rachats' : 'Trafic') : 'Vue d’ensemble';
  const pages = etat.secondaire ? [
    { vers: racine + periode, nom: titreSecondaire, Icone: LayoutGrid, n: 0, fin: true },
    { vers: racine + '/performance' + periode, nom: 'Performances', Icone: BarChart3, n: 0 },
    ...(avecDossiers
      ? [{ vers: '/portefeuille/boutique/dossiers' + periode, nom: 'Dossiers', Icone: FolderOpen, n: 0 }] : []),
  ] : [
    { vers: '/' + periode, nom: etat.combine ? 'Boutique' : 'Vue d’ensemble', Icone: LayoutGrid, n: 0, fin: true },
    { vers: '/performance' + periode, nom: 'Performances', Icone: BarChart3, n: 0 },
    { vers: '/creations', nom: 'Créations', Icone: Clapperboard, n: aValider },
    { vers: '/createurs', nom: 'Créateurs', Icone: Users, n: aTrancher },
  ].filter(p => visible(droits, p.vers));
  const lien = ({ isActive }: { isActive: boolean }) =>
    cn('group flex flex-none items-center gap-3 whitespace-nowrap rounded-box px-3 py-2.5 font-medium',
      avecDossiers && 'max-md:flex-col max-md:justify-center max-md:gap-1 max-md:px-0 max-md:text-xs',
      isActive ? 'bg-paper text-ink [&_svg]:text-red' : 'text-ink-muted hover:text-ink');

  return (
    <aside className="print:hidden flex min-w-0 flex-wrap items-center gap-1.5 rounded-card bg-inset p-2.5 md:sticky md:top-4 md:h-[calc(100svh-32px)] md:flex-col md:flex-nowrap md:items-stretch md:rounded-panel md:px-3 md:py-4">
      <div className="flex items-center gap-2 px-2.5 py-1 md:pb-3.5"><Logo />{!etat.secondaire && <Cloche className="md:ml-auto" />}</div>
      {etat.groupe ? <ChoixMarque groupe={etat.groupe} combine={etat.combine} /> : etat.secondaire ? <span className="px-3">Mes marques</span> : (
        <div className="ml-auto flex items-center gap-2.5 rounded-box border border-line bg-paper px-3 py-2 font-medium md:ml-0 md:mb-2.5">
        <span className="grid h-[26px] w-[26px] flex-none place-items-center rounded-lg bg-ink text-xs font-bold text-paper">{nom.slice(0, 2).toUpperCase()}</span>
        <span className="truncate">{nom}</span>
      </div>
      )}
      {etat.combine && racine !== '/portefeuille/ensemble' &&
        <Link to={'/portefeuille/ensemble' + periode}
          className="flex w-full items-center gap-2 rounded-box px-3 py-1.5 text-sm text-ink-muted hover:text-ink md:mb-1">
          <ArrowLeft size={15} aria-hidden/>Les deux marques
        </Link>}
      <nav aria-label="Pages" className={cn('flex w-full gap-1 overflow-x-auto md:min-h-0 md:flex-col md:overflow-y-auto',
        avecDossiers && 'max-md:grid max-md:grid-cols-[1.3fr_1.25fr_1fr_40px]')}>
        {pages.map((p) => (
          <NavLink key={p.vers} to={p.vers} end={p.fin} className={lien}>
            <p.Icone className="h-[18px] w-[18px] flex-none" strokeWidth={1.7} aria-hidden />
            {p.nom}
            <Pastille n={p.n} />
          </NavLink>
        ))}
        <NavLink to="/reglages" className={({isActive})=>cn(lien({isActive}), 'md:hidden')}><Settings2 className="h-4 w-4" aria-hidden/><span className={avecDossiers ? 'sr-only' : undefined}>Réglages</span></NavLink>
      </nav>
      <div className="mt-auto hidden items-center gap-1 border-t border-line-strong px-1 pt-3.5 md:flex">
        <NavLink to="/reglages" aria-label="Réglages" className={({ isActive }) => cn('flex min-w-0 flex-1 items-center gap-2.5 rounded-box px-1.5 py-1.5 text-sm', isActive && 'bg-paper')}>
          <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-pill bg-paper text-[12.5px] font-bold text-ink-muted">
            {(moi?.nom ?? moi?.email ?? '?').slice(0, 2).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate">{moi?.nom ?? moi?.email}</span>
            <span className="block text-[12.5px] text-ink-faint">Réglages</span>
          </span>
        </NavLink>
        <button type="button" onClick={() => void deconnecter()} title="Se déconnecter" aria-label="Se déconnecter" className="grid h-[34px] w-[34px] flex-none place-items-center rounded-pill text-ink-muted hover:bg-paper hover:text-ink">
          <LogOut className="h-[17px] w-[17px]" strokeWidth={1.7} aria-hidden />
        </button>
      </div>
    </aside>
  );
}

export function Coquille() {
  const moi = useMoi();
  return <EspaceConnecte key={moi?.id + '/' + moi?.clientId} />;
}

function EspaceConnecte() {
  const etat = usePortefeuille();
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash === '#documents') document.getElementById('documents')?.scrollIntoView();
    else window.scrollTo(0,0);
  }, [pathname, hash]);
  if (etat.accueil && etat.combine) return <Navigate to="/portefeuille/ensemble" replace/>;
  if (etat.accueil && etat.groupe == null && !etat.erreur) return <p role="status" className="p-5">Chargement…</p>;
  return (
    <Espace.Provider value={etat}><DonneesProvider>
      <div className="grid min-h-screen grid-cols-[minmax(0,1fr)] content-start gap-3 bg-paper p-2 sm:gap-4 sm:p-4 text-ink md:grid-cols-[232px_minmax(0,1fr)]">
        <Menu />
        <main className="flex min-w-0 flex-col gap-4 rounded-panel bg-inset p-4 sm:p-6 lg:p-7">
          {etat.secondaire ? <Portefeuille etat={etat} /> : <Outlet context={{ combine: etat.combine }} />}
        </main>
      </div>
    </DonneesProvider></Espace.Provider>
  );
}
