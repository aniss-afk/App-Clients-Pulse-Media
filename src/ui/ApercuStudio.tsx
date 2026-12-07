import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../auth/supabase';
import { cn } from '../lib';
import type { Creation } from '../services/espaceClient';

/**
 * Les créas de l'agence se regardent avant de se valider.
 *
 * Les fichiers vivent dans le bucket privé `studio` ; la base n'ouvre
 * à la marque que ceux des créas qu'on lui a envoyées (règle
 * `studio_marque`). Les liens sont signés pour une heure.
 */
const BUCKET = 'studio';

async function signer(chemins: string[]): Promise<Record<string, string>> {
  if (chemins.length === 0) return {};
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(chemins, 3600);
  return Object.fromEntries((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]));
}

const RATIOS: Record<string, string> = { '4:5': 'aspect-[4/5]', '1:1': 'aspect-square', '9:16': 'aspect-[9/16]', '16:9': 'aspect-video' };
const ratio = (r: string | null) => RATIOS[r ?? ''] ?? 'aspect-[4/5]';

/** La vignette d'une créa de l'agence : son image d'aperçu, ou un cadre vide le temps qu'elle arrive. */
export function Vignette({ creation, className }: { creation: Creation; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let vivant = true;
    if (creation.apercu) void signer([creation.apercu]).then((u) => { if (vivant) setUrl(u[creation.apercu as string] ?? null); });
    return () => { vivant = false; };
  }, [creation.apercu]);
  return (
    <div className={cn('shrink-0 overflow-hidden rounded-box border border-line bg-inset', ratio(creation.ratio), className)}>
      {url && <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />}
    </div>
  );
}

/** « Voir » : toutes les cartes d'un carrousel, l'image ou la vidéo, en grand. */
export function VoirStudio({ creation }: { creation: Creation }) {
  const [ouvert, setOuvert] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!ouvert) return;
    let vivant = true;
    void signer(creation.fichiers).then((u) => { if (vivant) setUrls(u); });
    const auClavier = (e: KeyboardEvent) => { if (e.key === 'Escape') setOuvert(false); };
    document.addEventListener('keydown', auClavier);
    return () => { vivant = false; document.removeEventListener('keydown', auClavier); };
  }, [ouvert, creation.fichiers]);

  if (creation.fichiers.length === 0) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="text-sm underline underline-offset-4 text-ink-muted hover:text-ink transition-colors"
      >
        {creation.format === 'video' ? 'Voir la vidéo' : creation.fichiers.length > 1 ? `Voir les ${creation.fichiers.length} cartes` : 'Voir en grand'}
      </button>
      {ouvert && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={creation.titre}>
          <div className="absolute inset-0 bg-[var(--overlay)]" onClick={() => setOuvert(false)} aria-hidden="true" />
          <div className="relative h-full w-full max-w-xl overflow-y-auto bg-paper border-l border-line">
            <div className="sticky top-0 flex items-start gap-3 bg-paper px-6 pt-6 pb-4 border-b border-line">
              <div className="min-w-0 flex-1">
                <h2 className="text-lg">{creation.titre}</h2>
                <p className="text-sm text-ink-muted">{creation.angle}</p>
              </div>
              <button type="button" onClick={() => setOuvert(false)} aria-label="Fermer" title="Fermer" className="p-1 text-ink-faint hover:text-ink transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid gap-4 p-6">
              {creation.fichiers.map((f) => (
                <div key={f} className={cn('overflow-hidden rounded-box border border-line bg-inset', ratio(creation.ratio))}>
                  {urls[f] && (creation.format === 'video'
                    ? <video src={urls[f]} controls playsInline className="h-full w-full object-contain" />
                    : <img src={urls[f]} alt="" className="h-full w-full object-contain" />)}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
