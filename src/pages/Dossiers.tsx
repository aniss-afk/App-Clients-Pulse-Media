import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Boxes,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  History,
  Mail,
  Phone,
  TicketX,
  PackageCheck,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  Ticket,
  Truck,
  UserRound,
  UserSquare,
  Wallet,
} from 'lucide-react';
import {
  action, apercuDemande, canalApercu, dossiersDuMode, etatColis, etatsColis, type EtatColis,
  etapesExternes, jourImporte, lotEnCours, lotSuivi, nomApercu, nomCanal, pointTransport, portVendeur, statutEtiquette, volumeDeclare,
} from '../services/tradeMesures';
import { reponseVendeur, suiviManquant } from '../services/traitementTrade';
import { Titre } from '../ui/qg';
import { actionReglement, noms, useTrade, type Equipe, type Fiche, type Operation, type Etape, type Reglement, type Versions } from '../services/trade';
import {
  actif,
  attente,
  dansFiltre,
  date,
  depuis,
  evenements,
  initiales,
  jour,
  libelleFiltre,
  libelles,
  normaliser,
  priorite,
  priorites,
  relancer,
  statut,
  traiter,
} from './dossiersMetier';
import { Traitement, type Saisies } from './dossiersTraitement';
import { Copier, SuiviColis } from './dossiersColis';
import './dossiers.css';

const onglets = [
  ['action', 'Traitement', ClipboardCheck],
  ['colis', 'Colis', Truck],
  ['contact', 'Contact', UserSquare],
] as const;
type Onglet = (typeof onglets)[number][0];
const raccourcis = onglets.filter(([cle]) => cle !== 'action');
function etiquetteInactive(d: Fiche) {
  const etat = statutEtiquette(d);
  if (etat) return etat;
  const lot = lotEnCours(d);
  if (!lot) return;
  const annulees = lot.colis.filter((c) => c.etat === 'annule').length;
  if (annulees) return annulees + (annulees > 1 ? ' étiquettes annulées' : ' étiquette annulée') + ' sur ' + lot.total;
}
function etatVisible(d: Fiche) {
  return etiquetteInactive(d) || pointTransport(d)?.etat || statut(d);
}
function StatutListe({ d, prioritaire }: { d: Fiche; prioritaire: boolean }) {
  const inactive = etiquetteInactive(d);
  if (inactive) return <span className="df-inactive" data-etat={d.etatEtiquette ?? 'annulee'}>{inactive}</span>;
  return <small>{prioritaire ? priorite(d) : pointTransport(d)?.etat || statut(d)}</small>;
}
function Avatar({ nom }: { nom?: string }) {
  return <span className="df-avatar" aria-hidden="true">{nom ? initiales(nom) : <UserRound size={16} />}</span>;
}
const dateSeule = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris', day: 'numeric', month: 'short', year: 'numeric',
});
function DateSource({ d, instant = d.cree, action = 'demande' }: { d: Fiche; instant?: string; action?: string }) {
  const local = jourImporte(d, instant, action);
  return (
    <time dateTime={local ?? instant} title={local ? 'Heure non renseignée' : 'Heure de Paris'}>
      {local ? dateSeule.format(Date.parse(instant)) : date(instant)}
    </time>
  );
}
function Apercu({ d, prioritaire }: { d: Fiche; prioritaire: boolean }) {
  const { nom, volume, canal, preference } = apercuDemande(d);
  const contexte = canal ?? preference;
  return (
    <>
      <Avatar nom={nom} />
      <span>
        <b>{nom || d.id}</b>
        <small className="df-info">
          <DateSource d={d} />
          {contexte && <span title={canal ? 'Acquisition' : 'Préférence du vendeur'}>{contexte}</span>}
        </small>
        <StatutListe d={d} prioritaire={prioritaire} />
        <small className="df-info">
          <span>{volume}</span>
          {nom && <span>{d.id}</span>}
        </small>
      </span>
      {prioritaire && <time title="Temps à cette étape">{attente(d)}</time>}
    </>
  );
}
const parcours = [
  ['Étiquette', Ticket, ['etiquette']],
  ['Dépôt', Boxes, ['attente']],
  ['Transit', Truck, ['transit']],
  ['Réception', PackageCheck, ['fiche']],
  ['Expertise', ScanLine, ['compter', 'publier']],
  ['Offre', Send, ['offre']],
  ['Contrôle', FileCheck2, ['controle']],
  ['Règlement', Wallet, ['regler', 'regle']],
] as const;
const parcoursExterne = [
  ['Demande', ClipboardCheck, ['etiquette']],
  ['Étiquette', Ticket, ['attente']],
  ...parcours.slice(2),
] as const;
const taille = 12;
const sourceDe = (d: Fiche) => (d.canal?.trim() ? nomCanal(d.canal) : 'Non identifié');
function Suivi({ d }: { d: Fiche }) {
  const ref = useRef<HTMLOListElement>(null);
  const retour = d.etape === 'retour' || d.etape === 'renvoye';
  const lot = lotEnCours(d);
  const etapeActive = lot
    ? lot.complet ? 'Livré' : d.etape === 'attente' ? 'Dépôt ' + (lot.livres + lot.transit) + '/' + lot.total : 'Transit'
    : undefined;
  const sequence = portVendeur(d)
    ? [['Fiche', ClipboardCheck, ['etiquette']] as const, ...parcours.slice(1)]
    : d.externe ? parcoursExterne : parcours;
  const etapes = retour
    ? [
        ...sequence.filter(([titre, , codes]) =>
          (titre === 'Réception' && d.recu) ||
          d.historique?.some((h) => (codes as readonly string[]).includes(h.etat)),
        ),
        ['Retour', Truck, ['retour']] as const,
        ['Expédié', PackageCheck, ['renvoye']] as const,
      ]
    : sequence;
  const index = etapes.findIndex(([, , codes]) => (codes as readonly string[]).includes(d.etape));
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const centrer = () => {
      const actif = el.children[index] as HTMLElement | undefined;
      if (actif) el.scrollLeft = actif.offsetLeft - (el.clientWidth - actif.offsetWidth) / 2;
    };
    centrer();
    const obs = new ResizeObserver(centrer);
    obs.observe(el);
    return () => obs.disconnect();
  }, [d.uid, index]);
  return (
    <ol className="df-track" ref={ref} aria-label="Étapes du dossier" tabIndex={0}>
      {etapes.map(([titre, I, codes], i) => {
        const realise =
          d.historique?.some((h) => (codes as readonly string[]).includes(h.etat)) ||
          (titre === 'Réception' && d.recu) ||
          (titre === 'Dépôt' && d.depotDeclare);
        return (
          <li key={titre} data-fait={i < index && !!realise} aria-current={i === index ? 'step' : undefined}>
            <div>
              <I size={17} strokeWidth={1.7} />
              {i < index && realise && (
                <i>
                  <Check size={10} />
                </i>
              )}
            </div>
            <span>{i === index ? statutEtiquette(d) ?? etapeActive ?? titre : titre}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function Dossiers() {
  const trade = useTrade();
  const [params] = useSearchParams();
  if (!trade.autorise) return <Navigate to="/" replace />;
  if (!trade.data)
    return (
      <div className="df-main">
        <Titre titre="Dossiers" />
        <p role={trade.erreur ? 'alert' : 'status'}>
          {!trade.configure
            ? 'Le service des dossiers n’est pas encore relié à cet espace.'
            : trade.erreur || 'Chargement des dossiers…'}
        </p>
        {trade.erreur && (
          <button className="df-text" onClick={trade.actualiser}>
            Réessayer
          </button>
        )}
      </div>
    );
  return <Tableau key={params.toString()} equipe={trade.data} trade={trade} />;
}

function Tableau({ equipe, trade }: { equipe: Equipe; trade: ReturnType<typeof useTrade> }) {
  const [p] = useSearchParams();
  const [suivi, choisirSuivi] = useState<EtatColis | 'tous'>('tous');
  const ds = useMemo(() => dossiersDuMode(equipe.dossiers), [equipe.dossiers]);
  const id = p.get('id');
  const parId = ds.find((x) => x.uid === id || x.id === id);
  const initial = (p.get('filtre') || '').slice(0, 200);
  const [filtre, filtrer] = useState(
    initial && libelleFiltre(initial) ? initial : parId && !actif(parId) ? 'tout' : 'actifs',
  );
  const [canal, source] = useState(p.get('canal') || '');
  const [dates, borner] = useState(!!(p.get('du') || p.get('au')));
  const [selection, select] = useState(parId?.uid);
  const [mobile, deplier] = useState(!!parId);
  const [q, chercher] = useState('');
  const [page, tourner] = useState(0);
  const [tab, onglet] = useState<Onglet>(
    parId && p.get('onglet') === 'colis' ? 'colis'
      : filtre === 'relance' || ['contact', 'mail'].includes(p.get('onglet') ?? '') ? 'contact' : 'action',
  );
  const [attenteEnvoi, patienter] = useState(false);
  const [message, notifier] = useState('');
  const [erreur, signaler] = useState('');
  const panneau = useRef<HTMLDivElement>(null);
  const filtresColis = useRef<HTMLElement>(null);
  const verrou = useRef(false);
  const saisies = useRef<Saisies>(new Map());
  const sur = p.get('sur') || 'cree',
    du = p.get('du') || '',
    au = p.get('au') || '';
  const terme = normaliser(q);
  const file = filtre === 'actions' || filtre === 'relance';
  const enAttente = (x: Fiche) => traiter(x) || !!actionReglement(equipe, x);
  const selectionFiltree = ds.filter((x) => {
    if (!(filtre === 'actions' ? enAttente(x) : dansFiltre(x, filtre)) || (canal && canal !== sourceDe(x))) return false;
    if (dates) {
      const quand = jour(
        sur === 'cree'
          ? x.cree
          : sur === 'recu'
            ? x.recu
            : sur === 'modifie'
              ? x.modifie
              : x.historique?.find((h) => h.action === sur)?.date,
      );
      if (!quand || (du && quand < du) || (au && quand > au)) return false;
    }
    return (
      !terme ||
      normaliser([x.id, x.nom, x.contact, x.details.tel, statut(x), etatVisible(x), volumeDeclare(x), ...Object.values(x.envoi), ...(x.colis ?? []).map(c => c.suivi)].join(' ')).includes(terme)
    );
  });
  const compteurs = new Map<EtatColis, number>();
  for (const x of selectionFiltree) {
    const etat = etatColis(x);
    compteurs.set(etat, (compteurs.get(etat) ?? 0) + 1);
  }
  const lignes = suivi === 'tous' ? selectionFiltree : selectionFiltree.filter(x => etatColis(x) === suivi);
  if (file) lignes.sort((a, b) => Date.parse(depuis(a)) - Date.parse(depuis(b)));
  if (filtre === 'recents') lignes.sort((a, b) => Date.parse(b.cree) - Date.parse(a.cree));
  const pages = Math.max(1, Math.ceil(lignes.length / taille)),
    i = Math.min(page, pages - 1);
  const liste = lignes.slice(i * taille, (i + 1) * taille);
  const d = ds.find((x) => x.uid === selection) ?? liste[0];
  const nom = d && nomApercu(d);
  // Aucune copie des pièces, seulement les identifiants de versions examinées
  // pour ce dossier. Le changement de personne ou de droits réinitialise la revue.
  const examens = useMemo<Versions>(() => ({}), [d?.uid, d?.test, equipe.role, equipe.justificatifsActifs]);
  const index = lignes.findIndex((x) => x.uid === d?.uid);
  const suivante = lignes[index + 1] ?? (lignes.length > 1 ? lignes[0] : null);
  const bloque = attenteEnvoi || trade.chargement;
  const canaux =
    canal || ds.some((x) => x.canal?.trim())
      ? Array.from(new Set([canal, ...ds.map(sourceDe)].filter(Boolean)))
      : [];
  const retour = new URLSearchParams();
  for (const k of ['periode', 'vue']) if (p.has(k)) retour.set(k, p.get(k)!);
  const uniquementMake = ds.length > 0 && ds.every((x) => x.externe);
  const groupes = [...Object.keys(priorites), ...Object.keys(noms)].filter(
    (k) => !(uniquementMake && k === 'ecarts') && k !== 'offre',
  );
  if (!groupes.includes(filtre)) groupes.push(filtre);
  useEffect(() => {
    const barre = filtresColis.current;
    const actif = barre?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!barre || !actif) return;
    const bord = barre.getBoundingClientRect(), bouton = actif.getBoundingClientRect();
    if (bouton.left < bord.left || bouton.right > bord.right) {
      barre.scrollLeft += bouton.left - bord.left - (bord.width - bouton.width) / 2;
    }
  }, [suivi, mobile]);
  useEffect(() => {
    if (index < 0 || !selection) return;
    tourner(Math.floor(index / taille));
  }, [selection, index]);
  useEffect(() => {
    const el = panneau.current;
    if (!el || !selection || el.clientWidth < 760) return;
    const row = el.querySelector('.df-selected'),
      list = el.querySelector('.df-list');
    if (row && list) {
      const r = row.getBoundingClientRect(),
        l = list.getBoundingClientRect();
      if (r.top < l.top) list.scrollTop -= l.top - r.top;
      else if (r.bottom > l.bottom) list.scrollTop += r.bottom - l.bottom;
    }
  }, [selection, i]);
  function ouvrir(x: Fiche, t: Onglet) {
    if (verrou.current) return;
    if (d?.uid !== x.uid) {
      signaler('');
      notifier('');
    }
    select(x.uid);
    onglet(t);
    deplier(true);
    if (
      panneau.current &&
      (panneau.current.clientWidth < 760 || panneau.current.getBoundingClientRect().top < 0)
    )
      panneau.current.scrollIntoView({ block: 'start' });
  }
  function reset(f: string, n = 0) {
    if (verrou.current) return;
    filtrer(f);
    select(undefined);
    deplier(false);
    onglet(f === 'relance' ? 'contact' : 'action');
    tourner(n);
    signaler('');
    notifier('');
  }
  function prioriser(f: string) {
    choisirSuivi('tous');
    source('');
    chercher('');
    borner(false);
    reset(f);
  }
  async function executer(op: Operation | Reglement, libelle: string) {
    if (!d || verrou.current) return;
    verrou.current = true;
    patienter(true);
    select(d.uid);
    signaler('');
    notifier('');
    try {
      await trade.appliquer(d, op);
      saisies.current.delete(d.uid + '-' + d.rev);
      notifier(evenements[op.action] || libelle);
    } catch (e) {
      signaler(e instanceof Error ? e.message : 'Action non confirmée. Vérifiez le dossier.');
    } finally {
      verrou.current = false;
      patienter(false);
    }
  }
  return (
    <div className="df-main">
      <Titre
        titre="Dossiers"
        action={
          <div className="df-tools">
            <button className="df-text" disabled={bloque} onClick={trade.actualiser}>
              <RefreshCw size={15} />
              {trade.chargement ? 'Actualisation…' : 'Actualiser'}
            </button>
          </div>
        }
      />
      {ds.length > 0 && (
        <nav ref={filtresColis} className="df-transport" aria-label="Suivi des colis">
          {(['tous', ...Object.keys(etatsColis)] as ('tous' | EtatColis)[]).map(cle => {
            const total = cle === 'tous' ? selectionFiltree.length : compteurs.get(cle) ?? 0;
            if (!total && cle !== 'tous' && cle !== suivi) return null;
            return (
              <button key={cle} type="button" aria-pressed={suivi === cle} disabled={attenteEnvoi}
                onClick={() => {
                  if (verrou.current) return;
                  choisirSuivi(cle === suivi ? 'tous' : cle);
                  reset(filtre);
                }}>
                {cle === 'tous' ? 'Tous' : etatsColis[cle]} <span>{total}</span>
              </button>
            );
          })}
        </nav>
      )}
      {p.get('origine') === 'perf' && (
        <Link className="df-text" to={'/portefeuille/boutique/performance?' + retour.toString()}>
          <ArrowLeft size={15} />
          Retour aux performances
        </Link>
      )}
      {!ds.length ? (
        <p>Aucun dossier vendeur pour le moment.</p>
      ) : (
        <div ref={panneau} className={'df-grid' + (mobile && d ? ' df-open' : '')}>
          <section className="df-index">
            <fieldset disabled={attenteEnvoi} className="df-find">
              <nav aria-label="Priorités">
                {(
                  [
                    ['actions', 'À traiter', enAttente],
                    ['relance', 'À relancer', relancer],
                  ] as const
                ).map(([v, n, test]) => (
                  <button
                    key={v}
                    aria-pressed={filtre === v}
                    onClick={() => prioriser(filtre === v ? 'actifs' : v)}
                  >
                    {n}
                    <b>{ds.filter(test).length}</b>
                  </button>
                ))}
              </nav>
              <label>
                <Search size={16} />
                <input
                  aria-label="Rechercher un dossier"
                  placeholder="Nom, e-mail, n° de suivi…"
                  value={q}
                  type="search"
                  onChange={(ev) => {
                    chercher(ev.target.value);
                    if (!q && ev.target.value) {
                      choisirSuivi('tous');
                      source('');
                      borner(false);
                      reset('tout');
                    } else reset(filtre);
                  }}
                />
              </label>
              <div>
                <label>
                  <select
                    aria-label="État des dossiers"
                    value={filtre}
                    onChange={(ev) => { choisirSuivi('tous'); reset(ev.target.value); }}
                  >
                    {groupes.map((k) => (
                      <option key={k} value={k}>
                        {uniquementMake && !ds.some(portVendeur) && k !== 'attente' && k in etapesExternes
                          ? etapesExternes[k as keyof typeof etapesExternes]
                          : libelleFiltre(k, ds)}
                      </option>
                    ))}
                  </select>
                </label>
                {canaux.length > 0 && (
                  <label>
                    <select
                      aria-label="Canal"
                      value={canal}
                      onChange={(ev) => {
                        source(ev.target.value);
                        reset(filtre);
                      }}
                    >
                      <option value="">Tous canaux</option>
                      {canaux.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {dates && (
                <button
                  className="df-text"
                  onClick={() => {
                    borner(false);
                    reset(filtre);
                  }}
                >
                  {du} – {au} · Retirer la période
                </button>
              )}
            </fieldset>
            <div className="df-list" key={[i, filtre, canal, q, suivi].join(':')}>
              {liste.map((x) => (
                <div key={x.uid} className={'df-card' + (x.uid === d?.uid ? ' df-selected' : '')}>
                  <button
                    className="df-select"
                    disabled={attenteEnvoi}
                    aria-current={x.uid === d?.uid ? 'true' : undefined}
                    onClick={() => ouvrir(x, filtre === 'relance' ? 'contact' : 'action')}
                  >
                    <Apercu d={x} prioritaire={file} />
                  </button>
                  <div className="df-quick">
                    {raccourcis.map(([cle, titre, I]) => (
                      <button
                        type="button"
                        disabled={attenteEnvoi}
                        key={cle}
                        title={titre}
                        aria-label={titre + ' · ' + x.id}
                        aria-pressed={x.uid === d?.uid && tab === cle}
                        onClick={() => ouvrir(x, cle)}
                      >
                        <I size={16} />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {!liste.length && (
                <div className="df-empty">
                  Aucun dossier dans cette sélection.
                  <button className="df-text" onClick={() => prioriser('tout')}>
                    Voir tous les dossiers
                  </button>
                </div>
              )}
            </div>
            <div className="df-pagination">
              <small>
                {lignes.length} dossier{lignes.length === 1 ? '' : 's'} · {i + 1}/{pages}
              </small>
              <button
                aria-label="Page précédente"
                disabled={bloque || !i}
                onClick={() => reset(filtre, i - 1)}
              >
                <ChevronLeft size={15} />
              </button>
              <button
                aria-label="Page suivante"
                disabled={bloque || i + 1 >= pages}
                onClick={() => reset(filtre, i + 1)}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </section>
          {d && (
            <section className="df-detail" key={d.uid} onFocusCapture={() => select(d.uid)}>
              <button
                className="df-back df-text"
                disabled={attenteEnvoi}
                onClick={() => {
                  deplier(false);
                  requestAnimationFrame(() =>
                    panneau.current?.querySelector('.df-selected')?.scrollIntoView({ block: 'center' }),
                  );
                }}
              >
                <ArrowLeft size={15} />
                Tous les dossiers
              </button>
              <div className="df-person">
                <Avatar nom={nom} />
                <div>
                  <b>{nom || d.id}</b>
                  <small>{nom && d.id + ' · '}<DateSource d={d} /></small>
                </div>
              </div>
              {statutEtiquette(d)
                ? <div className="df-stopped"><TicketX size={17} />{statutEtiquette(d)}</div>
                : <Suivi d={d} />}
              <div className="df-tabs" role="group" aria-label="Vue du dossier">
                {onglets.map(([k, t, I]) => (
                  <button
                    aria-pressed={k === tab}
                    disabled={attenteEnvoi}
                    key={k}
                    onClick={() => ouvrir(d, k)}
                  >
                    <I size={15} />
                    {t}
                  </button>
                ))}
              </div>
              {message && <small role="status">{message}</small>}
              {erreur && <p role="alert">{erreur}</p>}
              {tab === 'action' ? (
                <Traitement
                  key={[d.rev, d.etape, d.choix, equipe.role, equipe.carteActive, equipe.justificatifsActifs, d.credit].join('-')}
                  d={d}
                  trade={trade}
                  equipe={equipe}
                  examens={examens}
                  saisies={saisies.current}
                  bloque={bloque}
                  executer={executer}
                  voirColis={() => ouvrir(d, 'colis')}
                />
              ) : (
                <Details
                  key={d.rev + '-' + tab}
                  d={d}
                  tab={tab}
                  aller={(t) => ouvrir(d, t)}
                />
              )}
              {tab === 'action' && <Journal d={d} />}
              {file && (
                <div className="df-next">
                  <small>
                    {index < 0 ? 'Ce dossier a quitté la sélection.' : 'À cette étape depuis ' + attente(d)}
                  </small>
                  {suivante && (
                    <button
                      className="df-text"
                      disabled={bloque}
                      onClick={() => ouvrir(suivante, filtre === 'relance' ? 'contact' : 'action')}
                    >
                      Dossier suivant <ChevronRight size={15} />
                    </button>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function Contact({ d }: { d: Fiche }) {
  const { adresse, complement, cp, ville } = d.details;
  const canal = canalApercu(d.canal);
  const tel = typeof d.details.tel === 'string' ? d.details.tel.trim() : '';
  const adressePostale = [adresse, complement, [cp, ville].filter(Boolean).join(' ')].filter(Boolean).join('\n');
  const numero = tel.replace(/[\s.()-]/g, '');
  const email = !d.test && /^[^\s@?&#:%,;]+@[^\s@?&#:%,;]+$/.test(d.contact)
    ? 'mailto:' + encodeURIComponent(d.contact).replace('%40', '@') + '?subject=' + encodeURIComponent('Trade or Cash · ' + d.id)
    : undefined;
  const appel = !d.test && numero && /^\+?[0-9]{6,15}$/.test(numero) ? 'tel:' + numero : undefined;
  return (
    <div className="df-pane">
      <dl className="df-coordinates">
        {d.contact && <div><dt>E-mail</dt><dd><Copier texte={d.contact} /></dd></div>}
        {tel && <div><dt>Téléphone</dt><dd><Copier texte={tel} /></dd></div>}
        {adressePostale && <div><dt>Adresse</dt><dd><Copier texte={adressePostale} /></dd></div>}
      </dl>
      {!d.contact && !tel && !adressePostale && <p>Aucune coordonnée enregistrée.</p>}
      {(email || appel) && <div className="df-contact-links">
        {email && <a className="df-secondary" href={email}><Mail size={15} />Écrire<ArrowUpRight size={14} /></a>}
        {appel && <a className="df-secondary" href={appel}><Phone size={15} />Appeler</a>}
      </div>}
      <small>
        {d.premier ? 'Première demande' : 'Vendeur déjà connu'}
        {d.externe && ' · Formulaire du site'}{canal && ' · ' + canal}
      </small>
    </div>
  );
}

function Details({ d, tab, aller }: { d: Fiche; tab: Onglet; aller: (t: Onglet) => void }) {
  if (tab === 'contact') return <Contact d={d} />;
  const lot = lotSuivi(d);
  const point = pointTransport(d);
  const depot = action(d, 'depot');
  const etat = d.recu ? 'Reçu par l’équipe'
    : point?.etat || (depot || d.etape === 'transit' ? 'En transit'
      : d.depotDeclare ? 'Dépôt déclaré par le vendeur'
      : d.etiquetteRecue ? 'Étiquette reçue par le vendeur'
      : d.etape === 'etiquette' ? 'Documents en préparation' : 'Aucun scan disponible');
  const instant = d.recu || (point ? point.date
    : depot || (d.etape === 'attente' && (d.depotDeclare || d.etiquetteRecue)));
  const numero = Object.entries(d.envoi).filter(([k, val]) =>
    typeof val === 'string' && k !== 'transport' && !(lot && /^aller(?:_\d+)?$/.test(k)),
  );
  return (
    <div className="df-pane">
      {lot ? <SuiviColis lot={lot} d={d} /> : (
        <>
          {!statutEtiquette(d) && (
            <div className="df-shipment">
              <h3>{etat}</h3>
              {instant && <small>
                {point && 'Dernier scan · '}
                {!d.recu && !point && depot
                  ? <DateSource d={d} instant={depot} action="depot" />
                  : date(instant)}
              </small>}
            </div>
          )}
          {statutEtiquette(d) && <p>Cette étiquette ne doit plus être utilisée.</p>}
        </>
      )}
      {!!numero.length && <dl className="df-coordinates">
        {numero.map(([k, val]) => (
          <div key={k}>
            <dt>{/^aller_\d+$/.test(k) ? 'Colis ' + k.split('_')[1] : k === 'aller' ? 'N° de suivi' : libelles[k] || 'Suivi'}</dt>
            <dd><Copier texte={val} /></dd>
          </div>
        ))}
      </dl>}
      {lot && d.recu && <p>Lot reçu par l’équipe · {date(d.recu)}</p>}
      {!lot && !d.recu && d.depotDeclare && (point || depot) && <small>Dépôt déclaré par le vendeur · {date(d.depotDeclare)}</small>}
      {suiviManquant(d) && !statutEtiquette(d) && (
        <button className="df-text" onClick={() => aller('action')}>
          Compléter le suivi <ChevronRight size={15} />
        </button>
      )}
    </div>
  );
}

function Journal({ d }: { d: Fiche }) {
  if (!d.historique?.length) return null;
  return (
    <details className="df-journal">
      <summary><History size={16}/>Journal du dossier<ChevronRight size={16}/></summary>
      <ol className="df-lines">
        {[...d.historique].reverse().map((h, i) => (
          <li key={i}>
            <span>
              {h.action === 'decision' && d.choix
                ? reponseVendeur(d)
                : h.action === 'etiquette' && portVendeur(d)
                ? 'Fiche de reprise prête'
                : d.externe && h.action === 'etiquette'
                ? etapesExternes.attente
                : evenements[h.action] || noms[h.etat as Etape] || 'Mise à jour'}
            </span>
            <small><DateSource d={d} instant={h.date} action={h.action} /></small>
          </li>
        ))}
      </ol>
    </details>
  );
}
