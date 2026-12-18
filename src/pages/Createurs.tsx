import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDonnees } from '../donnees';
import { useMoi } from '../auth/Porte';
import { cn } from '../lib';
import { Maximize2, X } from 'lucide-react';
import { Bloc, Etiquette, Ligne, Lignes, Rangee, Titre, Vide } from '../ui/qg';
import { Profils } from '../ui/Profils';
import { bouclerSelection, trancherProfil, type Profil } from '../services/espaceClient';
import { CarteCreateur } from '../ui/CarteCreateur';
import { FicheCreateur } from '../ui/FicheCreateur';
import { FiltresCreateurs } from '../ui/FiltresCreateurs';
import { SuiviCreateurs } from '../ui/SuiviCreateurs';
import {
  FILTRES_VIDES,
  filtrer,
  filtresActifs,
  optionsFiltres,
  trier,
  type ChoixSuivi,
  type CreateurCatalogue,
  type Filtres,
  type Tri,
} from '../services/catalogue';
import {
  annulerChoix,
  chargerCatalogue,
  chargerMesCreateurs,
  choisirCreateur,
  useImagesCreateurs,
} from '../services/catalogueBase';

/**
 * Les créateurs, côté marque.
 *
 * « Trouver » : les créateurs qui ont accepté d'être montrés aux
 * marques, classés par leur pertinence pour celle-ci, avec ce qui fait
 * leur score. La marque en choisit ; Pulse valide chaque choix, envoie
 * le produit et mène la suite. « Mes créateurs » : où en est chacun.
 *
 * Avant la validation, la marque ne voit pas le compte Instagram du
 * créateur ; elle ne voit jamais son e-mail, son téléphone, son
 * adresse ni sa date de naissance. C'est la base qui en décide
 * (`catalogue_marque`), pas cet écran.
 */
type Vue = 'trouver' | 'suivi';

export function Createurs() {
  const { marque, campagnes, profils, createurs, recharger } = useDonnees();
  const moi = useMoi();
  const nomMarque = marque?.nom || moi?.marque || '';
  const [params, setParams] = useSearchParams();

  const ficheId = params.get('createur');

  const [catalogue, setCatalogue] = useState<CreateurCatalogue[] | null>(null);
  const [suivi, setSuivi] = useState<ChoixSuivi[] | null>(null);
  const [erreurs, setErreurs] = useState<{ catalogue?: string; suivi?: string }>({});
  const [filtres, setFiltres] = useState<Filtres>(FILTRES_VIDES);
  const [tri, setTri] = useState<Tri>('pertinence');

  const charger = useCallback(async () => {
    const [a, b] = await Promise.allSettled([chargerCatalogue(), chargerMesCreateurs()]);
    setErreurs({
      catalogue: a.status === 'rejected' ? (a.reason as Error).message : undefined,
      suivi: b.status === 'rejected' ? (b.reason as Error).message : undefined,
    });
    if (a.status === 'fulfilled') setCatalogue(a.value);
    else setCatalogue((v) => v ?? []);
    if (b.status === 'fulfilled') setSuivi(b.value);
    else setSuivi((v) => v ?? []);
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  /* Les produits à envoyer : ceux des campagnes en cours, sinon de toutes. */
  const produits = useMemo(() => {
    const enCours = campagnes.filter((c) => c.statut !== 'terminee');
    return [...new Set((enCours.length ? enCours : campagnes).map((c) => c.produit.trim()).filter(Boolean))];
  }, [campagnes]);

  const images = useMemo(
    () => [
      ...(catalogue ?? []).flatMap((c) => [c.photo, ...c.contenus.map((x) => x.image)]),
      ...(suivi ?? []).map((c) => c.photo),
    ],
    [catalogue, suivi],
  );
  const voir = useImagesCreateurs(images);

  const options = useMemo(() => optionsFiltres(catalogue ?? []), [catalogue]);
  const liste = useMemo(() => trier(filtrer(catalogue ?? [], filtres), tri), [catalogue, filtres, tri]);

  /* Le choix en cours de chaque créateur, pour le retirer depuis sa fiche. */
  const choixDe = useMemo(
    () => new Map((suivi ?? []).filter((c) => c.statut === 'demande' || c.statut === 'validee').map((c) => [c.creatorId, c])),
    [suivi],
  );

  const changer = useCallback(
    (cle: string, valeur: string | null) =>
      setParams((p) => {
        const suite = new URLSearchParams(p);
        if (valeur) suite.set(cle, valeur);
        else suite.delete(cle);
        return suite;
      }),
    [setParams],
  );
  const fermerFiche = useCallback(() => changer('createur', null), [changer]);

  const fiche = ficheId ? catalogue?.find((c) => c.id === ficheId) ?? null : null;

  async function choisir(c: CreateurCatalogue, produit: string, note: string) {
    await choisirCreateur(c.id, produit, note);
    setCatalogue((l) => l?.map((x) => (x.id === c.id ? { ...x, monChoix: 'demande' } : x)) ?? l);
    await charger();
  }

  async function retirer(choixId: string) {
    await annulerChoix(choixId);
    await charger();
  }

  const chargement = catalogue === null || suivi === null;
  const avecCatalogue = !!catalogue?.length || !!erreurs.catalogue;
  const avecSuivi = !!suivi?.length || !!erreurs.suivi;
  const vue: Vue = avecSuivi && (!avecCatalogue || params.get('vue') === 'suivi') ? 'suivi' : 'trouver';

  const bascule = (
    <div className="inline-flex rounded-pill bg-inset p-[3px] text-[13px]" role="group" aria-label="Vue">
      {([
        ['trouver', 'Catalogue', catalogue?.length],
        ['suivi', 'Mes choix', suivi?.length],
      ] as const).map(([cle, nom, n]) => (
        <button key={cle} type="button" aria-pressed={vue === cle} onClick={() => changer('vue', cle === 'suivi' ? 'suivi' : null)}
          className={cn('rounded-pill px-3 py-1', vue === cle ? 'bg-paper text-ink ring-1 ring-line' : 'text-ink-muted')}>
          {nom}{n !== undefined && <span className="ml-1 tabular-nums text-ink-faint">{n}</span>}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <Titre titre="Créateurs" />

      <Rangee>
        {profils.length > 0 && <Selection profils={profils} onFait={recharger} />}
        {createurs.length > 0 && <Bloc titre="Équipe créative">
            <details open={createurs.length<=3}><summary className="cursor-pointer text-sm text-ink-muted">{createurs.length} profil{createurs.length>1?'s':''} engagé{createurs.length>1?'s':''}</summary><Lignes>
              {createurs.map((c) => (
                <Ligne key={c.id} avant={<Initiales nom={c.prenom} />} titre={c.prenom}
                  sous={[nomReseau(c.reseau) ?? c.compte, `${c.videosPubliees} vidéo${c.videosPubliees > 1 ? 's' : ''} en ligne`, c.ventes ? `${c.ventes} vente${c.ventes > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')} />
              ))}
            </Lignes></details>
        </Bloc>}
      </Rangee>

      {!chargement && !avecCatalogue && !avecSuivi && !profils.length && !createurs.length &&
        <Vide>Les profils proposés par votre équipe apparaîtront ici.</Vide>}
      {(avecCatalogue || avecSuivi) && <Bloc titre={vue === 'suivi' ? 'Mes choix' : 'Trouver un créateur'} action={avecCatalogue && avecSuivi && bascule}>
        {chargement ? (
          <Vide>Chargement…</Vide>
        ) : vue === 'suivi' ? (
          <>
            {erreurs.suivi && <Erreur texte={erreurs.suivi} onReessayer={() => void charger()} />}
            <SuiviCreateurs suivi={suivi} voir={voir} onRetirer={retirer} />
          </>
        ) : (
          <>
            {erreurs.catalogue && <Erreur texte={erreurs.catalogue} onReessayer={() => void charger()} />}
            {catalogue.length === 0 ? (
              !erreurs.catalogue && <Vide>Aucun créateur disponible pour le moment</Vide>
            ) : (
              <>
                <FiltresCreateurs options={options} filtres={filtres} onFiltres={setFiltres} tri={tri} onTri={setTri} marque={nomMarque} />
                {liste.length === 0 ? (
                  <div>
                    <Vide>Aucun créateur pour ces filtres</Vide>
                    {filtresActifs(filtres) && (
                      <button type="button" onClick={() => setFiltres(FILTRES_VIDES)} className="text-sm font-medium underline underline-offset-4">Effacer les filtres</button>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {liste.map((c) => (
                      <CarteCreateur key={c.id} createur={c} voir={voir} onOuvrir={() => changer('createur', c.id)} />
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </Bloc>}

      {fiche && (
        <FicheCreateur
          key={fiche.id}
          createur={fiche}
          choix={choixDe.get(fiche.id) ?? null}
          voir={voir}
          marque={nomMarque}
          produits={produits}
          onFermer={fermerFiche}
          onChoisir={(produit, note) => choisir(fiche, produit, note)}
          onRetirer={retirer}
        />
      )}
    </>
  );
}

const RESEAU: Record<string, string> = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' };
const nomReseau = (r: string | null) => (r ? RESEAU[r.toLowerCase()] ?? r : null);

function Initiales({ nom }: { nom: string }) {
  const i = nom.split(/\s+/).map((m) => m.charAt(0)).join('').slice(0, 2).toUpperCase();
  return <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-pill bg-inset text-xs font-medium text-ink-muted">{i}</span>;
}

/**
 * La présélection de l'agence pour une vague : on garde ou on écarte,
 * ligne par ligne ; le détail de chaque profil s'ouvre en plein écran.
 * Une fois tout tranché, on envoie la sélection.
 */
function Selection({ profils, onFait }: { profils: Profil[]; onFait: () => Promise<void> }) {
  const [detail, setDetail] = useState(false);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const vague = profils[0]?.campagne;
  const reste = profils.filter((p) => p.choix === null).length;
  const aEnvoyer = profils.length > 0 && reste === 0 && profils.some((p) => p.etape === 'chez_client');

  async function agir(cle: string, geste: () => Promise<void>) {
    setEnCours(cle);
    setErreur(null);
    try { await geste(); await onFait(); } catch (e) { setErreur((e as Error).message); } finally { setEnCours(null); }
  }

  const action = aEnvoyer
    ? <button type="button" disabled={!!enCours} className="rounded-pill bg-ink px-3.5 py-1.5 text-[13px] font-medium text-paper" onClick={() => void agir('envoi', () => bouclerSelection(profils[0].campagneId))}>Envoyer ma sélection</button>
    : profils.length > 0 && <button type="button" className="grid h-8 w-8 place-items-center rounded-pill border border-line text-ink-muted hover:text-ink" onClick={() => setDetail(true)} aria-label="Voir les profils en détail" title="Voir les profils en détail"><Maximize2 className="h-4 w-4" aria-hidden /></button>;

  return (
    <Bloc titre={vague ? `Sélection · ${vague}` : 'Sélection'} action={action || undefined}>
      {erreur && <p role="alert" className="text-sm text-red-ink">{erreur}</p>}
      {profils.length === 0 ? <Vide>Aucune sélection en cours</Vide> : (
        <Lignes>
          {profils.map((p) => {
            const r = p.reseaux[0];
            return (
              <Ligne key={p.participationId} avant={<Initiales nom={p.prenom} />} titre={p.prenom}
                sous={[r ? nomReseau(r.reseau) : null, r?.abonnes ? `${r.abonnes.toLocaleString('fr-FR')} abonnés` : p.abonnes ? `${p.abonnes} abonnés` : null].filter(Boolean).join(' · ') || p.ville}
                fin={p.choix === 'retenu' ? <Etiquette ton="gris">Choisi</Etiquette> : p.choix === 'ecarte' ? <Etiquette ton="gris">Écarté</Etiquette> : (
                  <span className="flex items-center gap-2">
                    <button type="button" disabled={!!enCours} className="grid h-8 w-8 place-items-center rounded-pill border border-line text-ink-muted hover:text-ink" onClick={() => void agir(p.participationId, () => trancherProfil(p.participationId, false))} aria-label={`Écarter ${p.prenom}`} title="Écarter"><X className="h-4 w-4" aria-hidden /></button>
                    <button type="button" disabled={!!enCours} className="rounded-pill border border-line px-3.5 py-1.5 text-[13px]" onClick={() => void agir(p.participationId, () => trancherProfil(p.participationId, true))}>Choisir</button>
                  </span>
                )} />
            );
          })}
        </Lignes>
      )}
      {detail && <Profils profils={profils} onFermer={() => setDetail(false)} onFait={onFait} />}
    </Bloc>
  );
}

function Erreur({ texte, onReessayer }: { texte: string; onReessayer: () => void }) {
  return (
    <p role="alert" className="mb-4 text-sm text-red-ink">
      {texte}{' '}
      <button type="button" className="underline underline-offset-4" onClick={onReessayer}>
        Réessayer
      </button>
    </p>
  );
}
