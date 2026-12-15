import { useEffect, useRef, useState } from 'react';
import { appelerRegie, Choix, Compte, nomRegie } from '../services/regies';
import { Bloc, CHAMP } from '../ui/qg';

export function ChoixRegie({choix, fermer}:{choix:Choix;fermer:(message?:string)=>void}) {
  const [liste,setListe]=useState<Compte[]|null>(null);
  const [id,setId]=useState('');
  const [recherche,chercher]=useState('');
  const [erreur,signaler]=useState('');
  const [occupe,attendre]=useState(false);
  const verrou=useRef(false);
  useEffect(()=>{
    let actif=true;
    appelerRegie('lister',choix).then(r=>{if(actif)setListe(r.comptes??[])})
      .catch(e=>{if(actif)signaler(e.message)});
    return ()=>{actif=false};
  },[choix]);

  const comptes=liste?.filter(c=>(c.nom+' '+c.id).toLowerCase().includes(recherche.trim().toLowerCase()));
  const selection=comptes?.find(c=>c.id===id);
  async function terminer(annuler=false) {
    if(verrou.current||(!annuler&&!selection))return;
    verrou.current=true;
    attendre(true);
    signaler('');
    try {
      if(annuler) {
        await appelerRegie('annuler',choix).catch(()=>undefined);
        fermer();
      } else {
        const r=await appelerRegie('valider',choix,selection!.id);
        if(!r.relie)throw new Error('Connexion à vérifier.');
        fermer(r.synchronise?undefined:'Le premier relevé n’a pas été confirmé. Vérifiez la connexion dans vos outils.');
      }
    } catch(e) { signaler((e as Error).message); }
    finally { verrou.current=false; attendre(false); }
  }
  return <Bloc titre={nomRegie[choix.outil]+' · Choisir le compte publicitaire'}>
    <fieldset disabled={occupe} className="min-w-0 space-y-3">
      <legend className="text-sm text-ink-muted">Seuls les comptes annonceurs actifs en euros sont proposés.</legend>
      {liste&&liste.length>5&&<input type="search" className={CHAMP} value={recherche} placeholder="Nom ou identifiant" aria-label="Filtrer les comptes" onChange={e=>{chercher(e.target.value);setId('')}} />}
      {!liste&&!erreur&&<p role="status">Recherche des comptes…</p>}
      {comptes?.length===0&&<p>Aucun compte correspondant</p>}
      <div className="max-h-64 divide-y divide-line overflow-y-auto">
        {comptes?.map(c=><label key={c.id} className="flex cursor-pointer items-center gap-3 py-3">
          <input type="radio" name="compte" checked={id===c.id} onChange={()=>setId(c.id)}/>
          <span className="min-w-0 break-words">{c.nom}<span className="block text-sm text-ink-muted">{c.id}</span></span>
        </label>)}
      </div>
      {erreur&&<p role="alert" className="text-sm text-red-ink">{erreur}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="rounded-pill bg-ink px-4 py-2 text-sm text-paper disabled:opacity-50" disabled={!selection} onClick={()=>void terminer()}>
          {occupe?'Traitement en cours…':'Relier et importer 90 jours'}
        </button>
        <button type="button" className="text-sm underline" onClick={()=>void terminer(true)}>Annuler</button>
      </div>
    </fieldset>
  </Bloc>
}
