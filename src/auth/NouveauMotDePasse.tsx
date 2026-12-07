import { Logo } from '../ui/qg';
import { FormEvent, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Surligne } from '../ui/marque';
import { messageErreur, supabase } from './supabase';

/**
 * Choisir un nouveau mot de passe, depuis le lien reçu par email
 * (fonction `mot-de-passe-oublie`, espace « clients »).
 *
 * Le lien porte une session de récupération que le client échange au
 * chargement : on l'attend avant d'afficher le formulaire. La page vit
 * hors de la porte, sinon la session ouvrirait directement l'espace.
 */
export function NouveauMotDePasse() {
  const [pret, setPret] = useState<boolean | null>(null);
  const [valeur, setValeur] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState(false);

  useEffect(() => {
    let vivant = true;
    supabase.auth.getSession().then(({ data }) => {
      if (vivant && data.session) setPret(true);
    });
    const { data: ecoute } = supabase.auth.onAuthStateChange((_, s) => {
      if (s) setPret(true);
    });
    /* Lien vieux, déjà utilisé ou tronqué : on le dit au bout de trois
       secondes plutôt que de laisser tourner un rond. */
    const minuteur = window.setTimeout(() => { if (vivant) setPret((p) => p ?? false); }, 3000);
    return () => {
      vivant = false;
      window.clearTimeout(minuteur);
      ecoute.subscription.unsubscribe();
    };
  }, []);

  async function changer(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    if (valeur.length < 8) return setErreur('Choisissez un mot de passe d’au moins 8 caractères.');
    if (confirmation !== valeur) return setErreur('Les deux mots de passe ne sont pas identiques.');
    setEnvoi(true);
    const { error } = await supabase.auth.updateUser({ password: valeur });
    if (error) {
      setErreur(messageErreur(error.message));
      setEnvoi(false);
      return;
    }
    setFait(true);
    window.setTimeout(() => window.location.replace('/'), 800);
  }

  const champ =
    'w-full rounded-box border border-line-strong bg-paper px-4 py-3.5 text-md outline-none transition-colors focus:border-ink placeholder:text-ink-faint';
  const bouton =
    'mt-2 w-full inline-flex items-center justify-center gap-2 rounded-pill bg-ink px-5 py-3.5 text-md font-semibold text-paper transition-colors hover:bg-ink/90 disabled:opacity-40';

  return (
    <div className="min-h-screen bg-cream grid place-items-center px-5 py-10">
      <div className="w-full max-w-[400px]">
        <Logo className="h-[22px] w-auto self-start mb-10" />

        {pret === null && (
          <p className="flex items-center gap-2 text-md text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin" /> Un instant…
          </p>
        )}

        {pret === false && (
          <>
            <h1 className="text-3xl font-bold tracking-[-0.03em]">Ce lien n’est plus valable.</h1>
            <p className="mt-3 text-md text-ink-muted leading-relaxed">
              Il a peut-être déjà servi, ou expiré. Redemandez-en un depuis l’écran de connexion.
            </p>
            <button type="button" className={bouton + ' mt-8'} onClick={() => window.location.replace('/')}>
              Retour à la connexion
            </button>
          </>
        )}

        {pret === true && (
          <>
            <h1 className="text-3xl font-bold tracking-[-0.03em] text-balance">
              Votre <Surligne>nouveau</Surligne> mot de passe.
            </h1>
            <form onSubmit={changer} className="mt-8 flex flex-col gap-4">
              <label className="flex flex-col gap-2">
                <span className="text-sm font-semibold">Nouveau mot de passe</span>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={valeur}
                  onChange={(e) => { setValeur(e.target.value); setErreur(null); }}
                  placeholder="8 caractères minimum"
                  className={champ}
                />
              </label>
              <label className="flex flex-col gap-2">
                <span className="text-sm font-semibold">Confirmez-le</span>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(e) => { setConfirmation(e.target.value); setErreur(null); }}
                  placeholder="Le même, pour être sûr"
                  className={champ}
                />
              </label>

              {erreur && (
                <p className="text-sm text-red-ink bg-red-pale rounded-box px-3.5 py-2.5" role="alert">
                  {erreur}
                </p>
              )}

              <button type="submit" disabled={envoi || fait} className={bouton}>
                {envoi ? <><Loader2 className="w-4 h-4 animate-spin" /> Un instant…</> : 'Enregistrer'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
