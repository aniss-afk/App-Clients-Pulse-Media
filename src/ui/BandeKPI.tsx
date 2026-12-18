import {useEffect,useRef,type ReactNode} from 'react';
import './bande-kpi.css';

export function BandeKPI({ children,shared=false }:{children:ReactNode;shared?:boolean}) {
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const e=ref.current!;
  let point:{x:number;debut:number;id:number}|null=null;
  function actualiser(){
   e!.dataset.gauche=String(e!.scrollLeft>2);
   e!.dataset.droite=String(e!.scrollWidth-e!.clientWidth-e!.scrollLeft>2);
  }
  const obs=new ResizeObserver(actualiser);
  obs.observe(e);for(const enfant of e.children)obs.observe(enfant);
  actualiser();
  const molette=(ev:WheelEvent)=>{
   if(ev.ctrlKey||ev.deltaX||!ev.deltaY||ev.shiftKey)return;
   const max=e.scrollWidth-e.clientWidth;
   if(max<=1||(ev.deltaY>0?e.scrollLeft>=max-1:e.scrollLeft<=1))return;
   ev.preventDefault();e.scrollLeft+=ev.deltaY*(ev.deltaMode===1?22:1);
  };
  const saisir=(ev:PointerEvent)=>{
   if (ev.pointerType!=='mouse'||ev.button!==0||e.scrollWidth<=e.clientWidth) return;
   point={x:ev.clientX,debut:e.scrollLeft,id:ev.pointerId};
   e.setPointerCapture(ev.pointerId);
  };
  const glisser=(ev:PointerEvent)=>{
   if(point?.id!==ev.pointerId)return;
   e.scrollLeft=point.debut+point.x-ev.clientX;
  };
  const relacher=()=>{point=null};
  e.addEventListener('pointerdown',saisir);
  e.addEventListener('pointermove',glisser);
  e.addEventListener('lostpointercapture',relacher);
  e.addEventListener('scroll',actualiser);
  e.addEventListener('wheel',molette,{passive:false});
  return ()=>{obs.disconnect();e.removeEventListener('pointerdown',saisir);e.removeEventListener('pointermove',glisser);e.removeEventListener('lostpointercapture',relacher);e.removeEventListener('scroll',actualiser);e.removeEventListener('wheel',molette)};
 },[children]);
 return <div ref={ref} className={shared?'pm-bande pm-standard':'pm-bande pm-kpis'} data-kpis="" role="region" aria-label="Chiffres clés" tabIndex={0} onKeyDown={ev=>{
  const e=ev.currentTarget;
  const pas=(e.firstElementChild?.getBoundingClientRect().width??160)+10;
  const positions:Record<string,number>={ArrowRight:e.scrollLeft+pas,ArrowLeft:e.scrollLeft-pas,Home:0,End:e.scrollWidth};
  if(Object.prototype.hasOwnProperty.call(positions,ev.key)){ev.preventDefault();e.scrollLeft=positions[ev.key]}
 }}>{children}</div>
}
