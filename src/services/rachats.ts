// Le jeton de l'espace marque reste sur son projet Supabase. Le portail
// vendeur public a sa propre session et ne reçoit jamais ce jeton.
const projet = 'https://cnyjtqbjzzgblmxqcbzw.supabase.co';
export const titulaireTradeOrCash = 'ef878789-580e-41b0-abfe-c7928b525ea3';
export const urlEquipe = projet + '/functions/v1/toc-vendeurs/api/equipe';

export function accesRachats(
  client: string | null | undefined,
  droits: { multimarque: boolean; rachats: boolean },
  origine: string,
  service: string | undefined,
  mode: string,
) {
  return client === titulaireTradeOrCash && droits.multimarque === true && droits.rachats === true &&
    mode === 'production' && origine === 'https://app.bypulsemedia.fr' &&
    (service ?? projet).replace(/\/$/, '') === projet;
}

export function dossiersActifs(
  client: string | null | undefined,
  droits: { multimarque: boolean; rachats: boolean },
) {
  return accesRachats(
    client, droits, window.location.origin,
    import.meta.env.VITE_SUPABASE_URL, import.meta.env.MODE,
  );
}
