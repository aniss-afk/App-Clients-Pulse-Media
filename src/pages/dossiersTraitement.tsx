import { useRef, useState } from 'react';
import { Check, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { calcul, euros, type Fiche, type Ligne, type Equipe, type Operation, type Reglement, type Versions, type useTrade } from '../services/trade';
import { reponseVendeur, suiviManquant, verificationRequise } from '../services/traitementTrade';
import { action, lotEnCours, portVendeur, quantiteDeclaree, volumeDeclare } from '../services/tradeMesures';
import { date, ecarts, expire, modes, statut } from './dossiersMetier';
import { BilanColis } from './dossiersColis';
import { Regler } from './dossiersReglement';

type Brouillon = { lignes: Ligne[]; motif: string; reference: string };
export type Saisies = Map<string, Brouillon>;
type Props = {
  d: Fiche;
  equipe: Equipe;
  trade: Pick<ReturnType<typeof useTrade>, 'justificatifs' | 'consulter'>;
  examens: Versions;
  saisies: Saisies;
  bloque: boolean;
  executer: (operation: Operation | Reglement, libelle: string) => Promise<void>;
  ecrire: () => void;
  voirColis: () => void;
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

export function Traitement({ d, equipe, trade, examens, saisies, bloque, executer, ecrire, voirColis }: Props) {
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
  const [revoir, modifier] = useState(false);
  const [revisionLignes, renumeroter] = useState(0);
  const validation = useRef<HTMLDivElement>(null);
  const e = d.etape;
  const quantite = quantiteDeclaree(d);
  const lot = lotEnCours(d);
  const suivis = d.colis?.length ? d.colis : Object.entries(d.envoi)
    .filter(([cle, valeur]) => /^aller(?:_\d+)?$/.test(cle) && typeof valeur === 'string')
    .map(([cle, suivi]) => ({ rang: Number(cle.split('_')[1] ?? 1), nombre: undefined, suivi }));
  const reponse = reponseVendeur(d);
  const decision = action(d, 'decision');
  const montant = d.offre ? calcul(d.offre.lignes) : null;
  const cash = d.offre?.cash ?? montant?.cash;
  const tradeMontant = d.offre?.trade ?? montant?.trade;
  const accepte = d.choix === 'cash' ? cash : d.choix === 'trade' ? tradeMontant : undefined;
  const preference = Object.hasOwnProperty.call(modes, d.details.mode) ? modes[d.details.mode] : 'Non précisée';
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
  const suivi = (type: 'etiquette' | 'suivi' | 'renvoyer' | 'ecarts', texte: string) => (
    <>
      <label>
        Numéro de suivi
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
        { action: type, suivi: reference.trim() },
        valide(reference),
      )}
    </>
  );
  return (
    <div className="df-pane">
      <h3>{e === 'compter' ? 'Expertise du lot' : statut(d)}</h3>
      <dl className="df-decision">
        <div><dt>Préférence déclarée</dt><dd>{preference}</dd></div>
        <div><dt>Choix final{decision ? ' · ' + date(decision) : ''}</dt>
          <dd>{d.choix && reponse ? modes[d.choix] : e === 'offre' ? 'Réponse attendue' : 'Non renseigné'}
            {accepte != null && <strong> · {euros(accepte)}</strong>}
          </dd>
        </div>
      </dl>
      <div className="df-stats">
        <div>
          {montant && quantite != null ? 'Déclarées' : 'Lot déclaré'}
          <b>{montant && quantite != null ? quantite : volumeDeclare(d)}</b>
        </div>
        {montant && (
          <>
            <div>
              Comptées<b>{d.offre!.lignes.reduce((n, x) => n + x.nombre, 0)}</b>
            </div>
            <div>
              Retenues<b>{montant.reprises}</b>
            </div>
          </>
        )}
      </div>
      {montant && d.details.nb_ex != null && d.details.nb_ar != null && (
        <p>Déclaration initiale · {volumeDeclare(d)}</p>
      )}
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
              Cash proposé<b>{euros(cash!)}</b>
            </div>
            <div>
              Trade proposé<b>{euros(tradeMontant!)}</b>
            </div>
          </div>
        </>
      )}
      {d.motif && <p>Motif du retour · {d.motif}</p>}
      {d.limite && !reponse && <p>Échéance · {date(d.limite)}</p>}
      {d.lie === false && ['compter', 'publier'].includes(e) && (
        <p role="status">{verificationRequise}</p>
      )}
      {confirmer ? (
        <div className="df-confirm" tabIndex={-1} ref={validation} role="group" aria-label="Confirmation">
          <strong>{confirmer.libelle}</strong>
          <p>
            {d.nom} · {d.id}
          </p>
          {confirmer.operation.action === 'publier' && (
            <p>Le vendeur pourra accepter ou refuser cette offre dans son espace.</p>
          )}
          {d.test && <small>Dossier de test · Aucun e-mail ni paiement réel.</small>}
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
          {e === 'etiquette' && (d.details.source === 'direct' ? (
            <p>{portVendeur(d) ? 'Fiche de reprise' : 'Documents d’envoi'} en préparation automatique.</p>
          ) : (
            <>
              <p>Renseignez le suivi de l’étiquette déjà créée. Cette opération n’achète aucune étiquette.</p>
              {suivi('etiquette', 'Enregistrer l’étiquette')}
            </>
          ))}
          {portVendeur(d) && (e === 'attente' || e === 'etiquette') && (
            <p>Envoi à la charge du vendeur. Aucune étiquette prépayée.</p>
          )}
          {suiviManquant(d) && suivi('suivi', 'Compléter le suivi')}
          {lot && (
            <>
              <BilanColis lot={lot} declare={!!d.depotDeclare} />
              <button className="df-text" onClick={voirColis}>
                Voir les {lot.total} suivis <ChevronRight size={15} />
              </button>
              {lot.complet ? <p>Vérifiez que vous avez bien reçu les {lot.total} colis avant de confirmer.</p>
                : lot.anomalies ? <p>Vérifiez les suivis concernés dans Sendcloud avant de contacter le vendeur.</p>
                : d.depotDeclare ? <p>Le vendeur a déclaré le dépôt de tous les colis. Le suivi se met à jour à chaque scan.</p>
                : <p>La réception du lot pourra être confirmée une fois tous les colis livrés.</p>}
            </>
          )}
          {!lot && ['attente', 'transit'].includes(e) && suivis.map(({ rang, nombre, suivi }) => (
            <p key={rang}>
              {suivis.length > 1 ? 'Colis ' + rang : 'Suivi du colis'}
              {suivis.length > 1 && nombre ? ' · ' + nombre.toLocaleString('fr-FR') + (nombre > 1 ? ' cartes' : ' carte') : ''}
              {' · '}{suivi}
            </p>
          ))}
          {!lot && e === 'attente' && (
            <>
              <p>
                {d.depotDeclare
                  ? suivis.length > 1 ? 'Le vendeur déclare avoir déposé tous les colis. Vérifiez chaque suivi.' : 'Le vendeur déclare avoir déposé le colis. Vérifiez le suivi du transporteur.'
                  : d.etatEtiquette
                    ? 'Ne pas relancer le dépôt avec cette étiquette.'
                  : d.etiquetteRecue
                    ? suivis.length > 1 ? 'Le vendeur a reçu les étiquettes.' : 'Le vendeur a confirmé la réception de son étiquette.'
                    : 'Dépôt non confirmé.'}
              </p>
              {bouton('Confirmer le dépôt vérifié', { action: 'depot' }, !suiviManquant(d))}
            </>
          )}
          {(!lot || lot.complet) && ['attente', 'transit'].includes(e) && (
            <details>
              <summary>{suivis.length > 1 ? 'Enregistrer la réception de tous les colis' : 'Enregistrer la réception'}</summary>
              <div className="df-box">
                {bouton(lot ? 'Lot complet avec fiche' : 'Colis reçu avec fiche', { action: 'reception', fiche: true })}
                {bouton(lot ? 'Lot complet sans fiche' : 'Colis reçu sans fiche', { action: 'reception', fiche: false })}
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
                    !montant.devis && d.lie !== false,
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
          {['controle', 'regler'].includes(e) && (
            accepte != null && Number.isSafeInteger(accepte) && accepte > 0 && montant && !montant.devis
              ? <Regler d={d} equipe={equipe} trade={trade} examens={examens} bloque={bloque}
                  montant={accepte} executer={executer}/>
              : <p>Offre à vérifier avant de poursuivre le règlement.</p>
          )}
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
          {!d.test && !!d.contact && ['etiquette', 'offre', 'fiche', 'attente'].includes(e) && !expire(d) && (
            <button className="df-text" onClick={ecrire}>
              Écrire au vendeur <ChevronRight size={15} />
            </button>
          )}
        </>
      )}
    </div>
  );
}
