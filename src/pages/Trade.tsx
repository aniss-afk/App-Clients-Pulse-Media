import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  BarChartHorizontal,
  Table2,
  Info,
  Ticket,
  ClipboardCheck,
  ChevronRight,
  ChevronLeft,
  Truck,
  FileCheck2,
  Wallet,
  Undo2,
  Send,
  ScanLine,
  ChevronDown,
  ChevronUp,
  Check,
  PackageCheck,
  Handshake,
  RefreshCw,
  X,
  Clock,
} from 'lucide-react';
import { Bloc, Titre, Vide } from '../ui/qg';
import { BandeKPI } from '../ui/BandeKPI';
import { euro, nombre, dateCourte } from '../lib';
import { prevoir } from './Approvisionnement';
import { type Groupe } from '../services/portefeuille';
import { useTrade, type Fiche } from '../services/trade';
import {
  action,
  aAccepte,
  bilanLots,
  campagnes,
  dansPlage,
  dossiersDuMode,
  estRecu,
  etapesExternes,
  etatExpedition,
  heureLocale,
  jourLocal,
  lotEnCours,
  mesuresCanaux,
  nomCanal,
  periodesTrade,
  plageTrade,
  reglement,
  statutEtiquette,
  valeurCanal,
  portVendeur,
  totauxDeclares,
  volumeDeclare,
  volumesExternes,
  type Indicateur,
  type PlageTrade,
  type Publicite,
} from '../services/tradeMesures';
import { actif, dansFiltre, initiales, libelleGroupe, statut, ecarts } from './dossiersMetier';
import { ComparaisonCanaux, Repartition } from './ComparaisonCanaux';
import './trade.css';

const base = '/portefeuille/boutique';
const taux = (n: number, d: number) =>
  d ? ((n * 100) / d).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %' : '—';
const prix = (n: number) => euro(Math.round(n * 100) / 100);
const filtrePeriode = (p: PlageTrade) => new URLSearchParams({ periode: p.choix, vue: p.vue });
type KPI = [string, string | number, string?];
function Chiffres({ items }: { items: KPI[] }) {
  return items.length ? (
    <BandeKPI>
      {items.map(([t, v, aide]) => (
        <div key={t} className="rounded-card bg-paper">
          <p>{t}</p>
          <b>{v}</b>
          {aide && <small>{aide}</small>}
        </div>
      ))}
    </BandeKPI>
  ) : null;
}
function LecturePeriode({ fermer, avecDossiers }: { fermer: () => void; avecDossiers: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="px-help" aria-label="Comment lire la période" onCancel={fermer}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg">Comment lire la période</h2>
        <button className="pm-cercle" aria-label="Fermer" onClick={fermer}>
          <X size={15} />
        </button>
      </div>
      <p>
        Les arrivées comptent les entrées enregistrées par le pixel. Plusieurs entrées peuvent appartenir à
        une même session. Une session regroupe des visites liées et ne correspond pas nécessairement à une
        personne distincte.
      </p>
      <p>
        Les pourcentages par canal portent sur le total de l’indicateur sélectionné. Les jours sans relevé
        sont exclus des totaux. La journée en cours est provisoire.
      </p>
      {avecDossiers && (
        <>
          <p>
            Un lead correspond à une demande de rachat ou d’échange. Une arrivée seule ne suffit pas à compter
            un lead.
          </p>
          <p>
            La vue d’ensemble compte les événements à la date où ils ont eu lieu. Les étapes en cours et les
            derniers mouvements de colis restent à jour, quelle que soit la période sélectionnée.
          </p>
          <p>
            Performances suit les demandes créées durant la période jusqu’à leur état actuel. Les résultats
            peuvent évoluer tant que des dossiers sont ouverts.
          </p>
        </>
      )}
    </dialog>
  );
}

export function Trade({ groupe, relire, combine }: { groupe: Groupe; relire?: () => void; combine?: boolean }) {
  const { pathname } = useLocation();
  const [params, changer] = useSearchParams();
  const [aide, expliquer] = useState(false);
  const detail = pathname.endsWith('/performance');
  const p = plageTrade(params, groupe.date, detail);
  const { data, chargement, erreur, actualiser, configure } = useTrade();
  // Tests isolés avant tout calcul, y compris les aperçus et les liens vers les dossiers.
  const dossiers = configure && !erreur && data ? dossiersDuMode(data.dossiers) : undefined;
  const demandes = dossiers?.filter((d) => dansPlage(p, d.cree)) ?? [];
  const publicite = campagnes(groupe, p);
  const { joursPub, joursArrivees, joursSessions, arrivees, depense, sessions } = publicite;
  const indications = (n: number) => (n < p.jours ? n + ' / ' + p.jours + ' jours relevés' : undefined);
  const trafic: KPI[] = [];
  if (sessions != null) trafic.push(['Sessions', nombre(sessions), indications(joursSessions)]);
  if (arrivees != null) trafic.push(['Arrivées du pixel', nombre(arrivees), indications(joursArrivees)]);
  if (depense != null) trafic.push(['Dépenses pub', prix(depense), indications(joursPub)]);
  const disponible = !!dossiers?.length;
  const choisir = (choix: string) => changer({ periode: choix }, { replace: true });
  const infos = { plage: p, pub: publicite, demandes, trafic };
  const marque = groupe.marques[0];
  // Pour la paire TLH / TOC, le stock des produits finis appartient à la vue commune.
  const produits = combine ? [] : prevoir(marque.produits ?? [], 30, 100).slice(0, 3);
  const stock =
    detail || !produits.length ? null : (
      <Bloc
        className="px-stock"
        titre={'Produits finis · ' + marque.nom}
        action={
          <Link className="pm-cercle" aria-label="Voir les stocks" to={'/portefeuille/ensemble?vue=' + p.vue}>
            <ArrowUpRight size={15} />
          </Link>
        }
      >
        {produits.map((produit, i) => (
          <div key={produit.nom + i}>
            <div className="px-produit">
              <b>{produit.nom}</b>
              <span>
                {produit.stock === 0
                  ? 'Épuisé'
                  : produit.autonomie < 1
                    ? '< 1 j'
                    : nombre(Math.floor(produit.autonomie)) + ' j'}
              </span>
            </div>
            <div className="tc-bar">
              <i
                style={{
                  width: 100 * produit.couvert + '%',
                  background: produit.autonomie < 7 ? 'var(--red)' : 'var(--ink)',
                }}
              />
            </div>
          </div>
        ))}
        <small>Couverture sur 30 jours au rythme des 28 derniers jours.</small>
      </Bloc>
    );
  return (
    <>
      <Titre
        titre={detail ? 'Performances' : combine ? (configure ? 'Rachats' : 'Trafic') : 'Vue d’ensemble'}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <label className="px-period">
              <select aria-label="Période" value={p.choix} onChange={(e) => choisir(e.target.value)}>
                {periodesTrade.map(([id, nom]) => (
                  <option key={id} value={id}>
                    {nom}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} />
            </label>
            <button
              className="pm-cercle"
              aria-label="Comment lire la période"
              onClick={() => expliquer(true)}
            >
              <Info size={16} />
            </button>
            {(relire || configure) && (
              <button
                className="pm-cercle"
                aria-label="Actualiser les résultats"
                onClick={() => {
                  relire?.();
                  if (configure) void actualiser();
                }}
              >
                <RefreshCw size={15} />
              </button>
            )}
          </div>
        }
      />
      {aide && <LecturePeriode avecDossiers={disponible} fermer={() => expliquer(false)} />}
      <div className={'pm-vue px-hub' + (!detail ? ' px-overview' : '')} key={p.choix + String(detail)}>
        {erreur && (
          <p role="alert" className="text-sm">
            {erreur}{' '}
            <button className="underline" onClick={() => void actualiser()}>
              Réessayer
            </button>
          </p>
        )}
        {chargement && !dossiers && (
          <p role="status" className="text-sm">
            Chargement des dossiers…
          </p>
        )}
        {disponible && !detail ? (
          <Ensemble {...infos} dossiers={dossiers!} date={groupe.date} stock={stock} />
        ) : demandes.length || trafic.length ? (
          <Performance {...infos} detail={detail} stock={stock} />
        ) : (
          <>
            {!erreur && !chargement ? (
              <Vide>
                {disponible
                  ? 'Aucune demande créée sur cette période.'
                  : 'Vos résultats apparaîtront dès le premier relevé de cette période.'}
                {p.choix !== '28' &&
                  groupe.marques[1].jours.some(
                    (j) => j.sessions != null || j.depense != null || j.arrivees_par_canal,
                  ) && (
                    <>
                      {' '}
                      <button className="underline" onClick={() => choisir('28')}>
                        Voir les 28 derniers jours
                      </button>
                    </>
                  )}
              </Vide>
            ) : null}
            {stock}
          </>
        )}
      </div>
    </>
  );
}

type Infos = { plage: PlageTrade; pub: Publicite; demandes: Fiche[]; trafic: KPI[] };
const etapes = [
  ['Étiquette', 'Étiquette', 'etiquette', Ticket],
  ['Dépôt attendu', 'Dépôt', 'attente', Clock],
  ['En transit', 'Transit', 'transit', Truck],
  ['Expertise', 'Expertise', 'fiche,compter,publier', ScanLine],
  ['Offre publiée', 'Offre', 'offre', Send],
  ['Justificatifs', 'Pièces', 'controle', FileCheck2],
  ['Règlement', 'Paiement', 'regler', Wallet],
  ['Retour', 'Retour', 'retour', Undo2],
] as const;
const etapesMake = [
  [etapesExternes.etiquette, 'Demande', 'etiquette', ClipboardCheck],
  [etapesExternes.attente, 'Étiquette', 'attente', Ticket],
  [etapesExternes.transit, 'Transit', 'transit', Truck],
  ...etapes.slice(3),
] as const;
function Parcours({ f }: { f: Fiche }) {
  const ref = useRef<HTMLOListElement>(null);
  const retour = f.etape === 'retour' || ecarts(f);
  const etiquette = statutEtiquette(f);
  const lot = lotEnCours(f);
  const sequence = [
    ...(f.externe ? [['Demande', ClipboardCheck, true] as const] : []),
    [
      etiquette ?? (portVendeur(f) ? 'Fiche' : 'Étiquette'),
      portVendeur(f) ? ClipboardCheck : Ticket,
      !etiquette && !!(f.envoi.aller || action(f, 'etiquette') || action(f, 'fiche_prete') || (f.externe && f.etape !== 'etiquette')),
    ],
    [lot ? 'Dépôt ' + (lot.livres + lot.transit) + '/' + lot.total : 'Colis envoyé', Truck,
      lot ? lot.livres + lot.transit === lot.total : !!(action(f, 'depot') || estRecu(f))],
    [lot ? 'Réception du lot' : 'Colis reçu', PackageCheck, !!estRecu(f)],
    ['Expertise', ScanLine, !!f.offre],
    ['Offre publiée', Send, !!action(f, 'publier')],
    ['Accord', Handshake, aAccepte(f)],
    ['Pièces validées', FileCheck2, !!action(f, 'controle')],
    ['Règlement', Wallet, f.etape === 'regle'],
  ] as const;
  const steps = retour
    ? [...sequence.filter((s) => s[2]), [ecarts(f) ? 'Retour des écarts' : 'Retour', Undo2, false] as const]
    : sequence;
  const courant = steps.findIndex((s) => !s[2]);
  useEffect(() => {
    const el = ref.current,
      step = el?.children[courant] as HTMLElement | undefined;
    if (!el || !step) return;
    const centrer = () => {
      el.scrollLeft = step.offsetLeft - (el.clientWidth - step.offsetWidth) / 2;
    };
    centrer();
    const ro = new ResizeObserver(centrer);
    ro.observe(el);
    return () => ro.disconnect();
  }, [f.uid, courant]);
  return (
    <ol className="px-track" aria-label="Étapes de l’envoi" ref={ref} tabIndex={0}>
      {steps.map(([titre, I, passe], i) => (
        <li data-past={passe} aria-current={i === courant ? 'step' : undefined} key={titre}>
          <div>
            <I size={18} strokeWidth={1.75} />
            {passe && (
              <i>
                <Check size={10} strokeWidth={3} />
              </i>
            )}
          </div>
          <span>{titre}</span>
        </li>
      ))}
    </ol>
  );
}

function EnCours({ liste, plage }: { liste: Fiche[]; plage: PlageTrade }) {
  const [id, selection] = useState('');
  const [individuel, afficher] = useState(false);
  const d = liste.find((x) => x.uid === id) ?? liste[0];
  const idx = liste.indexOf(d);
  if (!d) return null;
  const uniquementMake = liste.every((x) => x.externe);
  return (
    <Bloc
      titre={liste.length + ' dossier' + (liste.length !== 1 ? 's' : '') + ' en cours'}
      className="px-journey"
      action={
        <div className="pf-tabs">
          <button aria-pressed={!individuel} onClick={() => afficher(false)}>
            Par étape
          </button>
          <button aria-pressed={individuel} onClick={() => afficher(true)}>
            Par lead
          </button>
        </div>
      }
    >
      {!individuel ? (
        <div className="px-counts">
          {(uniquementMake ? etapesMake : etapes).map(([nom, court, filtre, I]) => {
            const n = liste.filter((f) => dansFiltre(f, filtre)).length;
            const libelle = libelleGroupe(filtre, liste);
            const params = filtrePeriode(plage);
            params.set('filtre', filtre);
            return (
              <Link key={nom} to={base + '/dossiers?' + params} aria-label={(libelle ?? nom) + ' · ' + n}>
                <I strokeWidth={1.6} size={21} />
                <strong>{n}</strong>
                <span>{libelle ?? nom}</span>
                <span className="px-abrev">{court}</span>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="px-lead">
          <div className="px-person">
            <span className="px-avatar">{initiales(d.nom)}</span>
            <div className="px-person-title">
              <label>
                <b>{d.nom}</b>
                <ChevronDown size={15} />
                <select
                  aria-label="Choisir le lead"
                  value={d.uid}
                  onChange={(e) => selection(e.target.value)}
                >
                  {liste.map((x) => (
                    <option key={x.uid} value={x.uid}>
                      {x.nom} · {x.id} · {statut(x)}
                    </option>
                  ))}
                </select>
              </label>
              <small>
                {d.id} · {dateCourte(jourLocal(d.cree))} à {heureLocale(d.cree)} · {statut(d)} ·{' '}
                {volumeDeclare(d)}
              </small>
            </div>
            <div className="px-nav">
              <small>
                {idx + 1} / {liste.length}
              </small>
              <button
                aria-label="Lead précédent"
                className="pm-cercle"
                disabled={idx === 0}
                onClick={() => selection(liste[idx - 1].uid)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                aria-label="Lead suivant"
                className="pm-cercle"
                disabled={idx === liste.length - 1}
                onClick={() => selection(liste[idx + 1].uid)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          <Parcours f={d} />
        </div>
      )}
    </Bloc>
  );
}

function Apercu({ data, date, colis = false }: { data: Fiche[]; date: string; colis?: boolean }) {
  const [page, tourner] = useState(0);
  const lignes = data
    .flatMap((d) => {
      const e = colis
        ? etatExpedition(d)
        : {
            date: d.cree,
            etat: volumeDeclare(d),
            suivi: d.canal ? nomCanal(d.canal) : d.id,
          };
      return e ? [{ ...e, d }] : [];
    })
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const taille = 5;
  const [limite, afficher] = useState(taille);
  const liste = useRef<HTMLUListElement>(null);
  const fin = Math.max(0, Math.ceil(lignes.length / taille) - 1),
    index = Math.min(fin, page);
  const visibles = colis ? lignes.slice(index * taille, (index + 1) * taille) : lignes.slice(0, limite);
  useLayoutEffect(() => {
    if (!colis && liste.current) liste.current.scrollTop = limite === taille ? 0 : liste.current.scrollHeight;
  }, [limite, colis]);
  const titre = colis ? 'Suivi des colis' : 'Nouveaux leads';
  if (!lignes.length) return null;
  return (
    <Bloc
      titre={titre}
      className={'pm-feed ' + (colis ? 'pm-packages' : 'pm-entries')}
      action={
        colis && fin > 0 ? (
          <div className="px-nav">
            <button
              className="pm-cercle"
              disabled={!index}
              aria-label={titre + ' · page précédente'}
              onClick={() => tourner(index - 1)}
            >
              <ChevronLeft size={15} />
            </button>
            <button
              className="pm-cercle"
              disabled={index === fin}
              aria-label={titre + ' · page suivante'}
              onClick={() => tourner(index + 1)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        ) : undefined
      }
    >
      <ul
        ref={liste}
        id={colis ? 'liste-colis' : 'liste-leads'}
        aria-label={titre}
        tabIndex={!colis && limite > taille ? 0 : undefined}
      >
        {visibles.map((x) => (
          <li key={x.d.uid}>
            <div className="pm-who">
              {!colis && <span className="px-avatar">{initiales(x.d.nom)}</span>}
              <div>
                {colis && lotEnCours(x.d) ? (
                  <Link className="hover:underline" to={base + '/dossiers?' + new URLSearchParams({ id: x.d.uid, onglet: 'colis' })}>
                    <b>{x.d.nom}</b>
                    <small>{x.suivi} <ArrowUpRight size={12} className="inline" /></small>
                  </Link>
                ) : <><b>{x.d.nom}</b><small>{x.suivi || x.d.id}</small></>}
                {!colis && x.d.externe && <small>{statut(x.d)}</small>}
              </div>
            </div>
            <span>{x.etat}</span>
            <time dateTime={x.date}>
              <b>{heureLocale(x.date)}</b>
              <small>{jourLocal(x.date) === date ? 'Aujourd’hui' : dateCourte(jourLocal(x.date))}</small>
            </time>
          </li>
        ))}
      </ul>
      {!colis && lignes.length > taille && (
        <div className="pm-suite">
          {limite > taille && (
            <button aria-controls="liste-leads" onClick={() => afficher(taille)}>
              Voir moins <ChevronUp size={15} />
            </button>
          )}
          {limite < lignes.length && (
            <button aria-controls="liste-leads" onClick={() => afficher((n) => n + taille)}>
              Voir plus <ChevronDown size={15} />
            </button>
          )}
        </div>
      )}
    </Bloc>
  );
}
function Ensemble({
  dossiers,
  demandes,
  trafic,
  plage,
  date,
  pub,
  stock,
}: Infos & { dossiers: Fiche[]; date: string; stock: ReactNode }) {
  const liste = dossiers.filter(actif);
  const offres = dossiers.filter((f) => dansPlage(plage, action(f, 'publier')));
  const accords = offres.filter(aAccepte).length;
  const attentes = offres.filter((f) => f.etape === 'offre').length;
  const refus = offres.filter((f) => f.choix === 'refus').length;
  const autres = offres.length - accords - attentes - refus;
  const regles = bilanLots(dossiers.filter((f) => dansPlage(plage, reglement(f))));
  const kpis: KPI[] = [
    ['Leads', nombre(demandes.length)],
    ['Colis reçus', nombre(dossiers.filter((f) => dansPlage(plage, estRecu(f))).length)],
    ['Lots réglés', nombre(regles.payes.length)],
    [
      'Offres acceptées',
      nombre(dossiers.filter((f) => aAccepte(f) && dansPlage(plage, action(f, 'decision'))).length),
    ],
  ];
  if (regles.cartes != null) kpis.push(['Cartes acquises', nombre(regles.cartes)]);
  const lignes = [
    ['Acceptées', accords],
    ['En attente', attentes],
    ['Refusées', refus],
    ...(autres ? [['Expirées ou retirées', autres]] : []),
  ] as [string, number][];
  const carte = () => {
    let debut = 0;
    return lignes
      .map(([, n], index) => {
        const fin = debut + (n / offres.length) * 100;
        const arc =
          ['var(--ink)', 'var(--red)', 'var(--line-2)', 'var(--ink-2)'][index] +
          ' ' +
          debut +
          '% ' +
          fin +
          '%';
        debut = fin;
        return arc;
      })
      .join(',');
  };
  return (
    <>
      <Chiffres items={[...kpis, ...trafic]} />
      <EnCours liste={liste} plage={plage} />
      <div className="px-mosaic">
        <Apercu data={demandes} date={date} />
        <Apercu data={dossiers} date={date} colis />
        {offres.length > 0 && (
          <Bloc titre="Offres publiées" className="px-offres">
            <div className="px-donut-wrap">
              <div className="px-donut" style={{ background: 'conic-gradient(' + carte() + ')' }}>
                <div>
                  <b>{offres.length}</b>
                  <small>publiées</small>
                </div>
              </div>
              <div>
                {lignes.map(([l, n]) => (
                  <div key={l} className="px-legend">
                    <i />
                    {l}
                    <b>{n}</b>
                  </div>
                ))}
              </div>
            </div>
          </Bloc>
        )}
        {stock}
      </div>
      {!demandes.length && <Acquisition pub={pub} plage={plage} demandes={demandes} />}
    </>
  );
}
type Graphique = 'arrivees' | 'sessions' | 'depense' | 'leads' | 'regles' | 'cartes';
function Evolution({ pub, demandes }: { pub: Publicite; demandes: Fiche[] }) {
  const [choix, choisir] = useState<Graphique | null>(null);
  const [idx, selection] = useState(-1);
  const series: [Graphique, string][] = [];
  if (demandes.length) series.push(['leads', 'Leads']);
  if (pub.arrivees != null) series.push(['arrivees', 'Arrivées']);
  if (pub.sessions != null) series.push(['sessions', 'Sessions']);
  if (pub.depense != null) series.push(['depense', 'Dépenses']);
  if (demandes.some((f) => f.etape === 'regle')) series.push(['regles', 'Réglés'], ['cartes', 'Cartes']);
  if (!series.length) return null;
  const cle = series.find((s) => s[0] === choix)?.[0] ?? series[0][0];
  const ds = new Map<string, Fiche[]>();
  for (const f of demandes) {
    const jour = jourLocal(f.cree);
    if (!ds.has(jour)) ds.set(jour, []);
    ds.get(jour)!.push(f);
  }
  const valeurs = pub.jours.map((j) => {
    const leads = ds.get(j.date) ?? [];
    const n =
      cle === 'leads'
        ? leads.length
        : cle === 'regles'
          ? bilanLots(leads).payes.length
          : cle === 'cartes'
            ? bilanLots(leads).cartes
            : j[cle];
    const texte = n == null ? 'Sans relevé' : cle === 'depense' ? prix(n) : nombre(n);
    return { date: j.date, n, texte };
  });
  const max = Math.max(1, ...valeurs.map((v) => v.n ?? 0));
  const actif = valeurs[idx] ?? [...valeurs].reverse().find((v) => v.n != null) ?? valeurs[0];
  return (
    <Bloc
      titre="Évolution"
      action={
        <div className="pf-tabs">
          {series.map(([t, l]) => (
            <button
              key={t}
              aria-pressed={t === cle}
              onClick={() => {
                choisir(t);
                selection(-1);
              }}
            >
              {l}
            </button>
          ))}
        </div>
      }
    >
      <div className="px-summary" aria-live="polite">
        <strong>{actif.texte}</strong>
        <small>{dateCourte(actif.date)}</small>
      </div>
      <div className="px-trend">
        {valeurs.map((x, i) => (
          <button
            key={x.date}
            aria-label={dateCourte(x.date) + ' · ' + x.texte}
            title={dateCourte(x.date) + ' · ' + x.texte}
            aria-pressed={actif === x}
            onMouseEnter={() => selection(i)}
            onClick={() => selection(i)}
            onFocus={() => selection(i)}
          >
            <i
              data-missing={x.n == null}
              style={{
                height: x.n == null ? '100%' : x.n === 0 ? '1px' : Math.max(1, (100 * x.n) / max) + '%',
              }}
            />
          </button>
        ))}
      </div>
      <div className="pf-sub">
        <span>{dateCourte(valeurs[0].date)}</span>
        <span>
          {valeurs.some((x) => x.n == null)
            ? 'Hachures · sans relevé'
            : ['leads', 'regles', 'cartes'].includes(cle)
              ? 'Par date de demande'
              : ''}
        </span>
        <span>{dateCourte(valeurs[valeurs.length - 1].date)}</span>
      </div>
    </Bloc>
  );
}
function Etapes({ demandes }: { demandes: Fiche[] }) {
  const volumes = volumesExternes(demandes);
  const declares = totauxDeclares(demandes);
  const lignes: [string, number][] = [
    ['Leads', demandes.length],
    ['Colis envoyés', demandes.filter((d) => action(d, 'depot') || estRecu(d)).length],
    ['Colis reçus', demandes.filter(estRecu).length],
    [
      'Offres envoyées',
      demandes.filter((d) => d.choix || d.etape === 'offre' || action(d, 'publier')).length,
    ],
    ['Accords', demandes.filter(aAccepte).length],
    ['Lots réglés', bilanLots(demandes).payes.length],
  ];
  return (
    <Bloc titre="Du lead au règlement" action={<small>Par étape</small>}>
      <div className="px-funnel">
        {lignes.map(([nom, v], i) => {
          const avant = lignes[Math.max(0, i - 1)][1];
          return (
            <div key={nom}>
              <span>{nom}</span>
              <b>{nombre(v)}</b>
              <div className="tc-bar">
                <i style={{ width: (avant ? Math.min(100, (v / avant) * 100) : 0) + '%' }} />
              </div>
              <span>{i ? taux(v, avant) : '—'}</span>
            </div>
          );
        })}
      </div>
      <small>
        {nombre(demandes.filter(actif).length)} en cours ·{' '}
        {nombre(demandes.filter((f) => f.choix === 'refus').length)} refus
      </small>
      {declares.lots > 0 && (
        <p className="text-sm">{nombre(declares.cartes)} carte{declares.cartes > 1 ? 's déclarées' : ' déclarée'} sur {nombre(declares.lots)} lot{declares.lots > 1 ? 's' : ''}</p>
      )}
      {volumes.size > 0 && (
        <details>
          <summary className="cursor-pointer text-sm">Anciens lots sans quantité exacte</summary>
          <dl className="mt-2 text-sm">
            {[...volumes].map(([lot, n]) => (
              <div key={lot} className="flex flex-wrap justify-between gap-2">
                <dt>{lot}</dt>
                <dd>{nombre(n)} dossier{n > 1 ? 's' : ''}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </Bloc>
  );
}

const classements: [Indicateur, string][] = [
  ['leads', 'Leads'],
  ['arrivees', 'Arrivées'],
  ['acquis', 'Lots réglés'],
  ['depense', 'Dépenses'],
  ['conversion', 'Conversion'],
  ['cartes', 'Cartes'],
  ['rendement', 'Cartes / 100 €'],
];
function Acquisition({ pub, demandes, plage }: Omit<Infos, 'trafic'>) {
  const [tri, classer] = useState<Indicateur | null>(null);
  const [tableau, basculer] = useState(false);
  const [etat, selection] = useState('');
  const lots = bilanLots(demandes);
  const famille = lots.etats.has(etat) ? etat : '';
  const canaux = mesuresCanaux(pub, demandes, famille);
  const options = classements.filter(([cle]) => canaux.some((c) => valeurCanal(c, cle) != null));
  if (!options.length) return null;
  const indicateur = options.find(([cle]) => cle === tri)?.[0] ?? options[0][0];
  canaux.sort((a, b) => (valeurCanal(b, indicateur) ?? -1) - (valeurCanal(a, indicateur) ?? -1));
  const lien = (canal: string) => {
    const params = filtrePeriode(plage);
    for (const [k, v] of Object.entries({
      filtre: 'tout',
      du: plage.du,
      au: plage.au,
      sur: 'cree',
      origine: 'perf',
      canal,
    }))
      params.set(k, v);
    return base + '/dossiers?' + params;
  };
  const filtre = canaux.some((c) => c.cartes != null) && lots.etats.size > 0;
  return (
    <Bloc
      titre="Acquisition par canal"
      className="pb-acq"
      action={
        <div className="pb-controls">
          {filtre && (
            <label className="rt-sort">
              <select
                aria-label="État des cartes"
                value={famille}
                onChange={(e) => {
                  selection(e.target.value);
                  if (indicateur !== 'rendement') classer('cartes');
                }}
              >
                <option value="">Toutes les cartes</option>
                {[...lots.etats.keys()].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
          )}
          {options.length > 1 && (
            <label className="rt-sort">
              <select
                aria-label="Classer les canaux"
                value={indicateur}
                onChange={(e) => classer(e.target.value as Indicateur)}
              >
                {options.map(([cle, label]) => (
                  <option key={cle} value={cle}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
          )}
          <div className="pf-tabs pm-display" role="group" aria-label="Affichage des canaux">
            <button
              title="Comparaison"
              aria-label="Comparaison graphique"
              aria-pressed={!tableau}
              onClick={() => basculer(false)}
            >
              <BarChartHorizontal size={16} />
            </button>
            <button
              title="Tableau détaillé"
              aria-label="Tableau détaillé"
              aria-pressed={tableau}
              onClick={() => basculer(true)}
            >
              <Table2 size={16} />
            </button>
          </div>
        </div>
      }
    >
      <ComparaisonCanaux
        canaux={tableau ? canaux : canaux.filter((c) => valeurCanal(c, indicateur) != null)}
        indicateur={indicateur}
        famille={famille || 'Cartes'}
        lien={lien}
        tableau={tableau}
      />
      {indicateur === 'arrivees' && (
        <small>Entrées enregistrées par le pixel. Une session peut comporter plusieurs arrivées.</small>
      )}
    </Bloc>
  );
}
function Ventilation({ demandes }: { demandes: Fiche[] }) {
  const { payes, virements, avoirs, cartes, etats, premieres } = bilanLots(demandes);
  if (!payes.length) return null;
  const premier = premieres ?? payes.filter((d) => d.premier).length;
  const retour = payes.length - premier;
  return (
    <div className="px-results pm-breakdown">
      {cartes != null && cartes > 0 && virements != null && avoirs != null && (
        <Bloc titre="Valeur par carte">
          <div className="px-summary">
            <strong>{prix((virements + avoirs) / cartes)}</strong>
            <small>hors frais et publicité</small>
          </div>
          <Repartition
            lignes={[
              ['Virements', virements, prix(virements)],
              ['Crédits boutique', avoirs, prix(avoirs)],
            ]}
          />
          <small>Les crédits correspondent à leur valeur nominale.</small>
        </Bloc>
      )}
      {cartes != null && cartes > 0 && (
        <Bloc titre="Cartes acquises">
          <div className="px-summary">
            <strong>{nombre(cartes)}</strong>
            <small>par état</small>
          </div>
          {[...etats]
            .sort((a, b) => b[1] - a[1])
            .map(([nom, n]) => (
              <div className="px-grade" key={nom}>
                <span>{nom}</span>
                <div className="tc-bar">
                  <i style={{ width: (100 * n) / cartes + '%' }} />
                </div>
                <b>{nombre(n)}</b>
                <small>{taux(n, cartes)}</small>
              </div>
            ))}
        </Bloc>
      )}
      <Bloc titre="Récurrence">
        <div className="px-summary">
          <strong>{taux(retour, payes.length)}</strong>
          <small>des lots réglés</small>
        </div>
        <Repartition
          lignes={[
            [premieres == null ? 'Première demande' : 'Première cession', premier, nombre(premier)],
            [premieres == null ? 'Demandes suivantes' : 'Cessions suivantes', retour, nombre(retour)],
          ]}
        />
        {premieres == null && (
          <small>Par rang de demande du vendeur, quel que soit le résultat de la première.</small>
        )}
      </Bloc>
    </div>
  );
}

function Performance({
  demandes,
  plage,
  pub,
  trafic,
  detail,
  stock,
}: Infos & { detail: boolean; stock: ReactNode }) {
  const indicateurs: KPI[] = [];
  const lots = bilanLots(demandes);
  if (demandes.length) {
    indicateurs.push(
      ['Leads', nombre(demandes.length)],
      ['Lead → règlement', taux(lots.payes.length, demandes.length)],
    );
    if (lots.cartes != null && lots.cartes > 0) indicateurs.push(['Cartes acquises', nombre(lots.cartes)]);
    if (pub.sessions && pub.joursSessions === plage.jours)
      indicateurs.push(['Leads / sessions', taux(demandes.length, pub.sessions)]);
  }
  const graphique = plage.jours > 1;
  return (
    <>
      <Chiffres items={[...indicateurs, ...trafic]} />
      {(graphique || demandes.length > 0 || stock) && (
        <div className="px-pair">
          {graphique && <Evolution pub={pub} demandes={demandes} />}
          {demandes.length > 0 && <Etapes demandes={demandes} />}
          {stock}
        </div>
      )}
      <Acquisition pub={pub} demandes={demandes} plage={plage} />
      <Ventilation demandes={demandes} />
      {detail && graphique && !demandes.length && <DetailJours pub={pub} />}
    </>
  );
}
function DetailJours({ pub }: { pub: Publicite }) {
  const [tout, toggle] = useState(false);
  const jours = pub.jours
    .filter((j) => j.arrivees != null || j.sessions != null || j.depense != null)
    .reverse();
  const mesure = (n: number | null) => (n == null ? '—' : nombre(n));
  return (
    <Bloc titre="Relevés quotidiens">
      <div className="px-jours">
        <div>
          <span>Date</span>
          {pub.sessions != null && <span>Sessions</span>}
          {pub.arrivees != null && <span>Arrivées</span>}
          {pub.depense != null && <span>Dépenses</span>}
        </div>
        {jours.slice(0, tout ? jours.length : 5).map((j) => (
          <div key={j.date}>
            <span>{dateCourte(j.date)}</span>
            {pub.sessions != null && <span>{mesure(j.sessions)}</span>}
            {pub.arrivees != null && <span>{mesure(j.arrivees)}</span>}
            {pub.depense != null && <span>{j.depense != null ? prix(j.depense) : '—'}</span>}
          </div>
        ))}
      </div>
      {jours.length > 5 && (
        <button className="px-link" aria-expanded={tout} onClick={() => toggle(!tout)}>
          {tout ? 'Voir moins' : 'Voir plus'}
        </button>
      )}
    </Bloc>
  );
}
