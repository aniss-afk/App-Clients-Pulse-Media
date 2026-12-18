import assert from 'node:assert/strict';
import { choixMarque, fenetreMarque, panier, rendement, origines, projectionMois } from '../src/pages/AccueilVue';
import type { Tronc, VueEnsemble } from '../src/services/vue';

// Ces tests n'importent aucun client Supabase et ne requièrent pas d'identifiants.
const date = '2028-03-01';
const choix = (q: string) => choixMarque(new URLSearchParams(q));
assert.equal(choix(''), 'jour');
assert.equal(choix('periode=28'), 'quatre');
assert.equal(choix('vue=__proto__'), 'jour');
assert.equal(choix('periode=constructor'), 'jour');
assert.deepEqual(fenetreMarque('jour', date), {debut: date, fin: date, jours: 1});
assert.deepEqual(fenetreMarque('mois', date), {debut: date, fin: date, jours: 1});
assert.deepEqual(fenetreMarque('hier', date), {debut: '2028-02-29', fin: '2028-02-29', jours: 1});
assert.deepEqual(fenetreMarque('semaine', date), {debut: '2028-02-23', fin: '2028-02-29', jours: 7});
assert.deepEqual(fenetreMarque('trois', date), {debut: '2027-12-02', fin: '2028-02-29', jours: 90});

const bilan: Tronc = { jours_ca: 1, ca: 8, commandes: 5, nouveaux_clients: 4, depense: 2 };
assert.equal(panier({...bilan, ca: 0}), 0);
assert.equal(panier({...bilan, commandes: 0}), null);
assert.equal(panier({...bilan, ca: null}), null);
assert.equal(rendement(bilan), 4);
assert.equal(rendement({...bilan, depense: 0}), null);
assert.equal(rendement({...bilan, ca: null}), null);

const v: VueEnsemble = {
  fenetre: fenetreMarque('jour', date), periode: bilan, avant: bilan, stock_faible: [],
  serie: [{date, ca: bilan.ca, ca_avant: null}],
  objectif: {mois: '2028-03', ca_mois: 8, jour: 1, jours_mois: 31, ca_objectif: 100},
  canaux: [
    {canal: 'meta', ca: 6, declare: 99, depense: 2},
    {canal: 'createurs', ca: 2, declare: 8, depense: null},
  ],
  premier_contact: {nouveaux: 4, vus: 3, canaux: [{canal: 'createurs', clients: 1}, {canal: 'google', clients: 2}]},
};
assert.equal(origines(v, false).total.ca, 6);
assert.equal(origines(v, false).total.clients, 2);
assert.equal(origines(v, true).total.ca, 8);
assert.equal(origines(v, true).total.clients, 3);
assert.equal(origines({...v, periode: {...bilan, jours_ca: 0}}, true).dernier, false);
assert.equal(origines({...v, premier_contact: {...v.premier_contact, nouveaux: 7}}, true).premier, false);
assert.equal(origines({...v, canaux: [], premier_contact: {nouveaux: 0, vus: 0, canaux: []}}, false).liste.length, 0);

// Le premier jour en cours ne donne aucun rythme de vente fiable.
assert.equal(projectionMois(v, date), null);
assert.equal(projectionMois(v, '2028-03-02'), 248);
const second = '2028-03-02';
const suivant = {
  ...v, fenetre: fenetreMarque('mois', second),
  serie: [...v.serie, {date: second, ca: 2, ca_avant: null}],
  objectif: {...v.objectif, jour: 2, ca_mois: 10},
};
assert.equal(projectionMois(suivant, second), 248);
assert.equal(projectionMois({...suivant, serie: [{date, ca: null, ca_avant: null}]}, second), null);
console.log('Accueil, périodes, attribution et projections validés.');
