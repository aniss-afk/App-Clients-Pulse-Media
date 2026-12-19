import { supabase } from '../auth/supabase';
import { services, type Lien, type Service } from '../services/regies';
import { resumeGoogle } from '../services/relevesGoogle';
import { useReleve } from '../services/useReleve';

async function lireGoogle() {
  const { data, error } = await supabase.rpc('releves_google_marque');
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Relevés Google indisponibles.');
  }
  return data as Partial<Record<Service | 'google_ads', unknown>>;
}

export function RelevesGoogle({ liens }: { liens: Lien[] }) {
  const { valeur, erreur, relire } = useReleve(lireGoogle);
  const ads = !erreur && valeur?.google_ads
    ? resumeGoogle({ plateforme: 'google_ads', statut: 'actif' }, valeur.google_ads) : null;
  return <div className="my-3">
    <dl className="divide-y divide-line border-y border-line" aria-label="Derniers relevés Google">
      {ads?.periode && <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <dt className="font-medium">Google Ads
          <span className="block text-xs font-normal text-ink-muted">{ads.periode}</span>
        </dt>
        <dd className="font-medium tabular-nums sm:text-right">{ads.valeur}</dd>
      </div>}
      {(Object.keys(services) as Service[]).map(service => {
        const lien = liens.find(l => l.plateforme === service);
        if (!lien) return null;
        const releve = resumeGoogle(lien, erreur ? null : valeur?.[service]);
        const enCours = !valeur && !erreur && lien.statut !== 'pause';
        return <div key={service} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <dt className="font-medium">{services[service]}
            {releve.periode && <span className="block text-xs font-normal text-ink-muted">{releve.periode}</span>}
          </dt>
          <dd className={releve.periode ? 'font-medium tabular-nums sm:text-right' : 'text-ink-muted sm:text-right'}>
            {enCours ? 'Chargement…' : releve.valeur}
          </dd>
        </div>;
      })}
    </dl>
    {erreur && <button type="button" className="mt-2 text-ink-muted underline" onClick={() => void relire()}>
      Réessayer de lire les relevés
    </button>}
  </div>;
}
