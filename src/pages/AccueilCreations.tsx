import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { supabase } from '../auth/supabase';
import { getPerformanceCreas, type PerformanceCrea } from '../services/espaceClient';
import { useReleve } from '../services/useReleve';
import { dateCourte, euro, nombre, ratio } from '../lib';
import { Bloc } from '../ui/qg';
import { Fenetre } from './FenetreAccueil';

type Periode = { debut: string; fin: string };

export function Meilleures({ debut, fin }: Periode) {
  const lire = useCallback(() => getPerformanceCreas({ debut, fin }), [debut, fin]);
  const { valeur, erreur } = useReleve(lire);
  const cartes = (valeur ?? []).filter(x => x.depense > 0)
    .sort((a, b) => (b.roas ?? -1) - (a.roas ?? -1) || b.depense - a.depense).slice(0, 8);
  if (erreur || !cartes.length) return null;
  return <Galerie cartes={cartes} debut={debut} fin={fin} />;
}

function chiffres(x: PerformanceCrea, detail = false): [string, string][] {
  const a: [string, string][] = [];
  if (x.roas != null) a.push(['ROAS pub', ratio(x.roas, 2)]);
  a.push(['Dépenses', euro(x.depense)]);
  if (x.caRelie != null) a.push(['CA boutique relié', euro(x.caRelie)]);
  if (x.achats != null) a.push(['Achats pub', nombre(x.achats)]);
  if (detail) {
    if (x.coutAchat != null) a.push(['Coût par achat', euro(x.coutAchat)]);
    if (x.impressions != null) a.push(['Impressions', nombre(x.impressions)]);
    if (x.commandes != null) a.push(['Commandes reliées', nombre(x.commandes)]);
  }
  return a;
}

function Galerie({ cartes, debut, fin }: Periode & { cartes: PerformanceCrea[] }) {
  const rail = useRef<HTMLDivElement>(null);
  const [gauche, setGauche] = useState(false), [droite, setDroite] = useState(false);
  const [id, ouvrir] = useState<string | null>(null);
  const [echecs, ignorer] = useState<string[]>([]);
  const active = cartes.find(x => x.id === id);
  const cle = JSON.stringify([...new Set(cartes.flatMap(x => x.apercu ? [x.apercu] : []))]);
  const signer = useCallback(async () => {
    const chemins: string[] = JSON.parse(cle);
    const urls = new Map<string, string>();
    if (chemins.length) {
      const { data } = await supabase.storage.from('studio').createSignedUrls(chemins, 300);
      for (const item of data ?? []) if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
    }
    return urls;
  }, [cle]);
  const { valeur } = useReleve(signer);
  const image = (x: PerformanceCrea) => {
    const src = x.apercu && valeur?.get(x.apercu);
    return src && !echecs.includes(src)
      ? <img src={src} alt="" loading="lazy" onError={() => ignorer(old => [...old, src])}/> : null;
  };
  function position() {
    const el = rail.current;
    if (!el) return;
    setGauche(el.scrollLeft > 2);
    setDroite(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }
  useEffect(() => {
    const obs = new ResizeObserver(position);
    obs.observe(rail.current!);
    position();
    return () => obs.disconnect();
  }, [cartes.length]);
  function aller(sens: number) {
    const el = rail.current;
    if (!el || el.children.length < 2) return;
    const pas = el.children[1].getBoundingClientRect().left - el.children[0].getBoundingClientRect().left;
    el.scrollBy({ left: sens * pas, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  const classee = cartes[0].roas != null;
  return <Bloc titre={classee ? 'Meilleures créations' : 'Créations diffusées'} className="pm-creas" action={<>
    <span className="mr-1 text-sm text-ink-muted max-sm:hidden">{classee ? 'Par ROAS' : 'Par dépenses'}</span>
    {(gauche || droite) && <>
      <button onClick={() => aller(-1)} disabled={!gauche} aria-label="Créations précédentes" className="pm-cercle"><ChevronLeft size={17}/></button>
      <button onClick={() => aller(1)} disabled={!droite} aria-label="Créations suivantes" className="pm-cercle"><ChevronRight size={17}/></button>
    </>}
  </>}>
    <div ref={rail} className="pm-fiches" onScroll={position} onKeyDown={e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const i = Array.from(e.currentTarget.children).indexOf(e.target as Element);
        (e.currentTarget.children[i + (e.key === 'ArrowRight' ? 1 : -1)] as HTMLElement | undefined)?.focus();
      }
    }}>
      {cartes.map(x => <button onClick={() => ouvrir(x.id)} key={x.id} className="pm-fiche rounded-box">
        {image(x)}<div><span className="text-xs text-ink-muted">{x.code}</span><h3>{x.titre}</h3>
        <dl>{chiffres(x).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div>
      </button>)}
    </div>
    {active && <Fenetre titre={active.titre} fermer={() => ouvrir(null)}>
      <div className="pm-details">{image(active)}<div>
        <p className="mb-3 text-sm text-ink-muted">{active.code} · {dateCourte(debut)}{debut !== fin && ' – ' + dateCourte(fin)}</p>
        {chiffres(active, true).map(([k, v]) => <div className="py-2 border-t border-line flex justify-between gap-2 flex-wrap" key={k}><span>{k}</span><b>{v}</b></div>)}
      </div></div>
    </Fenetre>}
  </Bloc>;
}
