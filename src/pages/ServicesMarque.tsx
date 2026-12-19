import {useEffect,useState} from 'react';
import {appelerRegie,autoriser,type Lien} from '../services/regies';
import { RelevesGoogle } from './RelevesGoogle';
const bouton='rounded-pill border border-line px-3.5 py-2 text-sm disabled:opacity-50';
export function ServicesMarque({outil,relie,lien,reconnectable,setReconnectable}:{
  outil:'google'|'shopify';relie:boolean;lien:boolean;
  reconnectable:boolean;setReconnectable:(autorise:boolean)=>void;
}){
  const [complet,setComplet]=useState(false);
  const [dispo,setDispo]=useState(false);
  const [peutCompleter,setPeutCompleter]=useState<boolean>();
  const [domaine,setDomaine]=useState('');
  const [liens,setLiens]=useState<Lien[]>([]);
  const [erreur,setErreur]=useState('');
  const [attente,setAttente]=useState(false);
  useEffect(()=>{
    let actif=true;
    appelerRegie('etat',{outil}).then(r=>{
      if(!actif)return;
      setDomaine(r.domaine??'');
      setLiens(r.liens??[]);
      setComplet(r.complet===true);
      setReconnectable(r.reconnectable===true);
      setPeutCompleter(r.peutCompleter);
      setDispo(true);
    }).catch(()=>{
      if(actif){
        setReconnectable(false);
        setErreur('Vérification indisponible. Réessayez en rechargeant la page.');
      }
    });
    return ()=>{actif=false};
  },[outil,setReconnectable]);
  async function lancer(action:'depart'|'reconnecter'='depart'){
    if(attente)return;
    setAttente(true);setErreur('');
    try{await autoriser(outil,action)}
    catch(e){setErreur((e as Error).message);setAttente(false)}
  }
  if(outil==='shopify')return <div className="ml-12 mt-2 text-sm">
    {domaine&&<>
      <p className="mb-2 break-words text-ink-muted">{domaine}</p>
      <button className={bouton} type="button" disabled={attente} onClick={()=>void lancer()}>{lien?'Déjà installée ? Finaliser':'Autoriser la boutique'}</button>
    </>}
    {(domaine || lien) && <details className="mt-2 text-ink-muted">
      <summary className="cursor-pointer">Données et autorisations</summary>
      <p className="mt-2">Shopify affiche les accès demandés avant validation. Selon votre contrat, Pulse Media peut aussi demander à modifier vos produits et vos stocks. La connexion seule ne modifie pas votre catalogue.</p>
    </details>}
    {lien&&domaine&&<p className="mt-2 text-ink-muted">Installez Pulse Media dans Shopify. Revenez ici pour confirmer la boutique.</p>}
    <details className="mt-3 text-ink-muted">
      <summary className="cursor-pointer">L’agence demande un accès collaborateur ?</summary>
      <p className="mt-2">Dans Shopify, ouvrez Paramètres → Utilisateurs → Sécurité → Collaborateurs. Le code à quatre chiffres sert uniquement à une intervention dans votre administration. Ne communiquez jamais votre mot de passe.</p>
    </details>
    {erreur&&<p role="alert">{erreur}</p>}
  </div>;
  return <div className="ml-12 mt-2 text-sm">
    {dispo&&!complet&&<p className="mb-1 text-ink-muted">Connexion Google Ads disponible. Les autres services attendent la validation de Google.</p>}
    <details className="mb-1 text-ink-muted">
      <summary className="cursor-pointer">Données et autorisations</summary>
      <p className="mt-2">Pulse Media consulte les performances publicitaires, le trafic, les recherches et les diagnostics produits de votre marque. Les autorisations Google Ads et Merchant Center incluent des droits de modification. La connexion et ses relevés ne modifient aucune campagne ni aucun produit.</p>
      <p className="mt-2"><a className="underline" href="https://bypulsemedia.fr/confidentialite" target="_blank" rel="noopener noreferrer">Confidentialité</a> · <a className="underline" href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">Gérer les accès Google</a></p>
    </details>
    {(liens.length>0 || (relie && reconnectable)) && <RelevesGoogle liens={liens}/>}
    {dispo && <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {complet && (relie || reconnectable) && (peutCompleter ?? (reconnectable ? liens.length < 3 : liens.filter(l=>l.statut==='actif').length < 3)) &&
        <button type="button" className={bouton} disabled={attente} onClick={()=>void lancer()}>Compléter la connexion Google</button>}
      {reconnectable && <button type="button" className="py-2 font-medium underline underline-offset-4 disabled:opacity-50"
        disabled={attente} onClick={()=>void lancer('reconnecter')}>Reconnecter Google</button>}
    </div>}
    {erreur&&<p role="alert">{erreur}</p>}
  </div>;
}
