import { DocumentsMarque } from './Suivi';
import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Loader2, LogOut, X } from 'lucide-react';
import { useMoi } from '../auth/Porte';
import { deconnecter, demanderNouveauMotDePasse, inviterCollegue } from '../auth/supabase';
import { InvitationEnAttente, Membre, OUTILS, OutilMarque, ProfilMarque, annulerInvitationCollegue, enregistrerProfil, lireEquipe, lireOutils, lireProfil, lireRecapEmail, reglerRecapEmail, retirerCollegue, tvaDepuisSiren } from '../services/vue';
import { Bloc, CHAMP, Champ, Etiquette, Ligne, Lignes, Rangee, Titre, Vide } from '../ui/qg';

/**
 * Réglages : la fiche de la marque, sa facturation, ses outils et son
 * compte. Chaque carte s'enregistre seule ; un enregistrement réussi
 * change l'icône du bouton, sans message.
 */
export function Reglages() {
  const moi = useMoi();
  const [profil, setProfil] = useState<ProfilMarque | null>(null);
  const [outils, setOutils] = useState<OutilMarque[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => {
    if (!moi?.clientId) return;
    lireProfil(moi.clientId).then(setProfil).catch((e) => setErreur((e as Error).message));
    lireOutils().then(setOutils).catch(() => setOutils([]));
  }, [moi?.clientId]);

  const champ = (k: keyof ProfilMarque, extra: Record<string, unknown> = {}) => ({
    value: profil?.[k] ?? '',
    onChange: (e: { target: { value: string } }) => setProfil((p) => (p ? { ...p, [k]: e.target.value } : p)),
    className: CHAMP,
    ...extra,
  });

  return (
    <>
      <Titre titre="Réglages" action={<Link className="rounded-pill bg-ink px-4 py-2 text-sm text-paper" to="/reglages/outils">Vos outils</Link>} />
      {erreur && <p role="alert" className="rounded-box bg-red-pale px-4 py-2.5 text-sm text-red-ink">{erreur}</p>}
      <Rangee sens="gauche">
        <Carte titre="Votre marque" profil={profil} cles={['nom', 'site', 'contact', 'telephone', 'taux_marge', 'objectif_mois', 'budget_mois']}>
          <Champ libelle="Nom de la marque"><input {...champ('nom')} /></Champ>
          <Champ libelle="Site"><input {...champ('site', { inputMode: 'url' })} /></Champ>
          <Champ libelle="Contact principal"><input {...champ('contact')} /></Champ>
          <Champ libelle="Téléphone"><input {...champ('telephone', { inputMode: 'tel' })} /></Champ>
          <Champ libelle="Taux de marge brute (%)"><input {...champ('taux_marge', { inputMode: 'decimal', placeholder: 'ex. 60' })} /></Champ>
          <Champ libelle="Objectif de ventes du mois (€)"><input {...champ('objectif_mois', { inputMode: 'decimal', placeholder: 'ex. 25000' })} /></Champ>
          <Champ libelle="Budget publicitaire du mois (€)"><input {...champ('budget_mois', { inputMode: 'decimal', placeholder: 'ex. 5000' })} /></Champ>
        </Carte>
        <Bloc titre="Compte">
          <Lignes>
            <Ligne titre={moi?.nom ?? moi?.email} sous={moi?.email} />
            <MotDePasse email={moi?.email ?? ''} />
            <RecapEmail />
            <Ligne titre="Se déconnecter" fin={
              <button type="button" onClick={() => void deconnecter()} title="Se déconnecter" aria-label="Se déconnecter" className="grid h-[34px] w-[34px] place-items-center rounded-pill border border-line text-ink-muted hover:text-ink">
                <LogOut className="h-4 w-4" strokeWidth={1.7} aria-hidden />
              </button>
            } />
          </Lignes>
        </Bloc>
      </Rangee>
      <Rangee sens="droite">
        <Carte titre="Facturation" profil={profil} cles={['raison_sociale', 'siret', 'tva_intracom', 'adresse_facturation', 'email_facturation']} uneColonne
          avant={(p) => ({ ...p, tva_intracom: p.tva_intracom || tvaDepuisSiren(p.siret.replace(/\D/g, '').slice(0, 9)) || '' })}>
          <Champ libelle="Raison sociale" plein><input {...champ('raison_sociale')} /></Champ>
          <Champ libelle="SIRET" plein><input {...champ('siret', { inputMode: 'numeric', placeholder: '14 chiffres' })} /></Champ>
          <Champ libelle="TVA intracommunautaire" plein><input {...champ('tva_intracom', { placeholder: 'Calculée depuis le SIRET' })} /></Champ>
          <Champ libelle="Adresse de facturation" plein><input {...champ('adresse_facturation')} /></Champ>
          <Champ libelle="E-mail de facturation" plein><input {...champ('email_facturation', { type: 'email' })} /></Champ>
        </Carte>
        {outils.length > 0 && <Bloc titre="Comptes connectés et à relier">
            <Lignes>
              {outils.map((o) => (
                <Ligne key={o.outil} titre={OUTILS[o.outil].nom} sous={OUTILS[o.outil].detail} fin={
                  o.etat === 'relie'
                    ? <span title="Relié" aria-label="Relié" className="grid h-[30px] w-[30px] place-items-center rounded-pill bg-inset"><Check className="h-4 w-4" strokeWidth={2.4} aria-hidden /></span>
                    : o.etat === 'envoye' ? <Etiquette ton="gris">Envoyé à l’agence</Etiquette>
                    : <Etiquette ton="orange">À relier</Etiquette>
                } />
              ))}
            </Lignes>
        </Bloc>}
      </Rangee>
      <Equipe />
      <div id="documents"><DocumentsMarque /></div>
    </>
  );
}

/**
 * L'équipe de la marque : qui a accès à l'espace, les invitations en
 * attente, et l'invitation d'un collègue (lien unique, 14 jours). Mêmes
 * droits pour tous ; le contact principal ne se retire pas d'ici.
 */
function Equipe() {
  const [membres, setMembres] = useState<Membre[] | null>(null);
  const [invitations, setInvitations] = useState<InvitationEnAttente[]>([]);
  const [email, setEmail] = useState('');
  const [etat, setEtat] = useState<'repos' | 'envoi' | 'fait'>('repos');
  const [faute, setFaute] = useState<string | null>(null);
  const [pause, setPause] = useState(false);

  const relire = () => lireEquipe().then((e) => { setMembres(e.membres); setInvitations(e.invitations); }).catch((e) => { setMembres([]); setFaute((e as Error).message); });
  useEffect(() => { void relire(); }, []);

  async function inviter(e: FormEvent) {
    e.preventDefault();
    setEtat('envoi'); setFaute(null); setPause(false);
    try {
      const r = await inviterCollegue(email.trim());
      if (r.resultat === 'compose') setPause(true);
      else if (r.resultat === 'erreur') throw new Error('L’e-mail n’a pas pu partir. Réessayez.');
      else { setEmail(''); setEtat('fait'); }
      await relire();
    } catch (err) { setFaute((err as Error).message); } finally { setEtat((x) => (x === 'envoi' ? 'repos' : x)); }
  }
  async function geste(f: () => Promise<void>) {
    setFaute(null);
    try { await f(); await relire(); } catch (err) { setFaute((err as Error).message); }
  }
  const icone = 'grid h-8 w-8 place-items-center rounded-pill border border-line text-ink-muted hover:text-ink';

  return (
    <Bloc titre="Équipe">
      <form onSubmit={(e) => void inviter(e)} className="flex flex-wrap items-end gap-2.5">
        <Champ libelle="Inviter un collègue">
          <input type="email" required value={email} onChange={(e) => { setEmail(e.target.value); if (etat === 'fait') setEtat('repos'); }}
            placeholder="prenom@votremarque.fr" autoComplete="off" className={`${CHAMP} sm:w-[320px]`} />
        </Champ>
        <button type="submit" disabled={etat === 'envoi' || !email.trim()} className="inline-flex h-[46px] items-center gap-2 rounded-pill bg-ink px-4 text-sm text-paper disabled:opacity-60">
          {etat === 'envoi' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : etat === 'fait' ? <Check className="h-4 w-4" aria-hidden /> : null}
          Inviter
        </button>
      </form>
      {pause && <p role="status" className="rounded-box bg-warning-bg px-3.5 py-2 text-sm text-warning">L’envoi des e-mails est en pause chez Pulse : l’invitation n’est pas partie. Réessayez plus tard.</p>}
      {faute && <p role="alert" className="text-sm text-red-ink">{faute}</p>}
      {membres === null ? <Vide>Chargement…</Vide> : membres.length + invitations.length > 0 && (
        <Lignes>
          {membres.map((m) => (
            <Ligne key={m.id} titre={m.nom || m.email} sous={[m.nom ? m.email : null, m.principal ? 'Contact principal' : null, m.moi ? 'Vous' : null].filter(Boolean).join(' · ') || undefined}
              fin={!m.moi && !m.principal ? (
                <button type="button" className={icone} onClick={() => { if (window.confirm(`Retirer l’accès de ${m.email} à l’espace ?`)) void geste(() => retirerCollegue(m.id)); }} aria-label={`Retirer l’accès de ${m.email}`} title="Retirer l’accès"><X className="h-4 w-4" aria-hidden /></button>
              ) : undefined} />
          ))}
          {invitations.map((i) => (
            <Ligne key={i.id} titre={i.email} sous={`Invitation envoyée · valable jusqu’au ${new Date(i.expire_le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`}
              fin={<button type="button" className={icone} onClick={() => void geste(() => annulerInvitationCollegue(i.id))} aria-label={`Annuler l’invitation de ${i.email}`} title="Annuler l’invitation"><X className="h-4 w-4" aria-hidden /></button>} />
          ))}
        </Lignes>
      )}
    </Bloc>
  );
}

/** Une carte de champs, enregistrée d'un bouton. */
function Carte({ titre, profil, cles, children, uneColonne = false, avant }: {
  titre: string; profil: ProfilMarque | null; cles: (keyof ProfilMarque)[]; children: ReactNode; uneColonne?: boolean;
  avant?: (p: ProfilMarque) => ProfilMarque;
}) {
  const [etat, setEtat] = useState<'repos' | 'envoi' | 'fait'>('repos');
  const [faute, setFaute] = useState<string | null>(null);
  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    if (!profil) return;
    setEtat('envoi');
    setFaute(null);
    try {
      const p = avant ? avant(profil) : profil;
      await enregistrerProfil(Object.fromEntries(cles.map((k) => [k, p[k]])));
      setEtat('fait');
    } catch (err) {
      setFaute((err as Error).message);
      setEtat('repos');
    }
  };
  return (
    <Bloc titre={titre} action={
      <button form={`f-${titre}`} type="submit" disabled={!profil || etat === 'envoi'} className="inline-flex items-center gap-2 rounded-pill bg-ink px-4 py-1.5 text-sm text-paper disabled:opacity-60">
        {etat === 'envoi' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : etat === 'fait' ? <Check className="h-4 w-4" aria-hidden /> : null}
        Enregistrer
      </button>
    }>
      <form id={`f-${titre}`} onSubmit={envoyer} onChange={() => etat === 'fait' && setEtat('repos')} className={uneColonne ? 'grid gap-3.5' : 'grid gap-3.5 sm:grid-cols-2'}>
        {children}
      </form>
      {faute && <p role="alert" className="text-sm text-red-ink">{faute}</p>}
    </Bloc>
  );
}

/** Le récapitulatif du matin, par personne : une ligne, un interrupteur. */
function RecapEmail() {
  const [oui, setOui] = useState<boolean | null>(null);
  const [faute, setFaute] = useState<string | null>(null);
  useEffect(() => { lireRecapEmail().then(setOui).catch(() => setOui(true)); }, []);
  const changer = () => {
    if (oui === null) return;
    const suivant = !oui;
    setOui(suivant);
    setFaute(null);
    reglerRecapEmail(suivant).catch((e) => { setOui(!suivant); setFaute((e as Error).message); });
  };
  return (
    <>
      <Ligne titre="Récapitulatif par e-mail" sous="Chaque matin, s’il y a du nouveau" fin={
        <button type="button" role="switch" aria-checked={oui === true} aria-label="Récapitulatif par e-mail" disabled={oui === null} onClick={changer}
          className={`relative h-6 w-11 rounded-pill transition-colors ${oui ? 'bg-ink' : 'bg-line-strong'}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-pill bg-paper transition-all ${oui ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
      } />
      {faute && <p role="alert" className="text-sm text-red-ink">{faute}</p>}
    </>
  );
}

function MotDePasse({ email }: { email: string }) {
  const [envoye, setEnvoye] = useState(false);
  return (
    <Ligne titre="Mot de passe" fin={
      <button type="button" disabled={envoye || !email} onClick={() => void demanderNouveauMotDePasse(email).then(() => setEnvoye(true))} className="rounded-pill border border-line px-3.5 py-1.5 text-sm disabled:opacity-60">
        {envoye ? <Check className="h-4 w-4" aria-label="Lien envoyé" /> : 'Changer'}
      </button>
    } />
  );
}
