import { Approvisionnement } from './Approvisionnement';
import { choixMarque, fenetreMarque, periodes } from './AccueilVue';
import { useModules } from '../Modules';
import { useMoi } from '../auth/Porte';
import { dossiersActifs, titulaireTradeOrCash } from '../services/rachats';
import { useCallback, lazy, Suspense } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, RefreshCw } from 'lucide-react';
import { supabase } from '../auth/supabase';
import { useReleve } from '../services/useReleve';
import { mesures, type Groupe } from '../services/portefeuille';
import { GraphiqueDepenseCa } from '../ui/Graphique';
import { euro, nombre } from '../lib';
import { Bloc, Chiffres, Titre } from '../ui/qg';

// Ces écrans ne sont chargés qu'après la réponse du portefeuille autorisé.
const Ensemble = lazy(() => import('./Ensemble').then(m => ({ default: m.Ensemble })));
const Trade = lazy(() => import('./Trade').then(m => ({ default: m.Trade })));
const Dossiers = lazy(() => import('./Dossiers').then(m => ({ default: m.Dossiers })));

export function usePortefeuille() {
  const { pathname, search, hash } = useLocation();
  const moi = useMoi();
  const { multimarque } = useModules();
  const paire = multimarque && moi?.clientId === titulaireTradeOrCash;
  const accueil = paire && pathname === '/' && !search && !hash;
  const secondaire = pathname.startsWith('/portefeuille/');
  const lire = useCallback(async () => {
    if (!multimarque) return false as const;
    const { data, error } = await supabase.rpc('mon_portefeuille_marques', { p_detail: secondaire });
    if (error) throw new Error('Lecture indisponible');
    const groupe = data as Groupe | null;
    if (!groupe || !Array.isArray(groupe.marques) || groupe.marques.length !== 2) return false as const;
    if (secondaire && !groupe.marques.every(m => Array.isArray(m?.jours))) throw new Error('Détail indisponible');
    return groupe;
  }, [secondaire, multimarque]);
  const { valeur, erreur, relire } = useReleve(lire);
  const normaliser = (s: string) => (s ?? '').toLowerCase().replace(/[^a-z]/g, '');
  const combine = !!(paire && valeur && !erreur &&
    normaliser(valeur.marques[0].nom) === 'theluckyhand' &&
    normaliser(valeur.marques[1].nom) === 'tradeorcash');
  return { groupe: erreur ? null : valeur, erreur, relire, secondaire, combine, accueil };
}

// Seule la période traverse les espaces. Un identifiant de dossier ou un filtre
// de la marque précédente ne doit pas suivre la navigation.
export function parametrePeriode(search: string, pageCombinee?: string) {
  const p = new URLSearchParams(search);
  if (p.has('vue') || p.has('periode')) return '?vue=' + choixMarque(p);
  if (!pageCombinee) return '';
  return pageCombinee === '/portefeuille/boutique/performance' ? '?vue=quatre' : '?vue=jour';
}

const debut = '/portefeuille/';
const scopes = ['/', debut + 'boutique', debut + 'ensemble'];
const format = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const prix = (n: number | null) => n === null ? '—' : euro(n);
const quantite = (n: number | null) => n === null ? '—' : nombre(n);
const heure = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit', timeZone:'Europe/Paris' });

export function ChoixMarque({ groupe, combine }: { groupe: Groupe; combine?: boolean }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const page = pathname.endsWith('/performance') ? 'performance' : '';
  const periode = parametrePeriode(search, combine ? pathname : undefined);
  const lien = (base: string) => base + (page ? (base === '/' ? '' : '/') + page : '') +
    periode;
  const active = scopes.slice(1).find(p => pathname.startsWith(p)) ?? '/';
  return (
    <label className="relative ml-auto flex min-w-0 max-w-full items-center rounded-box border border-line bg-paper text-sm font-medium md:mb-2.5 md:ml-0">
      <select aria-label="Marque affichée" value={active} onChange={e => navigate(lien(e.target.value))}
        className="min-h-11 w-full min-w-0 cursor-pointer appearance-none rounded-box bg-transparent pl-3 pr-9 text-ink">
        {scopes.map((p,i) => <option key={p} value={p}>{groupe.marques[i]?.nom ?? 'Les deux marques'}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-ink-muted" aria-hidden />
    </label>
  );
}

export function Portefeuille({ etat }: { etat: ReturnType<typeof usePortefeuille> }) {
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const { groupe, erreur, relire } = etat;
  const droits = useModules();
  const moi = useMoi();
  const detail = pathname.endsWith('/performance');
  if (erreur) return <button className="self-start" onClick={() => void relire()}>Lecture interrompue · Réessayer</button>;
  if (groupe === false) return <Navigate to="/" replace />;
  if (!groupe || !groupe.marques.every(m => Array.isArray(m.jours))) return <p role="status">Chargement…</p>;
  if (pathname.startsWith(scopes[1])) {
    const dossiers = pathname.endsWith('/dossiers');
    if (dossiers && !dossiersActifs(moi?.clientId, droits))
      return <Navigate to={scopes[1]} replace/>;
    return <Suspense fallback={<p role="status">Chargement…</p>}>
      {dossiers ? <Dossiers/> : <Trade groupe={groupe} relire={relire} combine={etat.combine}/>}
    </Suspense>;
  }
  if (etat.combine) return <Suspense fallback={<p role="status">Chargement…</p>}>
    <Ensemble groupe={groupe} relire={relire} detail={detail}/>
  </Suspense>;
  const selection = groupe.marques;
  const choix = choixMarque(params);
  const { fin, jours:duree } = fenetreMarque(choix, groupe.date);
  const enCours = fin === groupe.date;
  const bilan = mesures(selection, fin, duree, enCours);
  const communs = new Set(bilan.lignes.filter(j => j.ca !== null && j.commandes !== null).map(j => j.date));

  const lien = (p: string) => p + (detail ? (p === '/' ? '' : '/') + 'performance' : '') + '?vue=' + choix;

  const couverture = bilan.nb + '/' + duree + (duree === 1 ? ' jour commun' : ' jours communs');
  const indicateurs = [
    { libelle: 'Chiffre d’affaires', valeur: prix(bilan.ca), sous: couverture },
    { libelle: 'Commandes', valeur: quantite(bilan.commandes) },
    { libelle: 'Panier moyen', valeur: prix(bilan.panier) },
    ...(bilan.joursPub ? [{ libelle: 'Dépenses publicitaires', valeur: prix(bilan.depense), sous: bilan.joursPub + '/' + duree + ' jours relevés' }] : []),
  ];
  return <>
    <Titre titre={detail ? 'Performances' : 'Approvisionnement'}
      action={<div className="flex items-center gap-2">
        <select aria-label="Période" className="min-h-10 rounded-pill border border-line bg-paper px-3 text-sm" value={choix}
          onChange={e => setParams({vue:e.target.value},{replace:true})}>
          {Object.entries(periodes).map(([v,n]) => <option key={v} value={v}>{n}</option>)}
        </select>
        <button className="grid h-10 w-10 place-items-center rounded-box bg-paper" aria-label="Actualiser les résultats" onClick={() => void relire()}><RefreshCw className="h-4 w-4" /></button>
      </div>} />
    {(bilan.nb || bilan.joursPub) ? <Chiffres items={indicateurs.filter(i => i.valeur!=='—')} /> : null}
    {!detail && !!selection[0].produits?.length && <Approvisionnement produits={selection[0].produits} marque={selection[0].nom}/>}
    {bilan.nb>0 && <Bloc titre="Ventes des deux boutiques">
      {bilan.nb < duree && <p className="text-sm text-ink-muted">Seuls les jours renseignés pour les deux boutiques sont comptés.</p>}
        {selection.map((m,i) => {
          const b = mesures([{ ...m, jours: m.jours.filter(j => communs.has(j.date)) }], fin, duree, enCours);
          const contenu = <>
            <span className="min-w-0"><span className="flex items-center gap-1 font-medium">{m.nom}<ArrowUpRight className="h-4 w-4" /></span>
              <span className="block text-xs text-ink-muted">{b.nb}/{duree} jours · {m.sync ? 'Mise à jour le ' + heure(m.sync) : 'Synchronisation à vérifier'}</span>
            </span>
            <span className="text-right tabular-nums"><strong>{prix(b.ca)}</strong><span className="block text-xs text-ink-muted">{b.commandes == null ? 'En attente' : quantite(b.commandes) + (b.commandes===1?' commande':' commandes')}</span></span>
          </>;
          const style = 'flex flex-wrap items-center justify-between gap-2 border-t border-line py-3';
          return <Link className={style} key={i} to={lien(scopes[i])}>{contenu}</Link>;
        })}
      </Bloc>}
    {!bilan.nb && !bilan.joursPub && <p className="text-sm text-ink-muted">Aucun relevé commun aux deux boutiques sur la période.</p>}
    {detail && duree>1 && bilan.lignes.some(j => j.ca || j.depense) && <Bloc titre="Évolution des ventes">
      <GraphiqueDepenseCa points={bilan.lignes} />
    </Bloc>}
    {detail && (bilan.nb>0 || bilan.joursPub>0) && <Bloc titre="Détail par jour">
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
          <thead className="text-ink-muted"><tr><th className="text-left">Date</th><th>Ventes</th><th className="pl-4">Commandes</th>{bilan.joursPub>0 && <th className="pl-4">Publicité</th>}</tr></thead>
          <tbody>{[...bilan.lignes].reverse().map(j => <tr key={j.date} className="border-t border-line">
            <td className="py-2.5 pr-3 text-left">{format(j.date)}</td><td>{prix(j.ca)}</td><td>{quantite(j.commandes)}</td>{bilan.joursPub>0 && <td>{prix(j.depense)}</td>}
          </tr>)}</tbody>
        </table>
      </div>
    </Bloc>}
  </>;
}
