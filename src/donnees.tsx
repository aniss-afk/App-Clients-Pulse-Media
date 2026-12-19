import { selonOptionCreateurs } from './services/optionCreateurs';
import { useModules } from './Modules';
import { AccesIndisponible } from './auth/Porte';
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ActionAgence,
  SuiviClient, RapportPublie, getSuivi, getRapports,
  CaJour,
  Campagne,
  Creation,
  Createur,
  Demande,
  Document,
  Etape,
  Marque,
  MetriqueJour,
  Periode,
  Profil,
  getActions,
  getCa,
  getCampagnes,
  getCreateurs,
  getCreations,
  getProfils,
  getDemandes,
  getDocuments,
  getTempsForts,
  getBriefs,
  BriefMarque,
  getObjectifs,
  TempsFort,
  ObjectifMois,
  getEtapes,
  getMarque,
  getMetriques,
  periodeGlissante,
} from './services/espaceClient';

/**
 * Un seul chargement pour tout l'espace.
 *
 * Les écrans se recoupent — les créations d'une campagne, la période
 * du graphique, le compteur du menu — et une requête par écran ferait
 * clignoter les mêmes chiffres à chaque navigation.
 *
 * Chaque source se charge pour elle-même : une lecture qui échoue
 * (les rapports, les temps forts) ne bloque plus tout l'espace. Seule
 * la fiche de la marque est indispensable. Les manques sont nommés
 * dans un bandeau, avec « Réessayer ».
 */
interface Donnees {
  suivi: SuiviClient[];
  rapports: RapportPublie[];
  marque: Marque | null;
  campagnes: Campagne[];
  creations: Creation[];
  createurs: Createur[];
  profils: Profil[];
  etapes: Etape[];
  metriques: MetriqueJour[];
  ca: CaJour[];
  actions: ActionAgence[];
  demandes: Demande[];
  documents: Document[];
  tempsForts: TempsFort[];
  briefs: BriefMarque[];
  objectifs: ObjectifMois[];
  /** Les sources qui n'ont pas pu être lues au dernier chargement. */
  manques: string[];
  periode: Periode;
  setPeriode: (p: Periode) => void;
  chargement: boolean;
  recharger: () => Promise<void>;
}

const Ctx = createContext<Donnees | null>(null);

const NOMS_SOURCES: Record<string, string> = {
  campagnes: 'les campagnes', creations: 'les créations', createurs: 'les créateurs', profils: 'les profils',
  etapes: 'les étapes', metriques: 'les chiffres des régies', ca: 'le chiffre d’affaires', actions: 'le journal',
  demandes: 'vos demandes', documents: 'les documents', suivi: 'le suivi', rapports: 'les rapports',
  tempsForts: 'les temps forts', briefs: 'les briefs', objectifs: 'les objectifs',
};

export function DonneesProvider({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<Omit<Donnees, 'periode' | 'setPeriode' | 'recharger'>>({
    suivi: [], rapports: [],
    marque: null,
    campagnes: [],
    creations: [],
    createurs: [],
    profils: [],
    etapes: [],
    metriques: [],
    ca: [],
    actions: [],
    demandes: [],
    documents: [],
    tempsForts: [],
    briefs: [],
    objectifs: [],
    manques: [],
    chargement: true,
  });

  /* 30 jours par défaut : assez long pour lisser les week-ends, assez
     court pour que la tendance récente ne soit pas noyée. */
  const [periode, setPeriode] = useState<Periode>(() => periodeGlissante(30));

  const [erreur,setErreur] = useState<string|null>(null);
  const { createurs, studio, rapports } = useModules();
  const recharger = useCallback(async () => {
    const vide = async () => [];
    const sources = {
      campagnes: createurs ? getCampagnes : vide,
      creations: () => getCreations(createurs, studio),
      createurs: createurs ? getCreateurs : vide, profils: createurs ? getProfils : vide,
      etapes: getEtapes, metriques: getMetriques, ca: getCa, actions: getActions, demandes: getDemandes,
      documents: getDocuments, suivi: getSuivi, rapports: rapports ? getRapports : vide, tempsForts: getTempsForts, objectifs: getObjectifs, briefs: createurs ? getBriefs : vide,
    } as const;
    const noms = Object.keys(sources) as (keyof typeof sources)[];
    const [marque, ...reste] = await Promise.allSettled([getMarque(), ...noms.map((n) => sources[n]())]);
    if (marque.status === 'rejected') {
      setErreur((marque.reason as Error).message);
      setEtat((v) => ({ ...v, chargement: false }));
      throw marque.reason;
    }
    const lu: Record<string, unknown[]> = {};
    const manques: string[] = [];
    reste.forEach((r, i) => {
      if (r.status === 'fulfilled') lu[noms[i]] = r.value as unknown[];
      else { lu[noms[i]] = []; manques.push(NOMS_SOURCES[noms[i]]); }
    });
    const parts = selonOptionCreateurs(lu as unknown as Omit<Donnees, 'periode' | 'setPeriode' | 'recharger' | 'marque' | 'manques' | 'chargement'>, createurs);
    if (!rapports) parts.documents = parts.documents.filter(d => d.type !== 'rapport');
    setEtat({ ...parts, marque: marque.value, manques, chargement: false });
    setErreur(null);
  }, [createurs, studio, rapports]);

  useEffect(() => {
    void recharger().catch(() => undefined);
  }, [recharger]);

  const valeur = useMemo(
    () => ({ ...etat, periode, setPeriode, recharger }),
    [etat, periode, recharger],
  );

  if (erreur && !etat.marque) return <AccesIndisponible />;
  return <Ctx.Provider value={valeur}>

    {erreur && <p className="text-sm px-5 py-3 text-red-ink" role="alert">Données indisponibles : {erreur} <button type="button" className="underline underline-offset-4" onClick={() => void recharger().catch(() => undefined)}>Réessayer</button></p>}
    {!erreur && etat.manques.length > 0 && (
      <p className="text-sm px-5 py-3 text-warning bg-warning-bg" role="status">
        Pas pu lire : {etat.manques.join(', ')}.{' '}
        <button type="button" className="underline underline-offset-4" onClick={() => void recharger().catch(() => undefined)}>Réessayer</button>
      </p>
    )}
    {children}
  </Ctx.Provider>;
}

export function useDonnees(): Donnees {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useDonnees hors DonneesProvider');
  return ctx;
}
