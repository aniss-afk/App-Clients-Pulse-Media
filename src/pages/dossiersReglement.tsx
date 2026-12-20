import { useEffect, useRef, useState } from 'react';
import { Check, Download, FileCheck2, RefreshCw } from 'lucide-react';
import {
  actionReglement, euros, peutExaminer, piecesRequises, referenceValide,
  type Equipe, type EtatPieces, type Fiche, type Piece, type Reglement, type Versions, type useTrade,
} from '../services/trade';
import { date } from './dossiersMetier';

type Props = {
  d: Fiche;
  equipe: Equipe;
  trade: Pick<ReturnType<typeof useTrade>, 'justificatifs' | 'consulter'>;
  examens: Versions;
  bloque: boolean;
  montant: number;
  executer: (operation: Reglement, libelle: string) => Promise<void>;
};

const titres = {
  identite: 'Pièce d’identité',
  recto: 'Identité · recto',
  verso: 'Identité · verso',
  rib: 'RIB',
};

function telecharger(fichier: Blob, nom: string) {
  const url = URL.createObjectURL(fichier);
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  a.rel = 'noreferrer';
  document.body.append(a);
  try {
    a.click();
  } finally {
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
}

export function Regler(props: Props) {
  const {d, equipe} = props;
  if (d.test) return <small>Les justificatifs et règlements sont désactivés pour les tests.</small>;
  if (equipe.role === 'operation') return <small>Le contrôle des pièces et le règlement sont réservés aux responsables et à l’équipe finance.</small>;
  if (!peutExaminer(equipe,d)) return <small>Le contrôle des justificatifs est indisponible pour ce dossier.</small>;
  return <Verification {...props} />;
}

function Verification({d, equipe, trade, examens, bloque, montant, executer}: Props) {
  const [liste, montrer] = useState<EtatPieces | null>(null);
  const [lus, consulter] = useState<Versions>({});
  const [valides, verifier] = useState<Versions>({});
  const [chargement, charger] = useState<Piece['type'] | 'liste' | null>(null);
  const [erreur, signaler] = useState('');
  const [reference, saisir] = useState('');
  const [virementEffectue, attester] = useState(false);
  const [confirmer, demander] = useState(false);
  const controleur = useRef<AbortController | null>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  const verouille = useRef(false);

  function annulerConfirmation() {
    demander(false);
    attester(false);
    saisir('');
  }

  async function lire(piece?: Piece) {
    if (controleur.current || verouille.current) return;
    const c = new AbortController();
    controleur.current = c;
    const limite = window.setTimeout(() => c.abort(), 30000);
    charger(piece?.type ?? 'liste');
    signaler('');
    try {
      if (piece) {
        const { fichier, nom } = await trade.consulter(d, piece, c.signal);
        if (c.signal.aborted) return;
        telecharger(fichier, nom);
        consulter(prev => ({ ...prev, [piece.type]: piece.version }));
      } else {
        const resultat = await trade.justificatifs(d, c.signal);
        if (c.signal.aborted) return;
        // La révision du dossier ne change pas quand le vendeur remplace une pièce.
        const presentes: Versions = {};
        if (resultat.disponible) {
          for (const p of resultat.pieces) presentes[p.type] = p.version;
        }
        if (liste && liste.disponible === resultat.disponible &&
            !!liste.documentsAVerifier === !!resultat.documentsAVerifier &&
            liste.pieces.length === resultat.pieces.length &&
            liste.pieces.every(p => presentes[p.type] === p.version)) return;

        annulerConfirmation();
        const deja: Versions = {};
        const verifies: Versions = {};
        for (const type of Object.keys(titres) as Piece['type'][]) {
          const version = presentes[type];
          if (version && examens[type] === version) {
            verifies[type] = version;
            deja[type] = version;
          } else {
            delete examens[type];
            if (version && lus[type] === version) deja[type] = version;
          }
        }
        consulter(deja);
        verifier(verifies);
        montrer(resultat);
      }
    } catch (e) {
      if (controleur.current !== c) return;
      annulerConfirmation();
      if (!c.signal.aborted) signaler(e instanceof Error && !(e instanceof TypeError)
        ? e.message : 'Impossible de charger les justificatifs. Réessayez.');
      montrer(null);
    } finally {
      clearTimeout(limite);
      if (controleur.current === c) {
        if (c.signal.aborted) {
          annulerConfirmation();
          montrer(null);
          signaler('Délai dépassé. Actualisez les justificatifs.');
        }
        controleur.current = null;
        charger(null);
      }
    }
  }

  useEffect(() => {
    // Une lecture des métadonnées par réponse équipe, sans télécharger les fichiers.
    void lire();
  }, [equipe]);
  useEffect(() => {
    return () => {
      controleur.current?.abort();
      controleur.current = null;
    };
  }, []);
  useEffect(() => {
    if (confirmer) confirmation.current?.focus();
  }, [confirmer]);

  const requis = piecesRequises(d, liste?.pieces ?? []);
  const pieces = requis.map(type => liste?.pieces.find(p => p.type === type));
  const complets = liste?.disponible && pieces.every(p => p && valides[p.type] === p.version);
  const action = actionReglement(equipe, d, liste?.documentsAVerifier);
  const automatique = d.choix === 'trade' && equipe.carteActive === true;
  const invalide = !referenceValide(reference.trim());
  const pret = complets && action && (action !== 'virement' || (!invalide && virementEffectue));
  const attente = bloque || !!chargement;
  const libelle = action === 'virement' ? 'Enregistrer le virement effectué'
    : action === 'carte' ? 'Émettre la carte cadeau'
    : automatique ? 'Valider et émettre la carte cadeau' : 'Valider le contrôle';

  async function valider() {
    if (controleur.current || verouille.current || attente || !pret || !action) return;
    verouille.current = true;
    const versions: Versions = {};
    for (const p of pieces) if (p) versions[p.type] = p.version;
    try {
      await executer({ action, versions, ...(action === 'virement' ? { reference: reference.trim() } : {}) }, libelle);
    } finally {
      verouille.current = false;
      demander(false);
      attester(false);
      saisir('');
    }
  }

  return <section className="df-reglement">
    <div className="df-pieces-titre">
      <h4>Justificatifs</h4>
      <button type="button" className="df-text" onClick={() => lire()} disabled={attente || confirmer} aria-label="Actualiser les justificatifs">
        <RefreshCw size={15}/>Actualiser
      </button>
    </div>
    {liste?.documentsAVerifier && <p role="status">Une pièce a changé depuis le contrôle. Vérifiez la nouvelle version.</p>}
    {erreur && <p role="alert">{erreur}</p>}
    {chargement === 'liste' && <small role="status">Chargement des justificatifs…</small>}
    {liste && !liste.disponible && <small>Les justificatifs sont momentanément indisponibles.</small>}
    {liste?.disponible && <>
      {pieces.map((p, i) => <div key={requis[i]} className="df-piece">
        <div><b>{titres[requis[i]]}</b><small>{p ? date(p.date) : 'En attente du vendeur'}</small></div>
        {p && <>
          <button type="button" className="df-text" disabled={attente || confirmer}
            aria-label={'Télécharger · ' + titres[p.type]} onClick={() => lire(p)}>
            <Download size={15}/>{chargement === p.type ? 'En cours…' : 'Télécharger'}
          </button>
          <label className="df-check">
            <input type="checkbox" disabled={lus[p.type] !== p.version || attente || confirmer}
              aria-label={'Pièce vérifiée · ' + titres[p.type]} checked={valides[p.type] === p.version}
              onChange={ev => {
                if (ev.target.checked) examens[p.type] = p.version;
                else delete examens[p.type];
                verifier({ ...examens });
              }}/>
            Vérifié
          </label>
        </>}
      </div>)}
      <small>Téléchargez chaque pièce pour l’examiner, puis supprimez la copie locale. Les consultations sont journalisées.</small>
      {d.credit && <p role="status">{d.credit === 'confirme' ? 'Carte cadeau émise.' :
        d.credit === 'reserve' ? 'Émission de la carte en cours.' :
        'Émission à vérifier dans Shopify avant toute autre intervention.'}</p>}
      {!d.credit && d.choix === 'trade' && !automatique && <p>
        {action === 'controle' ? 'Vous pouvez valider le contrôle. ' : 'Contrôle validé. '}
        L’émission de la carte cadeau sera disponible après activation.
      </p>}
      {action === 'virement' && !confirmer && <>
        <h4>Virement de {euros(montant)}</h4>
        <p>Effectuez le virement depuis votre banque, puis enregistrez sa référence ici.</p>
        <label>Référence bancaire
          <input type="text" autoComplete="off" spellCheck={false} minLength={6} maxLength={45} value={reference}
            disabled={attente} onChange={e => { saisir(e.target.value); attester(false); }}/>
        </label>
        {invalide && <small>6 à 45 caractères. Lettres, chiffres, tirets et tirets bas.</small>}
        <label className="df-check"><input type="checkbox" disabled={attente || invalide}
          checked={virementEffectue} onChange={e => attester(e.target.checked)}/>
          J’ai effectué le virement de {euros(montant)}.
        </label>
      </>}
      {action && (confirmer ? <div className="df-confirm" ref={confirmation} tabIndex={-1} role="group" aria-label="Confirmation du règlement">
        <strong>{libelle} · {euros(montant)}</strong>
        <p>{d.nom} · {d.id}</p>
        {automatique ? <p>La carte cadeau sera émise dès la confirmation.</p>
          : action === 'virement' ? <p>Référence {reference.trim()}. Aucun ordre de virement ne sera envoyé.</p>
          : d.choix === 'cash' && <p>Le virement restera à effectuer depuis votre banque.</p>}
        <div><button type="button" disabled={attente} onClick={() => demander(false)}>Annuler</button>
          <button type="button" className="df-primary" disabled={attente || !pret} onClick={valider}>
            <Check size={16}/>Confirmer
          </button></div>
      </div> : <button type="button" className="df-primary" disabled={attente || !pret} onClick={() => demander(true)}>
        <FileCheck2 size={16}/>{libelle}
      </button>)}
    </>}
  </section>;
}
