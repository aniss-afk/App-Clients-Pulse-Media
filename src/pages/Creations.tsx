import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Check, ChevronLeft, ChevronRight, Send, X } from 'lucide-react';
import { useDonnees } from '../donnees';
import { useModules } from '../Modules';
import { type BriefMarque, type Creation, demanderRevision, refuserCrea, validerCreation } from '../services/espaceClient';
import { lienVideoExterne } from '../services/lienVideo';
import { dateCourte } from '../lib';
import { BriefAValider } from '../ui/BriefAValider';
import { Bloc, Titre, Vide } from '../ui/qg';
import { cleCreation, Etiquette, Media, Medias } from './Medias';
import './creations.css';

type Decision = 'valider' | 'modifier' | 'refuser';
type Reponse = Exclude<Decision, 'valider'>;
type Apercu = { creation: Creation; action?: Reponse };
const etats = { en_ligne: 'En ligne', a_valider: 'À valider', validee: 'Validée', a_revoir: 'Modification demandée', refusee: 'Refusée' };
const reponses = { valider: 'Création validée', modifier: 'Modification demandée', refuser: 'Création refusée' };

function Actions({ c, decision, dialogue, busy }: {
  c: Creation; decision: (d: Decision) => void; dialogue?: boolean; busy: boolean;
}) {
  const refus = c.source === 'studio';
  const non = refus ? 'Refuser' : 'Demander une modification';
  const suffixe = dialogue ? '' : ' · ' + c.titre;
  return <div className="cr-actions">
    <button disabled={busy} className="cr-icon cr-no" title={non} aria-label={non + suffixe} onClick={() => decision(refus ? 'refuser' : 'modifier')}>
      <X size={20} />
    </button>
    <button disabled={busy} className="cr-icon cr-yes" title="Valider" aria-label={'Valider' + suffixe} onClick={() => decision('valider')}>
      <Check size={20} />
    </button>
  </div>;
}

function DecisionCrea({ choix, fermer, envoyer, erreur, busy }: {
  choix: Apercu; fermer: () => void; envoyer: (action: Decision, commentaire?: string) => void; erreur: string; busy: boolean;
}) {
  const c = choix.creation;
  const dialog = useRef<HTMLDialogElement>(null);
  const [action, choisir] = useState<Reponse | null>(choix.action ?? null);
  const [texte, commenter] = useState('');
  const [page, aller] = useState(0);
  const [lie, lier] = useState<number | null>(null);
  const total = Math.max(1, c.fichiers.length);
  const lien = lienVideoExterne(c.lien);
  const prefixe = total > 1 && lie !== null ? `Visuel ${lie + 1} sur ${total} · ` : '';
  const motif = texte.trim();
  const minimum = action === 'modifier' && motif.length < 5;
  const tropLong = (prefixe + motif).length > 500;
  const libelle = action === 'refuser' ? 'Confirmer le refus' : 'Envoyer la demande';
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  function retour() {
    if (busy) return;
    if (action) choisir(null);
    else fermer();
  }
  return <dialog className="cr-dialog" ref={dialog} aria-label={c.titre}
    onCancel={e => { e.preventDefault(); retour(); }}
    onClick={e => { if (e.target === dialog.current && !busy && !action) fermer(); }}
    onKeyDown={e => {
      if (total <= 1 || busy || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        aller(i => Math.max(0, Math.min(total - 1, i + (e.key === 'ArrowRight' ? 1 : -1))));
      }
    }}>
    <div className="cr-dialog-inner">
      <div className="cr-preview">
        <Media c={c} plein index={page} />
        {total > 1 && <div className="cr-slides">
          <button disabled={page === 0 || busy} aria-label="Visuel précédent" onClick={() => aller(page - 1)}><ChevronLeft size={17} /></button>
          <span aria-live="polite">{page + 1} / {total}</span>
          <button disabled={page === total - 1 || busy} aria-label="Visuel suivant" onClick={() => aller(page + 1)}><ChevronRight size={17} /></button>
        </div>}
      </div>
      <div className="cr-side">
        <div className="cr-top"><span className="cr-dates">{etats[c.statut]}</span>
          <button className="cr-close" disabled={busy} aria-label="Fermer" onClick={fermer}><X size={17} /></button>
        </div>
        <div><h2>{c.titre}</h2><Etiquette c={c} /></div>
        {!action && c.angle && <div className="cr-note"><strong>Pourquoi cette création ?</strong>{c.angle}</div>}
        {!action && <div className="cr-dates">Reçue le {dateCourte(c.deposeLe)}{c.source === 'studio' ? ' · Pulse Media' : ''}</div>}
        {!action && lien && c.fichier && <a className="text-sm underline" href={lien} target="_blank" rel="noopener noreferrer">Voir la publication</a>}
        {erreur && <p role="alert">{erreur}</p>}
        {!action && c.statut === 'a_valider' && <Actions c={c} busy={busy} dialogue decision={d => d === 'valider' ? envoyer(d) : choisir(d)} />}
        {action && <div className="cr-edit">
          <label htmlFor="cr-comment">{action === 'refuser' ? 'Motif du refus (facultatif)' : 'Modification souhaitée'}</label>
          <textarea id="cr-comment" rows={3} maxLength={500} disabled={busy} value={texte} onChange={e => commenter(e.target.value)}
            placeholder="Ex. Montrer la carte dès la première image." />
          {c.source === 'studio' && <label className="cr-check">
            <input type="checkbox" disabled={busy} checked={action === 'modifier'} onChange={e => choisir(e.target.checked ? 'modifier' : 'refuser')} />
            Demander une nouvelle version
          </label>}
          {total > 1 && motif && <label className="cr-check">
            <input type="checkbox" disabled={busy} checked={lie !== null} onChange={e => lier(e.target.checked ? page : null)} />
            Associer le commentaire au visuel {(lie ?? page) + 1}
          </label>}
          {minimum && <p>Décrivez le changement en cinq caractères au moins.</p>}
          {tropLong && <p role="alert">Limitez le commentaire à {500 - prefixe.length} caractères pour inclure le numéro du visuel.</p>}
          <div className="cr-actions">
            <button disabled={busy} className="cr-icon" title="Retour" aria-label="Retour" onClick={retour}><ArrowLeft size={18} /></button>
            <button disabled={busy || minimum || tropLong} className={'cr-icon ' + (action === 'modifier' ? 'cr-yes' : 'cr-no confirm')}
              title={libelle} aria-label={libelle} onClick={() => envoyer(action, motif ? prefixe + motif : '')}>
              {action === 'modifier' ? <Send size={18} /> : <X size={20} />}
            </button>
          </div>
        </div>}
      </div>
    </div>
  </dialog>;
}

export function Creations() {
  const { creations, briefs, chargement, recharger, manques } = useDonnees();
  const droits = useModules();
  const [choix, choisir] = useState<Apercu | null>(null);
  const [brief, relire] = useState<BriefMarque | null>(null);
  const [busy, attendre] = useState(false);
  const [avis, notifier] = useState('');
  const [erreur, signaler] = useState('');
  const verrou = useRef(false);
  useEffect(() => {
    if (!avis) return;
    const t = setTimeout(() => notifier(''), 4400);
    return () => clearTimeout(t);
  }, [avis]);

  function ouvrir(c: Creation, action?: Reponse) {
    if (verrou.current) return;
    signaler('');
    choisir({ creation: c, action });
  }

  async function decider(c: Creation, action: Decision, commentaire = '') {
    if (verrou.current || c.statut !== 'a_valider' || !(c.source === 'studio' ? droits.studio : droits.createurs)) return;
    verrou.current = true;
    attendre(true);
    signaler('');
    notifier('');
    try {
      if (action === 'valider') await validerCreation(c);
      else if (action === 'modifier') await demanderRevision(c, commentaire);
      else {
        // La procédure exige un texte de 5 à 500 caractères même sans motif fourni.
        const texte = !commentaire ? 'Refus sans commentaire.' : commentaire.length < 5 ? 'Refus · ' + commentaire : commentaire;
        await refuserCrea(c, texte);
      }
      choisir(null);
      notifier(reponses[action] + ' · ' + c.titre);
      await recharger();
    } catch (e) {
      signaler((e as Error).message);
    } finally {
      verrou.current = false;
      attendre(false);
    }
  }

  if (chargement) return <Vide>Chargement…</Vide>;
  const accessibles = creations.filter(c => c.source === 'studio' ? droits.studio : droits.createurs);
  const aLire = droits.createurs ? briefs.filter(b => b.statut === 'a_valider') : [];
  const attente = accessibles.filter(c => c.statut === 'a_valider');
  const bibliotheque = accessibles.filter(c => c.statut === 'validee' || c.statut === 'en_ligne');
  const aValider = attente.length + aLire.length;
  return <>
    <Titre titre="Créations" />
    <div className="cr-page">
      {avis && <div role="status" className="cr-toast"><Check size={17} />{avis}</div>}
      {erreur && !choix && <p role="alert">{erreur}</p>}
      {brief && <Bloc titre="Relire le brief" action={<button className="cr-close" aria-label="Fermer le brief" onClick={() => relire(null)}><X size={16} /></button>}>
        <div className="-mx-5"><BriefAValider brief={brief} onFait={async () => { await recharger(); relire(null); }} /></div>
      </Bloc>}
      {aValider > 0 && <Bloc titre="À valider" className="cr-demandes">
        {aLire.map(b => <button className="cr-brief" key={b.campagneId} onClick={() => relire(b)}>
          Brief · {b.produit}<span>Relire <ArrowUpRight size={15} /></span>
        </button>)}
        {attente.map(c => <article key={cleCreation(c)} className="cr-card">
          <button disabled={busy} className="cr-open" aria-label={'Agrandir · ' + c.titre} onClick={() => ouvrir(c)}>
            <div className="cr-pic"><Media c={c} /><span className="cr-zoom"><ArrowUpRight size={15} /></span></div>
            <div className="cr-info"><Etiquette c={c} /><h3>{c.titre}</h3>{c.angle && <span className="cr-reason">{c.angle}</span>}</div>
          </button>
          <Actions c={c} busy={busy} decision={d => d === 'valider' ? void decider(c, d) : ouvrir(c, d)} />
        </article>)}
      </Bloc>}
      <Medias contenus={bibliotheque} ouvrir={ouvrir} />
      {!aValider && !bibliotheque.length && !manques.includes('les créations') && !manques.includes('les briefs') &&
        <Vide>Vos briefs et créations apparaîtront ici dès que l’équipe vous les enverra.</Vide>}
      {choix && <DecisionCrea choix={choix} busy={busy} erreur={erreur} fermer={() => { choisir(null); signaler(''); }}
        envoyer={(d, note) => void decider(choix.creation, d, note)} />}
    </div>
  </>;
}
