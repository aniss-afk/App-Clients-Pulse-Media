import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { useMoi } from '../auth/Porte';
import { dateCourte, euro, nombre } from '../lib';
import { mesures, type Groupe } from '../services/portefeuille';
import { actionReglement, useTrade } from '../services/trade';
import { campagnes, dansPlage, dossiersDuMode, plageTrade, jourLocal } from '../services/tradeMesures';
import { Bloc, Titre } from '../ui/qg';
import { GraphiqueDepenseCa } from '../ui/Graphique';
import { SelecteurPeriode } from './Accueil';
import { choixMarque, fenetreMarque } from './AccueilVue';
import { Approvisionnement } from './Approvisionnement';
import { actif, dansFiltre, traiter } from './dossiersMetier';
import { useJourUTC, useSignalVentes } from './VentesDuJour';
import './ensemble.css';

type Mesure = [string, string, string, string?];

function Marque({ nom, vers, contenu, mesures, performance, enfants }: {
  nom: string; vers: string; contenu: string; mesures: Mesure[]; performance: string; enfants?: ReactNode;
}) {
  return <section className="duo-marque rounded-card bg-paper">
    <h2><Link to={vers}>{nom}<ArrowUpRight aria-hidden size={18}/></Link></h2>
    <div className="duo-chiffres">
      {mesures.map(([libelle, valeur, url, note]) =>
        <Link key={libelle} to={url}>
          <span>{libelle}</span>
          <strong>{valeur}</strong>
          {note && <small>{note}</small>}
        </Link>)}
    </div>
    {enfants}
    <div className="duo-pied">
      <Link to={vers}>{contenu}<ChevronRight aria-hidden size={15}/></Link>
      <Link to={performance} aria-label={'Performances de ' + nom}>Performances<ChevronRight aria-hidden size={15}/></Link>
    </div>
  </section>;
}

// L’autorisation et l’ordre titulaire/filiale viennent du portefeuille serveur.
// Le stock de produits finis n'inclut jamais les cartes déclarées dans les rachats.
export function Ensemble({ groupe, relire, detail }: {
  groupe: Groupe; relire: () => Promise<void>; detail: boolean;
}) {
  const moi = useMoi();
  const [params, changer] = useSearchParams();
  const choix = choixMarque(params);
  const plage = plageTrade(new URLSearchParams({ vue: choix }), groupe.date, false);
  const [boutique, reprise] = groupe.marques;
  // La boutique clôture à minuit UTC. Les rachats suivent la date de Paris.
  const utc = useJourUTC();
  const fenetre = fenetreMarque(choix, utc);
  const ventes = mesures([boutique], fenetre.fin, fenetre.jours, fenetre.fin === utc);
  const pub = campagnes(groupe, plage);
  const trade = useTrade();
  const equipe = trade.configure && !trade.erreur ? trade.data : null;
  const dossiers = equipe ? dossiersDuMode(equipe.dossiers) : null;
  const demandes = dossiers?.filter(d => dansPlage(plage, d.cree));
  // Le même champ que le filtre « reçu » dans Dossiers. Une livraison
  // annoncée par le transporteur ne vaut pas réception par l’équipe.
  const receptions = dossiers?.filter(d => dansPlage(plage, d.recu));
  useSignalVentes(fenetre.fin === utc ? moi?.clientId : null, relire);
  const periode = '?vue=' + choix;
  const base = '/portefeuille/boutique';
  const perfTLH = '/performance' + periode;
  const perfTOC = base + '/performance' + periode;
  const file = (filtre: string, sur?: string) => {
    const p = new URLSearchParams({ vue: choix, filtre });
    if (sur) {
      p.set('sur', sur);
      p.set('du', plage.du);
      p.set('au', plage.au);
    }
    return base + '/dossiers?' + p;
  };
  const couverture = (n: number, jours = plage.jours) => n < jours ? n + '/' + jours + ' j relevés' : undefined;
  const magasin: Mesure[] = [];
  if (ventes.ca != null) magasin.push(['Ventes', euro(ventes.ca), perfTLH, couverture(ventes.nb, fenetre.jours)]);
  if (ventes.commandes != null) magasin.push(['Commandes', nombre(ventes.commandes), perfTLH]);
  if (ventes.panier != null) magasin.push(['Panier moyen', euro(ventes.panier), perfTLH]);
  if (ventes.depense != null) magasin.push(['Publicité', euro(ventes.depense), perfTLH, couverture(ventes.joursPub, fenetre.jours)]);
  const acquisition: Mesure[] = [];
  if (demandes) acquisition.push(['Nouvelles demandes', nombre(demandes.length), file('recents', 'cree')]);
  if (receptions) acquisition.push(['Lots reçus', nombre(receptions.length), file('tout', 'recu')]);
  if (pub.sessions != null) acquisition.push(['Sessions', nombre(pub.sessions), perfTOC, couverture(pub.joursSessions)]);
  if (pub.depense != null) acquisition.push(['Publicité', euro(pub.depense), perfTOC, couverture(pub.joursPub)]);
  if (pub.sessions == null && pub.arrivees != null)
    acquisition.push(['Arrivées du pixel', nombre(pub.arrivees), perfTOC, couverture(pub.joursArrivees)]);
  const ouverts = dossiers?.filter(actif) ?? [];
  const groupes = [
    ['etiquette', 'Demandes reçues'],
    ['attente', 'Étiquettes et dépôts'],
    ['transit', 'Dossiers en transit'],
    ['fiche,compter,publier', 'Réception et expertise'],
    ['offres', 'Offres en attente'],
    ['controle,regler', 'Contrôle et règlement'],
    ['retour', 'Retours et écarts'],
  ].map(([filtre, nom]) => ({ nom, filtre, n: ouverts.filter(d => dansFiltre(d, filtre)).length }))
    .filter(x => x.n > 0);
  const actions = equipe ? ouverts.filter(d => traiter(d) || actionReglement(equipe, d)).length : 0;
  const parJour = new Map<string, number>();
  if (detail && demandes) for (const d of demandes) {
    const jour = jourLocal(d.cree);
    parJour.set(jour, (parJour.get(jour) ?? 0) + 1);
  }
  const venteParDate = new Map(ventes.lignes.map(j => [j.date, j]));
  const pubParDate = new Map(pub.jours.map(j => [j.date, j]));
  const tableau = detail ? [...new Set([...venteParDate.keys(), ...pubParDate.keys()])].sort().reverse().map(date => ({
    date, ca: venteParDate.get(date)?.ca, commandes: venteParDate.get(date)?.commandes,
    depense: venteParDate.get(date)?.depense, pubTOC: pubParDate.get(date)?.depense,
    demandes: demandes && pubParDate.has(date) ? parJour.get(date) ?? 0 : null,
  })) : [];
  return <>
    <Titre titre={detail ? 'Performances' : 'Vue d’ensemble'} action={<div className="flex items-center gap-2">
      <SelecteurPeriode choix={choix} changer={changer}/>
      <button type="button" className="pm-cercle bg-paper" aria-label="Actualiser les deux marques"
        onClick={() => { void relire(); if (trade.configure) void trade.actualiser(); }}>
        <RefreshCw size={16}/>
      </button>
    </div>}/>
    <div className="duo">
      {fenetre.fin !== plage.au && <small className="text-ink-muted">
        {boutique.nom} · {dateCourte(fenetre.fin)} (UTC) · {reprise.nom} · {dateCourte(plage.au)} (Paris)
      </small>}
      <div className="duo-paire">
        <Marque nom={boutique.nom} contenu="Voir la boutique" vers={'/' + periode}
          performance={perfTLH} mesures={magasin}
          enfants={!magasin.length && <p>Aucun relevé de vente disponible sur cette période.</p>} />
        <Marque nom={reprise.nom} contenu={trade.configure ? "Voir les rachats" : "Voir le trafic"} vers={base + periode}
          performance={perfTOC} mesures={acquisition} enfants={
            trade.erreur ? <p role="alert">{trade.erreur} <button type="button" className="underline" onClick={() => void trade.actualiser()}>Réessayer</button></p>
              : trade.configure && !equipe ? <p role="status">Chargement des dossiers…</p>
              : !acquisition.length && <p>Aucun relevé disponible sur cette période.</p>} />
      </div>
      {!detail && !!ouverts.length && <Bloc titre="Dossiers en cours · Trade or Cash" action={<Link className="duo-action" to={file('actifs')}>
        {nombre(ouverts.length)} au total <ArrowUpRight size={16}/></Link>}>
        <div className="duo-file">
          {groupes.map(({ filtre, nom, n }) => <Link key={filtre} to={file(filtre)}>
            <span>{nom}</span><b>{nombre(n)}<ChevronRight size={14}/></b>
            <span className="duo-piste"><i style={{width: n / ouverts.length * 100 + '%'}}/></span>
          </Link>)}
        </div>
        {!!actions && <Link className="duo-action self-start" to={file('actions')}>
          {nombre(actions)} dossier{actions === 1 ? '' : 's'} à traiter <ChevronRight size={15}/>
        </Link>}
      </Bloc>}
      {!detail && !!boutique.produits?.length && <Approvisionnement produits={boutique.produits} marque={boutique.nom}/>}
      {detail && fenetre.jours > 1 && ventes.lignes.some(j => j.ca || j.depense) &&
        <Bloc titre={'Ventes et publicité · ' + boutique.nom}><GraphiqueDepenseCa points={ventes.lignes}/></Bloc>}
      {detail && (!!magasin.length || !!acquisition.length) && <Bloc titre="Détail par jour">
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
            <thead><tr><th/><th colSpan={3}>{boutique.nom}</th><th colSpan={2}>{reprise.nom}</th></tr>
              <tr className="text-ink-muted"><th className="text-left">Date</th><th>Ventes</th><th>Commandes</th><th>Publicité</th><th>Demandes</th><th>Publicité</th></tr>
            </thead>
            <tbody>{tableau.map(j => <tr key={j.date} className="border-t border-line">
              <td className="text-left">{dateCourte(j.date)}</td><td>{j.ca == null ? '—' : euro(j.ca)}</td>
              <td>{j.commandes ?? '—'}</td><td>{j.depense == null ? '—' : euro(j.depense)}</td><td>{j.demandes ?? '—'}</td>
              <td>{j.pubTOC == null ? '—' : euro(j.pubTOC)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </Bloc>}
    </div>
  </>;
}
