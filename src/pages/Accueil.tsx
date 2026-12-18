import { aRelierParLaMarque, blocsDisponibles } from '../services/blocs';
import { VentesDuJour } from './VentesDuJour';
import { useReleve } from '../services/useReleve';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDonnees } from '../donnees';
import { useMoi } from '../auth/Porte';
import { cn, compact, euro, nombre } from '../lib';
import { NOM_CANAL_VUE, OUTILS, VueEnsemble, lireOutils, lireVueEnsemble } from '../services/vue';
import { Bloc, Chiffres, Ecart, Etiquette, Ligne, Lignes, Rangee, Titre, Vide, ecartPct } from '../ui/qg';
import { FileText, Printer, ArrowUpRight } from 'lucide-react';

/**
 * La vue d'ensemble de la marque : ce qu'un Shopify ne montre pas, en
 * peu de chiffres. Les ventes confirmées par la boutique face à ce que
 * chaque régie déclare, le coût réel d'un nouveau client, les créas qui
 * vendent. La méthode de l'agence (matrice, angles, coûts par campagne
 * ou par créa) reste au QG.
 */

type Periode = '7' | '28' | '30' | '90' | 'mois';
const PERIODES: { id: Periode; nom: string }[] = [
  { id: '7', nom: '7 derniers jours' }, { id: '28', nom: '28 derniers jours' }, { id: '30', nom: '30 derniers jours' }, { id: '90', nom: '90 derniers jours' }, { id: 'mois', nom: 'Mois du dernier relevé' },
];
async function lirePeriode(p: Periode) {
  if (p !== 'mois') return lireVueEnsemble(Number(p));
  // La dernière journée commune à la boutique et aux régies peut précéder hier.
  const dernier = await lireVueEnsemble(1);
  const jours = Number(dernier.fenetre.fin.slice(8, 10));
  return jours > 1 ? lireVueEnsemble(jours) : dernier;
}
const date = (iso: string, mois: 'short' | 'long' = 'short') =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'UTC', day: 'numeric', month: mois });
const nomMois = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'UTC', month: 'long' });

export function Accueil({ performances = false }: { performances?: boolean }) {
  const moi = useMoi();
  const { briefs, creations, profils, metriques, chargement } = useDonnees();
  const [params, setParams] = useSearchParams();
  const periode = PERIODES.find(p=>p.id===params.get('periode'))?.id ?? '28';
  const setPeriode = (id:Periode) => setParams(p=>{
    const suivant = new URLSearchParams(p);
    suivant.set('periode',id);
    return suivant;
  },{replace:true});
  const lecture = useCallback(() => lirePeriode(periode), [periode]);
  const { valeur: vue, erreur } = useReleve(lecture);
  const { valeur: outils, erreur: erreurOutils } = useReleve(lireOutils);


  const briefsAValider = briefs.filter((b) => b.statut === 'a_valider');
  const videosAValider = creations.filter((c) => c.statut === 'a_valider');
  const profilsATrancher = profils.filter((p) => p.etape === 'chez_client' && p.choix === null);
  const outilsARelier = (outils ?? []).filter(aRelierParLaMarque);

  const stocks = vue?.stock_faible ?? [];
  const incomplets = (vue?.canaux ?? []).flatMap(c => {
    if (!vue || c.depense == null || chargement) return [];
    const {debut,fin,jours} = vue.fenetre;
    const dates = [...new Set(metriques.filter(m=>m.plateforme===c.canal && m.date>=debut && m.date<=fin).map(m=>m.date))].sort();
    const dernier = dates.at(-1);
    if (!dernier) return [(NOM_CANAL_VUE[c.canal] ?? c.canal) + ' · couverture à vérifier'];
    if (dates.length >= jours) return [];
    return [(NOM_CANAL_VUE[c.canal] ?? c.canal) + ' · ' + dates.length + '/' + jours + ' jours' + (dernier < fin ? ' (jusqu’au ' + date(dernier) + ')' : '')];
  });
  const partiel = incomplets.length > 0 || (chargement && !!vue?.periode.depense);
  const { ventes, canaux, publicite, declarations, roas, origine, releve, courbe, objectif } = blocsDisponibles(vue);
  const relie = outils?.some(o => o.etat === 'relie' || o.etat === 'envoye');
  const relier = !relie && outilsARelier.length > 0;
  const comparaison = vue && (vue.avant.jours_ca > 0 || vue.avant.depense != null);
  const validations = briefsAValider.length + videosAValider.length + profilsATrancher.length;
  const aFaire = validations > 0 || (outilsARelier.length > 0 && (releve || !relier));
  const vide = !releve && !objectif && (performances || (!aFaire && !stocks.length));
  const icone = 'grid h-10 w-10 place-items-center rounded-pill bg-paper hover:text-red-ink print:hidden';
  return (
    <>
      <Titre
        titre={performances ? 'Performances' : 'Vue d’ensemble'}
        sous={vue && releve ? `${date(vue.fenetre.debut)} au ${date(vue.fenetre.fin)}${comparaison ? ' · comparé à la période d’avant' : ''}` : undefined}
        action={(releve || relie || periode !== '28') &&
          <div className="flex items-center gap-2">
            {performances && vue && releve && <>
              <button type="button" className={icone} onClick={()=>window.print()} title="Imprimer" aria-label="Imprimer"><Printer size={16}/></button>
              <Link className={icone} to={`/rapports/${vue.fenetre.fin.slice(0,7)}`} title="Rapport mensuel" aria-label="Rapport mensuel"><FileText size={16}/></Link>
            </>}
          <label>
            <span className="sr-only">Période</span>
            <select value={periode} onChange={(e) => setPeriode(e.target.value as Periode)} className="cursor-pointer rounded-pill border border-line bg-paper px-4 py-2 text-sm">
              {PERIODES.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
            </select>
          </label></div>
        }
      />
      {erreur && <p role="alert" className="rounded-box bg-red-pale px-4 py-2.5 text-sm text-red-ink">Les chiffres n’ont pas pu être lus : {erreur}</p>}

      {erreurOutils && <p role="alert" className="text-sm text-red-ink">Impossible d’actualiser les outils. <Link className="underline" to="/outils">Vérifier mes accès</Link></p>}
      {!erreur && !erreurOutils && vide && (
        <Vide>{!vue || !outils ? 'Chargement…' : relier
          ? <>Votre analyse apparaîtra ici dès que vous aurez <Link to="/outils" className="font-medium text-ink underline underline-offset-4">relié vos comptes</Link>.</>
          : 'Votre analyse apparaîtra ici dès réception des premières données pour cette période.'}</Vide>
      )}
      {releve && (!performances || (!partiel && (publicite || vue?.periode.depense!=null))) && <ChiffresCles vue={vue} detail={performances} partiel={partiel} />}
      {partiel && performances && vue?.periode.depense!=null &&
        <section className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card bg-paper px-5 py-4">
          <div><p className="text-sm text-ink-muted">Dépenses pub relevées</p>
            <strong className="text-2xl tabular-nums">{euro(vue.periode.depense)}</strong>
          </div>
          <div className="mr-auto text-sm">
            <p className="font-medium">{chargement?'Vérification en cours':'Période incomplète'}</p>
            {incomplets.map(n=><p key={n} className="text-ink-muted">{n}</p>)}
          </div>
          <Link className="rounded-pill border border-line px-3 py-2 text-sm" to="/outils">Voir les sources</Link>
        </section>}

      {performances ? <>
        {origine && vue && <Canaux vue={{...vue, canaux}} />}
        {vue && canaux.length > 0 && <details className="group rounded-card bg-paper px-5 py-4">
          <summary className="cursor-pointer text-md font-medium">Détail chiffré par canal</summary>
          <div className="pt-3">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm tabular-nums [&_th]:whitespace-nowrap [&_th+th]:pl-4">
                <thead className="text-ink-muted"><tr><th className="py-2 text-left">Canal</th>{publicite && <th>Publicité</th>}{ventes && <th>Ventes boutique</th>}
                  {declarations && <th>Ventes déclarées</th>}{roas && <th>ROAS boutique</th>}</tr></thead>
                <tbody>{canaux.map(c=><tr key={c.canal} className="border-t border-line">
                  <th scope="row" className="py-3 text-left font-medium">{NOM_CANAL_VUE[c.canal]??c.canal}</th>
                  {publicite && <td>{c.depense == null ? '—' : euro(c.depense)}</td>}
                  {ventes && <td>{euro(c.ca)}</td>}
                  {declarations && <td>{c.declare == null ? '—' : euro(c.declare)}</td>}
                  {roas && <td>{c.depense && c.depense > 0 ? (c.ca / c.depense).toFixed(2).replace('.', ',') : '—'}</td>}
                </tr>)}</tbody>
              </table>
            </div>
          </div>
        </details>}
        {courbe && <details className="rounded-card bg-paper px-5 py-4"><summary className="cursor-pointer font-medium">Ventes par jour</summary><Courbe vue={vue}/></details>}
      </> : <>
      {moi?.clientId && outils?.some(o => o.outil === 'shopify' && o.etat === 'relie') && <VentesDuJour key={moi.clientId} client={moi.clientId} />}
      <Rangee>
        {courbe && <Courbe vue={vue} vers={`/performance?periode=${periode}`} />}
        {(aFaire || stocks.length>0) && <Bloc titre="À traiter">
            <Lignes>
              {stocks.slice(0,3).map((s,i) => <Ligne key={i} vers="/suivi" titre={s.produit} sous={nombre(s.stock)+' en stock · '+(s.jours<1?'moins d’un jour':s.jours+' j')+' de ventes'} fin={<Etiquette ton="orange">Stock bas</Etiquette>}/>)}
              {stocks.length>3 && <details className="py-2 text-sm"><summary className="cursor-pointer">Autres stocks faibles ({stocks.length-3})</summary>{stocks.slice(3).map((s,i)=><Ligne key={i} titre={s.produit} sous={s.stock+' en stock · '+s.jours+' j de ventes'}/>)}</details>}
              {briefsAValider.map((b) => (
                <Ligne key={b.campagneId} vers="/creations" titre={`Brief · ${b.produit}`} sous="À valider avant le tournage" fin={<Etiquette>À valider</Etiquette>} />
              ))}
              {videosAValider.length > 0 && (
                <Ligne vers="/creations" titre={`${videosAValider.length} vidéo${videosAValider.length > 1 ? 's' : ''} à valider`}
                  sous={[...new Set(videosAValider.map((v) => v.createur).filter(Boolean))].join(' · ') || undefined} fin={<Etiquette>À valider</Etiquette>} />
              )}
              {profilsATrancher.length > 0 && (
                <Ligne vers="/createurs" titre={`${profilsATrancher.length} profil${profilsATrancher.length > 1 ? 's' : ''} de créateurs`}
                  sous={profilsATrancher[0].campagne} fin={<Etiquette ton="orange">À choisir</Etiquette>} />
              )}
              {outilsARelier.length > 0 && (
                <Ligne vers="/outils" titre={`${outilsARelier.length} outil${outilsARelier.length > 1 ? 's' : ''} à relier`}
                  sous={outilsARelier.map((o) => OUTILS[o.outil].nom).join(' · ')} fin={<Etiquette ton="gris">Connexions</Etiquette>} />
              )}
            </Lignes>
        </Bloc>}
      </Rangee>

      {objectif && <Objectif vue={vue} />}
      {!courbe && releve && <Link className="self-end text-sm underline" to={`/performance?periode=${periode}`}>Voir les performances</Link>}
      </>}
    </>
  );
}

/* ---------------- Chiffres clés ---------------- */

function ChiffresCles({ vue, detail, partiel }: { vue: VueEnsemble | null; detail: boolean; partiel: boolean }) {
  const p = vue?.periode, a = vue?.avant;
  if (!p || (!p.jours_ca && p.depense == null)) return null;
  const retour = (t?: { ca: number | null; depense: number | null }) => (t?.ca != null && t.depense ? t.ca / t.depense : null);
  const cout = p?.depense && p.nouveaux_clients ? p.depense / p.nouveaux_clients : null;
  return (
    <Chiffres items={[
      { libelle: 'Ventes nettes', valeur: p.ca!=null?euro(Math.round(p.ca)):'—', ecart:ecartPct(p.ca,a?.ca??null), detail:false },
      { libelle: 'Commandes', valeur:p.commandes==null?'—':nombre(p.commandes), ecart:ecartPct(p.commandes,a?.commandes??null), detail:false },
      { libelle: 'Nouveaux clients', valeur:p.nouveaux_clients==null?'—':nombre(p.nouveaux_clients),ecart:ecartPct(p.nouveaux_clients,a?.nouveaux_clients??null),detail:false },
      { libelle:'Panier moyen',valeur:p.commandes && p.ca!=null?euro(p.ca/p.commandes):'—',ecart:ecartPct(p.commandes && p.ca!=null?p.ca/p.commandes:null,a?.commandes && a.ca!=null?a.ca/a.commandes:null),detail:false },
      { libelle:'Dépenses pub', valeur:p.depense==null?'—':euro(p.depense),sous:partiel?'Relevé partiel':undefined,detail:true },
      { libelle:'CA / dépenses pub',valeur:!partiel && retour(p)!=null?retour(p)!.toFixed(2).replace('.',','):'—',ecart:ecartPct(retour(p),retour(a)),detail:true },
      { libelle:'Pub par nouveau client',valeur:!partiel && cout!=null?euro(cout):'—',detail:true },
    ].filter(item => item.valeur !== '—' && (item.detail===detail || (!detail && !p.jours_ca) || (detail && p.depense==null)))} />
  );
}

/* ---------------- D'où viennent vos ventes ---------------- */

function Canaux({ vue }: { vue: VueEnsemble | null }) {
  const [contact, setContact] = useState<'dernier' | 'premier'>('dernier');
  const pc = vue?.premier_contact;
  const premierLisible = !!pc && pc.nouveaux > 0 && pc.vus / pc.nouveaux >= 0.5;
  const boutique = (vue?.periode.jours_ca ?? 0) > 0;
  const canaux = (vue?.canaux ?? []).filter(c => boutique || c.declare != null);
  const max = Math.max(1, ...canaux.map((c) => Math.max(c.ca, c.declare ?? 0)));
  const declareTotal = canaux.reduce((s, c) => s + (c.declare ?? 0), 0);
  const relieTotal = canaux.filter((c) => c.declare !== null).reduce((s, c) => s + c.ca, 0);
  const bouton = (on: boolean) => cn('rounded-pill px-3 py-1', on ? 'bg-paper text-ink ring-1 ring-line' : 'text-ink-muted');

  return (
    <Bloc titre="Origine des ventes" action={
      premierLisible && canaux.length > 0 ? (
        <span role="group" aria-label="Contact" className="inline-flex rounded-pill bg-inset p-[3px] text-[13px]">
          <button type="button" aria-pressed={contact === 'dernier'} className={bouton(contact === 'dernier')} onClick={() => setContact('dernier')}>Dernier contact</button>
          <button type="button" aria-pressed={contact === 'premier'} className={bouton(contact === 'premier')} onClick={() => setContact('premier')}>Premier contact</button>
        </span>
      ) : undefined
    }>
      {(contact === 'premier' || !canaux.length) && premierLisible && pc ? (
        <>
          <p className="text-xs text-ink-faint">Part des nouveaux clients selon le canal qui leur a fait connaître la marque</p>
          <div>
            {pc.canaux.map((c) => (
              <div key={c.canal} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1.5 py-1.5 sm:grid-cols-[150px_minmax(0,1fr)_auto]">
                <span className="font-medium">{NOM_CANAL_VUE[c.canal] ?? c.canal}</span>
                <span className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto"><span className="block h-2.5 rounded-pill bg-red" style={{ width: `${(c.clients / Math.max(...pc.canaux.map((x) => x.clients))) * 100}%` }} /></span>
                <span className="text-right tabular-nums"><b>{Math.round((c.clients / pc.vus) * 100)} %</b><span className="block text-xs text-ink-faint">{nombre(c.clients)} clients</span></span>
              </div>
            ))}
          </div>
          <p className="border-t border-line pt-2.5 text-xs text-ink-faint">Vu pour {Math.round((pc.vus / pc.nouveaux) * 100)} % des nouveaux clients. Shopify ne garde que le dernier contact.</p>
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-4 text-xs text-ink-faint">
            {boutique ? <span><i className="mr-1.5 inline-block h-1.5 w-3.5 rounded-pill bg-red align-middle" />Confirmé par votre boutique</span> : <span>Ventes boutique indisponibles pour cette période</span>}
            {canaux.some(c => c.declare != null) && <span><i className="mr-1.5 inline-block h-[3px] w-3.5 rounded-pill bg-line-strong align-middle" />Ce que la régie déclare</span>}
          </div>
          <div>
            {canaux.map((c) => (
              <div key={c.canal} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1.5 py-1.5 sm:grid-cols-[150px_minmax(0,1fr)_auto]">
                <span className="font-medium">{NOM_CANAL_VUE[c.canal] ?? c.canal}</span>
                <span className="col-span-2 row-start-2 grid gap-1 sm:col-span-1 sm:row-start-auto">
                  {boutique && <span className="block h-2.5 rounded-pill bg-red" style={{ width: `${(c.ca / max) * 100}%` }} />}
                  {c.declare !== null && <span className="block h-1 rounded-pill bg-line-strong" style={{ width: `${(c.declare / max) * 100}%` }} />}
                </span>
                <span className="whitespace-nowrap text-right tabular-nums">
                  {boutique && <b>{euro(Math.round(c.ca))}</b>}
                  {c.declare !== null && <span className="block text-xs text-ink-faint">la régie déclare {euro(Math.round(c.declare))}</span>}
                </span>
              </div>
            ))}
          </div>
          {boutique && vue?.periode.ca!=null && Math.abs(vue.periode.ca-canaux.reduce((n,c)=>n+c.ca,0))>0.01 && <p className="text-xs text-ink-muted">Écart avec les ventes de la période · {euro(Math.abs(vue.periode.ca-canaux.reduce((n,c)=>n+c.ca,0)))}. Le total suit les jours UTC et les canaux suivent les jours de la boutique.</p>}
          {boutique && declareTotal > 0 && (
            <p className="border-t border-line pt-2.5 text-xs text-ink-faint">
              Ensemble, les régies déclarent {euro(Math.round(declareTotal))}. Votre boutique en relie {euro(Math.round(relieTotal))} à la pub.
            </p>
          )}
        </>
      )}
    </Bloc>
  );
}

/* ---------------- Objectif du mois ---------------- */

function Objectif({ vue }: { vue: VueEnsemble | null }) {
  const o = vue?.objectif;
  const titre = o ? `Objectif de ${nomMois(o.mois)}` : 'Objectif du mois';
  if (!o?.ca_objectif || o.ca_mois == null) return null;
  const fait = o.ca_mois;
  const part = Math.min(1, fait / o.ca_objectif);
  const rythme = o.jour / o.jours_mois;
  const projection = o.jour ? (fait / o.jour) * o.jours_mois : null;
  return (
    <section className="grid items-center gap-x-6 gap-y-3 rounded-card bg-paper px-5 py-4 lg:grid-cols-[auto_1fr_auto]">
      <div>
        <h2 className="font-medium">{titre}</h2>
        <p className="text-sm text-ink-muted">{euro(Math.round(fait))} sur {euro(o.ca_objectif)} · au {o.jour} {nomMois(o.mois)}</p>
      </div>
      <div className="flex items-center gap-3">
        <div className="relative h-2 flex-1 rounded-pill bg-inset" title={`Rythme attendu · ${Math.round(rythme*100)} %`}>
          <span className="absolute inset-y-0 left-0 rounded-pill bg-ink" style={{width:Math.max(0,part*100)+'%'}}/>
          <span className="absolute -inset-y-1 w-0.5 bg-red" style={{left:rythme*100+'%'}}/>
        </div>
        <strong className="tabular-nums">{Math.round(fait/o.ca_objectif*100)} %</strong>
      </div>
      <div className="text-sm lg:text-right">
        {fait>=o.ca_objectif?'Objectif atteint':euro(Math.round(o.ca_objectif-fait))+' à réaliser en '+(o.jours_mois-o.jour)+' j'}
        {projection!=null && <p className="text-ink-muted">Projection · {euro(Math.round(projection/100)*100)}</p>}
      </div>
    </section>
  );
}

/* ---------------- Ventes dans le temps ---------------- */

function Courbe({ vue, vers }: { vue: VueEnsemble | null; vers?: string }) {
  const boite = useRef<HTMLDivElement>(null);
  const [taille, setTaille] = useState({ l: 600, h: 250 });
  useEffect(() => {
    const el = boite.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTaille({ l: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const serie = vue?.serie ?? [];
  const total = serie.reduce((s, x) => s + (x.ca ?? 0), 0);
  const totalAvant = serie.reduce((s, x) => s + (x.ca_avant ?? 0), 0);
  const dessin = useMemo(() => {
    const { l, h } = taille;
    const g = 46, d = 8, hh = 10, b = 24, w = Math.max(10, l - g - d), hauteur = Math.max(10, h - hh - b);
    const max = Math.max(1, ...serie.flatMap((x) => [x.ca ?? 0, x.ca_avant ?? 0]));
    const pas = Math.pow(10, Math.floor(Math.log10(max)));
    const haut = Math.ceil(max / (pas / 2)) * (pas / 2);
    const X = (i: number) => g + (serie.length <= 1 ? w / 2 : (i * w) / (serie.length - 1));
    const Y = (v: number) => hh + hauteur - (v / haut) * hauteur;
    const trace = (k: 'ca' | 'ca_avant') => serie.map((x, i) => (x[k] === null ? null : `${X(i).toFixed(1)},${Y(x[k] as number).toFixed(1)}`)).filter(Boolean);
    return { X, Y, haut, base: hh + hauteur, ligne: trace('ca'), avant: trace('ca_avant') };
  }, [taille, serie]);
  const etiquettes = serie.length > 7 ? [0, Math.floor((serie.length - 1) / 2), serie.length - 1] : serie.map((_, i) => i);

  return (
    <Bloc titre="Ventes dans le temps" action={vers?<Link className="flex items-center gap-1 text-sm hover:underline" to={vers}>Performances <ArrowUpRight size={15}/></Link>:<Ecart valeur={ecartPct(total, totalAvant)} suffixe="sur la période" />}>
      <div className="flex flex-wrap gap-4 text-xs text-ink-faint">
        <span><i className="mr-1.5 inline-block h-[3px] w-3.5 rounded-pill bg-ink align-middle" />Ventes de la boutique</span>
        <span><i className="mr-1.5 inline-block w-3.5 border-t-2 border-dashed border-ink-faint align-middle" />Période d’avant</span>
      </div>
      <div ref={boite} className="relative h-[190px] sm:h-[246px]">
          <svg className="absolute inset-0 h-full w-full" role="img" aria-label="Ventes par jour">
            {[0, dessin.haut / 2, dessin.haut].map((v) => (
              <g key={v}>
                <line x1={46} x2={taille.l - 8} y1={dessin.Y(v)} y2={dessin.Y(v)} className="stroke-line" />
                <text x={38} y={dessin.Y(v) + 4} textAnchor="end" className="fill-ink-faint text-xs">{compact(v)}</text>
              </g>
            ))}
            {dessin.ligne.length > 1 && (
              <path d={`M${dessin.ligne.join('L')}L${dessin.X(serie.length - 1)},${dessin.base}L${dessin.X(0)},${dessin.base}Z`} className="fill-red opacity-[0.07]" />
            )}
            <polyline points={dessin.avant.join(' ')} fill="none" strokeWidth={1.5} strokeDasharray="4 4" className="stroke-ink-faint" />
            <polyline points={dessin.ligne.join(' ')} fill="none" strokeWidth={2.2} strokeLinejoin="round" className="stroke-ink" />
            {serie[serie.length - 1]?.ca != null && (
              <circle cx={dessin.X(serie.length - 1)} cy={dessin.Y(serie[serie.length - 1].ca as number)} r={4.5} strokeWidth={2} className="fill-red stroke-paper" />
            )}
            {etiquettes.map((i) => (
              <text key={i} x={dessin.X(i)} y={taille.h - 6} textAnchor={i === 0 ? 'start' : i === serie.length - 1 ? 'end' : 'middle'} className="fill-ink-faint text-xs">
                {date(serie[i].date)}
              </text>
            ))}
          </svg>
      </div>
    </Bloc>
  );
}
