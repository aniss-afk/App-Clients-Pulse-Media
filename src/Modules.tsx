import { createContext, useContext, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useMoi } from './auth/Porte';
import { supabase } from './auth/supabase';
import { aucun, modules, visible } from './services/modules';
import { useReleve } from './services/useReleve';

const Contexte = createContext(aucun);
export const useModules = () => useContext(Contexte);

async function lire() {
  const { data, error } = await supabase.rpc('modules_espace_marque');
  if (error || !data) throw new Error('Droits indisponibles');
  return modules(data);
}

export function Modules({ children }: { children: ReactNode }) {
  const moi = useMoi();
  return <Lecture key={moi?.id + '/' + moi?.clientId}>{children}</Lecture>;
}

function Lecture({ children }: { children: ReactNode }) {
  const { valeur, erreur, relire } = useReleve(lire);
  if (!valeur && !erreur) return <p role="status" className="p-5 text-sm">Ouverture de votre espace…</p>;
  const droits = erreur ? aucun : valeur ?? aucun;
  // Au retrait d'un droit, vider aussi les panneaux et données de l'ancienne session.
  return <Contexte.Provider key={JSON.stringify(droits)} value={droits}>
    {erreur && <p role="alert" className="p-3 text-sm">Options indisponibles.{' '}
      <button type="button" className="underline" onClick={() => void relire()}>Réessayer</button></p>}
    {children}
  </Contexte.Provider>;
}

export function SiModule({ chemin, children }: { chemin: string; children: ReactNode }) {
  return visible(useModules(), chemin) ? <>{children}</> : <Navigate to="/" replace />;
}
