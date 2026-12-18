import { useCallback, useState } from 'react';
import { ChevronRight, Download } from 'lucide-react';
import { supabase } from '../auth/supabase';
import { useReleve } from '../services/useReleve';
import { nombre } from '../lib';
import { Bloc } from '../ui/qg';
import { Fenetre } from './FenetreAccueil';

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

export function BlocClub({ jours, debut, fin }: { jours: number; debut: string; fin: string }) {
  // La RPC finit aujourd'hui à Paris. Récupérer aussi la veille et la marge de décalage UTC.
  const lecture = useCallback(async () => {
    const resultat = await lireClub(jours + 2);
    return resultat && { jours, lignes: resultat.lignes.filter(l => l.jour >= debut && l.jour <= fin) };
  }, [jours, debut, fin]);
  const { valeur: club, erreur } = useReleve(lecture);
  const [detail, ouvrir] = useState(false);
  if (!club || erreur) return null;
  const parEmplacement = [...new Set(club.lignes.map(l => l.emplacement))].map(k => {
    const ls = club.lignes.filter(l => l.emplacement === k);
    return { k, affichages: ls.reduce((s, l) => s + l.affichages, 0), inscriptions: ls.reduce((s, l) => s + l.inscriptions, 0) };
  }).filter(e => e.affichages > 0 || e.inscriptions > 0);
  if (!parEmplacement.length) return null;
  const total = parEmplacement.reduce((s, e) => ({ affichages: s.affichages + e.affichages, inscriptions: s.inscriptions + e.inscriptions }), { affichages: 0, inscriptions: 0 });
  return <Bloc titre="Club" className="pm-club" action={
    <button className="pm-cercle" aria-label="Voir les inscriptions par emplacement" onClick={() => ouvrir(true)}>
      <ChevronRight size={17} />
    </button>
  }>
    <div className="pm-chiffres">
      <div>Affichages<b>{nombre(total.affichages)}</b></div>
      <div>Inscriptions<b>{nombre(total.inscriptions)}</b></div>
      {total.affichages > 0 && <div>Taux<b>{taux(total.affichages, total.inscriptions)}</b></div>}
    </div>
    {detail && <Fenetre titre="Club par emplacement" fermer={() => ouvrir(false)}>
      <div className="overflow-x-auto">
        <table className="w-full text-right text-sm tabular-nums">
          <thead className="text-ink-muted"><tr><th className="text-left">Emplacement</th><th>Affichages</th><th>Inscrits</th><th>Taux</th></tr></thead>
          <tbody>{[...parEmplacement, { k: 'Total', ...total }].map(e =>
            <tr key={e.k} className="border-t border-line last:font-medium">
              <th scope="row" className="text-left py-2 pr-2 font-medium">{nom(e.k)}</th>
              <td>{nombre(e.affichages)}</td><td>{nombre(e.inscriptions)}</td><td className="pl-2 whitespace-nowrap">{taux(e.affichages, e.inscriptions)}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
      <button className="text-sm mt-4 flex gap-2 items-center" onClick={() => exporter(club)}><Download size={16}/>Exporter en CSV</button>
    </Fenetre>}
  </Bloc>;
}
