import { useRef, useState } from 'react';
import { Check, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { calcul, euros, type Equipe, type Fiche, type Ligne, type Operation } from '../services/trade';
import { date, ecarts, expire, modes, statut } from './dossiersMetier';

type Brouillon = { lignes: Ligne[]; motif: string; reference: string };
export type Saisies = Map<string, Brouillon>;
type Props = {
  d: Fiche;
  equipe: Equipe;
  saisies: Saisies;
  bloque: boolean;
  executer: (operation: Operation, libelle: string) => Promise<void>;
  ecrire: () => void;
};
const nouvelleLigne = (): Ligne => ({ libelle: '', type: 'cote', etat: 'NM', cote: null, nombre: 1 });
const valide = (v: string) => /^[a-z0-9_-]{6,45}$/i.test(v.trim());
function total(lignes: Ligne[]) {
  try {
    return calcul(lignes);
  } catch {
    return null;
  }
}

export function Traitement({ d, equipe, saisies, bloque, executer, ecrire }: Props) {
  const cle = d.uid + '-' + d.rev;
  const [saisie, editer] = useState<Brouillon>(
    () =>
      saisies.get(cle) ?? {
        lignes: d.offre?.lignes ?? [nouvelleLigne()],
        motif: '',
        reference: '',
      },
  );
  const { lignes, reference, motif } = saisie;
  const [confirmer, demander] = useState<{ operation: Operation; libelle: string } | null>(null);
  const [video, filmer] = useState(false);
  const [pieces, verifier] = useState(false);
  const [revoir, modifier] = useState(false);
  const [revisionLignes, renumeroter] = useState(0);
  const validation = useRef<HTMLDivElement>(null);
  const e = d.etape;
  const finance = equipe.role === 'responsable' || equipe.role === 'finance';
  const montant = d.offre ? calcul(d.offre.lignes) : null;
  const proposition = total(lignes);
  const comptageValide =
    !!proposition && !proposition.devis && lignes.every((l) => l.libelle.trim().length > 0);
  const edition = e === 'compter' || (e === 'publier' && revoir);
  function saisir(patch: Partial<Brouillon>) {
    const copie = { ...saisie, ...patch };
    saisies.set(cle, copie);
    editer(copie);
    demander(null);
  }
  function changer(i: number, patch: Partial<Ligne>) {
    saisir({ lignes: lignes.map((l, n) => (n === i ? { ...l, ...patch } : l)) });
    filmer(false);
  }
  function bouton(libelle: string, operation: Operation, ok = true) {
    return (
      <button
        type="button"
        className="df-primary"
        disabled={!ok || bloque}
        onClick={() => {
          demander({ libelle, operation });
          requestAnimationFrame(() => validation.current?.focus());
        }}
      >
        {libelle}
      </button>
    );
  }
  const suivi = (type: 'etiquette' | 'renvoyer' | 'ecarts' | 'virement', texte: string) => (
    <>
      <label>
        {type === 'virement' ? 'Référence du virement déjà effectué' : 'Numéro de suivi'}
        <input
          value={reference}
          autoComplete="off"
          maxLength={45}
          onChange={(ev) => saisir({ reference: ev.target.value })}
        />
      </label>
      {reference && !valide(reference) && (
        <small>6 à 45 caractères. Lettres, chiffres, tirets et tirets bas acceptés.</small>
      )}
      {bouton(
        texte + (reference.trim() ? ' · ' + reference.trim() : ''),
        type === 'virement'
          ? { action: 'virement', reference: reference.trim() }
          : { action: type, suivi: reference.trim() },
        valide(reference),
      )}
    </>
  );
  return (
    <div className="df-pane">
      <h3>{statut(d)}</h3>
      <div className="df-stats">
        <div>
          Déclarées<b>{d.details.nombre}</b>
        </div>
        {montant ? (
          <>
            <div>
              Comptées<b>{d.offre!.lignes.reduce((n, x) => n + x.nombre, 0)}</b>
            </div>
            <div>
              Retenues<b>{montant.reprises}</b>
            </div>
          </>
        ) : (
          <div>
            Préférence<b>{modes[d.details.mode] ?? '—'}</b>
          </div>
        )}
      </div>
      {montant && (
        <>
          <details>
            <summary>Détail des cartes</summary>
            <ul className="df-lines">
              {montant.detail.map((l, i) => (
                <li key={i}>
                  <span>
                    {l.nombre} × {l.libelle} · {l.etat}
                  </span>
                  <b>{l.type === 'exclu' ? 'Écartées' : euros(l.trade)}</b>
                </li>
              ))}
            </ul>
          </details>
          <div className="df-stats">
            <div>
              Virement<b>{euros(montant.cash)}</b>
            </div>
            <div>
              Crédit boutique<b>{euros(montant.trade)}</b>
            </div>
          </div>
        </>
      )}
      {d.choix && <p>Décision du vendeur · {modes[d.choix]}</p>}
      {d.motif && <p>Motif du retour · {d.motif}</p>}
      {d.limite && <p>Échéance · {date(d.limite)}</p>}
      {confirmer ? (
        <div className="df-confirm" tabIndex={-1} ref={validation} role="group" aria-label="Confirmation">
          <strong>{confirmer.libelle}</strong>
          <p>
            {d.nom} · {d.id}
          </p>
          {confirmer.operation.action === 'credit' && (
            <p>La confirmation crédite réellement le compte Shopify du vendeur.</p>
          )}
          <div>
            <button disabled={bloque} onClick={() => demander(null)}>
              Annuler
            </button>
            <button
              disabled={bloque}
              className="df-primary"
              onClick={async () => {
                try {
                  await executer(confirmer.operation, confirmer.libelle);
                } finally {
                  demander(null);
                }
              }}
            >
              <Check size={16} />
              Confirmer
            </button>
          </div>
        </div>
      ) : (
        <>
          {e === 'etiquette' && suivi('etiquette', 'Enregistrer l’étiquette')}
          {e === 'attente' && (
            <>
              <p>
                {d.depotDeclare
                  ? 'Le vendeur déclare avoir déposé le colis. Vérifiez le suivi du transporteur.'
                  : d.etiquetteRecue
                    ? 'Le vendeur a confirmé la réception de son étiquette.'
                    : 'Dépôt non confirmé.'}
              </p>
              {bouton('Confirmer le dépôt vérifié', { action: 'depot' })}
            </>
          )}
          {['attente', 'transit'].includes(e) && (
            <details>
              <summary>Enregistrer la réception</summary>
              <div className="df-box">
                {bouton('Colis reçu avec fiche', { action: 'reception', fiche: true })}
                {bouton('Colis reçu sans fiche', { action: 'reception', fiche: false })}
              </div>
            </details>
          )}
          {e === 'fiche' && !expire(d) && bouton('Confirmer la réception de la fiche', { action: 'fiche' })}
          {e === 'publier' && !edition && (
            <>
              {montant && (
                <>
                  {bouton(
                    'Publier l’offre pour 7 jours · ' + euros(montant.cash) + ' ou ' + euros(montant.trade),
                    { action: 'publier' },
                    !montant.devis,
                  )}
                  <button className="df-text" onClick={() => modifier(true)}>
                    Modifier le comptage <ChevronRight size={16} />
                  </button>
                </>
              )}
            </>
          )}
          {edition && (
            <>
              <h4>Comptage du lot</h4>
              {lignes.map((l, i) => (
                <fieldset className="df-count" key={revisionLignes + '-' + i}>
                  <legend>Ligne {i + 1}</legend>
                  <label>
                    Carte ou lot
                    <input
                      maxLength={130}
                      value={l.libelle}
                      onChange={(ev) => changer(i, { libelle: ev.target.value })}
                    />
                  </label>
                  <label>
                    Quantité
                    <input
                      type="number"
                      step={1}
                      min={1}
                      max={100000}
                      value={l.nombre || ''}
                      onChange={(ev) => changer(i, { nombre: Number(ev.target.value) })}
                    />
                  </label>
                  <label>
                    État
                    <select
                      value={l.etat}
                      onChange={(ev) => changer(i, { etat: ev.target.value as Ligne['etat'] })}
                    >
                      {(['NM', 'EX', 'GD'] as const).map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Tarification
                    <select
                      value={l.type}
                      onChange={(ev) => changer(i, { type: ev.target.value as Ligne['type'], cote: null })}
                    >
                      <option value="cote">Cote</option>
                      <option value="fixe">Forfait</option>
                      <option value="exclu">Écartée</option>
                    </select>
                  </label>
                  {l.type === 'cote' && (
                    <label>
                      Cote unitaire (€)
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max="100000"
                        defaultValue={l.cote ? l.cote / 100 : ''}
                        onChange={(ev) => {
                          const n = Number(ev.target.value);
                          changer(i, {
                            cote: n > 0 && n <= 100000 && +n.toFixed(2) === n ? Math.round(n * 100) : null,
                          });
                        }}
                      />
                    </label>
                  )}
                  {lignes.length > 1 && (
                    <button
                      type="button"
                      aria-label={'Supprimer la ligne ' + (i + 1)}
                      onClick={() => {
                        saisir({ lignes: lignes.filter((_, k) => k !== i) });
                        renumeroter((v) => v + 1);
                        filmer(false);
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </fieldset>
              ))}
              <button
                className="df-text"
                disabled={lignes.length >= 3000}
                onClick={() => {
                  saisir({ lignes: [...lignes, nouvelleLigne()] });
                  filmer(false);
                }}
              >
                <Plus size={16} />
                Ajouter une ligne
              </button>
              {proposition && !proposition.devis ? (
                <p>
                  {proposition.reprises} {proposition.reprises === 1 ? 'carte retenue' : 'cartes retenues'} ·{' '}
                  {euros(proposition.cash)} par virement ou {euros(proposition.trade)} en crédit boutique
                </p>
              ) : (
                <small>
                  Vérifiez les quantités et les cotes. Un devis manuel est nécessaire en cas de dépassement
                  des plafonds.
                </small>
              )}
              <label className="df-check">
                <input type="checkbox" checked={video} onChange={(ev) => filmer(ev.target.checked)} />
                Comptage filmé et cotes vérifiées
              </label>
              {bouton(
                'Enregistrer le comptage',
                { action: 'comptage', lignes, video: true },
                comptageValide && video,
              )}
              {e === 'publier' && (
                <button className="df-text" onClick={() => modifier(false)}>
                  Revenir à l’offre enregistrée
                </button>
              )}
            </>
          )}
          {e === 'controle' && finance && (
            <>
              <label className="df-check">
                <input type="checkbox" checked={pieces} onChange={(ev) => verifier(ev.target.checked)} />
                Identité, registre et pièces nécessaires vérifiés dans le circuit sécurisé
              </label>
              {bouton('Valider le contrôle', { action: 'controle', verifie: true }, pieces)}
            </>
          )}
          {['controle', 'regler'].includes(e) && !finance && <p>Validation financière requise.</p>}
          {e === 'regler' &&
            finance &&
            montant &&
            d.choix === 'cash' &&
            suivi('virement', 'Enregistrer le virement effectué de ' + euros(montant.cash))}
          {e === 'regler' &&
            finance &&
            montant &&
            d.choix === 'trade' &&
            (d.credit ? (
              <p>Crédit en cours de rapprochement. Vérifiez Shopify avant de poursuivre.</p>
            ) : equipe.creditActif ? (
              bouton('Créditer ' + euros(montant.trade) + ' sur Shopify', { action: 'credit' })
            ) : (
              <p>Le crédit Shopify est désactivé.</p>
            ))}
          {e === 'retour' && suivi('renvoyer', 'Confirmer le renvoi')}
          {ecarts(d) && suivi('ecarts', 'Confirmer le renvoi des écarts')}
          {['fiche', 'compter', 'publier', 'controle'].includes(e) && (
            <details>
              <summary>Organiser un retour</summary>
              <div className="df-box">
                <label>
                  Motif du retour
                  <input
                    value={motif}
                    onChange={(ev) => saisir({ motif: ev.target.value })}
                    maxLength={130}
                  />
                </label>
                {bouton(
                  'Demander un retour' + (motif.trim() ? ' · ' + motif.trim() : ''),
                  { action: 'retour', motif: motif.trim() },
                  !!motif.trim(),
                )}
              </div>
            </details>
          )}
          {['offre', 'fiche', 'attente'].includes(e) && !expire(d) && (
            <button className="df-text" onClick={ecrire}>
              Écrire au vendeur <ChevronRight size={15} />
            </button>
          )}
        </>
      )}
    </div>
  );
}
