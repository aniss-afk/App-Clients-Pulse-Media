import { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { cn } from '../lib';
import { ETAPES, noteSuivi, rangEtape, type ChoixSuivi } from '../services/catalogue';
import { Carte } from './marque';
import { Vide } from './pieces';
import { Avatar, type VoirImage } from './CarteCreateur';

/**
 * Où en est chaque créateur choisi : six étapes, du choix à la
 * publication. À droite, le fait du moment ; en orange ou en rouge
 * seulement quand quelque chose cloche (une vidéo qui tarde, un refus
 * de Pulse, dont on lit la raison à la place des étapes).
 */
export function SuiviCreateurs({
  suivi,
  voir,
  onRetirer,
}: {
  suivi: ChoixSuivi[];
  voir: VoirImage;
  onRetirer: (choixId: string) => Promise<void>;
}) {
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function retirer(id: string) {
    setErreur(null);
    setEnCours(id);
    try {
      await onRetirer(id);
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnCours(null);
    }
  }

  if (!suivi.length) {
    return (
      <Carte plat>
        <Vide>Aucun créateur choisi.</Vide>
      </Carte>
    );
  }

  return (
    <Carte plat className="px-5 pb-2 pt-1 sm:px-7">
      {erreur && (
        <p role="alert" className="pt-4 text-sm text-red-ink">
          {erreur}
        </p>
      )}
      <ul>
        {suivi.map((c) => {
          const rang = rangEtape(c.etape);
          const note = noteSuivi(c);
          const etape = ETAPES[rang - 1]?.nom ?? '';
          return (
            <li
              key={c.id}
              className="grid gap-3 border-b border-line py-4 last:border-b-0 md:grid-cols-[minmax(0,0.9fr)_minmax(0,2.4fr)_180px] md:items-center md:gap-6"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar src={voir(c.photo)} nom={c.prenom} />
                <div className="min-w-0">
                  <p className="truncate text-md font-medium">{c.prenom}</p>
                  <p className="truncate text-sm text-ink-faint">
                    {c.produit}
                    {c.produit && c.compte && ' · '}
                    {/* Le compte n'arrive qu'une fois le choix validé par Pulse. */}
                    {c.compte && (
                      <a
                        href={`https://www.instagram.com/${encodeURIComponent(c.compte)}/`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-ink-muted underline underline-offset-4 decoration-line-strong hover:text-ink"
                      >
                        @{c.compte}
                      </a>
                    )}
                  </p>
                </div>
              </div>

              {c.etape === 'refuse' ? (
                <p className="text-sm text-ink-muted">{c.motif ? `« ${c.motif} »` : null}</p>
              ) : (
                <ol className="grid grid-cols-6 gap-1.5" aria-label={`Étape : ${etape}`}>
                  {ETAPES.map((e, i) => (
                    <li key={e.cle} aria-current={i === rang - 1 ? 'step' : undefined}>
                      <span className={cn('block h-[3px] rounded-pill', i < rang ? 'bg-ink' : 'bg-line')} />
                      <span
                        className={cn(
                          'mt-1.5 hidden truncate text-[11.5px] sm:block',
                          i === rang - 1 ? 'font-medium text-ink' : 'text-ink-faint',
                        )}
                      >
                        {e.nom}
                      </span>
                    </li>
                  ))}
                </ol>
              )}

              <div className="flex items-center gap-2 md:justify-end">
                <p
                  className={cn(
                    'text-sm tabular-nums md:text-right',
                    note.alerte === 'rouge' ? 'text-red-ink' : note.alerte === 'orange' ? 'text-warning' : 'text-ink-faint',
                  )}
                >
                  {note.texte}
                </p>
                {c.statut === 'demande' && (
                  <button
                    type="button"
                    disabled={enCours !== null}
                    onClick={() => void retirer(c.id)}
                    aria-label={`Retirer mon choix : ${c.prenom}`}
                    title="Retirer mon choix"
                    className="ml-auto grid h-8 w-8 shrink-0 place-items-center rounded-pill text-ink-faint transition-colors hover:bg-inset hover:text-ink disabled:opacity-40 md:ml-0"
                  >
                    {enCours === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" strokeWidth={1.9} />}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Carte>
  );
}
