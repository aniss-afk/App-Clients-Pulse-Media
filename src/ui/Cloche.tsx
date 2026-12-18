import { useModules } from '../Modules';
import { notificationVisible } from '../services/modules';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { lireNotifications, marquerNotificationsLues, type Notification } from '../services/vue';
import { cn } from '../lib';

/**
 * La cloche de l'espace marques : ce qui attend un retour, puis l'info
 * récente (rapport publié, réponse à une demande). Le nombre rouge compte
 * le non-lu ; ouvrir la cloche marque tout comme lu pour soi, sans faire
 * disparaître le point des nouveautés tant que le panneau reste ouvert.
 */
const QUAND = (iso: string) => {
  const j = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return j <= 0 ? 'Aujourd’hui' : j === 1 ? 'Hier' : new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

export function Cloche({ className }: { className?: string }) {
  const [liste, setListe] = useState<Notification[]>([]);
  const [ouvert, setOuvert] = useState(false);
  const [vuesALouverture, setVues] = useState<Set<string>>(new Set());
  const boite = useRef<HTMLDivElement>(null);

  const droits = useModules();
  const charger = () => lireNotifications().then(l => setListe(l.filter(n => notificationVisible(droits, n)))).catch(() => undefined);
  useEffect(() => {
    void charger();
    const t = window.setInterval(() => void charger(), 5 * 60 * 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!ouvert) return;
    const fermer = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !boite.current?.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener('mousedown', fermer);
    document.addEventListener('keydown', fermer);
    return () => { document.removeEventListener('mousedown', fermer); document.removeEventListener('keydown', fermer); };
  }, [ouvert]);

  const nonLues = liste.filter((n) => !n.lue).length;
  function basculer() {
    if (ouvert) return setOuvert(false);
    setVues(new Set(liste.filter((n) => !n.lue).map((n) => n.id)));
    setOuvert(true);
    if (nonLues) void marquerNotificationsLues().then(() => setListe((l) => l.map((n) => ({ ...n, lue: true }))));
  }

  const aFaire = liste.filter((n) => n.genre === 'a_faire');
  const infos = liste.filter((n) => n.genre === 'info');
  const groupe = (titre: string, l: Notification[]) => l.length > 0 && (
    <div>
      <p className="px-4 pb-1 pt-3 text-xs font-medium text-ink-faint">{titre}</p>
      <ul className="m-0 list-none p-0">
        {l.map((n) => (
          <li key={n.id}>
            <Link to={n.lien==='/suivi' ? (n.type==='rapport'?'/reglages#documents':'/?actions=1') : n.lien} onClick={() => setOuvert(false)} className="flex items-start gap-2.5 px-4 py-2.5 hover:bg-inset">
              <span aria-hidden className={cn('mt-[7px] h-2 w-2 flex-none rounded-pill', vuesALouverture.has(n.id) ? 'bg-red' : 'bg-transparent')} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-snug">{n.titre}</span>
                <span className="block text-xs text-ink-faint">{QUAND(n.cree_le)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div ref={boite} className={cn('relative', className)}>
      <button type="button" onClick={basculer} aria-expanded={ouvert} aria-label={nonLues ? `Notifications, ${nonLues} non lue${nonLues > 1 ? 's' : ''}` : 'Notifications'} title="Notifications"
        className={cn('relative grid h-9 w-9 place-items-center rounded-pill text-ink-muted hover:bg-paper hover:text-ink', ouvert && 'bg-paper text-ink')}>
        <Bell className="h-[18px] w-[18px]" strokeWidth={1.7} aria-hidden />
        {nonLues > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-pill bg-red px-1 text-center text-[11px] font-bold leading-[18px] text-paper tabular-nums">{nonLues > 9 ? '9+' : nonLues}</span>}
      </button>
      {ouvert && (
        <div role="dialog" aria-label="Notifications"
          className="fixed inset-x-4 top-16 z-40 overflow-hidden rounded-card border border-line bg-paper pb-2 shadow-lg md:absolute md:inset-x-auto md:left-0 md:top-11 md:w-[340px]">
          <p className="border-b border-line px-4 py-3 font-medium">Notifications</p>
          {liste.length === 0 ? <p className="px-4 py-4 text-sm text-ink-faint">Rien de nouveau pour le moment</p> : (
            <div className="max-h-[60vh] overflow-y-auto">
              {groupe('À faire', aFaire)}
              {groupe('Pour info', infos)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
