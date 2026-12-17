import { useCallback } from 'react';
import { Download } from 'lucide-react';
import { supabase } from '../auth/supabase';
import { useReleve } from '../services/useReleve';
import { nombre } from '../lib';
import { Bloc, Lignes, Vide } from '../ui/qg';

/**
 * Le Club de la marque (The Lucky Hand) : combien de fois la fenêtre Club
 * s'affiche et combien de personnes s'inscrivent, par emplacement. Le site
 * envoie lui-même club_affiche et club_inscrit (migration 20261217200000_suivi_club).
 * Rien ne s'affiche pour une marque sans Club.
 */

interface LigneClub { jour: string; emplacement: string; affichages: number; inscriptions: number }
interface Club { jours: number; lignes: LigneClub[] }

const EMPLACEMENTS: [string, string][] = [
  ['popup_pub', 'Pop-up pub'], ['menu', 'Menu'], ['banniere_accueil', 'Bannière d’accueil'],
  ['tiroir_panier', 'Tiroir panier'], ['page_club', 'Page Club'],
];
const nom = (e: string) => EMPLACEMENTS.find(([k]) => k === e)?.[1] ?? e;
const taux = (a: number, i: number) => (a > 0 ? `${((100 * i) / a).toFixed(1).replace('.', ',')} %` : '—');

async function lireClub(jours: number): Promise<Club | null> {
  const { data, error } = await supabase.rpc('club_marque', { p_jours: jours });
  if (error) throw new Error(error.message);
  return (data as Club | null) ?? null;
}

function exporter(c: Club) {
  const lignes = [['Jour', 'Emplacement', 'Affichages', 'Inscriptions'], ...c.lignes.map((l) => [l.jour, nom(l.emplacement), String(l.affichages), String(l.inscriptions)])];
  const csv = '\uFEFF' + lignes.map((l) => l.map((v) => `"${v.replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `club-${c.jours}-jours.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function BlocClub({ jours }: { jours: number }) {
  const lecture = useCallback(() => lireClub(jours), [jours]);
  const { valeur: club, erreur } = useReleve(lecture);
  if (!club && !erreur) return null;

  const parEmplacement = EMPLACEMENTS.map(([k]) => {
    const ls = club?.lignes.filter((l) => l.emplacement === k) ?? [];
    return { k, affichages: ls.reduce((s, l) => s + l.affichages, 0), inscriptions: ls.reduce((s, l) => s + l.inscriptions, 0) };
  }).filter((e) => e.affichages > 0 || e.inscriptions > 0);
  const total = parEmplacement.reduce((s, e) => ({ affichages: s.affichages + e.affichages, inscriptions: s.inscriptions + e.inscriptions }), { affichages: 0, inscriptions: 0 });

  return (
    <Bloc titre="Club" action={club && club.lignes.length > 0 && (
      <button type="button" onClick={() => exporter(club)} title="Exporter en CSV" aria-label="Exporter en CSV"
        className="grid h-8 w-8 place-items-center rounded-pill border border-line bg-paper text-ink-muted hover:text-ink max-md:h-10 max-md:w-10">
        <Download className="h-4 w-4" strokeWidth={1.7} aria-hidden />
      </button>
    )}>
      {erreur ? <Vide>Lecture interrompue</Vide> : !parEmplacement.length ? <Vide>Pas encore relevé</Vide> : (
        <Lignes>
          <div className="grid grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,5.5rem))] gap-2 pb-2 text-right text-sm text-ink-muted max-sm:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,4.2rem))]">
            <span className="text-left">Emplacement</span><span>Affichages</span><span>Inscrits</span><span>Taux</span>
          </div>
          {[...parEmplacement.map((e) => ({ ...e, titre: nom(e.k), fort: false })), { k: 'total', ...total, titre: 'Total', fort: true }].map((e) => (
            <div key={e.k} className={`grid grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,5.5rem))] gap-2 py-3 text-right text-sm tabular-nums max-sm:grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,4.2rem))] ${e.fort ? 'font-medium' : ''}`}>
              <span className="text-left font-medium leading-snug">{e.titre}</span>
              <span>{nombre(e.affichages)}</span><span>{nombre(e.inscriptions)}</span><span>{taux(e.affichages, e.inscriptions)}</span>
            </div>
          ))}
        </Lignes>
      )}
    </Bloc>
  );
}
