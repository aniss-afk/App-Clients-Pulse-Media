import { useEffect, useRef, useState } from 'react';
import { services,type Service,appelerRegie, Choix, Compte, nomRegie } from '../services/regies';
import { Bloc, CHAMP } from '../ui/qg';
import { sourcesReconnexion } from '../services/reconnexionGoogle';

export function ChoixRegie({choix, fermer}:{choix:Choix;fermer:(message?:string, reconnecte?:boolean)=>void}) {
  const [liste,setListe]=useState<Compte[]|null>(null);
  const [reconnexion, renouveler] = useState<ReturnType<typeof sourcesReconnexion>>(null);
  const [catalogue,setCatalogue]=useState<Partial<Record<Service,Compte[]>>>();
  const [sourcesChoisies,selectionner]=useState<Partial<Record<Service,string>>>({});
  const [alertes,alerter]=useState<string[]>([]);
  const boutique=choix.outil==='shopify';
  const [id,setId]=useState('');
  const [recherche,chercher]=useState('');
  const [erreur,signaler]=useState('');
  const [occupe,attendre]=useState(false);
  const verrou=useRef(false);
  useEffect(()=>{
    let actif=true;
    appelerRegie('lister',choix).then(r=>{if(actif){
      if(r.reconnexion===true){
        const sources=choix.outil==='google' && sourcesReconnexion(r);
        if(!sources)throw new Error('Impossible de confirmer les sources Google. Vos connexions actuelles sont conservées.');
        renouveler(sources);
        return;
      }
      if(r.catalogue){
        const uniques:Partial<Record<Service,string>>={};
        for(const s of Object.keys(services) as Service[]){
          const liste=r.catalogue[s];
          if(liste?.length===1)uniques[s]=liste[0].id;
        }
        selectionner(uniques);
        if(r.comptes?.length===1)setId(r.comptes[0].id);
      }
      setListe(r.comptes??[]);setCatalogue(r.catalogue);alerter(r.alertes??[]);
      if(boutique&&r.comptes?.length===1)setId(r.comptes[0].id);
    }})
      .catch(e=>{if(actif)signaler(e.message)});
    return ()=>{actif=false};
  },[choix,boutique]);

  const comptes=liste?.filter(c=>(c.nom+' '+c.id).toLowerCase().includes(recherche.trim().toLowerCase()));
  const selection=comptes?.find(c=>c.id===id);
  const valide=catalogue
    ? (!!liste?.length||Object.values(catalogue).some(c=>c.length>0))&&(!liste?.length||!!selection)
      &&(Object.keys(services) as Service[]).every(k=>!catalogue[k]?.length||!!sourcesChoisies[k])
    : !!selection;
  async function terminer(annuler=false) {
    if(verrou.current||(!annuler&&!reconnexion&&!valide))return;
    verrou.current=true;
    attendre(true);
    signaler('');
    try {
      if(annuler) {
        await appelerRegie('annuler',choix).catch(()=>undefined);
        fermer();
      } else {
        if(reconnexion){
          const r=await appelerRegie('valider',choix,reconnexion.compte,reconnexion.selection);
          if(!r.relie || r.reconnexion!==true)throw new Error('Reconnexion Google non confirmée. Vérifiez vos accès.');
          fermer(undefined,true);
          return;
        }
        const r=await appelerRegie('valider',choix,selection?.id,Object.fromEntries(Object.entries(sourcesChoisies).filter(([,v])=>v)));
        if(!r.relie)throw new Error('Connexion à vérifier.');
        const attente=r.resultats?.filter(x=>!x.ok).map(x=>services[x.cle as Service]??'Google Ads');
        fermer(attente?.length?'Autorisation reçue. Premier relevé à vérifier pour '+attente.join(', ')+'.':r.synchronise?undefined:'Le premier relevé n’a pas été confirmé. Vérifiez la connexion dans vos outils.');
      }
    } catch(e) { signaler((e as Error).message); }
    finally { verrou.current=false; attendre(false); }
  }
  if(reconnexion) return <Bloc titre="Reconnecter Google">
    <p className="text-sm text-ink-muted">Seules les autorisations de ces sources seront renouvelées. Votre historique sera conservé.</p>
    <dl className="my-4 divide-y divide-line border-y border-line text-sm">
      {reconnexion.lignes.map(({ service, source }) =>
        <div key={service} className="flex min-w-0 flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <dt className="shrink-0 font-medium">{service==='ads' ? 'Google Ads' : services[service]}</dt>
          <dd className="min-w-0 break-words sm:text-right">
            {source.nom && source.nom!==source.id && <span className="block">{source.nom}</span>}
            <span className="text-ink-muted">{source.id}</span>
          </dd>
        </div>)}
    </dl>
    {erreur && <p role="alert" className="mb-3 text-sm text-red-ink">{erreur}</p>}
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="rounded-pill bg-ink px-4 py-2 text-sm text-paper disabled:opacity-50"
        disabled={occupe} onClick={()=>void terminer()}>{occupe?'Traitement en cours…':'Confirmer la reconnexion'}</button>
      <button type="button" className="px-1 py-2 text-sm underline underline-offset-4"
        disabled={occupe} onClick={()=>void terminer(true)}>Annuler</button>
    </div>
  </Bloc>;
  return <Bloc titre={boutique?'Confirmer ma boutique':catalogue?'Mes sources Google':nomRegie[choix.outil]+' · Choisir le compte publicitaire'}>
    <fieldset disabled={occupe} className="min-w-0 space-y-3">
      <legend className="text-sm text-ink-muted">{boutique?'Vérifiez le domaine avant de rattacher cette boutique à votre espace.':catalogue?'Vérifiez chaque source avant de la relier à votre marque.':'Seuls les comptes annonceurs actifs en euros sont proposés.'}</legend>
      {liste&&liste.length>5&&<input type="search" className={CHAMP} value={recherche} placeholder="Nom ou identifiant" aria-label="Filtrer les comptes" onChange={e=>{chercher(e.target.value);setId('')}} />}
      {!liste&&!erreur&&<p role="status">Recherche des comptes…</p>}
      {alertes.map(a=><p key={a} className="text-sm text-ink-muted">{a}</p>)}
      {catalogue&&!!liste?.length&&<p className="font-medium">Google Ads · comptes actifs en euros</p>}
      {!catalogue&&comptes?.length===0&&<p>Aucun compte correspondant</p>}
      <div className="max-h-64 divide-y divide-line overflow-y-auto">
        {comptes?.map(c=><label key={c.id} className="flex cursor-pointer items-center gap-3 py-3">
          <input type="radio" name="compte" checked={id===c.id} onChange={()=>setId(c.id)}/>
          <span className="min-w-0 break-words">{c.nom}<span className="block text-sm text-ink-muted">{c.id}</span></span>
        </label>)}
      </div>

      {catalogue&&(Object.keys(services) as Service[]).map(s=>catalogue[s]?.length?<label key={s} className="block text-sm">
        {services[s]}
        <select value={sourcesChoisies[s]??''} className={CHAMP+' block w-full min-w-0 max-w-full'} onChange={e=>selectionner({...sourcesChoisies,[s]:e.target.value})}>
          <option value="">Choisir la propriété</option>
          {catalogue[s]?.map(c=><option key={c.id} value={c.id}>{c.nom===c.id?c.nom:c.nom+' · '+c.id}</option>)}
        </select>
      </label>:null)}
      {erreur&&<p role="alert" className="text-sm text-red-ink">{erreur}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="rounded-pill bg-ink px-4 py-2 text-sm text-paper disabled:opacity-50" disabled={!valide} onClick={()=>void terminer()}>
          {occupe?'Traitement en cours…':boutique?'Confirmer la boutique':catalogue?'Relier ma sélection':'Relier et importer 90 jours'}
        </button>
        <button type="button" className="text-sm underline" onClick={()=>void terminer(true)}>Annuler</button>
      </div>
    </fieldset>
  </Bloc>
}
