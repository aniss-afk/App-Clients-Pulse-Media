import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../auth/supabase';
import { estChemin, lireCatalogue, lireSuivi, type ChoixSuivi, type CreateurCatalogue } from './catalogue';

/**
 * Le catalogue des créateurs, côté marque : les appels.
 *
 * Tout passe par les fonctions de la base, qui lisent la marque dans la
 * session (`mon_client_id()`) : rien ici ne filtre par marque. La
 * lecture des lignes est dans `catalogue.ts`.
 */

export async function chargerCatalogue(): Promise<CreateurCatalogue[]> {
  const { data, error } = await supabase.rpc('catalogue_marque');
  if (error) throw new Error(error.message);
  return lireCatalogue(data ?? []);
}

export async function chargerMesCreateurs(): Promise<ChoixSuivi[]> {
  const { data, error } = await supabase.rpc('mes_createurs_marque');
  if (error) throw new Error(error.message);
  return lireSuivi(data ?? []);
}

/** Une demande, que l'agence valide. Renvoie l'identifiant du choix. */
export async function choisirCreateur(creatorId: string, produit: string, note: string): Promise<string> {
  const { data, error } = await supabase.rpc('choisir_createur', {
    p_creator: creatorId,
    p_produit: produit.trim() || null,
    p_note: note.trim() || null,
  });
  if (error) throw new Error(error.message);
  return String(data ?? '');
}

/** Seulement tant que l'agence n'a pas tranché ; sinon la base refuse. */
export async function annulerChoix(choixId: string): Promise<void> {
  const { error } = await supabase.rpc('annuler_choix_marque', { p_choix: choixId });
  if (error) throw new Error(error.message);
}

/* ---------------- Les images ---------------- */

/*
 * Les photos et vignettes gardées du relevé Instagram sont dans le
 * bucket privé `createurs`, sous une clé opaque (`ig/<clé>/…`) tant que
 * l'agence n'a pas validé le choix. La base n'en laisse signer que ce
 * que la marque a le droit de voir. Adresses demandées par lots,
 * gardées une heure en mémoire.
 */
const BUCKET = 'createurs';
const DUREE_S = 3600;
const cache = new Map<string, { url: string; expire: number }>();

const enCache = (chemin: string) => {
  const c = cache.get(chemin);
  return c && c.expire > Date.now() + 60_000 ? c.url : null;
};

/** Rend une fonction qui donne l'adresse à afficher : telle quelle, signée, ou null. */
export function useImagesCreateurs(images: (string | null | undefined)[]): (image: string | null | undefined) => string | null {
  const chemins = useMemo(
    () => [...new Set(images.filter((x): x is string => !!x && estChemin(x)))].sort(),
    [images],
  );
  const cle = chemins.join('|');
  const [tour, setTour] = useState(0);

  useEffect(() => {
    const manquants = chemins.filter((c) => !enCache(c));
    if (!manquants.length) return;
    let vivant = true;
    void (async () => {
      for (let i = 0; i < manquants.length; i += 100) {
        const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(manquants.slice(i, i + 100), DUREE_S);
        if (error || !data) continue;
        for (const r of data) if (r.path && r.signedUrl) cache.set(r.path, { url: r.signedUrl, expire: Date.now() + DUREE_S * 1000 });
      }
      if (vivant) setTour((t) => t + 1);
    })();
    return () => {
      vivant = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la clé résume la liste
  }, [cle]);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- `tour` relit le cache une fois les adresses signées
  return useMemo(() => (image) => (!image ? null : estChemin(image) ? enCache(image) : image), [tour]);
}
