import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { cn } from '../lib';
import { Invitation as Lien, accepterInvitation, activerInvitation, messageErreur, supabase, verifierInvitation } from './supabase';
import { OutilMarque, chercherSiret, enregistrerProfil, lireOutils, tvaDepuisSiren } from '../services/vue';
import { ListeOutils } from '../pages/Outils';
import { CHAMP, Champ, Logo } from '../ui/qg';

/**
 * L'ouverture d'un espace marque, par le lien unique reçu par e-mail.
 *
 * Quatre étapes : l'accès (mot de passe), la société (pour les
 * factures), la boutique (marge et objectifs), les outils que l'agence
 * a demandé de relier. Seule la première est obligatoire : le compte
 * existe dès qu'elle est faite, et tout le reste peut attendre
 * (« Plus tard »), puis se reprendre dans Réglages et Vos outils.
 *
 * Le jeton fait office d'authentification pour la première étape ; les
 * suivantes se font connecté, sur la fiche de la marque.
 */

const ETAPES = ['Votre accès', 'Votre société', 'Votre boutique', 'Vos outils'];

export function Invitation({ onEntre }: { onEntre: () => void }) {
  const { jeton = '' } = useParams();
  const [lien, setLien] = useState<Lien | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  const [etape, setEtape] = useState(0);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [outils, setOutils] = useState<OutilMarque[]>([]);

  const [prenom, setPrenom] = useState('');
  const [nom, setNom] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [visible, setVisible] = useState(false);

  const [siret, setSiret] = useState('');
  const [trouve, setTrouve] = useState<string | null>(null);
  const [raison, setRaison] = useState('');
  const [adresse, setAdresse] = useState('');
  const [emailFacturation, setEmailFacturation] = useState('');
  const [site, setSite] = useState('');
  const [marge, setMarge] = useState('');
  const [objectif, setObjectif] = useState('');
  const [budget, setBudget] = useState('');

  useEffect(() => {
    let vivant = true;
    verifierInvitation(jeton)
      .then((l) => {
        if (!vivant) return;
        setLien(l);
        const [p, ...n] = (l.contact ?? '').trim().split(/\s+/);
        setPrenom(p ?? '');
        setNom(n.join(' '));
      })
      .catch((e) => vivant && setRefus((e as Error).message));
    return () => { vivant = false; };
  }, [jeton]);

  /* Le SIRET complet préremplit la société depuis l'annuaire public. */
  useEffect(() => {
    const n = siret.replace(/\D/g, '');
    setTrouve(null);
    if (n.length !== 14) return;
    let vivant = true;
    void chercherSiret(n).then((e) => {
      if (!vivant || !e) return;
      setTrouve(`${e.raison_sociale} · ${e.adresse}`);
      setRaison((r) => r || e.raison_sociale);
      setAdresse((a) => a || e.adresse);
    });
    return () => { vivant = false; };
  }, [siret]);

  const derniere = lien?.collegue ? 0 : (lien?.outils?.length ?? 0) > 0 ? 3 : 2;
  const finir = () => onEntre();
  const suivante = async () => {
    if (etape >= derniere) return finir();
    if (etape + 1 === 3) setOutils(await lireOutils().catch(() => []));
    setEtape(etape + 1);
  };

  async function continuer(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnCours(true);
    try {
      if (etape === 0) {
        if (lien?.compteExistant) {
          /* Un compte existe déjà pour cette adresse : on s'y connecte avec son mot de passe actuel,
             puis le compte accepte l'invitation avec sa propre session. Rien n'est écrasé. */
          const { data, error } = await supabase.auth.signInWithPassword({ email: lien.email, password: motDePasse });
          if (error || !data.session) throw error ?? new Error('Connexion impossible.');
          await accepterInvitation(jeton, data.session.access_token);
        } else {
          if (motDePasse.length < 8) throw new Error('Choisissez un mot de passe d’au moins 8 caractères.');
          const { email } = await activerInvitation(jeton, motDePasse);
          const { error } = await supabase.auth.signInWithPassword({ email, password: motDePasse });
          if (error) throw error;
        }
        const contact = `${prenom} ${nom}`.trim();
        /* Un collègue garde son nom sur son profil : le contact principal de la marque ne change pas. */
        if (contact && lien?.collegue) {
          const { data: { user } } = await supabase.auth.getUser();
          if (user) await supabase.from('profiles').update({ nom: contact }).eq('id', user.id);
        } else if (contact) await enregistrerProfil({ contact });
      } else if (etape === 1) {
        const n = siret.replace(/\D/g, '');
        if (n && n.length !== 14) throw new Error('Le SIRET compte 14 chiffres.');
        await enregistrerProfil({
          siret: n, raison_sociale: raison, adresse_facturation: adresse, email_facturation: emailFacturation,
          tva_intracom: tvaDepuisSiren(n.slice(0, 9)) ?? '',
        });
      } else if (etape === 2) {
        await enregistrerProfil({ site, taux_marge: marge, objectif_mois: objectif, budget_mois: budget });
      }
      await suivante();
    } catch (err) {
      setErreur(messageErreur((err as Error).message));
    } finally {
      setEnCours(false);
    }
  }

  if (refus) {
    return (
      <Cadre>
        <div className="grid max-w-[680px] gap-4 rounded-panel bg-paper p-8">
          <h1 className="text-3xl font-medium tracking-[-0.02em]">Ce lien ne marche plus</h1>
          <p className="text-md">{refus}</p>
          <p className="text-sm text-ink-muted">Répondez à l’e-mail d’invitation : nous vous en renvoyons un tout de suite.</p>
        </div>
      </Cadre>
    );
  }
  if (!lien) {
    return <div className="grid min-h-screen place-items-center bg-cream"><Loader2 className="h-5 w-5 animate-spin text-ink-faint" /></div>;
  }

  const etapes = ETAPES.slice(0, derniere + 1);
  return (
    <Cadre>
      <form onSubmit={continuer} noValidate className="grid w-full max-w-[680px] gap-5 rounded-panel bg-paper p-5 sm:p-8">
        {etapes.length > 1 && <div className={cn('grid gap-2', etapes.length === 4 ? 'grid-cols-4' : 'grid-cols-3')}>
          {etapes.map((x, i) => (
            <span key={x} className={cn('flex flex-col gap-1.5 text-xs', i === etape ? 'font-medium text-ink' : 'text-ink-faint', i !== etape && 'max-sm:text-[0px]')}>
              <span className={cn('h-1 rounded-pill', i < etape ? 'bg-ink' : i === etape ? 'bg-red' : 'bg-line')} />
              {x}
            </span>
          ))}
        </div>}

        {etape === 0 && (
          <>
            <div>
              <h1 className="text-[28px] font-medium tracking-[-0.02em]">Bienvenue{prenom ? `, ${prenom}` : ''}</h1>
              <p className="text-sm text-ink-faint">Espace {lien.marque}</p>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Champ libelle="E-mail" plein><input value={lien.email} readOnly className={CHAMP} /></Champ>
              <Champ libelle="Prénom"><input value={prenom} onChange={(e) => setPrenom(e.target.value)} autoComplete="given-name" className={CHAMP} /></Champ>
              <Champ libelle="Nom"><input value={nom} onChange={(e) => setNom(e.target.value)} autoComplete="family-name" className={CHAMP} /></Champ>
              <Champ libelle="Mot de passe" plein>
                <span className="relative block">
                  <input type={visible ? 'text' : 'password'} value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} autoComplete={lien.compteExistant ? 'current-password' : 'new-password'} placeholder={lien.compteExistant ? 'Votre mot de passe actuel' : '8 caractères au moins'} className={cn(CHAMP, 'pr-12')} />
                  <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-ink-faint hover:text-ink">
                    {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </span>
              </Champ>
            </div>
          </>
        )}

        {etape === 1 && (
          <>
            <div>
              <h1 className="text-[28px] font-medium tracking-[-0.02em]">Votre société</h1>
              <p className="text-sm text-ink-faint">Pour vos factures</p>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Champ libelle="SIRET" plein aide={trouve}>
                <input value={siret} onChange={(e) => setSiret(e.target.value)} inputMode="numeric" placeholder="14 chiffres" className={CHAMP} />
              </Champ>
              <Champ libelle="Raison sociale" plein><input value={raison} onChange={(e) => setRaison(e.target.value)} className={CHAMP} /></Champ>
              <Champ libelle="TVA intracommunautaire"><input value={tvaDepuisSiren(siret.replace(/\D/g, '').slice(0, 9)) ?? ''} readOnly placeholder="Calculée depuis le SIRET" className={CHAMP} /></Champ>
              <Champ libelle="E-mail de facturation"><input type="email" value={emailFacturation} onChange={(e) => setEmailFacturation(e.target.value)} placeholder={lien.email} className={CHAMP} /></Champ>
              <Champ libelle="Adresse de facturation" plein><input value={adresse} onChange={(e) => setAdresse(e.target.value)} autoComplete="street-address" className={CHAMP} /></Champ>
            </div>
          </>
        )}

        {etape === 2 && (
          <>
            <div>
              <h1 className="text-[28px] font-medium tracking-[-0.02em]">Votre boutique</h1>
              <p className="text-sm text-ink-faint">Pour juger vos résultats sur votre rentabilité, pas sur une moyenne</p>
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Champ libelle="Site" plein><input value={site} onChange={(e) => setSite(e.target.value)} inputMode="url" className={CHAMP} /></Champ>
              <Champ libelle="Taux de marge brute (%)"><input value={marge} onChange={(e) => setMarge(e.target.value)} inputMode="decimal" placeholder="ex. 60" className={CHAMP} /></Champ>
              <Champ libelle="Objectif de ventes par mois (€)"><input value={objectif} onChange={(e) => setObjectif(e.target.value)} inputMode="decimal" placeholder="ex. 25000" className={CHAMP} /></Champ>
              <Champ libelle="Budget pub par mois (€)"><input value={budget} onChange={(e) => setBudget(e.target.value)} inputMode="decimal" placeholder="ex. 5000" className={CHAMP} /></Champ>
            </div>
          </>
        )}

        {etape === 3 && (
          <>
            <div>
              <h1 className="text-[28px] font-medium tracking-[-0.02em]">Vos outils</h1>
              <p className="text-sm text-ink-faint">Reliez-les maintenant ou plus tard depuis Vos outils. Nous n’y lisons que vos résultats.</p>
            </div>
            <ListeOutils outils={outils} onChange={() => void lireOutils().then(setOutils)} />
          </>
        )}

        {erreur && <p role="alert" className="text-sm font-medium text-red-ink">{erreur}</p>}
        <div className="flex flex-wrap items-center gap-3">
          {etape > 0 && (
            <button type="button" onClick={() => void suivante()} className="text-sm text-ink-muted underline underline-offset-2">Plus tard</button>
          )}
          <button type="submit" disabled={enCours} className="ml-auto inline-flex items-center gap-2 rounded-pill bg-ink px-5 py-2.5 text-md text-paper disabled:opacity-60">
            {enCours && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {etape === 0 ? (lien.compteExistant ? 'Me connecter' : 'Créer mon accès') : etape === derniere ? 'Ouvrir mon espace' : 'Continuer'}
          </button>
        </div>
      </form>
    </Cadre>
  );
}

function Cadre({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center gap-5 bg-cream px-4 py-8">
      <Logo className="h-6" />
      {children}
    </div>
  );
}
