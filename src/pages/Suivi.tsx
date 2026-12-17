import { useSearchParams } from 'react-router-dom';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useDonnees } from '../donnees';
import { NOM_CANAL, envoyerDemande, repondreSuivi, type SuiviClient } from '../services/espaceClient';
import { CHAMP, Bloc, Etiquette, Ligne, Lignes, Rangee, Titre, Vide } from '../ui/qg';
import { dateCourte, euro, mois as libelleMois } from '../lib';

const NOM_DOCUMENT: Record<string, string> = { facture: 'Facture', contrat: 'Contrat', brief: 'Brief', rapport: 'Rapport' };
const ETAT_DEMANDE: Record<string, string> = { envoyee: 'Envoyée', prise_en_compte: 'En cours', traitee: 'Traitée' };

/**
 * Suivi : ce qu'on a fait, ce qui arrive, les rapports et les demandes
 * de la marque (maquette validée le 07/12). Le passé reste visible :
 * c'est lui qui rend le futur crédible.
 */
export function Suivi() {
  const { ca, metriques, creations, etapes, actions, campagnes, chargement, suivi, rapports, recharger, documents, demandes } = useDonnees();
  const [params, setParams] = useSearchParams();
  const demande = params.get('demande');
  useEffect(() => {
    if (!demande || chargement) return;
    const id = requestAnimationFrame(() => { document.getElementById('demande')?.focus(); });
    return () => cancelAnimationFrame(id);
  }, [demande, chargement]);
  const produitDe = useMemo(() => new Map(campagnes.map((c) => [c.id, c.produit])), [campagnes]);
  const aujourdHui = new Date().toISOString().slice(0, 10);

  const fait = useMemo(() => [
    ...actions.map((a) => ({ cle: `a-${a.id}`, date: a.date, titre: a.action, sous: a.resultat ? `${NOM_CANAL[a.canal]} · ${a.resultat}` : NOM_CANAL[a.canal] })),
    ...etapes.filter((e) => e.statut === 'fait').map((e) => ({ cle: `e-${e.id}`, date: e.date, titre: e.titre, sous: e.campagneId ? produitDe.get(e.campagneId) ?? '' : '' })),
  ].filter((l) => l.date <= aujourdHui).sort((x, y) => (x.date < y.date ? 1 : -1)), [actions, etapes, produitDe, aujourdHui]);

  const arrive = useMemo(() => etapes.filter((e) => e.statut !== 'fait')
    .sort((x, y) => (x.date < y.date ? -1 : 1)), [etapes]);

  // Seuls les mois clos réellement couverts peuvent ouvrir un rapport.
  const moisRapports = [...new Set([
    ...ca.map(x => x.date.slice(0, 7)),
    ...metriques.map(x => x.date.slice(0, 7)),
    ...creations.flatMap(c => c.statut === 'en_ligne' && c.publieeLe ? [c.publieeLe.slice(0, 7)] : []),
  ])].filter(m => m < aujourdHui.slice(0, 7)).sort().reverse().slice(0, 6);

  if (chargement) return <Vide>Chargement…</Vide>;
  const ouvertes = suivi.filter((x) => x.statut === 'ouverte');

  return (
    <>
      <Titre titre="Suivi" action={<button className="rounded-pill bg-ink px-4 py-2 text-sm text-paper" onClick={()=>{setParams({demande:'nouvelle'},{replace:true});document.getElementById('demande')?.focus();}}>Écrire à Pulse Media</button>} />

      {ouvertes.length > 0 && (
        <Bloc titre="Votre réponse est attendue">
          <Lignes>{ouvertes.map((l) => <LigneSuivi key={`${l.type}-${l.id}`} ligne={l} onFait={recharger} />)}</Lignes>
        </Bloc>
      )}

      <Rangee>
        {fait.length > 0 && <Bloc titre="Actions réalisées">
            <Lignes>{fait.slice(0, 12).map((l) => <Ligne key={l.cle} titre={l.titre} sous={l.sous || undefined} fin={dateCourte(l.date)} />)}</Lignes>
        </Bloc>}
        {arrive.length > 0 && <Bloc titre="Prochaines étapes">
            <Lignes>{arrive.map((e) => (
              <Ligne key={e.id} titre={e.titre} sous={e.campagneId ? produitDe.get(e.campagneId) : undefined}
                fin={e.statut === 'en_cours' ? <span className="flex items-center gap-2"><Etiquette ton="noir">En cours</Etiquette>{dateCourte(e.date)}</span> : dateCourte(e.date)} />
            ))}</Lignes>
        </Bloc>}
      </Rangee>

      <Rangee sens="droite">
        {moisRapports.length + rapports.length > 0 && <Bloc titre="Rapports mensuels">
            <Lignes>
              {moisRapports.map((m) => <Ligne key={m} titre={libelleMois(m).replace(/^./, (x) => x.toUpperCase())} sous="Ventes, pub, créations du mois" vers={`/rapports/${m}`} />)}
              {rapports.map((r) => (
                <Ligne key={r.id} titre={`Rapport ${r.periode === 'hebdo' ? 'de la semaine' : 'du mois'} · ${dateCourte(r.debut)}`}
                  sous={r.contenu ? (r.contenu.length > 90 ? `${r.contenu.slice(0, 90).replace(/\s+\S*$/, '')}…` : r.contenu) : 'Document joint'}
                  fin={r.drive_url?.startsWith('https://') ? <a className="underline underline-offset-4" href={r.drive_url} target="_blank" rel="noopener noreferrer">Ouvrir</a> : undefined} />
              ))}
            </Lignes>
        </Bloc>}
        <Demandes demandes={demandes} onFait={recharger} />
      </Rangee>

      <Rangee>
        {campagnes.length > 0 && <Bloc titre="Campagnes">
            <Lignes>
              {campagnes.slice().sort((a, b) => (a.debut < b.debut ? 1 : -1)).map((c) => (
                <Ligne key={c.id} titre={c.produit}
                  sous={`${c.createursEngages} créateur${c.createursEngages > 1 ? 's' : ''} · ${c.videosLivrees} / ${c.videosAttendues} vidéos${c.prixTtc !== null ? ` · ${euro(c.prixTtc)}` : ''}`}
                  fin={`${dateCourte(c.debut)} → ${dateCourte(c.fin)}`} />
              ))}
            </Lignes>
        </Bloc>}
        {documents.length > 0 && <Bloc titre="Documents">
            <Lignes>
              {documents.map((doc) => (
                <Ligne key={doc.id} titre={doc.nom} sous={`${NOM_DOCUMENT[doc.type] ?? doc.type} · ${dateCourte(doc.date)}`}
                  fin={doc.url?.startsWith('https://') ? <a className="underline underline-offset-4" href={doc.url} target="_blank" rel="noopener noreferrer">Ouvrir</a> : undefined} />
              ))}
            </Lignes>
        </Bloc>}
      </Rangee>
    </>
  );
}

function Demandes({ demandes, onFait }: { demandes: { id: string; date: string; texte: string; statut: string; reponse: string | null }[]; onFait: () => Promise<void> }) {
  const [params] = useSearchParams();
  const [texte, setTexte] = useState(params.get('demande') === 'stock' ? 'Bonjour, je souhaite faire le point sur le stock de '+(params.get('article') ?? 'ce produit')+'. ' : '');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setEnvoi(true);
    setErreur(null);
    try { await envoyerDemande(texte); setTexte(''); await onFait(); } catch (x) { setErreur((x as Error).message); } finally { setEnvoi(false); }
  }
  return (
    <Bloc titre="Vos demandes">
      <form onSubmit={(e) => void envoyer(e)} className="flex flex-col gap-2.5">
        <label htmlFor="demande" className="text-[13px] text-ink-faint">Votre demande</label>
        <textarea id="demande" rows={3} value={texte} onChange={(e) => setTexte(e.target.value)} className={CHAMP} placeholder="Une question, un produit à pousser, une date à retenir" />
        <div><button type="submit" disabled={envoi || !texte.trim()} className="rounded-pill bg-ink px-3.5 py-1.5 text-[13px] font-medium text-paper disabled:opacity-50">Envoyer</button></div>
        {erreur && <p role="alert" className="text-sm text-red-ink">{erreur}</p>}
      </form>
      {demandes.length > 0 && (
        <Lignes>
          {demandes.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).map((d) => (
            <Ligne key={d.id} titre={d.texte} sous={d.reponse ? `Répondu : ${d.reponse}` : ETAT_DEMANDE[d.statut] ?? d.statut} fin={dateCourte(d.date)} />
          ))}
        </Lignes>
      )}
    </Bloc>
  );
}

function LigneSuivi({ ligne: l, onFait }: { ligne: SuiviClient; onFait: () => Promise<void> }) {
  const [motif, setMotif] = useState('');
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  async function repondre(decision: 'valider' | 'refuser' | 'terminer') {
    setEnvoi(true); setErreur('');
    try { await repondreSuivi(l.type, l.id, decision, motif); await onFait(); } catch (e) { setErreur((e as Error).message); } finally { setEnvoi(false); }
  }
  const bouton = 'rounded-pill px-3.5 py-1.5 text-[13px] font-medium';
  return (
    <div className="flex flex-col gap-2 py-3 first:pt-1">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{l.titre}</span>
          {l.detail && <span className="block whitespace-pre-line text-sm text-ink-faint">{l.detail}</span>}
        </span>
        {l.echeance && <span className="text-sm text-ink-muted tabular-nums">avant le {dateCourte(l.echeance)}</span>}
      </div>
      {l.genre === 'a_valider' ? (
        <div className="flex flex-wrap items-center gap-2">
          <input value={motif} onChange={(e) => setMotif(e.target.value)} aria-label="Votre retour" placeholder="Votre retour, si quelque chose ne va pas" className={`${CHAMP} w-full min-w-0 py-1.5 sm:w-auto sm:flex-1`} />
          <button type="button" disabled={envoi || !motif.trim()} className={`${bouton} disabled:opacity-50 border border-line`} onClick={() => void repondre('refuser')}>Demander une modification</button>
          <button type="button" disabled={envoi} className={`${bouton} bg-ink text-paper`} onClick={() => void repondre('valider')}>Valider</button>
        </div>
      ) : l.genre === 'attente_marque' ? (
        <div><button type="button" disabled={envoi} className={`${bouton} bg-ink text-paper`} onClick={() => void repondre('terminer')}>C’est fait</button></div>
      ) : null}
      {erreur && <p role="alert" className="text-sm text-red-ink">{erreur}</p>}
    </div>
  );
}
