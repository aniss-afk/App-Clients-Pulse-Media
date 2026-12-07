import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Loader2, X } from 'lucide-react';
import { supabase } from '../auth/supabase';
import { PortfolioVideos } from './PortfolioVideos';
import {
  phraseRaisons,
  raisonsContre,
  raisonsPour,
  type ChoixSuivi,
  type CreateurCatalogue,
} from '../services/catalogue';
import { Anneau, Avatar, Vignette, chiffres, sousTitre, type VoirImage } from './CarteCreateur';

/**
 * La fiche d'un créateur, et le choix.
 *
 * Un panneau à droite, au-dessus du catalogue : on compare encore ce
 * qu'on quitte. Le pied ne défile pas, le choix reste sous la main.
 * Choisir demande le produit à lui envoyer et, au besoin, un mot pour
 * Pulse ; rien d'autre. Tant que Pulse n'a pas tranché, le choix se
 * retire.
 */
export function FicheCreateur({
  createur: c,
  choix,
  voir,
  marque,
  produits,
  onFermer,
  onChoisir,
  onRetirer,
}: {
  createur: CreateurCatalogue;
  /** Le choix en cours pour ce créateur, s'il est dans le suivi. */
  choix: ChoixSuivi | null;
  voir: VoirImage;
  marque: string;
  /** Les produits des campagnes de la marque. */
  produits: string[];
  onFermer: () => void;
  onChoisir: (produit: string, note: string) => Promise<void>;
  onRetirer: (choixId: string) => Promise<void>;
}) {
  const fermer = useRef<HTMLButtonElement>(null);
  const surFermer = useRef(onFermer);
  surFermer.current = onFermer;

  /* Échap ferme, et le catalogue ne défile plus derrière. */
  useEffect(() => {
    const clavier = (e: KeyboardEvent) => {
      if (e.key === 'Escape') surFermer.current();
    };
    document.addEventListener('keydown', clavier);
    const avant = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    fermer.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', clavier);
      document.body.style.overflow = avant;
    };
  }, []);

  const pour = raisonsPour(c.raisons);
  const contre = raisonsContre(c.raisons);
  const fond = voir(c.contenus[0]?.image);
  const sujets = [...c.themes, ...c.formats, ...c.langues.map((l) => l.charAt(0).toUpperCase() + l.slice(1))];

  /* Dans le corps du document : le contenu de la coquille garde la
     transformation de son animation d'entrée, qui ferait de `fixed`
     une position relative à lui et couperait le panneau. */
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end sm:p-3.5">
      <div className="absolute inset-0 bg-[var(--overlay)]" onClick={onFermer} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={c.prenom}
        className="relative flex h-full w-full flex-col overflow-hidden bg-paper shadow-lift animate-rise sm:w-[540px] sm:rounded-panel"
      >
        <div className="flex-1 overflow-y-auto">
          <div className="relative h-[118px] overflow-hidden">
            {fond && (
              <img src={fond} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-90 blur-xl saturate-150" />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-paper/20 to-paper" />
            <button
              ref={fermer}
              type="button"
              onClick={onFermer}
              aria-label="Fermer"
              title="Fermer"
              className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-pill bg-paper/80 text-ink transition-colors hover:bg-paper sm:right-5 sm:top-5"
            >
              <X className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </button>
          </div>

          <div className="relative -mt-12 grid gap-6 px-5 pb-7 sm:px-7">
            <div className="flex items-end gap-4">
              <Avatar src={voir(c.photo)} nom={c.prenom} className="h-[84px] w-[84px] text-2xl ring-4 ring-paper" />
              <div className="min-w-0 pb-1">
                <h2 className="text-2xl tracking-[-0.03em]">{c.prenom}</h2>
                <p className="text-sm text-ink-faint">{sousTitre(c)}</p>
                {/* Le compte n'arrive qu'une fois le choix validé par Pulse. */}
                {c.compte && (
                  <a
                    href={`https://www.instagram.com/${encodeURIComponent(c.compte)}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-ink underline underline-offset-4 decoration-line-strong hover:decoration-ink"
                  >
                    @{c.compte}
                  </a>
                )}
              </div>
            </div>

            {c.bio && <p className="text-md leading-relaxed text-ink-muted">{c.bio}</p>}

            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-box border border-line bg-line sm:grid-cols-4">
              {chiffres(c).map(([libelle, valeur]) => (
                <div key={libelle} className="bg-paper px-4 py-3">
                  <dt className="text-xs text-ink-faint">{libelle}</dt>
                  <dd className="text-xl font-medium tracking-[-0.02em] tabular-nums">{valeur}</dd>
                </div>
              ))}
            </dl>

            {c.score !== null && (
              <div className="flex items-center gap-4 rounded-box bg-inset px-4 py-3.5">
                <Anneau valeur={c.score} className="h-[52px] w-[52px]" />
                <div className="grid gap-1 text-base">
                  <p className="font-medium">{marque ? `Pertinence pour ${marque}` : 'Pertinence'}</p>
                  {pour.length > 0 && <p className="text-ink-muted">{phraseRaisons(pour)}</p>}
                  {contre.length > 0 && <p className="text-warning">{phraseRaisons(contre)}</p>}
                </div>
              </div>
            )}

            <PortfolioVideos key={c.id} base={supabase} createurId={c.id} />

            {c.contenus.length > 0 && (
              <Section titre="Ses meilleurs contenus">
                <div className="grid grid-cols-3 gap-2">
                  {[0, 1, 2].map((i) => {
                    const contenu = c.contenus[i] ?? null;
                    const vignette = <Vignette contenu={contenu} src={voir(contenu?.image)} className="aspect-[9/14] rounded-box" />;
                    return contenu?.lien ? (
                      <a key={i} href={contenu.lien} target="_blank" rel="noreferrer" aria-label="Voir le post">
                        {vignette}
                      </a>
                    ) : (
                      <span key={i}>{vignette}</span>
                    );
                  })}
                </div>
              </Section>
            )}

            {sujets.length > 0 && (
              <Section titre="Ses sujets et ses formats">
                <div className="flex flex-wrap gap-1.5">
                  {sujets.map((s) => (
                    <span key={s} className="rounded-pill border border-line px-3 py-1 text-sm text-ink-muted">
                      {s}
                    </span>
                  ))}
                </div>
              </Section>
            )}
          </div>
        </div>

        <div className="border-t border-line px-5 py-4 sm:px-7">
          {c.monChoix ? (
            <EtatChoix createur={c} choix={choix} onRetirer={onRetirer} />
          ) : (
            <Choisir produits={produits} onChoisir={onChoisir} />
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2.5 text-lg font-medium">{titre}</h3>
      {children}
    </section>
  );
}

/** Le produit et un mot pour Pulse : c'est tout ce que demande le choix. */
function Choisir({
  produits,
  onChoisir,
}: {
  produits: string[];
  onChoisir: (produit: string, note: string) => Promise<void>;
}) {
  const [produit, setProduit] = useState(produits[0] ?? '');
  const [note, setNote] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (!produit && produits[0]) setProduit(produits[0]);
  }, [produits, produit]);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnCours(true);
    try {
      await onChoisir(produit, note);
    } catch (x) {
      setErreur((x as Error).message);
      setEnCours(false);
    }
  }

  return (
    <form onSubmit={(e) => void envoyer(e)} className="grid gap-3">
      {erreur && (
        <p role="alert" className="text-sm text-red-ink">
          {erreur}
        </p>
      )}
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={1000}
        aria-label="Note pour Pulse"
        placeholder="Une précision pour Pulse (facultatif)"
        className="h-11 w-full rounded-box border border-line bg-inset px-4 text-base outline-none transition-colors placeholder:text-ink-faint focus:border-ink/40 focus:bg-paper"
      />
      <div className="flex items-center gap-2">
        {produits.length > 0 ? (
          <label className="relative inline-flex h-11 min-w-0 flex-1 items-center rounded-pill bg-inset pl-4 pr-10 text-base sm:flex-none">
            <span className="truncate">
              <span className="hidden sm:inline">Produit : </span>
              {produit}
            </span>
            <select
              value={produit}
              onChange={(e) => setProduit(e.target.value)}
              aria-label="Produit"
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              {produits.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-4 h-4 w-4 text-ink-muted" aria-hidden="true" />
          </label>
        ) : (
          <input
            value={produit}
            onChange={(e) => setProduit(e.target.value)}
            maxLength={200}
            aria-label="Produit"
            placeholder="Produit"
            className="h-11 min-w-0 flex-1 rounded-pill border border-line bg-inset px-4 text-base outline-none transition-colors placeholder:text-ink-faint focus:border-ink/40 focus:bg-paper"
          />
        )}
        <button
          type="submit"
          disabled={enCours}
          className="ml-auto inline-flex h-11 shrink-0 items-center gap-2 rounded-pill bg-ink px-5 text-base font-medium text-paper transition-colors hover:bg-ink/90 disabled:opacity-40"
        >
          {enCours && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Choisir ce créateur
        </button>
      </div>
    </form>
  );
}

/** Déjà choisi : l'état, le produit, et le retrait tant que Pulse n'a pas tranché. */
function EtatChoix({
  createur: c,
  choix,
  onRetirer,
}: {
  createur: CreateurCatalogue;
  choix: ChoixSuivi | null;
  onRetirer: (choixId: string) => Promise<void>;
}) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const retirable = c.monChoix === 'demande' && choix?.statut === 'demande';

  async function retirer() {
    if (!choix) return;
    setErreur(null);
    setEnCours(true);
    try {
      await onRetirer(choix.id);
    } catch (x) {
      setErreur((x as Error).message);
      setEnCours(false);
    }
  }

  return (
    <div className="grid gap-3">
      {erreur && (
        <p role="alert" className="text-sm text-red-ink">
          {erreur}
        </p>
      )}
      <div className="flex items-center gap-3">
        <span className="inline-flex h-11 shrink-0 items-center gap-2 rounded-pill bg-ink px-5 text-base font-medium text-paper">
          <Check className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          {c.monChoix === 'validee' ? 'Validé par Pulse' : 'Choisi'}
        </span>
        {choix?.produit && <span className="min-w-0 truncate text-base text-ink-muted">{choix.produit}</span>}
        {retirable && (
          <button
            type="button"
            disabled={enCours}
            onClick={() => void retirer()}
            aria-label="Retirer mon choix"
            className="ml-auto inline-flex h-11 shrink-0 items-center gap-2 rounded-pill border border-line-strong px-5 text-base font-medium text-ink-muted transition-colors hover:text-ink disabled:opacity-40"
          >
            {enCours && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span className="sm:hidden">Retirer</span>
            <span className="hidden sm:inline">Retirer mon choix</span>
          </button>
        )}
      </div>
    </div>
  );
}
