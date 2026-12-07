import assert from 'node:assert/strict';
import {
  abrege, filtrer, FILTRES_VIDES, lireCatalogue, lireSuivi, noteSuivi, optionsFiltres, phraseRaisons,
  quand, raisonPrincipale, raisonsContre, raisonsPour, rangEtape, rythme, tailleDe, taux, trier,
  type ChoixSuivi,
} from '../src/services/catalogue';

let n = 0;
function test(titre: string, verifier: () => void) { verifier(); n++; console.log(`✓ ${titre}`); }

/* Une ligne telle que la renvoie catalogue_marque() avant validation : noms inventés. */
const ligne = (x: Record<string, unknown> = {}) => ({
  creator_id: 'c1', prenom: 'Atelier Brindille', ville: 'Nantes', bio: 'Je chine et je restaure.',
  photo: 'https://cnyjtqbjzzgblmxqcbzw.supabase.co/storage/v1/object/public/profils/c1/photo.jpg?v=1',
  univers: ['Déco', 'Art'], langues: ['français'], formats: ['Avant / après', 'Voix off', 'Avant / après'],
  reseaux: [
    { reseau: 'tiktok', abonnes: 300, verifie: false, engagement: 4.5, handle: null, url: null },
    { reseau: 'instagram', abonnes: 1600, verifie: true, engagement: null, handle: null, url: null },
  ],
  exemples: [{ reseau: 'tiktok', vignette: null, url: null }],
  instagram: {
    handle: null, abonnes: 1650, taux_engagement: 0.0963, vues_moyennes: 4656, posts_par_semaine: 2.6,
    photo: 'ig/0b6f/photo.jpg',
    meilleurs: [
      { image: 'ig/0b6f/1.jpg', vues: 19966, likes: 562, reel: true, lien: null },
      { image: null, vues: null, likes: 47, reel: false, lien: null },
      { image: 'https://exemple.invalid/ancienne-adresse.jpg', vues: 5815, likes: 188, reel: true, lien: null },
      { image: 'ig/0b6f/4.jpg', vues: 10, likes: 1, reel: false, lien: null },
    ],
    themes: ['rénovation', 'chine'], formats: ['Vlog'], langue: 'français', resume: null, releve_le: '2026-11-19T10:00:00Z',
  },
  score: 77,
  raisons: [
    { texte: 'Taille dans la cible', points: 15 },
    { texte: 'Ses posts parlent de déco', points: 30 },
    { texte: 'Engagement inconnu', points: 0 },
    { texte: 'Collaboration sans mention « Publicité »', points: -10 },
  ],
  mon_choix: null,
  ...x,
});

test('Une ligne du catalogue : chiffres du relevé, photo choisie, trois contenus, pas de compte', () => {
  const [c] = lireCatalogue([ligne()]);
  assert.equal(c.id, 'c1');
  assert.equal(c.prenom, 'Atelier Brindille');
  assert.equal(c.abonnes, 1650);
  assert.equal(c.engagement, 0.0963);
  assert.equal(c.vuesMoyennes, 4656);
  assert.equal(c.rythme, 2.6);
  assert.equal(c.compte, null);
  /* Sa photo de profil passe avant celle d'Instagram. */
  assert.match(c.photo ?? '', /^https:\/\/.*\/profils\//);
  assert.deepEqual(c.formats, ['Avant / après', 'Voix off']);
  assert.deepEqual(c.themes, ['rénovation', 'chine']);
  assert.equal(c.contenus.length, 3);
  assert.deepEqual(c.contenus.map((x) => x.image), ['ig/0b6f/1.jpg', null, 'https://exemple.invalid/ancienne-adresse.jpg']);
  assert.equal(c.contenus[0].reel, true);
  assert.deepEqual(c.reseaux.map((r) => [r.reseau, r.engagement]), [['tiktok', 0.045], ['instagram', null]]);
  assert.equal(c.monChoix, null);
});

test('Rien d’autre que les clés connues : un champ privé glissé dans la ligne ne ressort pas', () => {
  const [c] = lireCatalogue([ligne({ email: 'prive@exemple.invalid', telephone: '0600000000', adresse: '1 rue X', date_naissance: '1990-01-01' })]);
  const json = JSON.stringify(c);
  for (const mot of ['prive@exemple.invalid', '0600000000', '1 rue X', '1990-01-01', 'email', 'telephone', 'date_naissance']) {
    assert.ok(!json.includes(mot), `${mot} ne doit pas sortir`);
  }
});

test('Après validation, le compte et les liens des posts arrivent ; une image d’un autre bucket est écartée', () => {
  const ig = { ...ligne().instagram, handle: 'atelier.brindille', meilleurs: [{ image: 'ig/atelier.brindille/1.jpg', vues: 1, likes: 1, reel: false, lien: 'https://www.instagram.com/p/x/' }] };
  const [c] = lireCatalogue([ligne({ instagram: ig, photo: 'profils/c1/photo.jpg', mon_choix: 'validee' })]);
  assert.equal(c.compte, 'atelier.brindille');
  assert.equal(c.contenus[0].lien, 'https://www.instagram.com/p/x/');
  /* Un chemin hors `ig/` ne se signe pas pour une marque : on prend la photo d'Instagram. */
  assert.equal(c.photo, 'ig/0b6f/photo.jpg');
  assert.equal(c.monChoix, 'validee');
});

test('Sans relevé Instagram : le plus gros réseau donne les chiffres, les exemples font les contenus', () => {
  const [c] = lireCatalogue([ligne({
    instagram: null,
    photo: null,
    exemples: [{ reseau: 'tiktok', vignette: 'https://exemple.invalid/v.jpg', url: null }, { reseau: 'youtube', vignette: null, url: null }],
  })]);
  assert.equal(c.abonnes, 1600);
  assert.equal(c.engagement, null);
  assert.equal(c.vuesMoyennes, null);
  assert.equal(c.photo, null);
  assert.deepEqual(c.contenus.map((x) => x.image), ['https://exemple.invalid/v.jpg']);
  assert.deepEqual(c.themes, []);
});

test('Lignes abîmées : nulles, sans identifiant, statut inconnu', () => {
  assert.deepEqual(lireCatalogue(null), []);
  assert.deepEqual(lireCatalogue([null, 3, { prenom: 'Sans id' }]), []);
  const [c] = lireCatalogue([{ creator_id: 'c9', prenom: 'Minimal', univers: null, reseaux: 'x', raisons: [{ texte: '', points: 3 }], mon_choix: 'annulee', score: null }]);
  assert.deepEqual(c.univers, []);
  assert.deepEqual(c.reseaux, []);
  assert.deepEqual(c.raisons, []);
  assert.equal(c.monChoix, null);
  assert.equal(c.score, null);
});

test('Raisons : les plus fortes d’abord, les négatives à part, une phrase', () => {
  const [c] = lireCatalogue([ligne()]);
  assert.equal(raisonPrincipale(c.raisons), 'Ses posts parlent de déco');
  assert.deepEqual(raisonsPour(c.raisons), ['Ses posts parlent de déco', 'Taille dans la cible']);
  assert.deepEqual(raisonsContre(c.raisons), ['Collaboration sans mention « Publicité »']);
  assert.equal(phraseRaisons(raisonsPour(c.raisons)), 'Ses posts parlent de déco · taille dans la cible');
});

test('Chiffres en français, avec leur décimale', () => {
  assert.equal(abrege(893), '893');
  assert.equal(abrege(1600), '1,6 k');
  assert.equal(abrege(20_000), '20 k');
  assert.equal(abrege(250_400), '250 k');
  assert.equal(abrege(1_250_000), '1,3 M');
  assert.equal(abrege(null), '—');
  assert.equal(taux(0.096), '9,6 %');
  assert.equal(taux(null), '—');
  assert.equal(rythme(2.3), '2,3/sem.');
});

test('Filtres : un des choix par critère, tous les critères ; tri du plus fort, inconnus en dernier', () => {
  const liste = lireCatalogue([
    ligne({ creator_id: 'a', prenom: 'A', score: 60, univers: ['Déco'], formats: ['Vlog'] }),
    ligne({ creator_id: 'b', prenom: 'B', score: null, univers: ['Art'], formats: ['Voix off'], instagram: { ...ligne().instagram, abonnes: 25_000 } }),
    ligne({ creator_id: 'c', prenom: 'C', score: 80, univers: ['Voyage'], reseaux: [], formats: ['Vlog'] }),
  ]);
  assert.deepEqual(filtrer(liste, FILTRES_VIDES).map((c) => c.id), ['a', 'b', 'c']);
  assert.deepEqual(filtrer(liste, { ...FILTRES_VIDES, univers: ['Déco', 'Art'] }).map((c) => c.id), ['a', 'b']);
  assert.deepEqual(filtrer(liste, { ...FILTRES_VIDES, univers: ['Déco', 'Art'], formats: ['Vlog'] }).map((c) => c.id), ['a']);
  assert.deepEqual(filtrer(liste, { ...FILTRES_VIDES, reseaux: ['tiktok'] }).map((c) => c.id), ['a', 'b']);
  assert.deepEqual(filtrer(liste, { ...FILTRES_VIDES, tailles: ['moyen'] }).map((c) => c.id), ['b']);
  assert.equal(tailleDe(999), 'nano');
  assert.equal(tailleDe(1000), 'micro');
  assert.equal(tailleDe(null), null);
  assert.deepEqual(trier(liste, 'pertinence').map((c) => c.id), ['c', 'a', 'b']);
  assert.deepEqual(trier(liste, 'abonnes').map((c) => c.id), ['b', 'a', 'c']);
  const o = optionsFiltres(liste);
  assert.deepEqual(o.tailles, ['micro', 'moyen']);
  assert.deepEqual(o.reseaux, ['instagram', 'tiktok']);
  assert.deepEqual(o.formats, ['Vlog', 'Voix off']);
});

/* Une ligne de mes_createurs_marque(). */
const choix = (x: Record<string, unknown> = {}) => ({
  choix_id: 'k1', creator_id: 'c1', prenom: 'Atelier Brindille', photo: null, produit: 'Tableau 40×60',
  statut: 'demande', etape: 'choisi', motif: null, cree_le: '2026-11-20T09:00:00+00:00', decide_le: null,
  instagram: null, envoye_le: null, recu_le: null, vues: 0, ventes: 0, ...x,
});
const maintenant = new Date('2026-11-20T15:00:00Z');
const un = (x: Record<string, unknown>): ChoixSuivi => lireSuivi([choix(x)])[0];

test('Le suivi : étapes, compte seulement une fois validé, motif du refus', () => {
  const c = un({});
  assert.equal(c.id, 'k1');
  assert.equal(c.etape, 'choisi');
  assert.equal(rangEtape(c.etape), 1);
  assert.equal(c.compte, null);
  assert.equal(rangEtape('publiee'), 6);
  assert.equal(rangEtape('refuse'), 0);
  const v = un({ statut: 'validee', etape: 'envoye', instagram: { handle: 'atelier.brindille', photo: 'ig/atelier.brindille/p.jpg' }, envoye_le: '2026-11-19' });
  assert.equal(v.compte, 'atelier.brindille');
  assert.equal(v.photo, 'ig/atelier.brindille/p.jpg');
  const r = un({ statut: 'refusee', etape: 'refuse', motif: 'Audience trop jeune pour le produit.' });
  assert.equal(r.motif, 'Audience trop jeune pour le produit.');
  assert.equal(un({ etape: 'inconnue' }).etape, 'choisi');
  assert.deepEqual(lireSuivi([{ prenom: 'sans id' }]), []);
});

test('La phrase du suivi : neutre, sauf une vidéo en retard (orange) ou un refus (rouge)', () => {
  assert.deepEqual(noteSuivi(un({}), maintenant), { texte: 'Choisi aujourd’hui', alerte: null });
  assert.deepEqual(noteSuivi(un({ cree_le: '2026-11-19T23:30:00Z' }), maintenant), { texte: 'Choisi aujourd’hui', alerte: null }, 'minuit à Paris');
  assert.deepEqual(noteSuivi(un({ cree_le: '2026-11-18T12:00:00Z' }), maintenant), { texte: 'Choisi le 18 nov.', alerte: null });
  assert.deepEqual(noteSuivi(un({ etape: 'valide', decide_le: '2026-11-19T12:00:00Z' }), maintenant), { texte: 'Validé hier', alerte: null });
  assert.deepEqual(noteSuivi(un({ etape: 'envoye', envoye_le: '2026-11-01' }), maintenant), { texte: 'Envoyé le 1er nov.', alerte: null });
  assert.deepEqual(noteSuivi(un({ etape: 'recu', recu_le: '2026-11-10' }), maintenant), { texte: 'Reçu le 10 nov.', alerte: null });
  assert.deepEqual(noteSuivi(un({ etape: 'recu', recu_le: '2026-11-03' }), maintenant), { texte: 'Vidéo attendue depuis 17 j', alerte: 'orange' });
  assert.deepEqual(noteSuivi(un({ etape: 'publiee', vues: 18_200, ventes: 7 }), maintenant), { texte: '18,2 k vues · 7 ventes', alerte: null });
  assert.deepEqual(noteSuivi(un({ etape: 'publiee', vues: 900, ventes: 1 }), maintenant), { texte: '900 vues · 1 vente', alerte: null });
  assert.deepEqual(noteSuivi(un({ statut: 'refusee', etape: 'refuse' }), maintenant), { texte: 'Refusé par Pulse', alerte: 'rouge' });
  assert.equal(quand(null, maintenant), '');
});

console.log(`${n} tests catalogue réussis`);
