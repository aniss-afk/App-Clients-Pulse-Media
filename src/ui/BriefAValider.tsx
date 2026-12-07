import { useState } from 'react';
import type { BriefMarque } from '../services/espaceClient';
import { deciderBrief } from '../services/espaceClient';
import { dateLongue } from '../lib';
import { Bouton } from './pieces';
import { Panneau, Texte } from './Panneau';

/**
 * Le brief d'une campagne, tel que les créateurs le liront.
 *
 * Il ne part aux créateurs qu'une fois validé ici : la marque le relit
 * en entier (angles, accroches, structure, interdits), le valide, ou
 * dit ce qu'il faut changer.
 */
export function BriefAValider({ brief, onFait }: { brief: BriefMarque; onFait: () => Promise<void> }) {
  const [changer, setChanger] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [faute, setFaute] = useState<string | null>(null);

  async function valider() {
    setEnCours(true);
    setFaute(null);
    try {
      await deciderBrief(brief.campagneId, true, undefined, brief.envoi);
      await onFait();
    } catch (e) { setFaute((e as Error).message); } finally { setEnCours(false); }
  }

  return (
    <article className="px-5 py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="text-base font-medium">Brief · {brief.produit}</h3>
        <span className="text-xs text-ink-faint">Envoyé le {dateLongue(brief.envoyeLe)}</span>
      </div>
      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        <Bloc titre="Angles" lignes={brief.angles.map((a) => (a.pourquoi ? `${a.titre} — ${a.pourquoi}` : a.titre))} />
        <Bloc titre="Accroches" lignes={brief.hooks.map((h) => h.texte)} />
        <Bloc titre="Structure" lignes={brief.structure.map((e) => [e.etape, e.duree].filter(Boolean).join(' · '))} />
        <Bloc titre="À ne pas faire" lignes={brief.interdits.map((x) => (x.pourquoi ? `${x.quoi} — ${x.pourquoi}` : x.quoi))} />
      </dl>
      {faute && <p role="alert" className="mt-3 text-sm text-red-ink">{faute}</p>}
      <div className="mt-5 flex flex-wrap gap-3">
        <Bouton ton="accent" disabled={enCours} onClick={() => void valider()}>Valider le brief</Bouton>
        <Bouton onClick={() => setChanger(true)}>Demander des changements</Bouton>
      </div>
      {changer && <PanneauChangements brief={brief} onFermer={() => setChanger(false)} onFait={onFait} />}
    </article>
  );
}

function Bloc({ titre, lignes }: { titre: string; lignes: string[] }) {
  if (lignes.length === 0) return null;
  return (
    <div>
      <dt className="text-sm font-medium text-ink-muted">{titre}</dt>
      <dd className="mt-1.5">
        <ul className="list-disc pl-5 text-sm leading-relaxed">
          {lignes.map((l, i) => <li key={i}>{l}</li>)}
        </ul>
      </dd>
    </div>
  );
}

function PanneauChangements({ brief, onFermer, onFait }: { brief: BriefMarque; onFermer: () => void; onFait: () => Promise<void> }) {
  const [motif, setMotif] = useState('');
  const [faute, setFaute] = useState('');
  const [enCours, setEnCours] = useState(false);

  async function envoyer() {
    if (motif.trim().length < 5) { setFaute('Dites ce qu’il faut changer, même en une ligne.'); return; }
    setEnCours(true);
    try {
      await deciderBrief(brief.campagneId, false, motif.trim(), brief.envoi);
      await onFait();
      onFermer();
    } catch (e) { setFaute((e as Error).message); } finally { setEnCours(false); }
  }

  return (
    <Panneau titre="Demander des changements" sous={`Brief · ${brief.produit}`} ouvert onFermer={onFermer} onValider={() => void envoyer()} valider="Envoyer" enCours={enCours}>
      <Texte
        label="Ce qu'il faut changer"
        valeur={motif}
        onChange={(v) => { setMotif(v); setFaute(''); }}
        lignes={5}
        placeholder="Mettre en avant le coffret plutôt que le sérum seul."
        faute={faute}
      />
    </Panneau>
  );
}
