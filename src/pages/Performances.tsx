import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, Expand, FileText, MoreHorizontal, Printer } from 'lucide-react';
import accueilTLH from '../assets/tlh-accueil.webp';
import { useModules } from '../Modules';
import { useMoi } from '../auth/Porte';
import { BandeKPI } from '../ui/BandeKPI';
import { Bloc, Titre, Vide, Ecart, ecartPct } from '../ui/qg';
import { dateCourte, euro, nombre, ratio } from '../lib';
import { NOM_CANAL_VUE, type VueEnsemble } from '../services/vue';
import { lireAgregats, type Agregats } from '../services/agregats';
import { useReleve } from '../services/useReleve';
import {
  attribution, chiffre, diviser, ecartsCA, grouperTunnel, pageLecture, selectionCanaux, type CanalMesure,
} from '../services/performances';
import { usePeriodeMarque, SelecteurPeriode, Fenetre, Ventes, Objectif } from './Accueil';
import './performances.css';

const pct = (n: number, d: number, precision = 1) => d > 0
  ? (n / d).toLocaleString('fr-FR', { style: 'percent', maximumFractionDigits: precision })
  : '—';
const signe = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + euro(Math.abs(n));
const periodeDuJour = (v: VueEnsemble) => v.fenetre.fin >= new Date().toISOString().slice(0, 10);

function Options({ mois }: { mois: string }) {
  const { rapports } = useModules();
  const { search } = useLocation();
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const [ouvert, ouvrir] = useState(false);
  const boite = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    function ailleurs(e: PointerEvent) {
      if (!boite.current?.contains(e.target as Node)) ouvrir(false);
    }
    function touche(e: KeyboardEvent) { if (e.key === 'Escape') ouvrir(false); }
    document.addEventListener('pointerdown', ailleurs);
    document.addEventListener('keydown', touche);
    return () => {
      document.removeEventListener('pointerdown', ailleurs);
      document.removeEventListener('keydown', touche);
    };
  }, [ouvert]);
  return <div ref={boite} className="perf-options">
    <button aria-expanded={ouvert} onClick={() => ouvrir(!ouvert)} aria-label="Options de la période"><MoreHorizontal size={18}/></button>
    {ouvert && <div>
      <button onClick={() => { ouvrir(false); window.print(); }}><Printer size={16}/> Imprimer</button>
      {rapports && mois + '-01' < aujourdhui && <Link to={'/rapports/' + mois + search}><FileText size={16}/> Rapport mensuel</Link>}
    </div>}
  </div>;
}

export function Performances() {
  const { choix, changer, vue, erreur, relire } = usePeriodeMarque();
  const client = useMoi()?.clientId;
  return <>
    <Titre titre="Performances" action={<div className="perf-outils print:hidden">
      <SelecteurPeriode choix={choix} changer={changer}/>
      {vue && <Options mois={vue.fenetre.fin.slice(0, 7)}/>}
    </div>}/>
    {erreur ? <Vide>Impossible de charger les performances de cette période. <button className="underline" onClick={() => void relire()}>Réessayer</button></Vide>
      : !vue || !client ? <Vide>Chargement…</Vide>
      : <Lecture key={client + '/' + vue.fenetre.debut + '/' + vue.fenetre.fin} vue={vue}/>}
  </>;
}

function Lecture({ vue }: { vue: VueEnsemble }) {
  const { debut, fin, jours } = vue.fenetre;
  const modules = useModules();
  const lire = useCallback(() => lireAgregats(debut, fin), [debut, fin]);
  const { valeur: lecture, erreur, relire } = useReleve(lire);
  const vente = vue.periode.ca + '/' + vue.periode.commandes;
  const derniere = useRef(vente);
  useEffect(() => {
    if (derniere.current !== vente) void relire();
    derniere.current = vente;
  }, [vente, relire]);
  const plus = lecture && (modules.cro ? lecture : {
    ...lecture, tunnel: [], tunnel_avant: [], jours_tunnel: 0, jours_tunnel_avant: 0,
    pages: [], recherches: [], regard: [],
  });
  const canaux = attribution(vue, plus, modules.createurs);
  const indicateurs = chiffres(vue, plus);
  const tunnel = plus && grouperTunnel(plus.tunnel, plus.jours_tunnel);
  const courbe = vue.serie.filter(j => chiffre(j.ca)).length > 1;
  const evolution = !periodeDuJour(vue) && !!ecartsCA(vue, plus);
  const donnees = indicateurs.length || canaux.length || tunnel || plus?.retention?.acheteurs ||
    plus?.pages.length || plus?.recherches.length || plus?.regard.length || courbe;
  if (!donnees) return <Vide>{erreur
    ? <button className="underline" onClick={() => void relire()}>Réessayer de charger les performances</button>
    : !plus ? 'Chargement…' : 'Votre analyse apparaîtra ici dès que des données seront disponibles sur cette période.'}</Vide>;
  const incomplet = vue.periode.jours_ca > 0 && vue.periode.jours_ca < jours;
  const date = debut === fin ? dateCourte(fin) : dateCourte(debut) + ' au ' + dateCourte(fin);
  return <div className="pm-vue perf-page">
    {!!indicateurs.length && <BandeKPI>{indicateurs.map(({ titre, valeur, ecart }) =>
      <div key={titre} className="rounded-card bg-paper" title={ecart == null ? date : date + ' · écart par rapport à la période précédente'}>
        <p>{titre}</p><div className="flex items-center gap-2"><b>{valeur}</b><Ecart valeur={ecart}/></div>
      </div>)}</BandeKPI>}
    {incomplet && <small className="perf-note">Boutique · {vue.periode.jours_ca} jour{vue.periode.jours_ca > 1 ? 's reçus' : ' reçu'} sur {jours} pour la période du {date}.</small>}
    {erreur && <small className="perf-note">Certains indicateurs sont indisponibles. <button className="underline" onClick={() => void relire()}>Réessayer</button></small>}
    {evolution && <Evolution vue={vue} plus={plus}/>}
    {tunnel && plus && <Parcours plus={plus} jours={jours}/>}
    {!!plus?.regard.length && <Profondeur pages={plus.regard}/>}
    <div className="perf-paire">
      {!!plus?.pages.length && <Pages pages={plus.pages}/>}
      {!!plus?.recherches.length && <Recherches lignes={plus.recherches}/>}
    </div>
    <div className="perf-paire">
      {plus?.retention && plus.retention.acheteurs > 0 && <Retention r={plus.retention}/>}
      {plus?.retention && <Clients vue={vue} r={plus.retention}/>}
    </div>
    {!!canaux.length && <Canaux lignes={canaux} vue={vue}/>}
    <div className="perf-paire">
      {!evolution && courbe && <Ventes vue={vue}/>}
      <Objectif vue={vue}/>
    </div>
  </div>;
}

function chiffres(v: VueEnsemble, plus: Agregats | null) {
  const a = v.periode, b = v.avant, jours = v.fenetre.jours;
  const compare = !periodeDuJour(v) && a.jours_ca === jours && b.jours_ca === jours;
  const t = plus && grouperTunnel(plus.tunnel, plus.jours_tunnel);
  const t0 = plus && grouperTunnel(plus.tunnel_avant, plus.jours_tunnel_avant);
  const prec = !periodeDuJour(v) && t?.jours === jours && t0?.jours === jours && t.source === t0.source && t.source !== 'mixte' ? t0 : null;
  const items: { titre: string; valeur: string; ecart: number | null }[] = [];
  function ajouter(titre: string, valeur: number | null, format: (n: number) => string, avant: number | null = null) {
    if (chiffre(valeur)) items.push({ titre, valeur: format(valeur), ecart: chiffre(avant) && avant > 0 ? ecartPct(valeur, avant) : null });
  }
  if (a.jours_ca) ajouter('CA net', a.ca, euro, compare ? b.ca : null);
  if (t && t.visites > 0 && t.jours === jours && t.source === 'shopify') {
    ajouter('Sessions', t.visites, nombre, prec?.visites);
    ajouter('Conversion', diviser(t.commandes, t.visites), n => pct(n, 1, 2), prec && diviser(prec.commandes, prec.visites));
  }
  if (a.jours_ca) {
    ajouter('Commandes', a.commandes, nombre, compare ? b.commandes : null);
    ajouter('Panier moyen', diviser(a.ca, a.commandes), euro, compare ? diviser(b.ca, b.commandes) : null);
  }
  ajouter('Dépenses pub', a.depense, euro);
  if (a.jours_ca === jours) ajouter('CA net / dépenses pub', diviser(a.ca, a.depense), n => ratio(n, 2));
  ajouter('Nouveaux clients', a.nouveaux_clients, nombre, compare ? b.nouveaux_clients : null);
  return items;
}

function Evolution({ vue, plus }: { vue: VueEnsemble; plus: Agregats | null }) {
  const [detail, ouvrir] = useState(false);
  const comparaison = ecartsCA(vue, plus);
  if (!comparaison) return null;
  const { delta, effets } = comparaison;
  return <Bloc titre="Variation du CA net" action={<button className="perf-lien" onClick={() => ouvrir(true)}>Voir le détail <ChevronDown size={14}/></button>}>
    <div className="perf-stats">
      <div><small>Écart total</small><strong>{signe(delta)}</strong></div>
      {effets.map(e => <div key={e.nom}><small>{e.nom}</small><b>{signe(e.valeur)}</b></div>)}
    </div>
    {detail && <Fenetre titre="Variation du CA net" fermer={() => ouvrir(false)}>
      <p className="perf-note">Période précédente · {euro(vue.avant.ca!)} → {euro(vue.periode.ca!)}</p>
      {effets.map(e => <div className="perf-ligne" key={e.nom}><span>{e.nom}</span><b>{signe(e.valeur)}</b></div>)}
      <div className="perf-ligne"><strong>Écart total</strong><strong>{signe(delta)}</strong></div>
      <p className="perf-note">Les effets sont calculés dans cet ordre, en conservant les autres facteurs à leur valeur précédente.</p>
      <Ventes vue={vue}/>
    </Fenetre>}
  </Bloc>;
}

function Clients({ vue, r }: { vue: VueEnsemble; r: NonNullable<Agregats['retention']> }) {
  const { depense, jours_ca, nouveaux_clients } = vue.periode;
  const { commandes, commandes_recurrentes } = r;
  const n = commandes - commandes_recurrentes;
  if (!commandes || commandes < 0 || !chiffre(n) || n < 0 || n > commandes) return null;
  return <Bloc titre="Répartition des commandes">
    <div className="perf-stats">
      <div><small>Premiers achats</small><b>{nombre(n)}</b></div>
      <div><small>Achats récurrents</small><b>{nombre(commandes - n)}</b></div>
    </div>
    <div>
      <div className="perf-rail perf-split"><i style={{ width: pctLargeur(n, commandes) }}/></div>
      <div className="perf-ligne"><small>{pct(n, commandes)}</small><small>{pct(commandes - n, commandes)}</small></div>
    </div>
    {commandes !== vue.periode.commandes &&
      <small className="perf-note">Calcul sur {nombre(commandes)} commandes avec un rang d’achat connu.</small>}
    {nouveaux_clients !== null && nouveaux_clients > 0 && chiffre(depense) && jours_ca === vue.fenetre.jours &&
      <div className="perf-ligne"><span>Dépense pub par nouveau client</span><b>{euro(depense / nouveaux_clients)}</b></div>}
  </Bloc>;
}

function pctLargeur(n: number, total: number) {
  return Math.min(100, Math.max(0, total > 0 ? n * 100 / total : 0)) + '%';
}

function Barre({ valeur, total }: { valeur: number; total: number }) {
  return <span aria-hidden="true" className="perf-rail"><i style={{ width: pctLargeur(valeur, total) }}/></span>;
}

const appareils: Record<string, string> = { mobile: 'Mobile', tablette: 'Tablette', ordinateur: 'Ordinateur' };
function Parcours({ plus, jours }: { plus: Agregats; jours: number }) {
  const [appareil, choisir] = useState('tous');
  const [sorties, afficher] = useState(false);
  const lignes = plus.tunnel.filter(t => t.visites > 0);
  const tous = grouperTunnel(lignes, plus.jours_tunnel);
  if (!tous) return null;
  const actif = lignes.find(x => x.appareil === appareil);
  const t = actif ?? tous;
  const source = t.source === 'shopify' ? 'Shopify' : t.source === 'pixel' ? 'Visiteurs consentants' : 'Shopify et visites consenties';
  const etapes = [t.visites, t.paniers, t.paiements, t.commandes];
  const labels = ['Visites', 'Ajouts au panier', 'Paiements commencés', 'Commandes'];
  const ordonne = etapes.every((n, i) => i === 0 || n <= etapes[i - 1]);
  return <div className="perf-paire">
    <Bloc titre="Parcours d’achat" action={lignes.length > 1 && <select aria-label="Appareil" className="perf-select" value={actif?.appareil ?? 'tous'} onChange={e => choisir(e.target.value)}>
      <option value="tous">Tous les appareils</option>
      {lignes.map(l => <option key={l.appareil} value={l.appareil}>{appareils[l.appareil] ?? l.appareil}</option>)}
    </select>}>
      <div>
        <div className="perf-ligne perf-head">
          <small>{source} · {t.jours}/{jours} j</small>
          {ordonne && <select className="perf-select" aria-label="Mesure du parcours" value={sorties ? 'pertes' : 'passage'} onChange={e => afficher(e.target.value === 'pertes')}>
            <option value="passage">Passage</option><option value="pertes">Écart en nombre</option>
          </select>}
        </div>
        {etapes.map((n, i) => {
          const base = !ordonne || !i ? t.visites : etapes[i - 1];
          return <div key={labels[i]} className="perf-funnel">
            <span>{labels[i]}</span><b>{nombre(n)}</b><Barre valeur={ordonne && sorties ? base - n : n} total={base}/>
            <span>{ordonne && sorties ? (i ? nombre(base - n) : '—') : pct(n, base)}</span>
          </div>;
        })}
      </div>
      <small className="perf-note">{ordonne ? 'Comparaison avec l’étape précédente.' : 'Part des visites. Certaines commandes suivent un accès direct au paiement.'}</small>
    </Bloc>
    <Bloc titre="Conversion par appareil">
      <div className="perf-stats">
        <div><small>Conversion globale</small><b>{pct(tous.commandes, tous.visites, 2)}</b></div>
        <div><small>Ajout au panier</small><b>{pct(tous.paniers, tous.visites, 2)}</b></div>
      </div>
      <div>{lignes.map(l => <div key={l.appareil} className="perf-device">
        <div className="perf-ligne"><span>{appareils[l.appareil] ?? l.appareil}</span><b>{pct(l.commandes, l.visites, 2)}</b></div>
        <Barre valeur={l.commandes / l.visites} total={Math.max(...lignes.map(x => x.commandes / x.visites))}/>
        <small>{nombre(l.visites)} visites · {nombre(l.commandes)} commandes</small>
      </div>)}</div>
    </Bloc>
  </div>;
}

function Retention({ r }: { r: NonNullable<Agregats['retention']> }) {
  return <Bloc titre="Rétention">
    <div className="perf-stats">
      <div><small>Acheteurs récurrents</small><b>{pct(r.recurrents, r.acheteurs)}</b></div>
      {chiffre(r.delai_median_jours) && <div><small>2ᵉ achat médian</small><b>{nombre(r.delai_median_jours)} j</b></div>}
    </div>
    <div>
      <div className="perf-ligne"><span>Acheteurs déjà clients</span><b>{nombre(r.recurrents)} sur {nombre(r.acheteurs)}</b></div>
      <div className="perf-ligne"><span>CA de réachat</span><b>{euro(r.ca_recurrent)}</b></div>
    </div>
    <small className="perf-note">Acheteurs identifiés ayant effectué au moins un réachat sur la période.</small>
  </Bloc>;
}

function Pages({ pages }: { pages: Agregats['pages'] }) {
  const [tri, changer] = useState('conversion');
  const [tout, afficher] = useState(false);
  const lignes = pages.filter(p => p.sessions > 0).sort((a, b) => tri === 'commandes'
    ? b.achats - a.achats : b.achats / b.sessions - a.achats / a.sessions || b.sessions - a.sessions);
  if (!lignes.length) return null;
  return <Bloc titre="Pages d’entrée" action={<select className="perf-select" aria-label="Classer les pages" value={tri} onChange={e => changer(e.target.value)}>
    <option value="conversion">Conversion</option><option value="commandes">Achats</option>
  </select>}>
    <div>
      <div className="perf-pages perf-head"><span>Page</span><span>Sessions</span><span>Achats</span><span>Conv.</span></div>
      {lignes.slice(0, tout ? undefined : 5).map(p => <div key={p.page} className="perf-pages">
        <span title={p.page}>{p.page}</span><span>{nombre(p.sessions)}</span><span>{nombre(p.achats)}</span><b>{pct(p.achats, p.sessions, 2)}</b>
      </div>)}
    </div>
    <small className="perf-note">Google Analytics · principales pages avec au moins 10 sessions.</small>
    {lignes.length > 5 && <button className="perf-lien" aria-expanded={tout} onClick={() => afficher(!tout)}>{tout ? 'Réduire' : 'Voir plus'}</button>}
  </Bloc>;
}

function Recherches({ lignes }: { lignes: Agregats['recherches'] }) {
  const [tout, afficher] = useState(false);
  const termes = lignes.filter(l => l.nombre > 0).sort((a, b) => b.nombre - a.nombre);
  if (!termes.length) return null;
  return <Bloc titre="Recherche sur le site">
    <div>{termes.slice(0, tout ? undefined : 5).map(l => <div className="perf-terme" key={l.terme}>
      <span>{l.terme}</span><Barre valeur={l.nombre} total={termes[0].nombre}/><b>{nombre(l.nombre)}</b>
    </div>)}</div>
    <small className="perf-note">Termes recherchés au moins trois fois sur la période.</small>
    {termes.length > 5 && <button className="perf-lien" aria-expanded={tout} onClick={() => afficher(!tout)}>{tout ? 'Réduire' : 'Voir plus'}</button>}
  </Bloc>;
}

function Profondeur({ pages }: { pages: Agregats['regard'] }) {
  const client = useMoi()?.clientId;
  const { cro } = useModules();
  const [nom, choisir] = useState('');
  const [pertes, changer] = useState(false);
  const [indisponible, masquer] = useState(false);
  const lecture = pageLecture(pages, nom, client, cro);
  if (!lecture) return null;
  const { selection, avecCapture } = lecture;
  const valeurs = [selection.vues, selection.atteint_25, selection.atteint_50, selection.atteint_75, selection.atteint_90];
  if (!selection.vues || valeurs.some((n, i) => !chiffre(n) || n < 0 || (i && n > valeurs[i - 1]))) return null;
  const ecarts = valeurs.slice(1).map((n, i) => valeurs[i] - n);
  const baisse = Math.max(...ecarts);
  const seuils = [0, 25, 50, 75, 90];
  const i = ecarts.indexOf(baisse);
  const apercu = avecCapture && !indisponible;
  const onglets = <div className="perf-tabs">
    <button aria-pressed={!pertes} onClick={() => changer(false)}>Visibilité</button>
    <button aria-pressed={pertes} onClick={() => changer(true)}>Pertes</button>
  </div>;
  const selecteur = <select className="perf-select" aria-label="Page analysée" value={selection.page} onChange={e => choisir(e.target.value)}>
    {pages.map(p => <option key={p.page} value={p.page}>{p.page === '/' ? 'Accueil' : p.page}</option>)}
  </select>;
  return <Bloc titre="Profondeur de lecture" className="perf-lecture" action={apercu ? selecteur : onglets}>
    {apercu ? <Vitrine seuils={seuils} valeurs={valeurs} ecarts={ecarts} pertes={pertes}
      onglets={onglets} erreur={() => masquer(true)} /> : <div className="perf-cro">
      <div>
        {selecteur}
        {avecCapture && indisponible && <p className="perf-note">Aperçu indisponible. <button className="underline" onClick={() => masquer(false)}>Réessayer</button></p>}
        <p className="perf-note">{nombre(selection.vues)} vues avec mesure du défilement</p>
        {baisse > 0 && <p>La plus forte baisse se situe entre {seuils[i]} et {seuils[i + 1]} % de la page.</p>}
      </div>
      <div>{valeurs.slice(1).map((n, k) => <div className="perf-terme" key={k}>
        <span>{pertes ? seuils[k] + ' → ' : ''}{seuils[k + 1]} %</span>
        <Barre valeur={pertes ? ecarts[k] : n} total={selection.vues}/>
        <b>{pertes ? nombre(ecarts[k]) : pct(n, selection.vues)}</b>
      </div>)}</div>
    </div>}
    <small className="perf-note">Un arrêt du défilement peut aussi correspondre à un achat.</small>
  </Bloc>;
}

// La capture publique sert de repère. Les mesures globales par palier ne
// permettent pas d'attribuer des clics ou des pertes à un élément précis.
function Vitrine({ seuils, valeurs, ecarts, pertes, onglets, erreur }: {
  seuils: number[]; valeurs: number[]; ecarts: number[]; pertes: boolean; onglets: React.ReactNode; erreur: () => void;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const grandCadre = useRef<HTMLDivElement>(null);
  const [zoom, agrandir] = useState(false);
  const [actif, choisir] = useState(0);
  const reperes = seuils.slice(1);
  const total = valeurs[0];
  const baisse = Math.max(...ecarts);
  const pic = ecarts.indexOf(baisse);
  const intervalle = (i: number) => seuils[i] + ' → ' + seuils[i + 1] + ' %';
  function avancer(el: HTMLDivElement, fraction: number) {
    el.scrollTop = fraction * el.scrollHeight - el.clientHeight / 2;
  }
  function centrer(el: HTMLDivElement) {
    return (el.scrollTop + el.clientHeight / 2) / el.scrollHeight;
  }
  useEffect(() => {
    if (zoom && cadre.current && grandCadre.current) avancer(grandCadre.current, centrer(cadre.current));
  }, [zoom]);
  function aller(i: number) {
    choisir(i);
    if (cadre.current) avancer(cadre.current, reperes[i] / 100);
  }
  function lire(el: HTMLDivElement) {
    const milieu = centrer(el) * 100;
    choisir(reperes.reduce((precedent, repere, i) =>
      Math.abs(milieu - repere) < Math.abs(milieu - reperes[precedent]) ? i : precedent, 0));
  }
  function capture(grande: boolean) {
    return <div ref={grande ? grandCadre : cadre} role="region" aria-label="Capture défilable de l’accueil The Lucky Hand"
      tabIndex={0} className={'perf-ecran' + (grande ? ' perf-grand' : '')}
      onScroll={e => {
        const el = e.currentTarget;
        if (grande && cadre.current) avancer(cadre.current, centrer(el));
        lire(el);
      }}>
      <img src={accueilTLH} width={390} height={4814} alt="Accueil mobile de The Lucky Hand au 22 décembre 2026" onError={erreur}/>
    </div>;
  }
  return <div className="perf-vitrine">
    <figure>
      <div className="perf-site">
        <span>theluckyhand.fr</span>
        <button type="button" aria-label="Agrandir la capture" aria-haspopup="dialog" onClick={() => agrandir(true)}><Expand size={15}/></button>
      </div>
      {capture(false)}
      <figcaption className="perf-note">Aperçu mobile · 22 déc. 2026</figcaption>
    </figure>
    <div className="perf-paliers">
      <div className="perf-ligne"><h3>Défilement</h3>{onglets}</div>
      <p className="perf-note">{nombre(total)} vues mesurées · tous appareils</p>
      {reperes.map((r, k) => <button key={r} type="button" aria-pressed={actif === k} className="perf-terme" onClick={() => aller(k)}>
        <span>{pertes ? intervalle(k) : r + ' %'}</span>
        <Barre valeur={pertes ? ecarts[k] : valeurs[k + 1]} total={total}/>
        <b>{pertes ? nombre(ecarts[k]) : pct(valeurs[k + 1], total)}</b>
      </button>)}
    </div>
    <div className="perf-palier">
      <h3>À {reperes[actif]} % de la page</h3>
      <strong>{pct(valeurs[actif + 1], total)}</strong>
      <div className="perf-ligne"><span>Vues à ce niveau</span><b>{nombre(valeurs[actif + 1])}</b></div>
      <div className="perf-ligne"><span>Perte de {seuils[actif]} à {reperes[actif]} %</span><b>{nombre(ecarts[actif])}</b></div>
      {baisse > 0 && <button className="perf-baisse" type="button" onClick={() => aller(pic)}>
        <small>Plus forte baisse</small><span>{intervalle(pic)}</span>
        <b>{nombre(baisse)} {baisse === 1 ? 'vue' : 'vues'} en moins</b>
      </button>}
    </div>
    {zoom && <Fenetre titre="Accueil mobile · 22/12/26" fermer={() => agrandir(false)}>{capture(true)}</Fenetre>}
  </div>;
}

function Canaux({ lignes, vue }: { lignes: CanalMesure[]; vue: VueEnsemble }) {
  const [pub, filtrer] = useState(false);
  const [detail, voir] = useState(false);
  const publicite = lignes.some(l => (l.depense ?? 0) > 0);
  const payant = pub && publicite;
  const selection = selectionCanaux(lignes, payant);
  const { base, total } = selection;
  const complet = vue.periode.jours_ca === vue.fenetre.jours;
  const roas = complet && chiffre(total.ca) && publicite;
  const cols = [total.commandes, total.clients, total.depense, total.ca].filter(chiffre).length + (roas ? 1 : 0);
  const nom = (c: CanalMesure) => NOM_CANAL_VUE[c.canal] ?? c.canal;
  const commande = (n: number | null) => n === null ? '—' : nombre(n);
  const devise = (n: number | null) => n === null ? '—' : euro(n);
  function ligne(l: CanalMesure, fin = false) {
    const part = !fin && chiffre(base) && base > 0 && chiffre(l.ca);
    const partTexte = !part ? null
      : l.ca! > 0 && l.ca! < base! * .001 ? '< 0,1 %'
      : l.ca! < base! && l.ca! > base! * .999 ? '> 99,9 %'
      : pct(l.ca!, base!, 1);
    const retour = complet && (!fin || payant) && l.ca !== null && (l.depense ?? 0) > 0 ? diviser(l.ca, l.depense) : null;
    return <tr key={l.canal}>
      <th scope="row">{fin ? 'Total' : nom(l)}</th>
      {total.commandes !== null && <td data-label="Commandes" className="perf-extra">{commande(l.commandes)}</td>}
      {total.clients !== null && <td data-label="Nouveaux clients" className="perf-extra">{commande(l.clients)}</td>}
      {total.depense !== null && <td data-label="Dépenses">{devise(l.depense)}</td>}
      {total.ca !== null && <td data-label="CA attribué" className="perf-val">
        <div className="perf-revenu">
          {part && <small>{partTexte}</small>}
          <span>{devise(l.ca)}</span>
          {part && <Barre valeur={l.ca!} total={base!}/>}
        </div>
      </td>}
      {roas && <td className="perf-extra" data-label="ROAS">{retour === null ? '—' : ratio(retour, 2)}</td>}
    </tr>;
  }
  return <Bloc titre="Résultats par canal" className="perf-acquisition" action={publicite && <div className="perf-tabs">
    <button aria-pressed={!payant} onClick={() => filtrer(false)}>Tous</button>
    <button aria-pressed={payant} onClick={() => filtrer(true)}>Publicité</button>
  </div>}>
    <table className={detail || cols <= 2 ? 'perf-full' : 'perf-short'}>
      <thead><tr>
        <th>Canal</th>
        {total.commandes !== null && <th className="perf-extra">Commandes</th>}
        {total.clients !== null && <th className="perf-extra">Nouveaux clients</th>}
        {total.depense !== null && <th>Dépenses</th>}
        {total.ca !== null && <th>CA attribué</th>}
        {roas && <th className="perf-extra">ROAS</th>}
      </tr></thead>
      <tbody>{selection.lignes.map(c => ligne(c))}</tbody>
      <tfoot>{ligne(total, true)}</tfoot>
    </table>
    {cols > 2 && <button className="perf-lien perf-plus" aria-expanded={detail} onClick={() => voir(!detail)}>
      {detail ? 'Réduire le tableau' : 'Afficher tous les indicateurs'}<ChevronDown size={15}/>
    </button>}
    {(total.clients !== null || total.ca !== null) && <small className="perf-note">
      {total.clients !== null && (!payant && total.clients < vue.premier_contact.nouveaux
        ? `Premier contact connu pour ${nombre(total.clients)} nouveaux clients sur ${nombre(vue.premier_contact.nouveaux)}. `
        : 'Nouveaux clients au premier contact. ')}
      {total.ca !== null && 'CA au dernier contact, en part des canaux affichés.'}
      {payant && roas && ' Le ROAS utilise les ventes attribuées à la publicité.'}
    </small>}
  </Bloc>;
}
