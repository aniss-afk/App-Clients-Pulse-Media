import { FormEvent, useMemo, useState } from 'react';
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
  const { etapes, actions, campagnes, chargement, suivi, rapports, recharger, documents, demandes } = useDonnees();
  const produitDe = useMemo(() => new Map(campagnes.map((c) => [c.id, c.produit])), [campagnes]);
  const aujourdHui = new Date().toISOString().slice(0, 10);

  const fait = useMemo(() => [
    ...actions.map((a) => ({ cle: `a-${a.id}`, date: a.date, titre: a.action, sous: a.resultat ? `${NOM_CANAL[a.canal]} · ${a.resultat}` : NOM_CANAL[a.canal] })),
    ...etapes.filter((e) => e.statut === 'fait').map((e) => ({ cle: `e-${e.id}`, date: e.date, titre: e.titre, sous: e.campagneId ? produitDe.get(e.campagneId) ?? '' : '' })),
  ].filter((l) => l.date <= aujourdHui).sort((x, y) => (x.date < y.date ? 1 : -1)), [actions, etapes, produitDe, aujourdHui]);

  const arrive = useMemo(() => etapes.filter((e) => e.statut !== 'fait')
    .sort((x, y) => (x.date < y.date ? -1 : 1)), [etapes]);

  /* Les rapports du mois : un par mois écoulé depuis la première campagne, six au plus. */
  const moisRapports = useMemo(() => {
    const debut = campagnes.map((c) => c.debut).sort()[0]?.slice(0, 7);
    const liste: string[] = [];
    const d = new Date();
    for (let i = 1; i <= 6; i++) {
      const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
      if (debut && m < debut) break;
      liste.push(m);
    }
    return liste;
  }, [campagnes]);

  if (chargement) return <Vide>Chargement…</Vide>;
  const ouvertes = suivi.filter((x) => x.statut === 'ouverte');

  return (
    <>
      <Titre titre="Suivi" />

      {ouvertes.length > 0 && (
        <Bloc titre="On attend votre réponse">
          <Lignes>{ouvertes.map((l) => <LigneSuivi key={`${l.type}-${l.id}`} ligne={l} onFait={recharger} />)}</Lignes>
        </Bloc>
      )}

      <Rangee>
        <Bloc titre="Ce qu’on a fait">
          {fait.length === 0 ? <Vide>Rien encore</Vide> : (
            <Lignes>{fait.slice(0, 12).map((l) => <Ligne key={l.cle} titre={l.titre} sous={l.sous || undefined} fin={dateCourte(l.date)} />)}</Lignes>
          )}
        </Bloc>
        <Bloc titre="Ce qui arrive">
          {arrive.length === 0 ? <Vide>Rien de planifié</Vide> : (
            <Lignes>{arrive.map((e) => (
              <Ligne key={e.id} titre={e.titre} sous={e.campagneId ? produitDe.get(e.campagneId) : undefined}
                fin={e.statut === 'en_cours' ? <span className="flex items-center gap-2"><Etiquette ton="noir">En cours</Etiquette>{dateCourte(e.date)}</span> : dateCourte(e.date)} />
            ))}</Lignes>
          )}
        </Bloc>
      </Rangee>

      <Rangee sens="droite">
        <Bloc titre="Rapports mensuels">
          {moisRapports.length + rapports.length === 0 ? <Vide>Le premier rapport arrive à la fin du mois</Vide> : (
            <Lignes>
              {moisRapports.map((m) => <Ligne key={m} titre={libelleMois(m).replace(/^./, (x) => x.toUpperCase())} sous="Ventes, pub, créations du mois" vers={`/rapports/${m}`} />)}
              {rapports.map((r) => (
                <Ligne key={r.id} titre={`Rapport ${r.periode === 'hebdo' ? 'de la semaine' : 'du mois'} · ${dateCourte(r.debut)}`}
                  sous={r.contenu ? (r.contenu.length > 90 ? `${r.contenu.slice(0, 90).replace(/\s+\S*$/, '')}…` : r.contenu) : 'Document joint'}
                  fin={r.drive_url?.startsWith('https://') ? <a className="underline underline-offset-4" href={r.drive_url} target="_blank" rel="noopener noreferrer">Ouvrir</a> : undefined} />
              ))}
            </Lignes>
          )}
        </Bloc>
        <Demandes demandes={demandes} onFait={recharger} />
      </Rangee>

      <Rangee>
        <Bloc titre="Campagnes">
          {campagnes.length === 0 ? <Vide>Aucune campagne pour le moment</Vide> : (
            <Lignes>
              {campagnes.slice().sort((a, b) => (a.debut < b.debut ? 1 : -1)).map((c) => (
                <Ligne key={c.id} titre={c.produit}
                  sous={`${c.createursEngages} créateur${c.createursEngages > 1 ? 's' : ''} · ${c.videosLivrees} / ${c.videosAttendues} vidéos${c.prixTtc !== null ? ` · ${euro(c.prixTtc)}` : ''}`}
                  fin={`${dateCourte(c.debut)} → ${dateCourte(c.fin)}`} />
              ))}
            </Lignes>
          )}
        </Bloc>
        <Bloc titre="Documents">
          {documents.length === 0 ? <Vide>Aucun document pour le moment</Vide> : (
            <Lignes>
              {documents.map((doc) => (
                <Ligne key={doc.id} titre={doc.nom} sous={`${NOM_DOCUMENT[doc.type] ?? doc.type} · ${dateCourte(doc.date)}`}
                  fin={doc.url?.startsWith('https://') ? <a className="underline underline-offset-4" href={doc.url} target="_blank" rel="noopener noreferrer">Ouvrir</a> : undefined} />
              ))}
            </Lignes>
          )}
        </Bloc>
      </Rangee>
    </>
  );
}

function Demandes({ demandes, onFait }: { demandes: { id: string; date: string; texte: string; statut: string; reponse: string | null }[]; onFait: () => Promise<void> }) {
  const [texte, setTexte] = useState('');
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
      {demandes.length === 0 ? <Vide>Aucune demande pour le moment</Vide> : (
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
          <button type="button" disabled={envoi} className={`${bouton} border border-line`} onClick={() => void repondre('refuser')}>Demander une modification</button>
          <button type="button" disabled={envoi} className={`${bouton} bg-ink text-paper`} onClick={() => void repondre('valider')}>Valider</button>
        </div>
      ) : l.genre === 'attente_marque' ? (
        <div><button type="button" disabled={envoi} className={`${bouton} bg-ink text-paper`} onClick={() => void repondre('terminer')}>C’est fait</button></div>
      ) : null}
      {erreur && <p role="alert" className="text-sm text-red-ink">{erreur}</p>}
    </div>
  );
}
