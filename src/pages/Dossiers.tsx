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
  PackageCheck,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  Ticket,
  Truck,
  UserSquare,
  Wallet,
} from 'lucide-react';
import { dossiersDuMode, etapesExternes, lotEnCours, lotSuivi, nomCanal, portVendeur, statutEtiquette, volumeDeclare } from '../services/tradeMesures';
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
  ['mail', 'E-mail', Mail],
  ['colis', 'Colis', Truck],
  ['contact', 'Contact', UserSquare],
  ['journal', 'Journal', History],
] as const;
type Onglet = (typeof onglets)[number][0];
const sansMail = onglets.filter(([cle]) => cle !== 'mail');
const ongletsPour = (d: Fiche) => d.test || !d.contact ? sansMail : onglets;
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
  const [tests, modeTests] = useState(p.get('tests') === '1');
  const ds = dossiersDuMode(equipe.dossiers, tests);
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
    parId && p.get('onglet') === 'colis' ? 'colis' : filtre === 'relance' ? 'mail' : 'action',
  );
  const [attenteEnvoi, patienter] = useState(false);
  const [message, notifier] = useState('');
  const [erreur, signaler] = useState('');
  const panneau = useRef<HTMLDivElement>(null);
  const verrou = useRef(false);
  const saisies = useRef<Saisies>(new Map());
  const courriels = useRef(new Map<string, string>());
  const sur = p.get('sur') || 'cree',
    du = p.get('du') || '',
    au = p.get('au') || '';
  const terme = normaliser(q);
  const file = filtre === 'actions' || filtre === 'relance';
  const enAttente = (x: Fiche) => traiter(x) || !!actionReglement(equipe, x);
  const lignes = ds.filter((x) => {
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
      normaliser([x.id, x.nom, x.contact, statut(x), volumeDeclare(x), ...Object.values(x.envoi), ...(x.colis ?? []).map(c => c.suivi)].join(' ')).includes(terme)
    );
  });
  if (file) lignes.sort((a, b) => Date.parse(depuis(a)) - Date.parse(depuis(b)));
  if (filtre === 'recents') lignes.sort((a, b) => Date.parse(b.cree) - Date.parse(a.cree));
  const pages = Math.max(1, Math.ceil(lignes.length / taille)),
    i = Math.min(page, pages - 1);
  const liste = lignes.slice(i * taille, (i + 1) * taille);
  const d = ds.find((x) => x.uid === selection) ?? liste[0];
  // Aucune copie des pièces, seulement les identifiants de versions examinées
  // pour ce dossier. Le changement de personne ou de droits réinitialise la revue.
  const examens = useMemo<Versions>(() => ({}), [d?.uid, d?.test, equipe.role, equipe.justificatifsActifs]);
  const ongletCourant = d && (d.test || !d.contact) && tab === 'mail' ? 'action' : tab;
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
    (k) => !(tests && k === 'relance') && !(uniquementMake && k === 'ecarts') && k !== 'offre',
  );
  if (!groupes.includes(filtre)) groupes.push(filtre);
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
    onglet(f === 'relance' ? 'mail' : 'action');
    tourner(n);
    signaler('');
    notifier('');
  }
  function prioriser(f: string) {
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
      courriels.current.delete(d.uid + '-' + d.rev);
      notifier((d.test ? 'Test · ' : '') + (evenements[op.action] || libelle));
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
            {(tests || equipe.dossiers.some((x) => x.test)) && (
              <div role="group" aria-label="Type de dossier" className="df-mode">
                {[false, true].map((valeur) => (
                  <button
                    key={String(valeur)}
                    disabled={attenteEnvoi}
                    aria-pressed={tests === valeur}
                    onClick={() => {
                      if (tests === valeur || verrou.current) return;
                      modeTests(valeur);
                      prioriser(valeur ? 'tout' : 'actifs');
                    }}
                  >
                    {valeur ? 'Tests' : 'Réels'}
                  </button>
                ))}
              </div>
            )}
            <button className="df-text" disabled={bloque} onClick={trade.actualiser}>
              <RefreshCw size={15} />
              {trade.chargement ? 'Actualisation…' : 'Actualiser'}
            </button>
          </div>
        }
      />
      {tests && (
        <p className="df-test">Dossiers de test · Exclus des indicateurs. Aucun e-mail ni paiement réel.</p>
      )}
      {p.get('origine') === 'perf' && (
        <Link className="df-text" to={'/portefeuille/boutique/performance?' + retour.toString()}>
          <ArrowLeft size={15} />
          Retour aux performances
        </Link>
      )}
      {!ds.length ? (
        <p>{tests ? 'Aucun dossier de test.' : 'Aucun dossier vendeur pour le moment.'}</p>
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
                ).map(([v, n, test]) => tests && v === 'relance' ? null : (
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
                    onChange={(ev) => reset(ev.target.value)}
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
            <div className="df-list" key={[i, filtre, canal, q].join(':')}>
              {liste.map((x) => (
                <div key={x.uid} className={'df-card' + (x.uid === d?.uid ? ' df-selected' : '')}>
                  <button
                    className="df-select"
                    disabled={attenteEnvoi}
                    aria-label={'Dossier ' + x.id}
                    onClick={() => ouvrir(x, filtre === 'relance' ? 'mail' : 'action')}
                  >
                    <span className="df-avatar">{initiales(x.nom)}</span>
                    <span>
                      <b>{x.nom}</b>
                      <small>{file ? priorite(x) : statut(x)}</small>
                      <small>{volumeDeclare(x)}</small>
                      <small>{x.id}</small>
                    </span>
                    {file ? (
                      <time title="Temps à cette étape">{attente(x)}</time>
                    ) : (
                      <ChevronRight size={15} />
                    )}
                  </button>
                  <div className="df-quick">
                    {ongletsPour(x).map(([cle, titre, I]) => (
                      <button
                        type="button"
                        disabled={attenteEnvoi}
                        key={cle}
                        title={titre}
                        aria-label={titre + ' · ' + x.id}
                        aria-pressed={x.uid === d?.uid && ongletCourant === cle}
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
                <span className="df-avatar">{initiales(d.nom)}</span>
                <div>
                  <b>{d.nom}</b>
                  <small>
                    {d.id} · {date(d.cree)}{d.externe && ' · Formulaire du site'}{d.test && ' · Test'}
                  </small>
                </div>
              </div>
              <Suivi d={d} />
              <div className="df-tabs" style={d.test || !d.contact ? { gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' } : undefined}>
                {ongletsPour(d).map(([k, t, I]) => (
                  <button
                    aria-pressed={k === ongletCourant}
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
              {ongletCourant === 'action' ? (
                <Traitement
                  key={[d.rev, d.etape, d.choix, equipe.role, equipe.carteActive, equipe.justificatifsActifs, d.credit].join('-')}
                  d={d}
                  trade={trade}
                  equipe={equipe}
                  examens={examens}
                  saisies={saisies.current}
                  bloque={bloque}
                  executer={executer}
                  ecrire={() => ouvrir(d, 'mail')}
                  voirColis={() => ouvrir(d, 'colis')}
                />
              ) : (
                <Details
                  key={d.rev + '-' + ongletCourant}
                  d={d}
                  tab={ongletCourant}
                  messages={courriels.current}
                  aller={(t) => ouvrir(d, t)}
                />
              )}
              {file && (
                <div className="df-next">
                  <small>
                    {index < 0 ? 'Ce dossier a quitté la sélection.' : 'À cette étape depuis ' + attente(d)}
                  </small>
                  {suivante && (
                    <button
                      className="df-text"
                      disabled={bloque}
                      onClick={() => ouvrir(suivante, filtre === 'relance' ? 'mail' : 'action')}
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

function Details({
  d,
  tab,
  messages,
  aller,
}: {
  d: Fiche;
  tab: Onglet;
  messages: Map<string, string>;
  aller: (t: Onglet) => void;
}) {
  const cle = d.uid + '-' + d.rev;
  const texte = relancer(d)
    ? d.etape === 'offre'
      ? 'Avez-vous pu consulter notre proposition dans votre espace vendeur ?'
      : d.etape === 'fiche'
        ? 'Nous avons bien reçu votre colis. Pourriez-vous nous transmettre la fiche manquante ?'
        : 'Avez-vous pu déposer votre colis auprès du transporteur ?'
    : '';
  const [message, modifier] = useState(
    messages.get(cle) ?? ['Bonjour ' + d.nom + ',', '', texte, '', 'L’équipe Trade or Cash'].join('\n'),
  );
  if (tab === 'contact')
    return (
      <div className="df-pane">
        <h3>Coordonnées</h3>
        {d.contact && <Copier texte={d.contact} />}
        {(d.details.adresse || d.details.cp || d.details.ville) && (
          <p>
            {d.details.adresse}
            {d.details.adresse && (d.details.cp || d.details.ville) && <br />}
            {d.details.cp} {d.details.ville}
          </p>
        )}
        <small>
          {d.premier ? 'Première demande' : 'Demandes précédentes'}
          {d.canal ? ' · ' + d.canal : ''}
        </small>
        {!d.test && !!d.contact && (
          <button className="df-text" onClick={() => aller('mail')}>
            Écrire au vendeur <ArrowUpRight size={15} />
          </button>
        )}
      </div>
    );
  if (tab === 'mail' && !d.test && d.contact)
    return (
      <div className="df-pane">
        <h3>Écrire au vendeur</h3>
        <Copier texte={d.contact} />
        <label>
          Message
          <textarea
            rows={6}
            value={message}
            maxLength={1200}
            onChange={(ev) => {
              modifier(ev.target.value);
              messages.set(cle, ev.target.value);
            }}
          />
        </label>
        <small>
          Cet e-mail est un brouillon. Envoyez-le depuis votre messagerie.
        </small>
        {message.trim() && /^[^\s@?&#:%,;]+@[^\s@?&#:%,;]+$/.test(d.contact) && (
          <a
            className="df-primary"
            href={
              'mailto:' +
              encodeURIComponent(d.contact).replace('%40', '@') +
              '?subject=' +
              encodeURIComponent('Trade or Cash · ' + d.id) +
              '&body=' +
              encodeURIComponent(message)
            }
          >
            Ouvrir ma messagerie <ArrowUpRight size={16} />
          </a>
        )}
      </div>
    );
  if (tab === 'colis') {
    const lot = lotSuivi(d);
    return (
      <div className="df-pane">
        <h3>{lot ? 'Suivi des colis' : 'Suivi du colis'}</h3>
        {lot && <SuiviColis lot={lot} d={d} />}
        {statutEtiquette(d) && <p>Ne pas utiliser cette étiquette. Le numéro reste disponible pour vérification.</p>}
        {Object.entries(d.envoi).filter(([k, val]) =>
          typeof val === 'string' && !(lot && (/^aller(?:_\d+)?$/.test(k) || k === 'transport')),
        ).map(([k, val]) => (
          <div key={k}>
            <small>{/^aller_\d+$/.test(k) ? 'Envoi initial · colis ' + k.split('_')[1] : libelles[k] || 'Suivi'}</small>
            <Copier texte={val} />
          </div>
        ))}
        {!lot && !Object.keys(d.envoi).length && <p>Aucun numéro de suivi enregistré.</p>}
        {d.etiquetteRecue && <p>{lot ? 'Étiquettes reçues' : 'Étiquette reçue'} · {date(d.etiquetteRecue)}</p>}
        {d.depotDeclare && <p>Dépôt déclaré par le vendeur · {date(d.depotDeclare)}</p>}
        {d.recu && <p>{lot ? 'Lot reçu par l’équipe' : 'Colis reçu'} · {date(d.recu)}</p>}
        <button className="df-text" onClick={() => aller('action')}>
          {suiviManquant(d) ? 'Compléter le suivi' : 'Voir le traitement'} <ChevronRight size={15} />
        </button>
      </div>
    );
  }
  return (
    <div className="df-pane">
      <h3>Journal du dossier</h3>
      {d.historique?.length ? (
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
              <small>{date(h.date)}</small>
            </li>
          ))}
        </ol>
      ) : (
        <p>Aucun événement disponible.</p>
      )}
    </div>
  );
}
