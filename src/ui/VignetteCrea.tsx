import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { supabase } from '../auth/supabase';
import { cn } from '../lib';
import type { Creation } from '../services/espaceClient';

/* La teinte de remplacement vient de la base (variables de la charte) ; on la traduit en classe. */
const TEINTE: Record<string, string> = { 'var(--line-2)': 'bg-line-strong', 'var(--sunk)': 'bg-inset', 'var(--red-soft)': 'bg-red-soft' };

/**
 * Une créa en 9:16, entière : l'aperçu ou la vidéo est contenu dans le
 * cadre, jamais rogné ; sans fichier, une teinte et le signe lecture.
 */
export function VignetteCrea({ creation, className }: { creation: Creation; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const video = creation.source !== 'studio' && !!creation.fichier;
  useEffect(() => {
    let vivant = true;
    const bucket = creation.source === 'studio' ? 'studio' : 'videos';
    const chemin = creation.source === 'studio' ? creation.apercu : creation.fichier;
    if (chemin) {
      void supabase.storage.from(bucket).createSignedUrl(chemin, 3600).then(({ data }) => {
        if (vivant) setUrl(data?.signedUrl ?? null);
      });
    }
    return () => { vivant = false; };
  }, [creation.source, creation.apercu, creation.fichier]);

  return (
    <div className={cn('relative aspect-[9/16] w-full overflow-hidden rounded-box', url ? 'bg-ink' : TEINTE[creation.teinte] ?? 'bg-inset', className)}>
      {url && (video
        ? <video src={`${url}#t=0.5`} preload="metadata" muted playsInline className="h-full w-full object-contain" />
        : <img src={url} alt="" loading="lazy" className="h-full w-full object-contain" />)}
      <span className="absolute bottom-2 left-2 grid h-7 w-7 place-items-center rounded-pill bg-ink/60 text-paper">
        <Play className="h-3.5 w-3.5 fill-current" aria-hidden />
      </span>
    </div>
  );
}
