import assert from 'node:assert/strict';
import test from 'node:test';
import {
  campagnes,
  plageTrade,
  mesuresCanaux,
  dansPlage,
  bilanLots,
  etatExpedition,
} from '../src/services/tradeMesures';
import type { Groupe, Jour } from '../src/services/portefeuille';
import type { Fiche } from '../src/services/trade';
import { accesRachats, urlEquipe } from '../src/services/rachats';

test('Dossiers exige le bon titulaire, les deux options et le service Pulse de production', () => {
  const titulaire = 'ef878789-580e-41b0-abfe-c7928b525ea3';
  const origine = 'https://app.bypulsemedia.fr';
  const service = 'https://cnyjtqbjzzgblmxqcbzw.supabase.co';
  const d = { multimarque: true, rachats: true };
  assert.equal(urlEquipe, service + '/functions/v1/toc-vendeurs/api/equipe');
  assert.equal(accesRachats(titulaire, d, origine, undefined, 'production'), true);
  assert.equal(accesRachats(titulaire, d, origine, service + '/', 'production'), true);
  assert.equal(accesRachats(null, d, origine, service, 'production'), false);
  assert.equal(accesRachats('autre', d, origine, service, 'production'), false);
  assert.equal(accesRachats(titulaire, { ...d, rachats: false }, origine, service, 'production'), false);
  assert.equal(accesRachats(titulaire, { ...d, multimarque: false }, origine, service, 'production'), false);
  assert.equal(accesRachats(titulaire, d, origine, service, 'maquette'), false);
  assert.equal(accesRachats(titulaire, d, 'https://app.tradeorcash.fr', service, 'production'), false);
  assert.equal(accesRachats(titulaire, d, origine, service + '.example.org', 'production'), false);
});

const reference = '2026-03-30';
const periode = (p: string) => plageTrade(new URLSearchParams(p), reference, true);
function donnees(jours: Partial<Jour>[]): Groupe {
  return {
    date: reference,
    marques: [
      {
        nom: 'A',
        sync: null,
        jours: [
          { date: '2026-03-29', provisoire: false, ca: 100, commandes: 3, sessions: 5000, depense: 444 },
        ],
      },
      {
        nom: 'B',
        sync: null,
        jours: jours.map((j) => ({
          date: '2026-03-29',
          ca: null,
          commandes: null,
          provisoire: false,
          depense: null,
          ...j,
        })),
      },
    ],
  };
}

test('Une fenêtre de 28 jours se termine hier, mois et journée incluent le jour en cours', () => {
  assert.deepEqual(periode('periode=28'), periode('vue=quatre'));
  assert.equal(periode('periode=28').du, '2026-03-02');
  assert.equal(periode('periode=28').au, '2026-03-29');
  assert.equal(periode('vue=mois').du, '2026-03-01');
  assert.equal(periode('vue=mois').au, reference);
  assert.equal(periode('vue=jour').au, reference);
  assert.equal(dansPlage(periode('vue=hier'), '2026-03-29T21:59:59Z'), true);
  assert.equal(dansPlage(periode('vue=hier'), '2026-03-29T22:00:00Z'), false);
});
test('Les arrivées du pixel ne deviennent ni des sessions ni des leads et restent isolées de la marque principale', () => {
  const pub = campagnes(
    donnees([
      { arrivees_par_canal: { direct: 2, meta: 7 } },
      { date: '2026-03-28', sessions: 4, arrivees_par_canal: { meta: 1, email: 0 } },
    ]),
    periode('periode=7'),
  );
  assert.deepEqual(
    [pub.arrivees, pub.sessions, pub.depense, pub.joursArrivees, pub.joursSessions],
    [10, 4, null, 2, 1],
  );
  assert.equal(pub.jours[0].arrivees, null);
  const lignes = mesuresCanaux(pub, []);
  assert.equal(lignes.find((c) => c.nom === 'Meta')?.arrivees, 8);
  assert.equal(lignes.find((c) => c.nom === 'E-mail')?.arrivees, 0);
  assert(lignes.every((c) => c.leads === null && c.cpl === null && c.cac === null && c.filtre === null));
});
test('Aucun coût par lead pour un canal dont la couverture de dépenses est incomplète', () => {
  const base = donnees([{ depense: 21, depenses_par_canal: { meta: 21 } }]);
  const f = { canal: 'Meta', etape: 'attente' } as Fiche;
  assert.equal(mesuresCanaux(campagnes(base, periode('periode=7')), [f])[0].cpl, null);
  assert.equal(mesuresCanaux(campagnes(base, periode('vue=hier')), [f])[0].cpl, 21);
  base.marques[1].jours[0].depense = 30;
  assert.equal(campagnes(base, periode('vue=hier')).canaux.size, 0);
});
test('Seuls les lots réglés et les cartes réellement retenues entrent dans le bilan', () => {
  const f = {
    etape: 'regle',
    choix: 'cash',
    premier: true,
    offre: {
      cash: 800,
      trade: 1000,
      lignes: [
        { nombre: 10, cote: 100, etat: 'EX', type: 'cote' },
        { nombre: 2, type: 'exclu', etat: 'EX' },
        { nombre: 7, type: 'fixe', etat: 'GD' },
      ],
    },
  } as Fiche;
  const b = bilanLots([f, { ...f, etape: 'offre' }]);
  assert.deepEqual([b.cartes, b.virements, b.avoirs, b.premieres, b.etats.get('EX')], [10, 8, 0, null, 10]);
});
test('Un dépôt déclaré reste distinct d’un envoi confirmé', () => {
  const f: Fiche = {
    id: 'TC-1',
    uid: '1',
    nom: 'Test',
    etape: 'attente',
    lot: '20 cartes',
    rev: 1,
    premier: true,
    modifie: reference,
    cree: reference,
    contact: 'test@example.invalid',
    details: { nom: 'Test', cp: '', ville: '', adresse: '', ecart: 'renvoi', mode: 'trade', nombre: 20 },
    depotDeclare: reference,
    envoi: { aller: 'SUIVI' },
  };
  assert.equal(etatExpedition(f)?.etat, 'Dépôt déclaré');
  f.historique = [{ action: 'depot', date: reference, etat: 'transit' }];
  assert.equal(etatExpedition(f)?.etat, 'En transit');
});
