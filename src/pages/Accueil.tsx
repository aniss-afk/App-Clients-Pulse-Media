import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { ChevronRight, ChevronDown, Package, Clapperboard, Plug, CalendarDays, MessageCircle } from 'lucide-react';
import { useModules } from '../Modules';
import { useMoi } from '../auth/Porte';
import { supabase } from '../auth/supabase';
import { useDonnees } from '../donnees';
import { Bloc, Ecart, ecartPct, Titre, Vide } from '../ui/qg';
import { BandeKPI } from '../ui/BandeKPI';
import { useReleve } from '../services/useReleve';
import { lireOutils, lireVueEnsemble, NOM_CANAL_VUE, type VueEnsemble } from '../services/vue';
import { aRelierParLaMarque, blocsDisponibles } from '../services/blocs';
import { canauxSelonOption } from '../services/optionCreateurs';
import { jourUTC } from '../services/mesures';
import { euro, nombre, dateCourte, ratio } from '../lib';
import { BlocClub } from './Club';
import { Fenetre } from './FenetreAccueil';
import { Demandes, LigneSuivi } from './Suivi';
import { useJourUTC, useSignalVentes } from './VentesDuJour';
import { choixMarque, fenetreMarque, origines, panier, periodes, projectionMois, rendement } from './AccueilVue';
import { Meilleures } from './AccueilCreations';
import './vue-marque.css';

export { periodes, type Choix } from './AccueilVue';
export type Vue = VueEnsemble;

export { Fenetre };

async function lireFenetre(debut:string,fin:string,jours:number):Promise<VueEnsemble> {
  const {data,error} = await supabase.rpc('vue_ensemble_marque_periode',{p_debut:debut,p_fin:fin});
  if (!error && data && data.fenetre?.debut === debut && data.fenetre?.fin === fin) return data as VueEnsemble;
  // Pendant le déploiement, une ancienne fenêtre n'est acceptable que si les bornes concordent.
  if (error?.code === 'PGRST202' || error?.code === '42883') {
    const ancienne = await lireVueEnsemble(jours);
    if (ancienne?.fenetre.debut===debut && ancienne.fenetre.fin===fin) return ancienne;
  }
  throw new Error('Données de la période indisponibles.');
}

export function usePeriodeMarque() {
  const [params,changer]=useSearchParams();
  const moi=useMoi();
  const modules=useModules();
  const choix=choixMarque(params);
  const date=useJourUTC();
  const {debut,fin,jours:taille}=fenetreMarque(choix,date);
  const lire=useCallback(async()=>{
    const v=await lireFenetre(debut,fin,taille);
    return {...v,canaux:canauxSelonOption(v.canaux,modules.createurs)};
  },[debut,fin,taille,modules.createurs]);
  const {valeur,erreur,relire}=useReleve(lire);
  useSignalVentes(fin===date ? moi?.clientId : null,relire);
  const vue=valeur?.fenetre.debut===debut && valeur.fenetre.fin===fin ? valeur : null;
  return {params,changer,choix,taille,vue,erreur,relire,debut,fin};
}

export function SelecteurPeriode({choix,changer}:Pick<ReturnType<typeof usePeriodeMarque>,'choix'|'changer'>) {
  return <label className="relative flex items-center pm-choix">
    <select value={choix} aria-label="Période" className="appearance-none cursor-pointer rounded-pill border border-line bg-paper pl-4 pr-9 py-2 text-sm"
      onChange={e=>{
        const valeur=e.target.value;
        changer(p=>{ const q=new URLSearchParams(p); q.delete('periode'); q.set('vue',valeur); return q; },{replace:true});
      }}>
      {Object.entries(periodes).map(([v,n])=><option key={v} value={v}>{n}</option>)}
    </select><ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-ink-muted" aria-hidden/>
  </label>;
}

export function Accueil() {
  const contexte = useOutletContext<{ combine?: boolean } | null>();
  const modules=useModules();
  const {params,changer,choix,taille,vue,erreur,relire,debut,fin}=usePeriodeMarque();
  const outils=useReleve(lireOutils);
  const {suivi,briefs,creations,profils,demandes,recharger}=useDonnees();
  const urgences=suivi.filter(x=>x.statut==='ouverte');
  const nb=creations.filter(c=>c.statut==='a_valider' && (c.source==='studio'?modules.studio:modules.createurs)).length
    +(modules.createurs?briefs.filter(c=>c.statut==='a_valider').length:0);
  const profilsOuverts=modules.createurs?profils.filter(x=>x.etape==='chez_client'&&x.choix===null).length:0;
  const connexions=outils.valeur?.filter(aRelierParLaMarque)??[];
  const [panneau,ouvrir]=useState('');
  function fermer() {
    ouvrir('');
    if(params.has('actions'))changer(p=>{const q=new URLSearchParams(p);q.delete('actions');return q},{replace:true});
  }
  const stock=vue?.stock_faible??[];
  const {releve,objectif}=blocsDisponibles(vue);
  const montrerOutils=releve||outils.valeur?.some(o=>o.etat==='relie'||o.etat==='envoye');
  const taches=nb+profilsOuverts+urgences.length+(montrerOutils?connexions.length:0)+stock.length;
  return <>
    <Titre titre={contexte?.combine ? "Boutique" : "Vue d’ensemble"} action={<div className="flex items-center gap-2">
      <button type="button" className="pm-cercle bg-paper print:hidden" title="Écrire à Pulse Media" aria-label="Écrire à Pulse Media" onClick={()=>ouvrir('demandes')}><MessageCircle size={16}/></button>
      <SelecteurPeriode choix={choix} changer={changer}/>
    </div>}/>
    <div className="pm-vue">
      {erreur&&<p role="alert" className="text-sm text-red-ink">Actualisation de la boutique interrompue. <button className="underline" onClick={()=>void relire()}>Réessayer</button></p>}
      {outils.erreur&&<p role="alert" className="text-sm text-red-ink">Lecture des outils interrompue. <Link className="underline" to="/reglages/outils">Vérifier mes accès</Link></p>}
      {!erreur&&!vue&&<Vide>Chargement…</Vide>}
      {vue&&!erreur&&!releve&&!objectif&&!taches&&<Vide>{!montrerOutils&&connexions.length
        ? <>Votre analyse apparaîtra ici dès que vous aurez <Link to="/reglages/outils" className="font-medium text-ink underline underline-offset-4">relié vos comptes</Link>.</>
        : 'Votre analyse apparaîtra ici dès réception des premières données pour cette période.'}</Vide>}
      {vue&&<Indicateurs vue={vue}/>}
      {vue&&<div className="pm-haut"><Objectif vue={vue}/><Ventes key={choix} vue={vue}/></div>}
      <div className="pm-centre">
        {vue&&<Origines vue={vue}/>}
        <div className="pm-droite">
          {modules.club&&<BlocClub key={debut+fin} jours={taille} debut={debut} fin={fin}/>}
          {taches>0&&<Bloc titre="À faire" className="pm-actions" action={<span className="text-sm text-ink-muted">{taches} élément{taches>1?'s':''}</span>}>
            <div className="divide-y divide-line">
              {nb>0&&<Link to="/creations"><Clapperboard/>{nb} contenu{nb>1?'s':''} à valider<ChevronRight/></Link>}
              {profilsOuverts>0&&<Link to="/createurs"><Clapperboard/>{profilsOuverts} profil{profilsOuverts>1?'s':''} à choisir<ChevronRight/></Link>}
              {urgences.length>0&&<button onClick={()=>ouvrir('actions')}><CalendarDays/>{urgences.length} demande{urgences.length>1?'s':''} de l’agence<ChevronRight/></button>}
              {montrerOutils&&connexions.length>0&&<Link to="/reglages/outils"><Plug/>{connexions.length} outil{connexions.length>1?'s':''} à relier<ChevronRight/></Link>}
              {stock.length>0&&<button onClick={()=>ouvrir('stock')}><Package/><span>{stock.length>1?stock.length+' stocks faibles':stock[0].produit+' · '+(stock[0].jours<1?'moins d’un jour':stock[0].jours+' j')+' de stock'}</span><ChevronRight/></button>}
            </div>
          </Bloc>}
        </div>
      </div>
      {modules.studio&&<Meilleures key={debut+fin} debut={debut} fin={fin}/>}
    </div>
    {(params.has('actions')||panneau==='actions')&&<Fenetre titre="Demandes de l’agence" fermer={fermer}>
      {!urgences.length&&<p className="text-sm text-ink-muted">Vous n’avez aucune demande en attente.</p>}
      <div className="divide-y divide-line">{urgences.map(x=><LigneSuivi key={x.id} ligne={x} onFait={recharger}/>)}
        {!urgences.length&&<p>Tout est à jour.</p>}</div>
    </Fenetre>}
    {(panneau==='stock'||panneau==='demandes')&&<Fenetre titre={panneau==='stock'?'Stocks faibles':'Écrire à Pulse Media'} fermer={fermer}>
      {panneau==='stock'&&stock.map((x,i)=><div key={i} className="pm-stock-info"><strong>{x.produit}</strong>
        <p>{nombre(x.stock)} unité{x.stock!==1?'s':''} en stock · {x.jours<1?'moins d’un jour':x.jours+' j'} de ventes au rythme actuel</p></div>)}
      <Demandes demandes={demandes} onFait={recharger}/>
    </Fenetre>}
  </>;
}

export function Indicateurs({vue:v}:{vue:Vue}) {
  const a=v.periode,b=v.avant;
  const clos=v.fenetre.fin<jourUTC();
  const complet=clos&&a.jours_ca===v.fenetre.jours&&b.jours_ca===v.fenetre.jours;
  const kpis=[
    ['CA net',a.ca,b.ca,euro],['Dépenses pub',a.depense,b.depense,euro],
    ['Commandes',a.commandes,b.commandes,nombre],['Panier moyen',panier(a),panier(b),euro],
    ['Nouveaux clients',a.nouveaux_clients,b.nouveaux_clients,nombre],
    ['CA net / dépenses pub',a.jours_ca===v.fenetre.jours?rendement(a):null,rendement(b),(n:number)=>ratio(n,2)],
  ] as const;
  const cartes=kpis.map(([titre,x,y,format])=>{
    if(x===null||!Number.isFinite(x))return null;
    const variation=complet&&titre!=='Dépenses pub'&&titre!=='CA net / dépenses pub'&&y!=null&&y>0?ecartPct(x,y):null;
    return <div key={titre} className="rounded-card bg-paper" title={titre==='CA net / dépenses pub'?'Tous les canaux de vente sont inclus.':variation!=null?'Évolution par rapport à la période précédente.':undefined}>
      <p>{titre}</p><div className="flex items-center gap-2"><b>{format(x)}</b><Ecart valeur={variation}/></div>
    </div>;
  }).filter(Boolean);
  return cartes.length?<div>
    <BandeKPI>{cartes}</BandeKPI>
    {a.jours_ca>0&&a.jours_ca<v.fenetre.jours&&<p className="text-sm text-ink-muted pt-2">Ventes disponibles sur {a.jours_ca} jour{a.jours_ca>1?'s':''} sur {v.fenetre.jours}.</p>}
  </div>:null;
}

export function Objectif({vue}:{vue:Vue}) {
  const o=vue.objectif;
  if(!o?.ca_objectif||o.ca_objectif<0||o.ca_mois==null||!o.jour||!o.jours_mois)return null;
  const mois=new Date(o.mois+'-01T00:00:00Z').toLocaleDateString('fr-FR',{month:'long',timeZone:'UTC'});
  const progression=o.ca_mois*100/o.ca_objectif;
  const largeur=Math.max(0,Math.min(100,progression));
  const projection=projectionMois(vue);
  return <Bloc titre={`Objectif ${'ao'.includes(mois[0])?'d’':'de '}${mois}`} className="pm-objectif" action={<span className="text-sm font-medium rounded-pill bg-inset px-2.5 py-1">{Math.round(progression)} %</span>}>
    <div><div className="flex items-baseline flex-wrap gap-x-2"><strong className="text-3xl tracking-tight">{euro(o.ca_mois)}</strong><span className="text-ink-muted text-sm">sur {euro(o.ca_objectif)}</span></div>
      <div className="bg-inset rounded-pill h-2.5 mt-3 overflow-hidden" role="progressbar" aria-label="Progression" aria-valuenow={Math.round(largeur)}><div className="bg-red h-full rounded-pill" style={{width:largeur+'%'}}/></div></div>
    {projection!=null&&<div className="pm-bilan"><p>Projection fin de mois<b>≈ {euro(Math.round(projection))}</b></p></div>}
  </Bloc>;
}

export function Origines({vue}:{vue:Vue}) {
  const modules=useModules();
  const {liste,premier,dernier,total}=origines(vue,modules.createurs);
  if(!liste.length)return null;
  const max=Math.max(1,total.ca??0,...liste.map(c=>c.ca??0));
  return <Bloc titre="D’où viennent vos ventes" className="pm-origine">
    <table><thead><tr><th>Canal</th>
      {premier&&<th>Premier contact<small>Nouveaux clients</small></th>}
      {dernier&&<th>Dernier contact<small>CA attribué</small></th>}
    </tr></thead>
    <tbody>{liste.map(c=><tr key={c.canal}>
      <th scope="row">{NOM_CANAL_VUE[c.canal]??c.canal}</th>
      {premier&&<td>{c.clients==null?'—':<>{nombre(c.clients)} {total.clients?<small>{Math.round(100*c.clients/total.clients)} %</small>:null}</>}</td>}
      {dernier&&<td><div>{c.ca!=null&&<span className="pm-rail"><span style={{width:Math.max(0,100*c.ca/max)+'%'}}/></span>}<b>{c.ca==null?'—':euro(c.ca)}</b></div></td>}
    </tr>)}</tbody>
    <tfoot><tr><th>Total attribué</th>{premier&&<td>{nombre(total.clients??0)}</td>}{dernier&&<td>{euro(total.ca??0)}</td>}</tr></tfoot></table>
    {premier&&total.clients!==vue.premier_contact.nouveaux&&<small className="text-ink-muted">Premier contact connu pour {total.clients} nouveaux clients sur {vue.premier_contact.nouveaux}.</small>}
  </Bloc>;
}

export function Ventes({vue}:{vue:Vue}) {
  const points=vue.serie.filter(p=>p.ca!=null);
  if(points.length<2)return null;
  return <Graphe key={vue.fenetre.debut+vue.fenetre.fin} vue={vue}/>;
}

function Graphe({vue}:{vue:Vue}) {
  const [comparaison,compare]=useState(false),[pos,pointer]=useState<number|null>(null);
  const [largeur,resize]=useState(550);
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const obs=new ResizeObserver(([e])=>resize(Math.max(100,e.contentRect.width)));
    obs.observe(ref.current!);
    return()=>obs.disconnect();
  },[]);
  const pts=vue.serie,n=pts.length,h=148,g=largeur>370?68:58,w=largeur-g-8;
  const comparable=vue.fenetre.fin<jourUTC() && pts.every(p=>p.ca!=null && p.ca_avant!=null);
  const afficher=comparable && comparaison;
  const valeurs=pts.flatMap(p=>[p.ca??0,afficher?p.ca_avant??0:0]);
  const max=Math.max(1,...valeurs),min=Math.min(0,...valeurs);
  const x=(i:number)=>g+w*i/(n-1),y=(m:number)=>h-(h-12)*(m-min)/(max-min);
  // Une interruption dans la collecte crée une coupure, jamais une chute à zéro.
  const chemin=(cle:'ca'|'ca_avant')=>pts.map((p,i)=>{
    const valeur=p[cle];
    if(valeur==null)return '';
    return (pts[i-1]?.[cle]==null?'M':'L')+x(i)+' '+y(valeur);
  }).join(' ');
  const nb=largeur<290?2:largeur<360?3:largeur<480?4:largeur<580?5:7;
  const indexes=Array.from({length:Math.min(nb,n)},(_,i)=>Math.round(i*(n-1)/(Math.min(nb,n)-1)));
  const actif=Math.min(n-1,pos??pts.reduce((a,p,i)=>p.ca==null?a:i,0));
  const courant=pts[actif];
  const etiquette=dateCourte(courant.date)+' · '+(courant.ca==null?'Non reçu':euro(courant.ca));
  const marque=(clientX:number)=>pointer(Math.min(n-1,Math.max(0,Math.round((clientX-ref.current!.getBoundingClientRect().left-g)/w*(n-1)))));
  return <Bloc titre="Ventes dans le temps" className="pm-courbe" action={comparable&&
    <button type="button" aria-pressed={afficher} onClick={()=>compare(!afficher)} className={'text-sm px-3 py-1 rounded-pill '+(afficher?'bg-ink text-paper':'bg-paper border border-line text-ink-muted')}>{afficher?'Période précédente ×':'Comparer'}</button>}>
    <div ref={ref} className="pm-graphe" tabIndex={0} role="slider" aria-label="Chiffre d’affaires au fil du temps" aria-valuemin={1} aria-valuemax={n} aria-valuenow={actif+1} aria-valuetext={etiquette}
      onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();pointer(Math.max(0,Math.min(n-1,actif+(e.key==='ArrowLeft'?-1:1))))}}}
      onPointerDown={e=>marque(e.clientX)} onPointerMove={e=>marque(e.clientX)} onPointerLeave={e=>{if(e.pointerType==='mouse')pointer(null)}} onBlur={()=>pointer(null)}>
      <svg width="100%" height="180" aria-hidden>
        {[0,1,2,3].map(i=>{
          const val=min+i*(max-min)/3;
          return <g key={i}><line x1={g} x2={g+w} y1={y(val)} y2={y(val)} stroke="var(--line)"/>
            <text x={g-9} y={y(val)+4} textAnchor="end">{val.toLocaleString('fr-FR',{style:'currency',currency:'EUR',notation:'compact',maximumFractionDigits:1})}</text></g>;
        })}
        {indexes.map(i=><text key={i} x={x(i)} y="173" textAnchor={i===0?'start':i===n-1?'end':'middle'}>{dateCourte(pts[i].date)}</text>)}
        {afficher&&<path d={chemin('ca_avant')} stroke="var(--ink-3)" fill="none" strokeWidth="1.7" strokeDasharray="4 4"/>}
        <path d={chemin('ca')} stroke="var(--ink)" fill="none" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round"/>
        {pts.map((p,i)=>p.ca!=null&&pts[i-1]?.ca==null&&pts[i+1]?.ca==null?<circle key={i} cx={x(i)} cy={y(p.ca)} fill="var(--ink)" r="3"/>:null)}
        {pos!==null&&<line x1={x(actif)} x2={x(actif)} y1="10" y2={h} stroke="var(--ink-3)" strokeDasharray="3 3"/>}
        {courant.ca!==null&&<circle cx={x(actif)} cy={y(courant.ca)} r="5.5" stroke="white" strokeWidth="2" fill="var(--red)"/>}
      </svg>
      {pos!==null&&<div className="pm-tooltip" style={{left:Math.max(0,Math.min(largeur-170,x(actif)+(actif>n/2?-175:10)))}}>{etiquette}
        {afficher&&courant.ca_avant!==null&&<div>Avant · {euro(courant.ca_avant)}</div>}</div>}
    </div>
  </Bloc>;
}
