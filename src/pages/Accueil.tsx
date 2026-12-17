import { aRelierParLaMarque, blocsDisponibles } from '../services/blocs';
import { VentesDuJour } from './VentesDuJour';
import { useReleve } from '../services/useReleve';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDonnees } from '../donnees';
import { useMoi } from '../auth/Porte';
import { cn, compact, euro, nombre } from '../lib';
import { NOM_CANAL_VUE, OUTILS, VueEnsemble, lireOutils, lireVueEnsemble } from '../services/vue';
import { Bloc, Chiffres, Ecart, Ligne, Lignes, Rangee, Titre, Vide, ecartPct } from '../ui/qg';
import { ArrowUpRight, Boxes, Clapperboard, FileText, MessageCircle, Plug, Users, Printer } from 'lucide-react';
import { canauxSelonOption } from '../services/optionCreateurs';
import { BlocClub } from './Club';
import { VignetteCrea } from '../ui/VignetteCrea';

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
  const { briefs, creations, profils, marque, suivi } = useDonnees();
  const [params, setParams] = useSearchParams();
  const periode = PERIODES.find(p=>p.id===params.get('periode'))?.id ?? '28';
  const setPeriode = (id:Periode) => setParams(p=>{
    const suivant = new URLSearchParams(p);
    suivant.set('periode',id);
    return suivant;
  },{replace:true});
  const lecture = useCallback(() => lirePeriode(periode), [periode]);
  const { valeur: brut, erreur, relire } = useReleve(lecture);
  const vue = useMemo(() => brut && ({ ...brut, canaux: canauxSelonOption(brut.canaux, marque?.optionCreateurs === true) }), [brut, marque]);
  const { valeur: outils, erreur: erreurOutils } = useReleve(lireOutils);
  const reponses = suivi.filter(l => l.statut === 'ouverte');
  const stocks = vue?.stock_faible ?? [];
  const briefsAValider = briefs.filter((b) => b.statut === 'a_valider');
  const videosAValider = creations.filter((c) => c.statut === 'a_valider');
  const profilsATrancher = profils.filter((p) => p.etape === 'chez_client' && p.choix === null);
  const outilsARelier = (outils ?? []).filter(aRelierParLaMarque);

  const { ventes, canaux, publicite, declarations, roas, origine, releve, courbe, objectif } = blocsDisponibles(vue);
  const relie = outils?.some(o => o.etat === 'relie' || o.etat === 'envoye');
  const relier = !relie && outilsARelier.length > 0;
  const complet = vue && vue.periode.jours_ca === vue.fenetre.jours && vue.avant.jours_ca === vue.fenetre.jours;
  const validations = briefsAValider.length + videosAValider.length + profilsATrancher.length;
  const aFaire = reponses.length > 0 || stocks.length > 0 || validations > 0 || (outilsARelier.length > 0 && (releve || !relier));
  const top = creations.filter(c => c.statut === 'en_ligne' && c.ventes > 0).sort((a,b) => b.ventes - a.ventes).slice(0,5);
  const vide = !releve && !objectif && (performances || (!aFaire && !top.length));
  const priorites = aFaire && (
    <Bloc titre="À traiter" className="pm-liste order-first lg:order-none">
      <Lignes>
        {briefsAValider.map(b => <Ligne key={b.campagneId} avant={<FileText size={17} />} vers={'/creations?brief='+encodeURIComponent(b.campagneId)}
          titre={b.produit} sous="Relire le brief avant le tournage" />)}
        {videosAValider.length > 0 && <Ligne vers="/creations" avant={<Clapperboard size={17} />}
          titre={videosAValider.length === 1 ? '1 création à valider' : videosAValider.length+' créations à valider'} sous="Voir les contenus et donner votre avis" />}
        {reponses.length > 0 && <Ligne vers="/suivi" avant={<MessageCircle size={17} />}
          titre={reponses.length === 1 ? '1 réponse attendue' : reponses.length+' réponses attendues'} sous={reponses[0].titre} />}
        {profilsATrancher.length > 0 && <Ligne vers="/createurs" avant={<Users size={17} />}
          titre={profilsATrancher.length === 1 ? '1 profil à examiner' : profilsATrancher.length+' profils à examiner'} sous={profilsATrancher[0].campagne} />}
        {outilsARelier.length > 0 && <Ligne vers="/outils" avant={<Plug size={17} />}
          titre={outilsARelier.length === 1 ? '1 compte à relier' : outilsARelier.length+' comptes à relier'} sous={outilsARelier.map(o => OUTILS[o.outil].nom).join(' · ')} />}
        {stocks.map((s,i) => <Ligne key={i} vers={'/suivi?demande=stock&article='+encodeURIComponent(s.produit)} avant={<Boxes size={17} className="text-warning" />}
          titre={s.produit} sous={nombre(s.stock)+' en stock · environ '+s.jours+(s.jours===1?' jour':' jours')+' de ventes'} />)}
      </Lignes>
    </Bloc>
  );
  const performance = <Link to={'/performance?periode='+periode} className="inline-flex items-center gap-1.5 rounded-pill bg-ink px-4 py-2 text-sm text-paper">Performances <ArrowUpRight size={15} /></Link>;
  return (
    <>
      <Titre
        titre={performances ? 'Performances' : 'Vue d’ensemble'}
        sous={[moi?.marque, vue && releve ? date(vue.fenetre.debut)+' – '+date(vue.fenetre.fin)+' '+vue.fenetre.fin.slice(0,4) : null].filter(Boolean).join(' · ')}
        action={(releve || relie || periode !== '28') && <div className="flex flex-wrap items-center gap-2 print:hidden">
          {performances && vue && releve && <>
            <button type="button" className="rounded-pill bg-paper p-2.5" onClick={()=>window.print()} title="Imprimer cette période" aria-label="Imprimer cette période"><Printer size={16}/></button>
            <Link className="rounded-pill bg-paper px-3.5 py-2 text-sm" to={'/rapports/'+vue.fenetre.fin.slice(0,7)}>Rapport mensuel</Link>
          </>}
          <select aria-label="Période" value={periode} onChange={(e) => setPeriode(e.target.value as Periode)} className="cursor-pointer rounded-pill border border-line bg-paper px-3 py-2 text-sm">
            {PERIODES.map(p => <option key={p.id} value={p.id}>{p.nom}</option>)}
          </select>
          {!performances && releve && performance}
        </div>}
      />
      {erreur && <p role="alert" className="text-sm text-red-ink">Actualisation impossible. {vue && 'Le dernier relevé reste affiché.'} <button type="button" className="underline" onClick={()=>void relire()}>Réessayer</button></p>}
      {releve && <ChiffresCles vue={vue} />}
      {vue && ventes && vue.periode.jours_ca < vue.fenetre.jours &&
        <p className="text-sm text-ink-muted">Ventes partielles · {vue.periode.jours_ca} jours renseignés sur {vue.fenetre.jours}. Les jours manquants sont exclus des calculs.</p>}
      {moi?.clientId && outils?.some(o => o.outil === 'shopify' && o.etat === 'relie') && <VentesDuJour key={moi.clientId} client={moi.clientId} />}
      {erreurOutils && <p role="alert" className="text-sm text-red-ink">Impossible d’actualiser les outils. <Link className="underline" to="/outils">Vérifier mes accès</Link></p>}
      {!erreur && !erreurOutils && vide && (
        <Vide>{!vue || !outils ? 'Chargement…' : relier
          ? <>Votre analyse apparaîtra ici dès que vous aurez <Link to="/outils" className="font-medium text-ink underline underline-offset-4">relié vos comptes</Link>.</>
          : 'Votre analyse apparaîtra ici dès réception des premières données pour cette période.'}</Vide>
      )}

      {performances ? <>
        {vue && complet && vue.periode.ca != null && vue.avant.ca != null && vue.avant.ca > 0 && (
          <p className="px-1 text-[15px] text-ink-muted">Sur {vue.fenetre.jours} jours, la boutique a enregistré <strong className="font-medium text-ink">{euro(Math.round(vue.periode.ca))}</strong> de ventes, contre {euro(Math.round(vue.avant.ca))} sur les {vue.fenetre.jours} jours précédents.
            {vue.avant.commandes != null && vue.periode.commandes != null && vue.avant.commandes !== vue.periode.commandes &&
              <> Soit {nombre(Math.abs(vue.periode.commandes-vue.avant.commandes))} commande{Math.abs(vue.periode.commandes-vue.avant.commandes)>1?'s':''} de {vue.periode.commandes>vue.avant.commandes?'plus':'moins'}.</>}
          </p>
        )}
        <Rangee sens="gauche">{courbe && <Courbe vue={vue} />}{objectif && <Objectif vue={vue} />}</Rangee>
        {origine && vue && <Canaux vue={{...vue, canaux}} />}
        {vue && canaux.length > 0 && <Bloc titre={ventes && publicite ? "Dépenses et ventes par canal" : "Détail par canal"}>
            <div className="pm-table overflow-x-auto">
              <table className="w-full text-right text-sm tabular-nums [&_th]:whitespace-nowrap [&_th+th]:pl-4">
                <thead className="text-ink-muted"><tr><th className="py-2 text-left">Canal</th>{publicite && <th>Publicité</th>}{ventes && <th>Ventes boutique</th>}
                  {declarations && <th>Ventes déclarées</th>}{roas && <th>ROAS boutique</th>}</tr></thead>
                <tbody>{canaux.map(c=><tr key={c.canal} className="border-t border-line">
                  <th scope="row" className="py-3 text-left font-medium">{NOM_CANAL_VUE[c.canal]??c.canal}</th>
                  {publicite && <td data-titre="Dépenses publicitaires">{c.depense == null ? '—' : euro(c.depense)}</td>}
                  {ventes && <td data-titre="Ventes boutique">{euro(c.ca)}</td>}
                  {declarations && <td data-titre="Ventes déclarées">{c.declare == null ? '—' : euro(c.declare)}</td>}
                  {roas && <td data-titre="ROAS boutique">{c.depense && c.depense > 0 ? (c.ca / c.depense).toFixed(2).replace('.', ',') : '—'}</td>}
                </tr>)}</tbody>
              </table>
            </div>
        </Bloc>}
        {vue && <BlocClub jours={vue.fenetre.jours} />}
      </> : <>
      <Rangee>
        {courbe && <Courbe vue={vue} />}
        {priorites || (objectif && <Objectif vue={vue} />)}
      </Rangee>
      <Rangee sens="droite">
        {priorites && objectif && <Objectif vue={vue} />}
        {origine && vue && <Canaux vue={{...vue, canaux}} />}
      </Rangee>
      {top.length > 0 && <Bloc titre="Créations qui génèrent des ventes" action={<Link to="/creations" className="rounded-pill border border-line px-3.5 py-1.5 text-sm">Toutes les créations</Link>}>
        <CreasQuiVendent top={top} />
      </Bloc>}
      </>}
    </>
  );
}

/* ---------------- Chiffres clés ---------------- */

function ChiffresCles({ vue }: { vue: VueEnsemble | null }) {
  const p = vue?.periode;
  const a = vue && vue.periode.jours_ca === vue.fenetre.jours && vue.avant.jours_ca === vue.fenetre.jours ? vue.avant : undefined;
  if (!p || (!p.jours_ca && p.depense == null)) return null;
  const retour = (t?: { ca: number | null; depense: number | null }) => (t?.ca != null && t.depense ? t.ca / t.depense : null);
  const cout = p?.jours_ca === vue?.fenetre.jours && p?.depense && p.nouveaux_clients ? p.depense / p.nouveaux_clients : null;
  return (
    <Chiffres items={[
      { libelle: 'Ventes boutique', valeur: p?.ca != null ? euro(Math.round(p.ca)) : '—',
        ecart: ecartPct(p?.ca ?? null, a?.ca ?? null) },
      { libelle: 'Dépenses pub', valeur: p?.depense == null ? '—' : euro(Math.round(p.depense)), ecart:ecartPct(p?.depense??null,a?.depense??null) },
      { libelle: 'Commandes', valeur:p?.commandes==null?'—':nombre(p.commandes), ecart:ecartPct(p?.commandes??null,a?.commandes??null) },
      { libelle: 'Panier moyen', valeur:p?.commandes && p.ca!=null?euro(p.ca/p.commandes):'—',
        ecart:ecartPct(p?.commandes && p.ca!=null?p.ca/p.commandes:null,a?.commandes && a.ca!=null?a.ca/a.commandes:null) },
      { libelle: 'Nouveaux clients', valeur: p?.nouveaux_clients != null ? nombre(p.nouveaux_clients) : '—',
        sous: cout !== null ? `${euro(Math.round(cout))} de pub chacun` : undefined, ecart: ecartPct(p?.nouveaux_clients ?? null, a?.nouveaux_clients ?? null) },
      { libelle: 'Ventes / budget pub', valeur: p.jours_ca === vue?.fenetre.jours && retour(p) !== null ? retour(p)!.toFixed(2).replace('.', ',') : '—',
        sous: p?.depense ? `pour ${euro(Math.round(p.depense))} de pub` : p?.depense===0?'Pas de pub sur la période':'Pas encore relevé', ecart: ecartPct(retour(p), retour(a)) },
    ].filter(item => item.valeur !== '—')} />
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
    <Bloc titre="D’où viennent vos ventes" action={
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
          {boutique && declareTotal > 0 && (
            <p className="border-t border-line pt-2.5 text-xs text-ink-faint">
              Ensemble, les régies déclarent {euro(Math.round(declareTotal))} ; votre boutique en relie {euro(Math.round(relieTotal))} à la pub.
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
    <Bloc titre={titre}>
      <div className="grid gap-3 rounded-box bg-inset px-4 py-3.5">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <span className="text-3xl font-bold tracking-[-0.02em] tabular-nums">{euro(Math.round(fait))}</span>
          <span className="rounded-pill bg-paper px-2 py-px text-xs font-medium text-ink-muted tabular-nums">{Math.round((fait / o.ca_objectif) * 100)} % de l’objectif</span>
        </div>
        <p className="text-sm text-ink-faint">sur {euro(o.ca_objectif)} · au {o.jour} {nomMois(o.mois)}</p>
        <div className="relative h-3 rounded-pill bg-paper" title={`Trait : le rythme attendu (${Math.round(rythme * 100)} %)`}>
          <span className="absolute inset-y-0 left-0 rounded-pill bg-red" style={{ width: `${part * 100}%` }} />
          <span className="absolute -inset-y-1 w-0.5 bg-ink-faint" style={{ left: `${rythme * 100}%` }} />
        </div>
      </div>
      <Lignes>
        {projection !== null && <Ligne titre={<span className="text-sm font-normal text-ink-faint">À ce rythme, fin {nomMois(o.mois)}</span>} fin={`≈ ${euro(Math.round(projection / 100) * 100)}`} />}
        <Ligne titre={<span className="text-sm font-normal text-ink-faint">Reste à faire</span>} fin={fait >= o.ca_objectif ? 'Atteint' : o.jour >= o.jours_mois ? 'Mois terminé' : `${euro(Math.round(o.ca_objectif - fait))} en ${o.jours_mois - o.jour} jours`} />
      </Lignes>
    </Bloc>
  );
}

/* ---------------- Évolution des ventes ---------------- */

function Courbe({ vue }: { vue: VueEnsemble | null }) {
  const [indice, pointer] = useState<number | null>(null);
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
    const bas = Math.floor(Math.min(0,...serie.flatMap(x=>[x.ca??0,x.ca_avant??0])) / (pas/2)) * (pas/2);
    const X = (i: number) => g + (serie.length <= 1 ? w / 2 : (i * w) / (serie.length - 1));
    const Y = (v: number) => hh + hauteur - ((v-bas) / (haut-bas)) * hauteur;
    const trace = (k: 'ca' | 'ca_avant') => serie.map((x, i) => x[k] == null ? '' :
      (i === 0 || serie[i-1][k] == null ? 'M' : 'L') + X(i).toFixed(1) + ',' + Y(x[k]).toFixed(1)).join('');
    return { X, Y, haut, bas, base: hh + hauteur, ligne: trace('ca'), avant: trace('ca_avant') };
  }, [taille, serie]);
  const indexJour = (clientX:number) => Math.min(serie.length-1, Math.max(0,
    Math.round(((clientX - (boite.current?.getBoundingClientRect().left ?? 0) - 46) / Math.max(1,taille.l-54)) * (serie.length-1))));
  const jour = indice != null ? serie[indice] : undefined;
  const etiquettes = serie.length > (taille.l<470 ? 3 : 7) ? [0, Math.floor((serie.length - 1) / 2), serie.length - 1] : serie.map((_, i) => i);

  return (
    <Bloc titre="Évolution des ventes" action={<Ecart valeur={serie.every(j=>j.ca!=null && j.ca_avant!=null) ? ecartPct(total,totalAvant) : null} suffixe="sur la période" />}>
      <div className="flex flex-wrap gap-4 text-xs text-ink-faint">
        <span><i className="mr-1.5 inline-block h-[3px] w-3.5 rounded-pill bg-ink align-middle" />Ventes de la boutique</span>
        <span><i className="mr-1.5 inline-block w-3.5 border-t-2 border-dashed border-ink-faint align-middle" />Période précédente</span>
      </div>
      <div ref={boite} className="pm-graphe relative" role="slider" aria-label="Ventes par jour"
        tabIndex={0} aria-valuemin={1} aria-valuemax={serie.length} aria-valuenow={(indice ?? serie.length-1)+1}
        aria-valuetext={jour && date(jour.date)+' · '+(jour.ca == null ? 'Non renseigné' : euro(jour.ca))}
        onKeyDown={e => {
          if (e.key === 'Escape') pointer(null);
          if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
          e.preventDefault();
          pointer(i => e.key==='Home' ? 0 : e.key==='End' ? serie.length-1 :
            Math.min(serie.length-1,Math.max(0,(i??serie.length-1)+(e.key==='ArrowRight'?1:-1))));
        }}
        onBlur={()=>pointer(null)} onPointerLeave={e=>{if(e.pointerType==='mouse')pointer(null);}}
        onPointerMove={e=>{if(e.pointerType==='mouse')pointer(indexJour(e.clientX));}}
        onPointerDown={e=>pointer(indexJour(e.clientX))}>
          {jour && indice != null && <div className="pointer-events-none absolute top-1 z-10 rounded-box bg-ink px-3 py-2 text-sm text-paper" style={{left:Math.max(0,Math.min(taille.l-162,dessin.X(indice)-76))}}>
            {date(jour.date)} · {jour.ca == null ? 'Non relevé' : euro(jour.ca)}
            {jour.ca_avant != null && <span className="block text-xs">Avant · {euro(jour.ca_avant)}</span>}
          </div>}
          <svg className="absolute inset-0 h-full w-full" role="img" aria-label="Ventes par jour">
            {[dessin.bas, (dessin.bas + dessin.haut) / 2, dessin.haut].map((v) => (
              <g key={v}>
                <line x1={46} x2={taille.l - 8} y1={dessin.Y(v)} y2={dessin.Y(v)} className="stroke-line" />
                <text x={38} y={dessin.Y(v) + 4} textAnchor="end" className="fill-ink-faint text-xs">{compact(v)}</text>
              </g>
            ))}
            {dessin.bas===0 && serie.length > 1 && serie.every(x=>x.ca!=null) && (
              <path d={`${dessin.ligne}L${dessin.X(serie.length - 1)},${dessin.base}L${dessin.X(0)},${dessin.base}Z`} className="fill-red opacity-[0.07]" />
            )}
            <path d={dessin.avant} fill="none" strokeWidth={1.5} strokeDasharray="4 4" className="stroke-ink-faint" />
            <path d={dessin.ligne} fill="none" strokeWidth={2.2} strokeLinejoin="round" className="stroke-ink" />
            {serie[serie.length - 1]?.ca != null && (
              <circle cx={dessin.X(serie.length - 1)} cy={dessin.Y(serie[serie.length - 1].ca as number)} r={4.5} strokeWidth={2} className="fill-red stroke-paper" />
            )}
            {jour && indice != null && <line x1={dessin.X(indice)} x2={dessin.X(indice)} y1={10} y2={dessin.base} className="stroke-red" strokeDasharray="3 3" />}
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

/* ---------------- Créas qui vendent ---------------- */

function CreasQuiVendent({top}: {top: ReturnType<typeof useDonnees>['creations']}) {
  return (
    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-5">
      {top.map((c, i) => (
        <div key={c.id} className={cn('flex min-w-0 flex-col gap-2', i === 4 && 'hidden sm:flex')}>
          <VignetteCrea creation={c} className="max-w-[150px]" />
          <p className="text-sm font-medium leading-snug">{c.titre}</p>
          <p className="text-[13px] text-ink-muted tabular-nums"><b className="text-ink">{nombre(c.ventes)} vente{c.ventes > 1 ? 's' : ''}</b>{c.vues ? ` · ${compact(c.vues)} vues` : ''}</p>
          {c.createur && <p className="text-[13px] text-ink-faint">{c.createur}</p>}
        </div>
      ))}
    </div>
  );
}
