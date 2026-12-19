import { supabase } from '../auth/supabase';

export type Regie = 'google'|'meta'|'shopify';
export const services={ga4:'Google Analytics 4',search_console:'Search Console',google_merchant:'Merchant Center'};
export type Service=keyof typeof services;
export type Lien={plateforme:Service;statut:string};

export type Compte = { id: string; nom: string };
export type Choix = { outil: Regie; empreinte: string; preuve: string };
export const nomRegie = {meta:'Meta',google:'Google Ads',shopify:'Shopify'};
const cle = 'pulse-regie-en-cours';
const echec = 'Connexion interrompue. Relancez-la depuis vos outils.';
const refus = 'Autorisation refusée. Aucun compte n’a été ajouté.';
const vide = 'Aucun compte annonceur actif en euros accessible. Vérifiez vos droits auprès de la régie.';
const nonce = /^[0-9a-f]{64}$/;
type Reponse = { reconnexion?:boolean; reconnectable?:boolean; peutCompleter?:boolean; complet?:boolean; liens?:Lien[]; domaine?:string; catalogue?:Partial<Record<Service,Compte[]>>; alertes?:string[]; resultats?:{cle:string;ok:boolean}[]; url?:string; empreinte?:string; erreur?:string; comptes?:Compte[]; relie?:boolean; synchronise?:boolean; detail?:'termine'|'en_cours'|'incomplet' };

export async function appelerRegie(action:'etat'|'actualiser'|'depart'|'reconnecter'|'lister'|'valider'|'annuler', demande:Choix|{outil:Regie},compte?:string,selection?:Partial<Record<Service,string>>) {
  const {data,error}=await supabase.functions.invoke<Reponse>('oauth-connexion/marque',{body:{action,...demande,compte,selection}});
  if(error||!data) throw new Error(action==='actualiser'?'Actualisation non confirmée. Vérifiez le dernier relevé.':echec);
  if(data.erreur) throw new Error(data.erreur);
  return data;
}

export async function autoriser(outil:Regie, action:'depart'|'reconnecter'='depart') {
  if(action==='reconnecter' && outil!=='google') throw new Error(echec);
  const {url,empreinte}=await appelerRegie(action,{outil});
  if(!url||!empreinte||!nonce.test(empreinte)) throw new Error(echec);
  const u=new URL(url);
  const endpoint=(import.meta.env.VITE_SUPABASE_URL??'https://cnyjtqbjzzgblmxqcbzw.supabase.co')+'/functions/v1/oauth-connexion';
  if(u.protocol!=='https:'||u.username||u.password||u.hash||!/^\?start=m_[a-f0-9]{64}$/.test(u.search)||
    !(u.origin+u.pathname===endpoint||(outil==='google'&&u.origin+u.pathname==='https://admin.bypulsemedia.fr/oauth/retour'))) throw new Error(echec);
  sessionStorage.setItem(cle,outil+'.'+empreinte);
  window.location.assign(u.href);
}

export function lireRetour(): Choix|string|null {
  if(!window.location.hash.startsWith('#regie=')) return null;
  const retour=location.hash.slice(7);
  if(retour==='incomplet') return 'Google n’a pas donné accès à toutes les sources déjà reliées. Vos connexions actuelles sont conservées.';
  if(retour==='refus') return refus;
  if(retour==='vide') return vide;
  const [outil,empreinte,preuve,...reste]=retour.split('.');
  if((outil!=='meta'&&outil!=='google'&&outil!=='shopify')||!nonce.test(empreinte)||!nonce.test(preuve)||reste.length||
    sessionStorage.getItem(cle)!==outil+'.'+empreinte) return echec;
  return {outil,empreinte,preuve};
}
export function retirerRetour() {
  if(location.hash==='#regie=incomplet' && sessionStorage.getItem(cle)?.startsWith('google.')) sessionStorage.removeItem(cle);
  if(location.hash.startsWith('#regie=')) history.replaceState(history.state,'',location.pathname+location.search);
}
