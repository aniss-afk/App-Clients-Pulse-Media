import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../auth/supabase';
import { LecteurVideoPrive } from './PortfolioVideos';

const classeLien = 'text-sm underline underline-offset-4 text-ink-muted hover:text-ink transition-colors';

/** Une livraison peut arriver par lien ou par fichier privé, même avant publication. */
export function Voir({ fichier, lien, titre }: { fichier: string | null; lien: string | null; titre: string }) {
  const dialogue = useRef<HTMLDialogElement>(null);
  const [ouvert, setOuvert] = useState(false);
  if (!fichier && !lien) return null;
  if (!fichier && lien) {
    return <a href={lien} target="_blank" rel="noopener noreferrer" className={classeLien}>Voir la vidéo</a>;
  }
  return (
    <>
      <button type="button" className={classeLien} onClick={() => {
        dialogue.current?.showModal();
        setOuvert(true);
      }}>Voir la vidéo</button>
      <dialog ref={dialogue} aria-label={titre || 'Vidéo livrée'} onClose={() => setOuvert(false)}
        className="portfolio-videos m-auto w-[min(94vw,36rem)] overflow-y-auto rounded-box border border-line bg-paper p-4 backdrop:bg-[var(--overlay)]">
        <header className="mb-3 flex items-center justify-between gap-3">
          <h3 className="min-w-0 break-words">{titre || 'Vidéo livrée'}</h3>
          <button type="button" className="rounded-pill p-2" onClick={() => dialogue.current?.close()} aria-label="Fermer">
            <X size={18} />
          </button>
        </header>
        {ouvert && fichier && <LecteurVideoPrive base={supabase} bucket="videos" chemin={fichier} titre={titre} />}
      </dialog>
    </>
  );
}
