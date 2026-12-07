import { Check, Play } from 'lucide-react';
import { cn } from '../lib';
import {
  abrege,
  libelleContenu,
  raisonPrincipale,
  rythme,
  taux,
  type Contenu,
  type CreateurCatalogue,
} from '../services/catalogue';

/** Chemin ou adresse → ce que le navigateur peut afficher. */
export type VoirImage = (image: string | null | undefined) => string | null;

/** Le portrait : sa photo, ou sa première lettre tant qu'elle n'est pas là. */
export function Avatar({ src, nom, className }: { src: string | null; nom: string; className?: string }) {
  return (
    <span
      className={cn(
        'relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-pill bg-inset text-sm font-medium text-ink-muted',
        className,
      )}
    >
      {nom.charAt(0).toUpperCase()}
      {src && (
        <img
          src={src}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          onError={(e) => { e.currentTarget.hidden = true; }}
        />
      )}
    </span>
  );
}

/** Le score sur 100, en anneau. */
export function Anneau({ valeur, className }: { valeur: number; className?: string }) {
  const r = 15;
  const tour = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, Math.round(valeur)));
  return (
    <span
      role="img"
      aria-label={`Pertinence ${v} sur 100`}
      className={cn('relative grid h-[42px] w-[42px] shrink-0 place-items-center', className)}
    >
      <svg viewBox="0 0 36 36" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3" className="stroke-line" />
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * tour} ${tour}`}
          className="stroke-ink"
        />
      </svg>
      <span className="text-sm font-medium tabular-nums">{v}</span>
    </span>
  );
}

/** Un post : son image, ses vues ou ses j'aime, et le signe d'une vidéo. */
export function Vignette({ contenu, src, className }: { contenu: Contenu | null; src: string | null; className?: string }) {
  const libelle = contenu ? libelleContenu(contenu) : null;
  return (
    <span className={cn('relative block overflow-hidden bg-inset', className)}>
      {src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
          onError={(e) => { e.currentTarget.hidden = true; }}
        />
      )}
      {libelle && (
        <>
          <span className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-ink/55 to-transparent" />
          <span className="absolute bottom-1.5 left-2 text-xs font-medium text-paper tabular-nums">{libelle}</span>
        </>
      )}
      {contenu?.reel && <Play className="absolute right-1.5 top-1.5 h-3 w-3 fill-paper text-paper" aria-label="Vidéo" />}
    </span>
  );
}

/** Ses chiffres, dans l'ordre de la maquette. */
export const chiffres = (c: CreateurCatalogue): [string, string][] => [
  ['Abonnés', abrege(c.abonnes)],
  ['Engagement', taux(c.engagement)],
  ['Vues moy.', abrege(c.vuesMoyennes)],
  ['Publie', rythme(c.rythme)],
];

export const sousTitre = (c: CreateurCatalogue) => [c.univers.join(', '), c.ville].filter(Boolean).join(' · ');

/** Une carte du catalogue. Toute la carte ouvre la fiche ; le bouton aussi, pour le clavier. */
export function CarteCreateur({
  createur: c,
  voir,
  onOuvrir,
}: {
  createur: CreateurCatalogue;
  voir: VoirImage;
  onOuvrir: () => void;
}) {
  const raison = raisonPrincipale(c.raisons);
  const sous = sousTitre(c);

  return (
    <article
      onClick={onOuvrir}
      className="flex cursor-pointer flex-col overflow-hidden rounded-card border border-line bg-paper transition-colors hover:border-line-strong"
    >
      {c.contenus.length > 0 && (
        <div className="grid grid-cols-3 gap-[3px]">
          {[0, 1, 2].map((i) => (
            <Vignette key={i} contenu={c.contenus[i] ?? null} src={voir(c.contenus[i]?.image)} className="aspect-[4/5]" />
          ))}
        </div>
      )}

      <div className="flex flex-1 flex-col px-5 pb-5 pt-4">
        <div className="flex items-center gap-3">
          <Avatar src={voir(c.photo)} nom={c.prenom} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-md font-medium">{c.prenom}</h3>
            {sous && <p className="truncate text-sm text-ink-faint">{sous}</p>}
          </div>
          {c.score !== null && <Anneau valeur={c.score} />}
        </div>

        {raison && <p className="mt-3 truncate text-sm text-ink-muted">{raison}</p>}

        <dl className="mt-3.5 grid grid-cols-3 border-t border-line pt-3">
          {chiffres(c).slice(0, 3).map(([libelle, valeur]) => (
            <div key={libelle} className="min-w-0">
              <dt className="text-[11px] text-ink-faint">{libelle}</dt>
              <dd className="text-lg font-medium tabular-nums">{valeur}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-auto flex items-center gap-2 pt-4">
          <div className="mr-auto flex min-w-0 gap-1.5 overflow-hidden">
            {c.formats.slice(0, 2).map((f) => (
              <span key={f} className="whitespace-nowrap rounded-pill bg-inset px-2.5 py-1 text-xs text-ink-muted">
                {f}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onOuvrir(); }}
            aria-label={c.monChoix ? `${c.prenom} : ${c.monChoix === 'validee' ? 'validé' : 'choisi'}` : `Choisir ${c.prenom}`}
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-pill px-4 text-sm font-medium transition-colors',
              c.monChoix ? 'bg-ink text-paper' : 'border border-line-strong text-ink hover:border-ink',
            )}
          >
            {c.monChoix && <Check className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />}
            {c.monChoix === 'validee' ? 'Validé' : c.monChoix ? 'Choisi' : 'Choisir'}
          </button>
        </div>
      </div>
    </article>
  );
}
