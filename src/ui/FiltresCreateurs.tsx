import { ReactNode, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../lib';
import {
  TAILLES,
  TRIS,
  nomReseau,
  type Filtres,
  type Taille,
  type Tri,
} from '../services/catalogue';

/**
 * Les filtres du catalogue, et son ordre.
 *
 * Un menu par critère ; un filtre posé passe en noir et dit ce qu'il
 * retient. Un critère sans valeur dans le catalogue ne s'affiche pas.
 */
export function FiltresCreateurs({
  options,
  filtres,
  onFiltres,
  tri,
  onTri,
  marque,
}: {
  options: { univers: string[]; tailles: Taille[]; reseaux: string[]; formats: string[] };
  filtres: Filtres;
  onFiltres: (f: Filtres) => void;
  tri: Tri;
  onTri: (t: Tri) => void;
  marque: string;
}) {
  const basculer = (cle: keyof Filtres, valeur: string) => {
    const liste = filtres[cle] as string[];
    onFiltres({
      ...filtres,
      [cle]: liste.includes(valeur) ? liste.filter((x) => x !== valeur) : [...liste, valeur],
    } as Filtres);
  };
  const nomTaille = (t: string) => TAILLES.find((x) => x.cle === t)?.nom ?? t;

  const criteres: { cle: keyof Filtres; nom: string; valeurs: string[]; libelle: (v: string) => string }[] = [
    { cle: 'univers', nom: 'Univers', valeurs: options.univers, libelle: (v) => v },
    { cle: 'tailles', nom: 'Taille', valeurs: options.tailles, libelle: nomTaille },
    { cle: 'reseaux', nom: 'Réseau', valeurs: options.reseaux, libelle: nomReseau },
    { cle: 'formats', nom: 'Format', valeurs: options.formats, libelle: (v) => v },
  ];

  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      {criteres
        .filter((c) => c.valeurs.length > 0)
        .map((c) => {
          const choisis = filtres[c.cle] as string[];
          const resume = choisis.length > 2
            ? `${c.libelle(choisis[0])} +${choisis.length - 1}`
            : choisis.map(c.libelle).join(', ');
          return (
            <Deroulant key={c.cle} libelle={choisis.length ? `${c.nom} : ${resume}` : c.nom} actif={choisis.length > 0}>
              {c.valeurs.map((v) => (
                <Option key={v} coche={choisis.includes(v)} onClick={() => basculer(c.cle, v)}>
                  {c.libelle(v)}
                </Option>
              ))}
            </Deroulant>
          );
        })}

      <div className="min-w-0 max-w-full sm:ml-auto">
        <Deroulant libelle={TRIS.find((t) => t.cle === tri)?.nom(marque) ?? ''} unique>
          {TRIS.map((t) => (
            <Option key={t.cle} coche={t.cle === tri} onClick={() => onTri(t.cle)} unique>
              {t.nom(marque)}
            </Option>
          ))}
        </Deroulant>
      </div>
    </div>
  );
}

/** Un bouton qui ouvre une liste ; la liste se ferme au clic dehors ou sur Échap. */
function Deroulant({
  libelle,
  actif = false,
  unique = false,
  children,
}: {
  libelle: string;
  actif?: boolean;
  /** Un seul choix : la liste se ferme dès qu'on a choisi. */
  unique?: boolean;
  children: ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [aDroite, setADroite] = useState(false);
  const zone = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: MouseEvent) => {
      if (zone.current && !zone.current.contains(e.target as Node)) setOuvert(false);
    };
    const echap = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOuvert(false);
    };
    document.addEventListener('mousedown', dehors);
    document.addEventListener('keydown', echap);
    return () => {
      document.removeEventListener('mousedown', dehors);
      document.removeEventListener('keydown', echap);
    };
  }, [ouvert]);

  function ouvrir() {
    /* La liste part du côté où il y a la place : sur un téléphone, un
       menu ouvert à droite de l'écran déborderait. */
    const r = zone.current?.getBoundingClientRect();
    setADroite(Boolean(r && r.left > window.innerWidth / 2));
    setOuvert((o) => !o);
  }

  return (
    <div ref={zone} className="relative min-w-0 max-w-full">
      <button
        type="button"
        onClick={ouvrir}
        aria-haspopup="menu"
        aria-expanded={ouvert}
        className={cn(
          'inline-flex h-10 max-w-full items-center gap-2 rounded-pill px-4 text-base transition-colors',
          actif ? 'bg-ink text-paper' : 'bg-paper text-ink-muted hover:text-ink',
        )}
      >
        <span className="truncate">{libelle}</span>
        <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
      {ouvert && (
        <div
          role="menu"
          onClick={unique ? () => setOuvert(false) : undefined}
          className={cn(
            'absolute top-full z-20 mt-2 w-max min-w-[200px] max-w-[min(320px,calc(100vw-2rem))] rounded-box border border-line bg-paper p-1 shadow-lift',
            aDroite ? 'right-0' : 'left-0',
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}

function Option({
  coche,
  onClick,
  unique = false,
  children,
}: {
  coche: boolean;
  onClick: () => void;
  unique?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role={unique ? 'menuitemradio' : 'menuitemcheckbox'}
      aria-checked={coche}
      onClick={onClick}
      className="flex h-9 w-full items-center gap-2.5 rounded-[10px] px-3 text-left text-base text-ink transition-colors hover:bg-inset"
    >
      <Check className={cn('h-4 w-4 shrink-0', coche ? 'opacity-100' : 'opacity-0')} strokeWidth={2.2} aria-hidden="true" />
      <span className="truncate">{children}</span>
    </button>
  );
}
