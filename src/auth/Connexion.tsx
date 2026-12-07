import { Logo } from '../ui/qg';
import { FormEvent, useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { Surligne } from '../ui/marque';
import { cn } from '../lib';
import { CONFIDENTIALITE, demanderNouveauMotDePasse, messageErreur, supabase } from './supabase';

/**
 * Entrer dans l'espace de sa marque.
 *
 * On n'y crée pas de compte : l'espace s'ouvre sur invitation de
 * l'agence (/invitation/:jeton), qui rattache le compte à sa marque.
 * L'écran sert à se connecter, ou à redemander un mot de passe.
 */
export function Connexion({ onEntre }: { onEntre: () => void }) {
  const [mode, setMode] = useState<'connexion' | 'oubli'>('connexion');
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [visible, setVisible] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [lienEnvoye, setLienEnvoye] = useState(false);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setErreur(null);

    setEnCours(true);
    try {
      if (mode === 'oubli') {
        await demanderNouveauMotDePasse(email.trim());
        setLienEnvoye(true);
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: motDePasse });
      if (error) throw error;
      onEntre();
    } catch (e) {
      setErreur(messageErreur((e as Error).message));
    } finally {
      setEnCours(false);
    }
  }

  const champ =
    'w-full rounded-box border border-line-strong bg-paper px-4 py-3.5 text-md outline-none transition-colors focus:border-ink placeholder:text-ink-faint';

  return (
    <div className="min-h-screen bg-cream grid place-items-center px-5 py-10">
      <div className="w-full max-w-[400px]">
        <Logo className="h-[22px] w-auto self-start mb-10" />

        <h1 className="text-3xl font-bold tracking-[-0.03em] text-balance">
          {mode === 'connexion' ? (
            <>L’espace de votre <Surligne>marque</Surligne>.</>
          ) : (
            <>Un nouveau <Surligne>mot de passe</Surligne>.</>
          )}
        </h1>
        <p className="mt-3 text-md text-ink-muted leading-relaxed">
          {mode === 'connexion'
            ? 'Vos performances, vos créations, ce qu’on fait sur votre compte.'
            : lienEnvoye
              ? 'Si un compte existe à cette adresse, le lien vient de partir. Il vaut une heure.'
              : 'Votre email : on vous envoie un lien pour en choisir un nouveau.'}
        </p>

        <form onSubmit={envoyer} className="mt-8 flex flex-col gap-4">
          <label className="flex flex-col gap-2">
            <span className="text-sm font-semibold">Votre email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setErreur(null); }}
              placeholder="vous@marque.fr"
              className={champ}
            />
          </label>

          {mode === 'connexion' && <label className="flex flex-col gap-2">
            <span className="text-sm font-semibold">Mot de passe</span>
            <span className="flex items-center rounded-box border border-line-strong bg-paper transition-colors focus-within:border-ink">
              <input
                type={visible ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={motDePasse}
                onChange={(e) => { setMotDePasse(e.target.value); setErreur(null); }}
                placeholder="••••••••"
                className="w-full bg-transparent px-4 py-3.5 text-md outline-none placeholder:text-ink-faint"
              />
              <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                className="px-4 text-ink-faint hover:text-ink transition-colors"
                aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              >
                {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </span>
          </label>}

          {erreur && (
            <p className="text-sm text-red-ink bg-red-pale rounded-box px-3.5 py-2.5" role="alert">
              {erreur}
            </p>
          )}

          <button
            type="submit"
            disabled={enCours || lienEnvoye}
            className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-pill bg-ink px-5 py-3.5 text-md font-semibold text-paper transition-colors hover:bg-ink/90 disabled:opacity-40"
          >
            {enCours ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Un instant…</>
            ) : mode === 'connexion' ? 'Se connecter' : 'Recevoir le lien'}
          </button>
        </form>

        <p className="mt-6 text-sm text-ink-muted text-center">
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'connexion' ? 'oubli' : 'connexion');
              setLienEnvoye(false);
              setErreur(null);
            }}
            className={cn('underline underline-offset-4 font-medium text-ink hover:text-red-ink transition-colors')}
          >
            {mode === 'connexion' ? 'Mot de passe oublié ?' : 'Retour à la connexion'}
          </button>
        </p>

        <p className="mt-8 text-xs text-ink-faint text-center">
          <a
            href={CONFIDENTIALITE}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4 hover:text-ink transition-colors"
          >
            Politique de confidentialité
          </a>
        </p>
      </div>
    </div>
  );
}
