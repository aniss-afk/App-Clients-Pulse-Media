import { useEffect, useState } from 'react';
import { ArrowUpRight, Play } from 'lucide-react';
import { lienVideoExterne } from '../services/lienVideo';
import './portfolio-videos.css';

type BasePortfolio = {
  rpc(nom: 'portfolio_videos', args: { p_creator: string }): PromiseLike<{ data: unknown; error: unknown }>;
  storage: {
    from(bucket: string): {
      createSignedUrl(chemin: string, secondes: number): PromiseLike<{ data: { signedUrl: string } | null; error: unknown }>;
    };
  };
};

type Video = { id: string; titre: string; chemin: string | null; url: string | null };

function lireVideos(data: unknown): Video[] {
  if (!Array.isArray(data)) throw new Error('Portfolio illisible');
  return data.flatMap((ligne) => {
    if (!ligne || typeof ligne.id !== 'string') return [];
    const chemin = typeof ligne.chemin === 'string' && ligne.chemin.length > 0 ? ligne.chemin : null;
    const url = lienVideoExterne(ligne.url);
    if (!chemin && !url) return [];
    const titre = typeof ligne.titre === 'string' && ligne.titre.trim() ? ligne.titre.trim() : 'Vidéo';
    return [{ id: ligne.id, titre, chemin, url }];
  });
}

export function LecteurVideoPrive({ base, bucket, chemin, titre }: { base: Pick<BasePortfolio, 'storage'>; bucket: 'videos' | 'portfolio-videos'; chemin: string; titre: string }) {
  const [url, setUrl] = useState('');
  const [erreur, setErreur] = useState(false);
  const [essai, setEssai] = useState(0);
  useEffect(() => {
    let actif = true;
    async function ouvrir() {
      try {
        const { data, error } = await base.storage.from(bucket).createSignedUrl(chemin, 300);
        if (error || !data?.signedUrl) throw new Error('Lien indisponible');
        if (actif) setUrl(data.signedUrl);
      } catch {
        if (actif) setErreur(true);
      }
    }
    void ouvrir();
    return () => { actif = false; };
  }, [base, bucket, chemin, essai]);

  function reessayer() {
    setUrl('');
    setErreur(false);
    setEssai((n) => n + 1);
  }
  if (erreur) return (
    <div className="portfolio-videos__etat" role="status">
      Lecture indisponible.
      <button type="button" onClick={reessayer}>Réessayer</button>
      {url && <a href={url} target="_blank" rel="noopener noreferrer">Ouvrir le fichier</a>}
    </div>
  );
  if (!url) return <p className="portfolio-videos__etat" role="status">Ouverture de la vidéo…</p>;
  return <video src={url} aria-label={titre} controls playsInline autoPlay onError={() => setErreur(true)} />;
}

/** Utilise la session de l’espace qui ouvre la fiche. Le serveur filtre les vidéos visibles. */
export function PortfolioVideos({ base, createurId }: { base: BasePortfolio; createurId: string }) {
  const [videos, setVideos] = useState<Video[]>([]);
  const [erreur, setErreur] = useState(false);
  const [essai, setEssai] = useState(0);
  const [ouverte, setOuverte] = useState<string | null>(null);
  useEffect(() => {
    let actif = true;
    async function lister() {
      try {
        const { data, error } = await base.rpc('portfolio_videos', { p_creator: createurId });
        if (error) throw error;
        const liste = lireVideos(data);
        if (actif) setVideos(liste);
      } catch {
        if (actif) setErreur(true);
      }
    }
    void lister();
    return () => { actif = false; };
  }, [base, createurId, essai]);

  if (!videos.length && !erreur) return null;
  return (
    <section className="portfolio-videos" aria-label="Portfolio vidéo">
      <h3>Portfolio vidéo</h3>
      {erreur && (
        <div className="portfolio-videos__etat" role="status">
          Portfolio indisponible.
          <button type="button" onClick={() => { setErreur(false); setEssai((n) => n + 1); }}>Réessayer</button>
        </div>
      )}
      <ul>
        {videos.map(({ id, titre, chemin, url }) => (
          <li key={id}>
            {chemin ? (
              <>
                <button type="button" className="portfolio-videos__ligne" aria-expanded={ouverte === id}
                  onClick={() => setOuverte((avant) => avant === id ? null : id)}>
                  <Play size={16} aria-hidden="true" />
                  <span>{titre}</span>
                </button>
                {ouverte === id && <LecteurVideoPrive base={base} bucket="portfolio-videos" chemin={chemin} titre={titre} />}
              </>
            ) : url && (
              <a className="portfolio-videos__ligne" href={url} target="_blank" rel="noopener noreferrer">
                <ArrowUpRight size={16} aria-hidden="true" />
                <span>{titre}</span>
                <small>{new URL(url).hostname}</small>
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
