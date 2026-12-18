import { useRef, useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Fenetre({titre,fermer,children}:{titre:string;fermer:()=>void;children:ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return <dialog className="pm-modal" ref={ref} aria-label={titre} onCancel={fermer}
    onClick={e=>{if(e.target===ref.current)fermer()}}>
    <div className="bg-paper rounded-card p-5"><div className="flex items-center justify-between gap-3 mb-4">
      <h2 className="text-xl">{titre}</h2><button className="pm-cercle" onClick={fermer} aria-label="Fermer"><X size={17}/></button>
    </div>{children}</div>
  </dialog>;
}
