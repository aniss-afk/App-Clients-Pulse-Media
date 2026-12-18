import { useState } from 'react';
import { Bloc } from '../ui/qg';
import { nombre } from '../lib';
import type { Produit } from '../services/portefeuille';
import './approvisionnement.css';

export function prevoir(produits: Produit[], jours: number, cadence: number) {
  return produits.filter(p => p.vendues > 0 && p.stock >= 0).map(p => {
    const besoin = Math.ceil(p.vendues * jours * cadence / 2800);
    const autonomie = 2800 * p.stock / (p.vendues * cadence);
    const couvert = Math.min(1, p.stock / besoin);
    return { ...p, besoin, autonomie, couvert, manque: Math.max(0, besoin - p.stock) };
  }).sort((a,b) => a.autonomie-b.autonomie || b.vendues-a.vendues);
}

function Choix({valeurs,valeur,choisir,label,unite}:{valeurs:number[];valeur:number;choisir:(v:number)=>void;label:string;unite:'j'|'%'}) {
  return <div className="appro-choix" aria-label={label} role="group">
    {valeurs.map(v=><button type="button" aria-pressed={valeur===v} key={v} onClick={()=>choisir(v)}>
      {unite==='j'?v+' j':v===100?'Actuel':'+'+(v-100)+' %'}
    </button>)}
  </div>;
}

export function Approvisionnement({produits,marque}:{produits:Produit[];marque:string}) {
  const [jours,horizon]=useState(30);
  const [cadence,rythme]=useState(100);
  const [tout,afficher]=useState(false);
  const liste=prevoir(produits,jours,cadence);
  if(!liste.length)return null;
  const prioritaires=liste.filter(l=>l.manque>0);
  const total=liste.reduce((n,p)=>n+p.manque,0);
  const defaut=5;
  return <div className="appro-grille">
    <Bloc titre={'Stock de '+marque}>
      <div className="appro-resume"><b>{prioritaires.length} / {liste.length}</b><span>références à réapprovisionner sous {jours} jours</span></div>
      <div className="appro-resume"><b>{nombre(total)}</b><span>unités manquantes à ce rythme</span></div>
      <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-sm text-ink-muted">Rythme des ventes</span>
      <Choix label="Rythme des ventes" valeurs={[100,120,150]} valeur={cadence} choisir={rythme} unite="%"/></div>
      <p className="text-sm text-ink-muted">Projection sur les produits finis vendus ces 28 derniers jours, hors commandes fournisseurs et cartes en cours de rachat.</p>
    </Bloc>
    <Bloc titre="Besoins par produit" action={<Choix label="Horizon" valeur={jours} valeurs={[14,30,60]} choisir={horizon} unite="j"/>}>
      <div aria-live="polite">
        <div className="appro-row text-xs text-ink-muted"><span>Besoin couvert</span><span>Stock</span><span>Besoin</span><span>Manque</span></div>
        {liste.slice(0,tout?liste.length:defaut).map((p,i)=>
          <div className="appro-row" key={p.nom+i}>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-1">
                <b className="font-medium break-words min-w-0">{p.nom}</b>
                <span className="text-xs text-ink-muted">{(p.manque?Math.min(99.9,p.couvert*100):100).toLocaleString('fr-FR',{maximumFractionDigits:1})} %</span>
              </div>
              <div className="appro-piste"><div style={{width:(p.couvert*100)+'%'}} className={p.autonomie<7?'bg-red':'bg-ink'}/></div>
            </div>
            <span data-label="Stock">{nombre(p.stock)}</span>
            <span data-label="Besoin">{nombre(p.besoin)}</span>
            <span data-label="Manque" className="font-medium">{nombre(p.manque)}</span>
          </div>)}
      </div>
      {liste.length>defaut&&<button className="self-start text-sm font-medium underline underline-offset-4" aria-expanded={tout} onClick={()=>afficher(!tout)}>{tout?'Voir moins':'Voir les '+liste.length+' produits'}</button>}
    </Bloc>
  </div>;
}
