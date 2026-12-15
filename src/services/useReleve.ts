import { useCallback, useEffect, useRef, useState } from 'react';

/** Relit les agrégats en base. Aucun appel aux régies depuis le navigateur. */
export function useReleve<T>(lire: () => Promise<T>) {
  const [valeur, changer] = useState<T | null>(null);
  const [erreur, signaler] = useState<string | null>(null);
  const version = useRef(0);
  const relire = useCallback(async () => {
    const demande = ++version.current;
    try {
      const nouvelle = await lire();
      if (demande === version.current) {
        changer(nouvelle);
        signaler(null);
      }
    } catch (e) {
      if (demande === version.current) signaler(e instanceof Error ? e.message : 'Lecture interrompue');
    }
  }, [lire]);
  useEffect(() => {
    changer(null);
    signaler(null);
    void relire();
    let attente: number | undefined;
    function retour() {
      window.clearTimeout(attente);
      if (document.visibilityState === 'visible') attente = window.setTimeout(relire, 150);
    }
    const timer = window.setInterval(retour, 300000);
    window.addEventListener('focus', retour);
    document.addEventListener('visibilitychange', retour);
    return () => {
      version.current++;
      window.clearTimeout(attente);
      window.clearInterval(timer);
      window.removeEventListener('focus', retour);
      document.removeEventListener('visibilitychange', retour);
    };
  }, [relire]);
  return { valeur, erreur, relire };
}
