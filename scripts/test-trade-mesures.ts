import assert from 'node:assert/strict';
import test from 'node:test';
import {
  apercuDemande,
  campagnes,
  canalApercu,
  plageTrade,
  mesuresCanaux,
  dansPlage,
  dossiersDuMode,
  bilanLots,
  etatColis,
  etatExpedition,
  jourImporte,
  lotEnCours,
  statutExterne,
  portVendeur,
  totauxDeclares,
  volumeDeclare,
  volumesExternes,
  volumeValide,
  nomVendeur,
  pointTransport,
} from '../src/services/tradeMesures';
import type { Groupe, Jour } from '../src/services/portefeuille';
import type { Fiche, Equipe, Piece } from '../src/services/trade';
import { accesRachats, urlEquipe } from '../src/services/rachats';
import {
  peutExaminer, piecesRequises, referenceValide, reponseVendeur, suiviManquant, verifierOperation, verificationRequise,
} from '../src/services/traitementTrade';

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

const externe: Fiche = {
  id: 'TEST', uid: '1', rev: 1, nom: 'Test', contact: 'test@example.invalid',
  externe: true, etape: 'etiquette', premier: true, lot: '20 à 100 cartes',
  cree: reference, modifie: reference, envoi: {},
  details: { nom: 'Test', cp: '', ville: '', adresse: '', mode: 'indecis', ecart: null, nombre: null, volume: '20-100' },
};

test('Les fourchettes Make comptent des dossiers, sans conversion en quantité de cartes', () => {
  const grand = { ...externe, lot: 'Plus de 500 cartes', details: { ...externe.details, volume: '500+' } };
  const natif = { ...externe, externe: false, lot: '800 cartes', details: { ...externe.details, nombre: 800 } };
  assert.equal(volumeValide(externe), true);
  assert.equal(volumeValide(natif), true);
  assert.equal(volumeValide({ ...externe, externe: false }), false);
  assert.equal(volumeValide({ ...externe, lot: '' }), false);
  assert.equal(volumeDeclare(externe), '20 à 100 cartes');
  assert.equal(volumeDeclare(grand), 'Plus de 500 cartes');
  assert.equal(volumeDeclare(natif), '800 cartes');
  assert.deepEqual([...volumesExternes([externe, grand, natif, grand])], [
    ['20 à 100 cartes', 1], ['Plus de 500 cartes', 2],
  ]);
  assert.equal(bilanLots([externe, grand]).cartes, 0);
  assert.equal(bilanLots([{ ...grand, etape: 'regle' }]).cartes, null);
});

test('Les quantités déclarées restent distinctes des tranches et du comptage après réception', () => {
  const lot = {
    ...externe, lot: '48 cartes · 3 EX · 45 AR',
    details: { ...externe.details, nombre: 48, nb_ex: 3, nb_ar: 45, nb_autres: 0 },
  };
  const natif = { ...lot, externe: false };
  const grand = { ...lot, lot: '501 cartes · 501 EX', details: { ...lot.details, nb_ex: 501, nb_ar: 0, nombre: 501 } };
  const dossiers = [lot, natif, grand, externe, { ...grand, test: true }];
  assert.equal(volumeDeclare(lot), lot.lot);
  assert.equal(volumeDeclare(natif), lot.lot);
  assert.deepEqual(totauxDeclares(dossiers), { cartes: 597, lots: 3 });
  assert.deepEqual([...volumesExternes(dossiers)], [[externe.lot, 1]]);
  assert.equal(bilanLots(dossiers).cartes, 0);
  assert.equal(verifierOperation(grand, { action: 'etiquette', suivi: 'SUIVI-501' }), undefined);
  const petit = { ...natif, etape: 'attente' as const, details: { ...natif.details, nombre: 19, nb_ex: 0, nb_ar: 19 },
    historique: [{ action: 'fiche_prete', etat: 'attente', date: reference }] };
  assert.equal(etatExpedition(petit)?.etat, 'Dépôt attendu');
  assert.equal(portVendeur(externe), false);
  assert.deepEqual(totauxDeclares([{ ...externe, details: { ...externe.details, nombre: 20 } }]), { lots: 0, cartes: 0 });
  assert.equal(suiviManquant({ ...lot, etape: 'attente', details: { ...lot.details, nombre: 10, nb_ex: 10, nb_ar: 0 } }), false);
  assert(verifierOperation({ ...grand, details: { ...grand.details, source: 'direct' } }, { action: 'etiquette', suivi: 'SUIVI-501' }));
  assert.equal(portVendeur({ ...natif, details: { ...natif.details, nombre: 19 } }), true);
  assert.equal(portVendeur({ ...natif, details: { ...natif.details, nombre: 20 } }), false);
});

test('Un import par tranche sans champ nombre ne masque pas les autres dossiers', () => {
  const archive = { ...externe, details: { ...externe.details, source: 'make' } };
  delete archive.details.nombre;
  const lot = { ...externe, details: { ...externe.details, volume: null, nombre: 130, source: 'direct' } };
  const dossiers = [archive, lot, archive, archive];
  assert(dossiers.every(volumeValide));
  assert.deepEqual(totauxDeclares(dossiers), { cartes: 130, lots: 1 });
  assert.equal(volumeDeclare(archive), '20 à 100 cartes');
  assert.equal(portVendeur(archive), false);
  assert.equal(volumeValide({ ...archive, externe: false }), false);
  assert.equal(volumeValide({ ...archive, details: { ...archive.details, source: 'direct' } }), false);
  assert.equal(volumeValide({ ...archive, details: { ...archive.details, nb_ex: 1 } }), false);
  assert.equal(volumeValide({ ...archive, details: { ...archive.details, volume: null } }), false);
  assert.equal(volumeValide({ ...archive, details: { ...archive.details, volume: 'inconnu' } }), false);
  assert.equal(volumeValide({ ...archive, details: { ...archive.details, nb_autres: 5 } }), false);
  for (const volume of ['-20', '20-100', '100-200', '200-500', '500+']) {
    assert(volumeValide({ ...archive, details: { ...archive.details, volume } }));
  }
});

test('Une ancienne demande sans volume reste lisible et ne crée aucun faux colis', () => {
  const ancienne = { ...externe, lot: 'Volume non précisé', details: { ...externe.details, volume: null } };
  assert.equal(volumeValide(ancienne), true);
  assert.equal(volumeDeclare(ancienne), 'Volume non précisé');
  assert.equal(statutExterne(ancienne), 'Demande reçue');
  assert.equal(etatExpedition(ancienne), null);
});

test('Une étiquette Make ne confirme ni la réception par le vendeur, ni le dépôt', () => {
  const suivi: Fiche = {
    ...externe, etape: 'attente', envoi: { aller: 'TEST-1' },
    historique: [{ action: 'etiquette', etat: 'attente', date: reference }],
  };
  assert.equal(statutExterne(suivi), 'Étiquette créée');
  assert.deepEqual(etatExpedition(suivi), { etat: 'Étiquette créée', date: reference, suivi: 'TEST-1' });
  assert.equal(statutExterne({ ...suivi, externe: false }), undefined);
  assert.equal(etatExpedition({ ...suivi, externe: false })?.etat, 'Dépôt attendu');
  assert.equal(statutExterne({ ...suivi, etape: 'transit' }), 'En transit');
  assert.equal(statutExterne({ ...suivi, etape: 'compter' }), 'Colis reçu');
});

test('Les dossiers de test restent exclus des listes, canaux et volumes réels', () => {
  const qa: Fiche = { ...externe, test: true, canal: 'Meta', etape: 'regle' };
  const testDetails = { ...externe, details: { ...externe.details, test: true } };
  const interne = { ...externe, details: { ...externe.details, usage_interne: 'contrôle' } };
  const natif = { ...externe, test: false, externe: false };
  const dossiers = [qa, externe, interne, natif, testDetails];
  assert.deepEqual(dossiersDuMode(dossiers), [externe, natif]);
  assert.deepEqual(dossiersDuMode(dossiers, true), [qa, interne, testDetails]);
  assert.equal(volumesExternes(dossiers).get(externe.lot), 1);
  assert.deepEqual(bilanLots(dossiers).payes, []);
  const pub = campagnes(donnees([{ depense: 21, depenses_par_canal: { meta: 21 } }]), periode('vue=hier'));
  assert.equal(mesuresCanaux(pub, dossiers)[0].leads, null);
});

test('Trois demandes du même vendeur conservent leurs références et leurs propres statuts', () => {
  const lot = (id: string): Fiche => ({ ...externe, uid: id, id, etape: 'attente', envoi: { aller: id } });
  const demandes = [lot('A'), { ...lot('B'), depotDeclare: reference }, { ...lot('C'), etatEtiquette: 'annulee' as const }];
  const dossiers = dossiersDuMode(demandes);
  assert.deepEqual(dossiers.map(d => d.id), ['A', 'B', 'C']);
  assert.deepEqual(dossiers.map(etatColis), ['cree', 'declare', 'annule']);
  assert.equal(etatColis({ ...demandes[1], etatEtiquette: 'suspendue' }), 'verifier');
  assert.equal(etatColis({ ...demandes[1], etatEtiquette: 'annulee' }), 'annule');
  assert.equal(etatColis(externe), 'demande');
  assert.equal(etatColis({ ...externe, etape: 'attente' }), 'verifier');
  assert.equal(etatColis({ ...externe, etape: 'attente', portVendeur: true,
    details: { ...externe.details, source: 'direct', volume: '-20' } }), 'demande');
});

test('Le suivi manquant peut être complété avant réception sans remplacer un suivi', () => {
  const op = { action: 'suivi', suivi: 'TEST-123' } as const;
  for (const etape of ['attente', 'transit'] as const) {
    const dossier = { ...externe, etape };
    assert(suiviManquant(dossier));
    assert.equal(verifierOperation(dossier, op), undefined);
    assert(verifierOperation({ ...dossier, envoi: { aller: 'TEST-456' } }, op));
  }
  assert(verifierOperation(externe, op));
  assert(verifierOperation({ ...externe, etape: 'compter' }, op));
});

test('La publication attend la vérification du vendeur et les opérations financières restent isolées', () => {
  const dossier = { ...externe, etape: 'publier' as const };
  assert.equal(verifierOperation({ ...dossier, lie: false }, { action: 'publier' }), verificationRequise);
  assert.equal(verifierOperation({ ...dossier, lie: true }, { action: 'publier' }), undefined);
  assert.equal(reponseVendeur(dossier), undefined);
  assert.equal(reponseVendeur({ ...dossier, choix: 'cash' }), 'Offre acceptée · Virement');
  assert.equal(reponseVendeur({ ...dossier, choix: 'trade' }), 'Offre acceptée · Carte cadeau');
  assert.equal(reponseVendeur({ ...dossier, choix: 'refus' }), 'Offre refusée');
  for (const d of [externe, { ...externe, test: true }, { ...externe, externe: false }]) {
    assert(verifierOperation(d, { action: 'controle', verifie: true }));
    assert(verifierOperation(d, { action: 'virement', reference: 'TEST-123' }));
    assert(verifierOperation(d, { action: 'credit' }));
  }
});

test('Seuls les responsables habilités peuvent examiner les pièces des dossiers acceptés', () => {
  const agent: Equipe = { role:'finance', justificatifsActifs:true, dossiers:[] };
  const cash: Fiche = { ...externe, lie:true, etape:'controle', choix:'cash' };
  const trade: Fiche = { ...cash, choix:'trade', etape:'regler' };
  assert(peutExaminer(agent, cash));
  assert(peutExaminer({ ...agent,role:'responsable' },trade));
  assert(!peutExaminer({ ...agent,role:'operation' },cash));
  assert(!peutExaminer({ ...agent,justificatifsActifs:false },cash));
  for (const cas of [{test:true}, {lie:false}, {etape:'offre'}, {choix:'refus'}, {etape:'regle'}] as const)
    assert(!peutExaminer(agent, { ...cash, ...cas }));
  const pdf: Piece = {type:'identite', date:'2026-12-19', version:'v1'};
  assert.deepEqual(piecesRequises(cash,[]), ['recto','verso','rib']);
  assert.deepEqual(piecesRequises(cash,[pdf]), ['identite','rib']);
  assert.deepEqual(piecesRequises(trade,[pdf, {...pdf,type:'rib'}]), ['identite']);
  assert(referenceValide('REF-1234'));
  for (const ref of ['ABC', ' ', 'X'.repeat(46), 'ABC123/DEF']) assert(!referenceValide(ref));
});

test('Le suivi multi-colis reste groupé et bloque la réception tant qu’un colis manque', () => {
  const d: Fiche = {
    ...externe,
    etape: 'attente',
    details: { ...externe.details, source: 'direct', nombre: 1200 },
    envoi: { aller: 'SUIVI1', aller_2: 'SUIVI2', aller_3: 'SUIVI3', aller_4: 'SUIVI4' },
    colis: [
      { rang: 1, nombre: 300, poids_g: 620, suivi: 'SUIVI1', etat: 'livre', dernierScanLe: '2026-03-31T12:00:00Z' },
      { rang: 2, nombre: 300, poids_g: 620, suivi: 'SUIVI2', etat: 'depose', scanLe: '2026-03-31T14:00:00Z' },
      { rang: 3, nombre: 300, poids_g: 620, suivi: 'SUIVI3', etat: 'attente', controleLe: '2026-03-31T15:00:00Z' },
      { rang: 4, nombre: 300, poids_g: 620, suivi: 'SUIVI4', etat: 'attente' },
    ],
  };
  const reception = { action: 'reception', fiche: true } as const;
  const lot = lotEnCours(d)!;
  assert.equal(etatColis(d), 'transit');
  assert.equal(etatColis({ ...d, colis: d.colis!.map(c => ({ ...c, etat: 'annule' })) }), 'annule');
  assert.deepEqual([lot.total, lot.livres, lot.transit, lot.attente, lot.anomalies, lot.complet], [4, 1, 1, 2, 0, false]);
  assert.deepEqual(etatExpedition(d), { date: '2026-03-31T14:00:00Z', etat: '1 livré sur 4', suivi: '4 colis' });
  assert.equal(suiviManquant({ ...d, envoi: {} }), false);
  assert(verifierOperation(d, {action: 'depot'}));
  assert(verifierOperation(d, reception));
  for (const etat of ['annule', 'inconnu', undefined] as const) {
    const incomplet = { ...d, depotDeclare: reference, colis: d.colis!.map(c => c.rang === 4 ? { ...c, etat } : c) };
    assert.equal(lotEnCours(incomplet)?.anomalies, 1);
    assert.equal(etatColis(incomplet), 'verifier');
    assert.equal(etatExpedition(incomplet)?.etat, 'Suivi à vérifier');
    assert(verifierOperation(incomplet, reception));
  }
  const livre: Fiche = { ...d, etape: 'transit', colis: d.colis!.map(c => ({ ...c, etat: 'livre' })) };
  assert.equal(etatExpedition(livre)?.etat, 'Réception à confirmer');
  assert.equal(etatColis(livre), 'livre');
  assert.equal(verifierOperation(livre, reception), undefined);
  const recu: Fiche = { ...livre, etape: 'compter', recu: '2026-04-01T10:00:00Z' };
  assert.equal(lotEnCours(recu), undefined);
  assert.equal(etatColis(recu), 'recu');
  assert.equal(etatExpedition(recu)?.etat, 'Reçu');
  for (const colis of [d.colis!.slice(0, 1), d.colis!.map(c => ({ ...c, etat: undefined }))]) {
    const ancien = { ...d, colis };
    assert.equal(lotEnCours(ancien), undefined);
    assert.equal(verifierOperation(ancien, reception), undefined);
  }
});

test('Les tranches du site préservent les quantités inconnues et les frais des petits lots', () => {
  const tranche: Fiche = { ...externe, lot: '501 à 1 000 cartes',
    details: { ...externe.details, source: 'direct', volume: '501-1000' } };
  const petit = { ...tranche, portVendeur: true, lot: 'Moins de 20 cartes',
    details: { ...tranche.details, volume: '-20' } };
  const exact = { ...tranche, lot: '3 000 cartes', nombreDeclare: 3000,
    details: { ...tranche.details, volume: null, nombre: 3000 } };
  assert.equal(volumeValide(tranche), true);
  assert.equal(volumeDeclare(tranche), '501 à 1 000 cartes');
  assert.equal(portVendeur(petit), true);
  assert.equal(portVendeur({ ...petit, portVendeur: undefined }), false);
  assert.equal(portVendeur({ ...tranche, portVendeur: true }), false);
  assert.equal(suiviManquant({ ...petit, etape: 'attente' }), false);
  assert.deepEqual(totauxDeclares([tranche, petit]), { lots: 0, cartes: 0 });
  assert.deepEqual(totauxDeclares([tranche, petit, exact]), { lots: 1, cartes: 3000 });
});

test('Le nom affiché reste celui du dossier et une adresse ne sert jamais à deviner un patronyme', () => {
  const ancien = { ...externe, nom: 'Vendeur', details: { ...externe.details, source: 'make', nom: 'Vendeur' } };
  assert.equal(nomVendeur(ancien), ancien.contact);
  assert.equal(nomVendeur({ ...ancien, details: { ...ancien.details, nomEquipe: '  Ana  Dupont  ' } }), 'Ana Dupont');
  const details = { ...ancien.details, source: 'direct', prenom: '  Sam  ', nom: 'Laurent', nomEquipe: 'Autre nom' };
  assert.equal(nomVendeur({ ...ancien, details }), 'Sam Laurent');
  assert.equal(nomVendeur({ ...ancien, details: { ...details, nom: 'Sam Laurent' } }), 'Sam Laurent');
  assert.equal(nomVendeur({ ...ancien, contact: '' }), ancien.id);
});

test('Date seule pour un import à minuit exact à Paris, en hiver et en été', () => {
  for (const source of ['make', 'notification', 'shopify']) {
    const f = { ...externe, details: { ...externe.details, source }, cree: '2026-12-21T23:00:00.000Z' };
    assert.equal(jourImporte(f), '2026-12-22');
    assert.equal(jourImporte({ ...f, cree: '2026-07-14T22:00:00Z' }), '2026-07-15');
    assert.equal(jourImporte({ ...f, cree: '2026-07-15T00:00:00+02:00' }), '2026-07-15');
    assert.equal(jourImporte({ ...f, externe: false }), undefined);
    for (const cree of ['2026-12-22T00:00:00Z', '2026-12-21T23:00:01Z', '2026-12-21T23:00:00.000001Z'])
      assert.equal(jourImporte({ ...f, cree }), undefined);
  }
  for (const source of ['direct', undefined, 'inconnue'])
    assert.equal(jourImporte({ ...externe, details: { ...externe.details, source },
      cree: '2026-12-21T23:00:00Z' }), undefined);
});

test('Le journal conserve les heures hors import et les scans, même à minuit', () => {
  const d = { ...externe, cree: '2026-12-21T23:00:00Z', details: { ...externe.details, source: 'make' } };
  for (const action of ['demande', 'etiquette', 'depot', 'reception']) {
    assert.equal(jourImporte(d, '2026-12-22T00:00:00+01:00', action), '2026-12-22');
    assert.equal(jourImporte(d, '2026-12-22T23:00:00Z', action), undefined);
    assert.equal(jourImporte(d, '2026-12-21T23:00:00.100Z', action), undefined);
  }
  for (const action of ['livraison_transporteur', 'depot_declare', 'comptage', 'etiquette_recue'])
    assert.equal(jourImporte(d, d.cree, action), undefined);
});

test('Aperçu de la demande, tranche ou quantité déclarée, jamais la borne de transport', () => {
  const tranche = { ...externe, details: { ...externe.details, source: 'direct', nombre: 20, mode: 'cash' } };
  assert.deepEqual(apercuDemande(tranche), {
    nom: 'Test', volume: '20 à 100 cartes', canal: undefined, preference: 'Cash',
  });
  const lot = { ...externe, lot: '48 cartes · 3 EX · 45 AR', nombreDeclare: 48,
    details: { ...externe.details, volume: null, nombre: 48, nb_ex: 3, nb_ar: 45, mode: 'trade' } };
  assert.equal(apercuDemande(lot).volume, '48 cartes');
  assert.equal(apercuDemande(lot).preference, 'Trade');
  assert.equal(volumeDeclare(lot), lot.lot);
  assert.equal(apercuDemande({ ...lot, nombreDeclare: 1248 }).volume.replace(/\s/g, ' '), '1 248 cartes');
  assert.equal(apercuDemande(externe).preference, undefined);
});

test('Aperçu de la demande, aucun canal déduit du formulaire ou d’un libellé inconnu', () => {
  assert.equal(apercuDemande({ ...externe, details: { ...externe.details, source: 'direct' } }).canal, undefined);
  assert.equal(canalApercu(' META '), 'Meta');
  assert.equal(canalApercu('seo'), 'Recherche naturelle');
  for (const valeur of [undefined, '', 'non_identifie', 'autre', 'make', 'shopify', externe.contact])
    assert.equal(canalApercu(valeur), undefined);
});

test('Aperçu de la demande, les coordonnées de secours restent dans Contact', () => {
  for (const nom of [externe.contact, 'camille@example.invalid', '06 00 00 00 00', 'Vendeur', externe.id])
    assert.equal(apercuDemande({ ...externe, nom }).nom, undefined);
  assert.equal(apercuDemande({ ...externe, nom: 'Ève Martin' }).nom, 'Ève Martin');
});

test('Le dernier mouvement physique reste associé au bon suivi sans annoncer de date de livraison', () => {
  const suivi = 'ABCDEF012';
  const base = { ...externe, etape: 'transit' as const, envoi: { aller: suivi } };
  const colis = (phase: string, numero = suivi) => ({ ...base, details: {
    ...base.details, pointTransport: { phase, date: reference, suivi: numero },
  } });
  assert.equal(pointTransport(colis('dropped'))?.etat, 'Colis déposé');
  assert.equal(etatColis(colis('dropped')), 'depose');
  assert.equal(etatColis(colis('accepted')), 'pris');
  assert.equal(etatColis(colis('accepted', 'AUTRE')), 'transit');
  assert.equal(etatColis(colis('delivered')), 'transit');
  assert.equal(etatColis({ ...base, details: { ...base.details,
    pointTransport: { phase: 'accepted', date: 'inconnue', suivi } } }), 'transit');
  assert.equal(pointTransport(colis('sorted'))?.date, reference);
  assert.equal(etatExpedition(colis('in_transit'))?.etat, 'En acheminement');
  assert.equal(pointTransport(colis('in_delivery'))?.etat, 'En cours de livraison');
  assert.equal(pointTransport(colis('autre')), undefined);
  assert.equal(pointTransport(colis('sorted', 'AUTRE')), undefined);
  assert.equal(pointTransport(colis('delivered')), undefined);
  const livre = { ...colis('delivered'), envoi: { aller: suivi, transport: 'Livré · réception à confirmer' } };
  assert.equal(pointTransport(livre)?.etat, 'Livré · réception à confirmer');
  assert.equal(etatColis(livre), 'livre');
  assert.equal(etatColis({ ...livre, recu: reference }), 'recu');
  const archive = { ...base, envoi: livre.envoi, historique: [{action: 'livraison_transporteur', date: reference, etat: 'transit'}] };
  assert.equal(pointTransport(archive)?.etat, 'Livré · réception à confirmer');
  assert.equal(pointTransport(archive)?.date, undefined);
  assert.equal(etatExpedition(archive)?.date, reference);
  assert.equal(pointTransport({ ...livre, recu: reference }), undefined);
  assert.equal(pointTransport({ ...livre, etape: 'compter' }), undefined);
  assert.equal(pointTransport({ ...livre, etatEtiquette: 'annulee' }), undefined);
});
