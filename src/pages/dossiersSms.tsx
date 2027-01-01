import { useEffect, useState } from 'react';
import type { Fiche, SuiviSMS as Suivi } from '../services/trade';
import { date } from './dossiersMetier';

const rappels: Record<string, string> = { sms2: '2e jour', sms4: '4e jour', sms10: '10e jour' };
const nombre = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const COURT = 6, CREDIT_BAS = 20, RELIRE = 120000;

function etat(e: Suivi['envois'][number], service: Suivi['service']) {
  if (!e.envoye) return 'Envoi incertain';
  if (e.reception === 'recu') return 'Reçu';
  if (e.reception === 'attente') return 'En cours de livraison';
  if (e.reception === 'echec') return 'Pas reçu' + (e.cause ? ' : ' + e.cause : '');
  return service === 'ok' ? 'Pas trouvé chez OVHcloud' : 'Envoyé';
}

// Suivi des SMS de rappel, sans avoir à ouvrir OVHcloud. Lecture seule.
export function SuiviSMS({ lire, ds, ouvrir }: {
  lire: (signal: AbortSignal) => Promise<Suivi | null>;
  ds: Fiche[];
  ouvrir: (d: Fiche) => void;
}) {
  const [x, changer] = useState<Suivi | null>(null);
  const [erreur, signaler] = useState(false);
  const [ouvert, deplier] = useState(false);
  const [tout, montrer] = useState(false);
  useEffect(() => {
    let requete: AbortController | undefined;
    const relire = async () => {
      if (document.hidden) return;
      requete?.abort();
      const r = (requete = new AbortController());
      const delai = window.setTimeout(() => r.abort(), 15000);
      try {
        const suivi = await lire(r.signal);
        if (requete !== r) return;
        changer(suivi);
        signaler(false);
      } catch {
        if (requete === r) signaler(true);
      } finally {
        window.clearTimeout(delai);
      }
    };
    void relire();
    const timer = window.setInterval(relire, RELIRE);
    return () => {
      window.clearInterval(timer);
      const r = requete;
      requete = undefined;
      r?.abort();
    };
  }, [lire]);

  if (!x) return erreur ? (
    <section className="df-bilan" aria-label="SMS de rappel">
      <b>SMS de rappel</b>
      <small>Suivi momentanément indisponible, nouvel essai automatique.</small>
    </section>
  ) : null;
  const compte = (r: string) => x.envois.filter((e) => e.reception === r).length;
  const recus = compte('recu'), echecs = compte('echec'), enCours = compte('attente');
  const bas = x.credits !== null && x.credits < CREDIT_BAS;
  const lien = (uid: string | null, sinon: string) => {
    const d = ds.find((f) => f.uid === uid);
    return d ? <button className="df-text" type="button" onClick={() => ouvrir(d)}>{d.nom}</button> : <span>{sinon}</span>;
  };
  return (
    <section className="df-bilan df-sms" aria-label="SMS de rappel">
      <b>SMS de rappel</b>
      <ul>
        {!x.actif && <li className="df-sms-alerte">Coupés</li>}
        <li>Envoyés <b>{x.total}</b></li>
        {x.service === 'ok' && <>
          <li>Reçus <b>{recus}</b></li>
          {echecs > 0 && <li>Pas reçus <b>{echecs}</b></li>}
          {enCours > 0 && <li>En cours <b>{enCours}</b></li>}
          {x.reponses.length > 0 && <li>Réponses <b>{x.reponses.length}</b></li>}
        </>}
        <li>Sur 24 h <b>{x.jour}{x.max > 0 && ' sur ' + x.max}</b></li>
        {x.credits !== null && <li className={bas ? 'df-sms-alerte' : undefined}>
          {bas ? 'Crédit bas, à recharger' : 'Crédit restant'} <b>{nombre.format(x.credits)}</b>
        </li>}
        {x.service === 'absent' && <li>Réception et crédit : accès OVHcloud à relier</li>}
        {x.service === 'acces' && <li className="df-sms-alerte">OVHcloud refuse la clé de lecture</li>}
        {erreur && <li>Chiffres de la dernière lecture</li>}
        {x.service === 'indisponible' && <li>OVHcloud ne répond pas, nouvel essai automatique</li>}
      </ul>
      <button className="df-text" type="button" aria-expanded={ouvert} onClick={() => deplier(!ouvert)}>
        {ouvert ? 'Masquer le détail' : 'Voir le détail'}
      </button>
      {ouvert && (
        <div className="df-sms-detail">
          <p>
            {x.attente > 0
              ? `Jusqu’à ${x.attente} SMS en attente${x.prochain ? ', le prochain vers le ' + date(x.prochain) : ''}. Un colis déposé entre-temps annule le sien.`
              : 'Aucun SMS en attente.'}
          </p>
          {x.reponses.length > 0 && <>
            <h4>Réponses des vendeurs</h4>
            <ul>{x.reponses.map((r, i) => (
              <li key={i}>{lien(r.dossier, 'Numéro sans dossier')}<small>{date(r.date)}</small><p>« {r.texte} »</p></li>
            ))}</ul>
          </>}
          {x.envois.length > 0 && <>
            <h4>Derniers envois</h4>
            <ul>{x.envois.slice(0, tout ? undefined : COURT).map((e) => (
              <li key={e.dossier + e.rappel}>
                {lien(e.dossier, 'Dossier non affiché')}
                <small>{rappels[e.rappel] ?? 'Rappel'}, {date(e.date)}</small>
                <span className={!e.envoye || e.reception === 'echec' ? 'df-sms-alerte' : undefined}>{etat(e, x.service)}</span>
              </li>
            ))}</ul>
            {x.envois.length > COURT && <button className="df-text" type="button" onClick={() => montrer(!tout)}>
              {tout ? 'Voir moins' : 'Voir les ' + x.envois.length + ' envois'}
            </button>}
          </>}
        </div>
      )}
    </section>
  );
}
