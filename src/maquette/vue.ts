/**
 * Les fonctions de la refonte (vue_ensemble_marque, outils, fiche),
 * version maquette : calculées sur les chiffres simulés de la marque
 * fictive, mêmes formes que la base.
 */
import type { Ligne } from './donnees';

type Tables = Record<string, Ligne[]>;
const n = (v: unknown) => Number(v ?? 0);
const decaler = (iso: string, j: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + j * 86_400_000).toISOString().slice(0, 10);

function tronc(t: Tables, debut: string, fin: string) {
  const ca = t.ca_jour.filter((x) => String(x.date) >= debut && String(x.date) <= fin);
  const pub = t.metriques_jour.filter((x) => String(x.date) >= debut && String(x.date) <= fin);
  return {
    jours_ca: ca.length,
    ca: ca.length ? Math.round(ca.reduce((s, x) => s + n(x.ca), 0) * 100) / 100 : null,
    commandes: ca.length ? ca.reduce((s, x) => s + n(x.commandes), 0) : null,
    nouveaux_clients: ca.length ? ca.reduce((s, x) => s + n(x.nouveaux_clients), 0) : null,
    depense: pub.length ? Math.round(pub.reduce((s, x) => s + n(x.depense), 0) * 100) / 100 : null,
  };
}

export function vueEnsemble(t: Tables, jours: number) {
  const fin = [...t.ca_jour].map((x) => String(x.date)).sort().reverse()[0] ?? decaler(new Date().toISOString().slice(0, 10), -1);
  const debut = decaler(fin, 1 - jours);
  const fin0 = decaler(debut, -1);
  const debut0 = decaler(fin0, 1 - jours);
  const periode = tronc(t, debut, fin);
  const dans = (x: Ligne) => String(x.date) >= debut && String(x.date) <= fin;

  const parRegie = (p: string, k: string) => t.metriques_jour.filter((x) => dans(x) && x.plateforme === p).reduce((s, x) => s + n(x[k]), 0);
  const ca = periode.ca ?? 0;
  /* La boutique relie à chaque régie environ 62 % de ce qu'elle déclare ; le reste vient sans pub. */
  const regies = ['meta', 'google', 'tiktok'].map((p) => ({ canal: p, ca: Math.round(parRegie(p, 'revenu_attribue') * 0.62), declare: Math.round(parRegie(p, 'revenu_attribue')), depense: Math.round(parRegie(p, 'depense')) }));
  const reste = Math.max(0, ca - regies.reduce((s, r) => s + r.ca, 0));
  const canaux = [
    ...regies,
    { canal: 'email', ca: Math.round(reste * 0.32), declare: null, depense: null },
    /* Une marque sans l'option créateurs n'a pas de vente de créateurs : son canal reste vide. */
    { canal: 'createurs', ca: t.clients[0]?.option_createurs === false ? 0 : Math.round(reste * 0.12), declare: null, depense: null },
    { canal: 'naturel', ca: Math.round(reste * 0.46), declare: null, depense: null },
    { canal: 'non_identifie', ca: Math.round(reste * 0.1), declare: null, depense: null },
  ].filter((c) => c.ca > 0);

  const serie = [];
  for (let d = debut; d <= fin; d = decaler(d, 1)) {
    const a = t.ca_jour.find((x) => x.date === d);
    const b = t.ca_jour.find((x) => x.date === decaler(d, -jours));
    serie.push({ date: d, ca: a ? n(a.ca) : null, ca_avant: b ? n(b.ca) : null });
  }

  const nouveaux = periode.nouveaux_clients ?? 0;
  const vus = Math.round(nouveaux * 0.68);
  const parts: [string, number][] = [['meta', 0.46], ['tiktok', 0.16], ['google', 0.12], ['organique', 0.11], ['direct', 0.1], ['email', 0.05]];
  const mois = fin.slice(0, 7);
  const obj = t.objectifs_mois.find((o) => String(o.mois).startsWith(mois));
  const caMois = t.ca_jour.filter((x) => String(x.date).startsWith(mois) && String(x.date) <= fin).reduce((s, x) => s + n(x.ca), 0);
  const jour = Number(fin.slice(8, 10));
  const joursMois = new Date(Date.UTC(Number(mois.slice(0, 4)), Number(mois.slice(5, 7)), 0)).getUTCDate();

  return {
    fenetre: { debut, fin, jours },
    periode,
    avant: tronc(t, debut0, fin0),
    canaux,
    serie,
    premier_contact: { nouveaux, vus, canaux: parts.map(([canal, p]) => ({ canal, clients: Math.round(vus * p) })) },
    objectif: { mois, ca_objectif: obj ? n(obj.ca_objectif) || null : null, ca_mois: Math.round(caMois * 100) / 100, jour, jours_mois: joursMois },
    /* Une marque neuve (`?neuve`) n'a pas de stock relevé. */
    stock_faible: t.ca_jour?.length ? [{ produit: 'Savon surgras 100 g', stock: 14, jours: 5 }] : [],
  };
}

const OUTILS = ['shopify', 'meta', 'google', 'tiktok', 'pinterest', 'klaviyo'];

export function outilsEtat(client: Ligne, outils: Ligne[]) {
  return ((client.outils_demandes as string[]) ?? []).map((o) => {
    const m = outils.find((x) => x.outil === o);
    return { ...m, outil: o, etat: m ? m.etat : 'a_faire', identifiant: m?.identifiant ?? null, lien: null };
  });
}

export function renseigner(client: Ligne, outils: Ligne[], a: Record<string, unknown>) {
  const o = String(a.p_outil);
  if (!OUTILS.includes(o) || !((client.outils_demandes as string[]) ?? []).includes(o)) throw new Error('renseigner_outil : outil non demandé');
  const id = String(a.p_identifiant ?? '').trim() || null;
  if (!a.p_plus_tard && !id && o !== 'klaviyo') throw new Error('renseigner_outil : identifiant manquant');
  const ligne = outils.find((x) => x.outil === o);
  const valeurs = { outil: o, etat: a.p_plus_tard ? 'plus_tard' : 'envoye', identifiant: id ?? ligne?.identifiant ?? null };
  if (ligne) Object.assign(ligne, valeurs); else outils.push(valeurs);
}

export function enregistrerProfil(client: Ligne, objectifs: Ligne[], p: Record<string, unknown>) {
  const siret = String(p.siret ?? '').replace(/\s/g, '');
  if (siret && !/^\d{14}$/.test(siret)) throw new Error('Le SIRET compte 14 chiffres.');
  for (const k of ['nom', 'contact', 'telephone', 'site', 'raison_sociale', 'tva_intracom', 'adresse_facturation', 'email_facturation']) {
    if (k in p) client[k] = String(p[k] ?? '').trim() || (k === 'nom' ? client.nom : null);
  }
  if ('siret' in p) client.siret = siret || null;
  if ('taux_marge' in p) client.taux_marge_brute = p.taux_marge ? Number(p.taux_marge) / 100 : null;
  const mois = new Date().toISOString().slice(0, 7);
  if (p.objectif_mois || p.budget_mois) {
    let o = objectifs.find((x) => x.mois === mois);
    if (!o) { o = { mois, ca_objectif: null, budget_pub: null }; objectifs.push(o); }
    if (p.objectif_mois) o.ca_objectif = Number(p.objectif_mois);
    if (p.budget_mois) o.budget_pub = Number(p.budget_mois);
  }
}
