export function Sections({choix,actif,changer}:{choix:string[];actif:string;changer:(v:string)=>void}) {
  return <div role="group" aria-label="Sections" className="flex flex-wrap gap-x-5 gap-y-1 border-b border-line-strong">
    {choix.map(v=><button type="button" key={v} onClick={()=>changer(v)} aria-pressed={actif===v}
      className={'border-b-2 pb-2.5 pt-1 text-sm font-medium '+(actif===v?'border-ink text-ink':'border-transparent text-ink-muted hover:text-ink')}>{v}</button>)}
  </div>;
}
