import { aRelierParLaMarque } from '../services/blocs';
import { useReleve } from '../services/useReleve';
import { FormEvent, useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { OUTILS, Outil, OutilMarque, lienShopifySur, lireOutils, renseignerOutil } from '../services/vue';
import { Bloc, CHAMP, Etiquette, Titre, Vide } from '../ui/qg';
import { cn } from '../lib';

import { appelerRegie, autoriser, lireRetour, retirerRetour } from '../services/regies';
import { ServicesMarque } from './ServicesMarque';
import { ChoixRegie } from './ChoixRegie';

export function Outils() {
  const { valeur: outils, erreur, relire } = useReleve(lireOutils);

  const actions = (outils ?? []).filter(aRelierParLaMarque);
  const relies = (outils ?? []).filter(o => o.etat === 'relie');
  const agence = (outils ?? []).filter(o => o.etat !== 'relie' && !aRelierParLaMarque(o));
  const actualiser = async () => {
    await relire();
    window.dispatchEvent(new Event('pulse:outils'));
  };
  const [retour,afficher]=useState(lireRetour);
  useEffect(retirerRetour,[]);
  useEffect(() => {
    if (import.meta.env.MODE !== 'maquette') return;
    const choix = (e:Event) => afficher({outil:(e as CustomEvent).detail,empreinte:'simulation',preuve:'simulation'});
    window.addEventListener('demo:choix',choix);
    return () => window.removeEventListener('demo:choix',choix);
  },[]);
  const fermer=(message?:string)=>{
    sessionStorage.removeItem('pulse-regie-en-cours');
    afficher(message??null);
    void actualiser();
  };
  return (
    <>
      <Titre titre="Vos outils" sous={outils?.length ? relies.length+(relies.length===1 ? ' compte relié sur ' : ' comptes reliés sur ')+outils.length : undefined}
        action={<button type="button" className="rounded-pill bg-paper px-4 py-2 text-sm" onClick={()=>void actualiser()}>Vérifier les accès</button>} />
      {typeof retour==='string' && <p role="alert" className="text-sm text-red-ink">{retour}</p>}
      {retour && typeof retour==='object'
        ? <ChoixRegie choix={retour} fermer={fermer}/>
        : <>
          {erreur && <p role="alert" className="text-sm text-red-ink">{erreur}</p>}
          {outils?.length ? <>
            {actions.length>0 && <Bloc titre="À connecter"><ListeOutils outils={actions} onChange={actualiser} /></Bloc>}
            {agence.length>0 && <Bloc titre="En attente de Pulse Media"><ListeOutils outils={agence} onChange={actualiser} /></Bloc>}
            {relies.length>0 && <Bloc titre="Comptes reliés"><ListeOutils outils={relies} onChange={actualiser} /></Bloc>}
          </>
            : !erreur && <Vide>{outils ? 'Les comptes à relier apparaîtront ici dès que votre équipe les aura sélectionnés.' : 'Chargement…'}</Vide>}
        </>}
    </>
  );
}

/** La liste, partagée avec la dernière étape de l'inscription. */
export function ListeOutils({ outils, onChange }: { outils: OutilMarque[]; onChange: () => void }) {
  const [ouvert, setOuvert] = useState<Outil | null>(null);
  return (
    <div className="flex flex-col divide-y divide-line">
      {outils.map((o) => (
        <LigneOutil key={o.outil} o={o} ouvert={ouvert === o.outil} onOuvrir={() => setOuvert(ouvert === o.outil ? null : o.outil)} onFait={() => { setOuvert(null); onChange(); }} />
      ))}
    </div>
  );
}

function LigneOutil({ o, ouvert, onOuvrir, onFait }: { o: OutilMarque; ouvert: boolean; onOuvrir: () => void; onFait: () => void }) {
  const def = OUTILS[o.outil];
  const [valeur, setValeur] = useState(o.identifiant ?? '');
  const [enCours, setEnCours] = useState(false);
  const [faute, setFaute] = useState<string | null>(null);

  const [bilan, setBilan] = useState('');
  async function actualiserMeta() {
    if (enCours || o.outil!=='meta' || !o.identifiant || o.etat!=='relie') return;
    setEnCours(true);
    setBilan('');
    try {
      const r=await appelerRegie('actualiser',{outil:'meta'},o.identifiant);
      setBilan(!r.synchronise ? 'Relevé non confirmé. Vérifiez la connexion Meta.'
        : r.detail==='termine' ? 'Relevé Meta actualisé sur 90 jours.'
        : r.detail==='en_cours' ? 'Totaux actualisés. Import des publicités en cours.'
        : 'Totaux actualisés. Détail des publicités à vérifier avec l’agence.');
    } catch (e) { setBilan((e as Error).message); }
    finally { setEnCours(false); onFait(); }
  }

  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    setFaute(null);
    if (def.champ && !valeur.trim()) return setFaute(`Indiquez ${def.champ.toLowerCase()}.`);
    setEnCours(true);
    try {
      await renseignerOutil(o.outil, def.champ ? valeur.trim() : null);
      onFait();
    } catch (err) {
      setFaute((err as Error).message);
    } finally {
      setEnCours(false);
    }
  };
  const plusTard = async () => {
    setEnCours(true);
    try { await renseignerOutil(o.outil, null, true); onFait(); } catch (err) { setFaute((err as Error).message); } finally { setEnCours(false); }
  };

  /* Shopify : la marque installe l'app préparée pour sa boutique ; sans lien, l'agence s'en occupe. */
  const lienShopify = o.outil === 'shopify' ? lienShopifySur(o.lien) : null;
  const direct = !o.gere_agence && (o.outil==='meta'||o.outil==='google') && aRelierParLaMarque(o);
  async function connecter(){
    if(enCours || (o.outil!=='meta'&&o.outil!=='google'))return;
    setEnCours(true); setFaute(null);
    if (import.meta.env.MODE === 'maquette') {
      window.dispatchEvent(new CustomEvent('demo:choix',{detail:o.outil})); setEnCours(false);return;
    }
    try { await autoriser(o.outil); }
    catch (e) {setFaute((e as Error).message);setEnCours(false);}
  }
  const etat = o.etat === 'relie'
    ? <span title="Relié" aria-label={`${def.nom} relié`} className="flex items-center gap-1 text-sm font-medium text-vert"><Check size={15} strokeWidth={2.4} aria-hidden />Relié</span>
    : o.gere_agence
      ? <Etiquette ton="gris">À vérifier</Etiquette>
    : direct
      ? <button type="button" className="rounded-pill bg-ink px-3.5 py-2 text-sm text-paper disabled:opacity-60" onClick={()=>void connecter()} disabled={enCours}>{enCours?'Patientez…':o.reconnecter?'Reconnecter':'Connecter'}</button>
    : o.etat === 'envoye'
      ? <Etiquette ton="gris">Envoyé à l’agence</Etiquette>
      : o.outil === 'shopify'
        ? (lienShopify
          ? <a href={lienShopify} target="_blank" rel="noopener noreferrer" className="rounded-pill bg-ink px-3.5 py-1.5 text-sm text-paper">Relier ma boutique</a>
          : null)
      : <button type="button" onClick={onOuvrir} className={cn('rounded-pill border px-3.5 py-1.5 text-sm', ouvert ? 'border-ink bg-ink text-paper' : 'border-line bg-paper')}>{def.champ ? 'Relier' : 'C’est fait'}</button>;

  return (
    <div className="py-3 first:pt-1">
      <div className="pm-outil flex items-center gap-3">
        <span className="grid h-9 w-9 flex-none place-items-center rounded-[10px] bg-ink text-[13px] font-bold text-paper">{def.lettre}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{def.nom}</span>
          <span className="block break-words text-sm text-ink-muted">{o.gere_agence && o.etat !== 'relie' ? 'Pulse Media doit vérifier cette connexion.' : o.outil === 'shopify' && o.etat !== 'relie' && !lienShopify ? 'Lien d’installation en préparation' : o.etat === 'envoye' && o.identifiant ? o.identifiant : def.detail}</span>
        </span>
        <span className="flex flex-none items-center gap-2">
          {etat}
        </span>
      </div>
      {o.etat==='relie' &&
        <p className="ml-12 mt-1 break-words text-sm text-ink-muted">{o.identifiant && <>{o.identifiant} · </>}{o.derniere_sync
          ? 'Dernier relevé le '+new Date(o.derniere_sync).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})
          : 'Premier relevé en attente'}</p>}
      {!o.gere_agence && import.meta.env.MODE!=='maquette'&&(o.outil==='google'||(o.outil==='shopify'&&o.etat!=='relie'))&&
        <ServicesMarque outil={o.outil} relie={o.etat==='relie'} lien={!!lienShopify}/>}
      {!o.gere_agence && o.etat==='relie' && o.outil==='meta' && o.identifiant && import.meta.env.MODE!=='maquette' &&
        <div className="ml-12 mt-2 text-sm">
          <button type="button" className="rounded-pill border border-line bg-paper px-3.5 py-2 disabled:opacity-60"
            disabled={enCours} onClick={actualiserMeta}>{enCours?'Actualisation…':'Actualiser 90 jours'}</button>
          <p role="status" className="mt-1 text-ink-muted empty:hidden">{bilan}</p>
        </div>}
      {direct && <p className="ml-12 mt-1 text-sm text-ink-muted">
        Selon les droits accordés, Pulse Media peut gérer vos campagnes et leurs budgets. La connexion seule ne modifie aucune campagne.
      </p>}
      {direct&&!ouvert && <div className="ml-12 mt-1 text-sm text-ink-muted">
        {o.etat==='envoye' ? 'Identifiant envoyé à l’agence' : <button disabled={enCours} type="button" className="underline underline-offset-2" onClick={onOuvrir}>Ou transmettre un identifiant à l’agence</button>}
        {faute&&<p role="alert" className="text-red-ink">{faute}</p>}
      </div>}
      {!o.gere_agence && ouvert && o.etat!=='relie' && (
        <form onSubmit={envoyer} className="mt-3 flex flex-wrap items-center gap-2 pl-12">
          {def.champ ? (
            <label className="min-w-[220px] flex-1">
              <span className="sr-only">{def.champ}</span>
              <input autoFocus value={valeur} onChange={(e) => setValeur(e.target.value)} placeholder={def.exemple} aria-label={def.champ} className={CHAMP} />
            </label>
          ) : (
            <span className="flex-1 text-sm text-ink-muted">{def.detail}</span>
          )}
          {direct&&<button type="button" className="text-sm underline" onClick={onOuvrir}>Annuler</button>}
          <button type="button" onClick={() => void plusTard()} disabled={enCours} className="text-sm text-ink-muted underline underline-offset-2">Plus tard</button>
          <button type="submit" disabled={enCours} className="inline-flex items-center gap-2 rounded-pill bg-ink px-4 py-2 text-sm text-paper disabled:opacity-60">
            {enCours && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}Envoyer
          </button>
          {faute && <p role="alert" className="w-full text-sm text-red-ink">{faute}</p>}
        </form>
      )}
    </div>
  );
}
