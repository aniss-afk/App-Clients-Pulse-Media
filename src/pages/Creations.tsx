import { useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { Check, FileText, X } from 'lucide-react';
import { useDonnees } from '../donnees';
import { Panneau, Texte } from '../ui/Panneau';
import { BriefMarque, Creation, demanderRevision, refuserCrea, validerCreation } from '../services/espaceClient';
import { compact, dateCourte, nombre } from '../lib';
import { Voir } from '../ui/Video';
import { VoirStudio } from '../ui/ApercuStudio';
import { BriefAValider } from '../ui/BriefAValider';
import { VignetteCrea } from '../ui/VignetteCrea';
import { Bloc, Etiquette, Ligne, Lignes, Rangee, Titre, Vide } from '../ui/qg';

/**
 * Créations : ce qui attend la marque, ce qui a été livré ce mois-ci,
 * ce qui vend et ce qui est en ligne (maquette validée le 07/12).
 *
 * Chaque vidéo porte le prénom de qui l'a tournée : la marque paie ces
 * créateurs, et un post publié est public. S'arrêtent au portail :
 * l'e-mail, le téléphone, l'adresse, la commission.
 */
const BOUTON = 'rounded-pill px-3.5 py-1.5 text-[13px] font-medium';
const ICONE = 'grid h-8 w-8 place-items-center rounded-pill border border-line text-ink-muted hover:text-ink';

export function Creations() {
  const { creations, briefs, chargement, recharger } = useDonnees();
  const [classement, classer] = useState(false);
  const [aRevoir, setARevoir] = useState<Creation | null>(null);
  const [params, setParams] = useSearchParams();
  const brief = briefs.find(b => b.statut === 'a_valider' && b.campagneId === params.get('brief'));
  const setBrief = (b: BriefMarque | null) => setParams(b ? {brief: b.campagneId} : {}, {replace: true});
  const [confirmation, confirmer] = useState<Creation | null>(null);
  const [message, annoncer] = useState('');
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  if (chargement) return <Vide>Chargement…</Vide>;

  const briefsAttente = briefs.filter((b) => b.statut === 'a_valider');
  const attente = creations.filter((c) => c.statut === 'a_valider');
  const ceMois = new Date().toISOString().slice(0, 7);
  const livrees = creations.filter((c) => c.statut !== 'a_valider' && c.deposeLe.slice(0, 7) === ceMois)
    .sort((a, b) => (a.deposeLe < b.deposeLe ? 1 : -1));
  const enLigne = creations.filter((c) => c.statut === 'en_ligne').sort((a, b) => b.vues - a.vues);
  const vend = enLigne.filter((c) => c.ventes > 0).sort((a, b) => b.ventes - a.ventes).slice(0, 5);

  async function valider(c: Creation) {
    if (enCours) return;
    setEnCours(c.id);
    setErreur(null);
    try {
      await validerCreation(c);
      confirmer(null);
      annoncer('« '+c.titre+' » validée. Votre décision a été transmise à Pulse Media.');
      await recharger();
    } catch (e) { setErreur((e as Error).message); } finally { setEnCours(null); }
  }

  return (
    <>
      <Titre titre="Créations" sous={attente.length + briefsAttente.length > 0 ? (attente.length + briefsAttente.length)+' à valider' : undefined} />
      {message && <p role="status" className="text-sm text-vert">{message}</p>}
      {confirmation && <Panneau titre="Valider cette création ?" sous={confirmation.titre} ouvert
        onFermer={() => { if (!enCours) confirmer(null); }} onValider={() => void valider(confirmation)}
        enCours={!!enCours} valider="Confirmer la validation">
        <p>Votre accord sera transmis à Pulse Media. Vous pouvez encore revenir à la création pour demander une modification.</p>
        {erreur && <p role="alert" className="text-red-ink">{erreur}</p>}
      </Panneau>}
      {!erreur && !brief && !briefsAttente.length && !attente.length && !livrees.length && !enLigne.length &&
        <Vide>Vos briefs et créations apparaîtront ici dès que l’équipe vous les enverra.</Vide>}
      {erreur && !confirmation && <p role="alert" className="text-sm text-red-ink">{erreur}</p>}

      {brief && (
        <Bloc titre="Relire le brief" action={<button type="button" className={ICONE} onClick={() => setBrief(null)} aria-label="Fermer le brief" title="Fermer"><X className="h-4 w-4" aria-hidden /></button>}>
          <div className="-mx-5"><BriefAValider brief={brief} onFait={async () => { await recharger(); setBrief(null); }} /></div>
        </Bloc>
      )}

      <Rangee>
        {briefsAttente.length + attente.length > 0 && <Bloc titre="À valider" className="pm-validation">
            <Lignes>
              {briefsAttente.map((b) => (
                <Ligne key={b.campagneId} avant={<FileText size={22} className="mx-3 shrink-0 text-ink-muted" />} titre={`Brief · ${b.produit}`} sous={`Envoyé le ${dateCourte(b.envoyeLe)} · à valider avant le tournage`}
                  fin={<button type="button" className={`${BOUTON} bg-ink text-paper`} onClick={() => setBrief(brief?.campagneId === b.campagneId ? null : b)}>Relire</button>} />
              ))}
              {attente.map((c) => (
                <Ligne key={c.id} avant={<VignetteCrea creation={c} className="w-12 shrink-0 rounded-lg" />} titre={c.titre}
                  sous={<>{[c.source === 'studio' ? 'Créa Pulse' : `Vidéo${c.createur ? ` de ${c.createur}` : ''}`, c.duree && c.duree !== '—' ? c.duree : null].filter(Boolean).join(' · ')}{' · '}
                    {c.source === 'studio' ? <VoirStudio creation={c} /> : <Voir fichier={c.fichier} lien={c.lien} titre={c.titre} />}</>}
                  fin={<span className="flex items-center gap-2">
                    <button type="button" className={BOUTON+' border border-line'} onClick={() => { annoncer(''); setARevoir(c); }}>Demander une modification</button>
                    <button type="button" disabled={!!enCours} className={BOUTON+' inline-flex items-center gap-1 bg-ink text-paper'} onClick={() => { annoncer(''); setErreur(null); confirmer(c); }}><Check size={14} />Valider</button>
                  </span>} />
              ))}
            </Lignes>
        </Bloc>}
        {livrees.length > 0 && <Bloc titre="Livrées ce mois">
            <Lignes>
              {livrees.map((c) => (
                <Ligne key={c.id} titre={c.titre} sous={c.motif ? `${c.statut === 'refusee' ? 'Refusée' : 'Reprise demandée'} : ${c.motif}` : c.createur ?? 'Pulse'}
                  fin={c.statut === 'a_revoir' ? <Etiquette ton="orange">Reprise</Etiquette> : c.statut === 'refusee' ? <Etiquette ton="rouge">Refusée</Etiquette> : dateCourte(c.deposeLe)} />
              ))}
            </Lignes>
        </Bloc>}
      </Rangee>

      {enLigne.length > 0 && <Bloc titre="Créations en ligne" action={vend.length > 0 &&
        <div className="flex items-center rounded-pill bg-inset p-1 text-sm">
          {[false,true].map(top => <button key={String(top)} type="button" aria-pressed={top === classement}
            className={'rounded-pill px-3 py-1.5 '+(classement===top?'bg-paper font-medium':'text-ink-muted')}
            onClick={()=>classer(top)}>{top?'Meilleures ventes':'Toutes ('+enLigne.length+')'}</button>)}
        </div>}>
        <Grille creas={classement && vend.length ? vend : enLigne} ventes={classement && !!vend.length} />
      </Bloc>}

      {aRevoir && <PanneauReprise creation={aRevoir} onFermer={() => setARevoir(null)} onFait={async () => { annoncer('Votre retour a été transmis à Pulse Media.'); await recharger(); }} />}
    </>
  );
}

function Grille({ creas, ventes = false }: { creas: Creation[]; ventes?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
      {creas.map((c) => (
        <div key={c.id} className="flex min-w-0 flex-col gap-1.5">
          <VignetteCrea creation={c} />
          <p className="mt-0.5 text-sm font-medium leading-snug">{c.titre}</p>
          {ventes && <p className="text-[13px] tabular-nums"><b className="font-medium">{nombre(c.ventes)} vente{c.ventes > 1 ? 's' : ''}</b></p>}
          <p className="text-[13px] text-ink-faint tabular-nums">
            {c.vues ? `${compact(c.vues)} vues` : 'Pas encore relevé'}{` · ${c.createur ?? 'Pulse'}`}
          </p>
          {c.publieeLe && c.lien && <a href={c.lien} target="_blank" rel="noreferrer" className="text-[13px] text-ink-muted underline underline-offset-4">Voir le post</a>}
        </div>
      ))}
    </div>
  );
}

function PanneauReprise({
  creation,
  onFermer,
  onFait,
}: {
  creation: Creation;
  onFermer: () => void;
  onFait: () => Promise<void>;
}) {
  const [motif, setMotif] = useState('');
  const [faute, setFaute] = useState('');
  const [enCours, setEnCours] = useState(false);
  /* Une créa de l'agence peut aussi être abandonnée : pas de reprise. */
  const [abandon, setAbandon] = useState(false);

  async function valider() {
    /* Sans motif, la vidéo revient à l'identique et on a perdu trois
       jours. C'est la seule contrainte de cet écran. */
    if (motif.trim().length < 5) {
      setFaute('Dites ce qui ne va pas, même en une ligne.');
      return;
    }
    setEnCours(true);
    try {
      if (abandon) await refuserCrea(creation, motif.trim());
      else await demanderRevision(creation, motif.trim());
      await onFait();
      onFermer();
    } catch(e) { setFaute((e as Error).message); } finally {
      setEnCours(false);
    }
  }

  return (
    <Panneau
      titre="Demander une reprise"
      sous={creation.titre}
      ouvert
      onFermer={onFermer}
      onValider={valider}
      valider={abandon ? 'Refuser la créa' : 'Envoyer la demande'}
      enCours={enCours}
    >
      {creation.source === 'studio' && (
        <label className="mb-4 flex items-center gap-2.5 text-sm">
          <input type="checkbox" checked={abandon} onChange={(e) => setAbandon(e.target.checked)} className="accent-[theme(colors.red)]" />
          Refuser définitivement cette création
        </label>
      )}
      <Texte
        label="Votre retour"
        valeur={motif}
        onChange={(v) => {
          setMotif(v);
          setFaute('');
        }}
        lignes={5}
        placeholder="Le prix affiché à l'écran n'est plus le bon."
        faute={faute}
        aide="Transmis tel quel à l'équipe qui la produit."
      />
    </Panneau>
  );
}
