import { FormEvent, useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { OUTILS, Outil, OutilMarque, lienShopifySur, lireOutils, renseignerOutil } from '../services/vue';
import { Bloc, CHAMP, Etiquette, Titre, Vide } from '../ui/qg';
import { cn } from '../lib';

/**
 * Vos outils : ceux que l'agence a demandés à l'invitation, et eux
 * seuls. Pour chacun, la marque donne l'identifiant du compte (jamais
 * un mot de passe ni une clé) ; l'agence relie ensuite le compte depuis
 * le QG et l'outil passe à « relié ». « Plus tard » ne bloque rien.
 */
export function Outils() {
  const [outils, setOutils] = useState<OutilMarque[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const relire = () => lireOutils().then(setOutils).catch((e) => setErreur((e as Error).message));
  useEffect(() => { void relire(); }, []);

  return (
    <>
      <Titre titre="Vos outils" />
      <Bloc titre="À relier">
        {erreur && <p role="alert" className="text-sm text-red-ink">{erreur}</p>}
        {outils === null ? <Vide>Chargement</Vide> : outils.length === 0 ? <Vide>Aucun outil demandé pour le moment</Vide> : (
          <ListeOutils outils={outils} onChange={relire} />
        )}
      </Bloc>
    </>
  );
}

/** La liste, partagée avec la dernière étape de l'inscription. */
export function ListeOutils({ outils, onChange }: { outils: OutilMarque[]; onChange: () => void }) {
  const [ouvert, setOuvert] = useState<Outil | null>(null);
  return (
    <div className="flex flex-col divide-y divide-line">
      {outils.map((o) => (
        <LigneOutil key={o.outil} o={o} ouvert={ouvert === o.outil} onOuvrir={() => setOuvert(ouvert === o.outil ? null : o.outil)} onFait={() => { setOuvert(null); onChange(); }} />
      ))}
    </div>
  );
}

function LigneOutil({ o, ouvert, onOuvrir, onFait }: { o: OutilMarque; ouvert: boolean; onOuvrir: () => void; onFait: () => void }) {
  const def = OUTILS[o.outil];
  const [valeur, setValeur] = useState(o.identifiant ?? '');
  const [enCours, setEnCours] = useState(false);
  const [faute, setFaute] = useState<string | null>(null);

  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    setFaute(null);
    if (def.champ && !valeur.trim()) return setFaute(`Indiquez ${def.champ.toLowerCase()}.`);
    setEnCours(true);
    try {
      await renseignerOutil(o.outil, def.champ ? valeur.trim() : null);
      onFait();
    } catch (err) {
      setFaute((err as Error).message);
    } finally {
      setEnCours(false);
    }
  };
  const plusTard = async () => {
    setEnCours(true);
    try { await renseignerOutil(o.outil, null, true); onFait(); } catch (err) { setFaute((err as Error).message); } finally { setEnCours(false); }
  };

  /* Shopify : la marque installe l'app préparée pour sa boutique ; sans lien, l'agence s'en occupe. */
  const lienShopify = o.outil === 'shopify' ? lienShopifySur(o.lien) : null;
  const etat = o.etat === 'relie'
    ? <span title="Relié" aria-label={`${def.nom} relié`} className="grid h-[34px] w-[34px] place-items-center rounded-pill bg-inset"><Check className="h-4 w-4" strokeWidth={2.4} aria-hidden /></span>
    : o.etat === 'envoye'
      ? <Etiquette ton="gris">Envoyé à l’agence</Etiquette>
      : o.outil === 'shopify'
        ? (lienShopify
          ? <a href={lienShopify} target="_blank" rel="noopener noreferrer" className="rounded-pill bg-ink px-3.5 py-1.5 text-sm text-paper">Relier ma boutique</a>
          : <Etiquette ton="gris">On s’en occupe</Etiquette>)
      : <button type="button" onClick={onOuvrir} className={cn('rounded-pill border px-3.5 py-1.5 text-sm', ouvert ? 'border-ink bg-ink text-paper' : 'border-line bg-paper')}>{def.champ ? 'Relier' : 'C’est fait'}</button>;

  return (
    <div className="py-3 first:pt-1">
      <div className="flex items-center gap-3">
        <span className="grid h-9 w-9 flex-none place-items-center rounded-[10px] bg-ink text-[13px] font-bold text-paper">{def.lettre}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{def.nom}</span>
          <span className="block text-sm text-ink-faint">{o.outil === 'shopify' && o.etat !== 'relie' && !lienShopify ? 'Nous préparons le lien d’installation de votre boutique' : o.etat === 'envoye' && o.identifiant ? o.identifiant : def.detail}</span>
        </span>
        <span className="flex flex-none items-center gap-2">
          {o.etat === 'plus_tard' && !ouvert && <Etiquette ton="orange">Plus tard</Etiquette>}
          {etat}
        </span>
      </div>
      {ouvert && (
        <form onSubmit={envoyer} className="mt-3 flex flex-wrap items-center gap-2 pl-12">
          {def.champ ? (
            <label className="min-w-[220px] flex-1">
              <span className="sr-only">{def.champ}</span>
              <input autoFocus value={valeur} onChange={(e) => setValeur(e.target.value)} placeholder={def.exemple} aria-label={def.champ} className={CHAMP} />
            </label>
          ) : (
            <span className="flex-1 text-sm text-ink-muted">{def.detail}</span>
          )}
          <button type="button" onClick={() => void plusTard()} disabled={enCours} className="text-sm text-ink-muted underline underline-offset-2">Plus tard</button>
          <button type="submit" disabled={enCours} className="inline-flex items-center gap-2 rounded-pill bg-ink px-4 py-2 text-sm text-paper disabled:opacity-60">
            {enCours && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}Envoyer
          </button>
          {faute && <p role="alert" className="w-full text-sm text-red-ink">{faute}</p>}
        </form>
      )}
    </div>
  );
}
