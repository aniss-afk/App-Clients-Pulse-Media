import { useEffect, useState } from 'react';
import { Clapperboard, ExternalLink, Image as ImageIcon, Layers, Play, Search } from 'lucide-react';
import { supabase } from '../auth/supabase';
import { dateCourte, nombre } from '../lib';
import type { Creation } from '../services/espaceClient';
import { lienVideoExterne } from '../services/lienVideo';
import { Bloc } from '../ui/qg';

export const cleCreation = (c: Creation) => [c.source, c.id, c.envoi].join('/');
const video = (c: Creation) => c.source === 'createur' || c.format === 'video';
export function Etiquette({ c }: { c: Creation }) {
  const format = video(c) ? 'Vidéo' : c.fichiers.length > 1 ? `Carrousel · ${c.fichiers.length} visuels` : 'Visuel';
  const Icone = video(c) ? Play : c.fichiers.length > 1 ? Layers : ImageIcon;
  return <span className="cr-format"><Icone size={14} />{[format, c.ratio, c.createur].filter(Boolean).join(' · ')}</span>;
}

/** Une seule URL temporaire par média affiché. On ne signe ni le reste du
 * carrousel ni la totalité de la bibliothèque. */
export function Media({ c, plein = false, index = 0 }: { c: Creation; plein?: boolean; index?: number }) {
  const chemin = c.source === 'studio'
    ? (plein ? c.fichiers[index] : c.apercu) || c.fichiers[index] || c.fichier || c.apercu
    : c.fichier;
  const film = video(c) && (plein || !c.apercu || chemin === c.fichier);
  const lien = lienVideoExterne(c.lien);
  if (!chemin) {
    return plein && lien
      ? <a className="cr-externe" target="_blank" rel="noopener noreferrer" href={lien}>Voir la vidéo <ExternalLink size={16} /></a>
      : <Indisponible plein={plein} />;
  }
  const bucket = c.source === 'studio' ? 'studio' : 'videos';
  return <Fichier key={bucket + '/' + chemin} {...{ chemin, bucket, film, plein }} titre={c.titre} />;
}

function Indisponible({ plein, reessayer }: { plein: boolean; reessayer?: () => void }) {
  return <span className="cr-fallback">
    <Clapperboard size={24} aria-hidden />
    {plein && <>Aperçu indisponible{reessayer && <button className="underline" onClick={reessayer}>Réessayer</button>}</>}
  </span>;
}

function Fichier({ chemin, bucket, film, plein, titre }: {
  chemin: string; bucket: 'studio' | 'videos'; film: boolean; plein: boolean; titre: string;
}) {
  const [url, signer] = useState('');
  const [erreur, echec] = useState(false);
  const [essai, retenter] = useState(0);
  useEffect(() => {
    let actif = true;
    async function charger() {
      try {
        const { data, error } = await supabase.storage.from(bucket).createSignedUrl(chemin, 300);
        if (!actif) return;
        if (!data?.signedUrl || error) echec(true);
        else signer(data.signedUrl);
      } catch {
        if (actif) echec(true);
      }
    }
    void charger();
    return () => { actif = false; };
  }, [bucket, chemin, essai]);
  if (erreur) return <Indisponible plein={plein} reessayer={() => { signer(''); echec(false); retenter(n => n + 1); }} />;
  if (!url) return <span className="cr-fallback" role="status">{plein ? 'Ouverture…' : null}</span>;
  return film
    ? <video src={plein ? url : url + '#t=0.5'} aria-label={titre} muted={!plein} controls={plein} playsInline preload="metadata" onError={() => echec(true)} />
    : <img alt={plein ? titre : ''} src={url} referrerPolicy="no-referrer" onError={() => echec(true)} />;
}

const normaliser = (texte: string) => texte.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Contenus déjà autorisés par les RPC de la marque, sans accès direct
 * aux dossiers de l'agence ni à l'inventaire brut du studio. */
export function Medias({ contenus, ouvrir }: { contenus: Creation[]; ouvrir: (c: Creation) => void }) {
  const [recherche, chercher] = useState('');
  const [tri, trier] = useState('recents');
  const [limite, afficher] = useState(8);
  const terme = normaliser(recherche);
  const resultats = contenus.filter(c => normaliser([c.titre, c.createur, c.angle].join(' ')).includes(terme));
  if (tri === 'ventes') resultats.sort((a, b) => b.ventes - a.ventes);
  if (tri === 'vues') resultats.sort((a, b) => b.vues - a.vues);
  if (!contenus.length) return null;
  return <Bloc titre="Mes fichiers" className="cr-drive">
    {contenus.length > 1 && <div className="drive-tools">
      <label className="drive-search"><Search size={16} />
        <input type="search" aria-label="Rechercher une création" value={recherche} placeholder="Rechercher une création"
          onChange={e => { chercher(e.target.value); afficher(8); }} />
      </label>
      {contenus.some(c => c.vues || c.ventes) && <select aria-label="Trier les créations" value={tri} onChange={e => { trier(e.target.value); afficher(8); }}>
        <option value="recents">Plus récentes</option><option value="ventes">Plus de ventes</option><option value="vues">Plus de vues</option>
      </select>}
    </div>}
    {resultats.length === 0 && <p role="status">Aucune création trouvée.</p>}
    <div className="cr-library">{resultats.slice(0, limite).map(c =>
      <button key={cleCreation(c)} onClick={() => ouvrir(c)}>
        <div className="cr-thumb"><Media c={c} /></div>
        <h3>{c.titre}</h3>
        <small>{[c.statut === 'en_ligne' ? 'En ligne' : 'Validée', c.createur, dateCourte(c.publieeLe || c.deposeLe)].filter(Boolean).join(' · ')}</small>
        {(c.vues > 0 || c.ventes > 0) && <small>{nombre(c.vues)} vues · {nombre(c.ventes)} vente{c.ventes > 1 ? 's' : ''}</small>}
      </button>
    )}</div>
    {resultats.length > limite && <button className="self-center text-sm underline" onClick={() => afficher(n => n + 8)}>Voir plus</button>}
  </Bloc>;
}
