export type Jour = {
  date: string; ca: number | null; commandes: number | null;
  depenses_par_canal?: Record<string,number>; arrivees_par_canal?: Record<string,number>; sessions?:number;
  depense: number | null; provisoire: boolean;
};
export type Produit = { nom:string; stock:number; vendues:number; releve:string|null };
export type Boutique = { produits?: Produit[] | null; nom: string; sync: string | null; jours: Jour[] };
export type Groupe = { date: string; marques: [Boutique, Boutique] };

export function decalage(iso: string, jours: number) {
  return new Date(Date.parse(iso + 'T00:00:00Z') + jours * 86400000).toISOString().slice(0, 10);
}

// Une journée sans relevé n'est jamais comptée comme une journée à zéro.
// En vue cumulée, seules les dates comparables entrent dans le panier moyen.
export function mesures(marques: Boutique[], fin: string, duree: number, enCours = false) {
  const sources = marques.map(m => new Map(m.jours.map(j => [j.date, j])));
  const lignes = Array.from({ length: duree }, (_, i) => {
    const date = decalage(fin, i + 1 - duree);
    const valeurs = sources.map(s => s.get(date));
    function cumul(champ: 'ca' | 'commandes' | 'depense') {
      if (!valeurs.length || valeurs.some(j => j?.[champ] == null || (!enCours && j.provisoire))) return null;
      return valeurs.reduce((s,j) => s + Math.round(j![champ]! * 100), 0) / 100;
    }
    const ca = cumul('ca'), commandes = cumul('commandes');
    return { date, ca, commandes, depense: cumul('depense') };
  });
  const ventes = lignes.filter(j => j.ca !== null && j.commandes !== null);
  const pub = lignes.filter(j => j.depense !== null);
  const ca = ventes.reduce((s,j) => s + Math.round(j.ca! * 100), 0) / 100;
  const commandes = ventes.reduce((s,j) => s + j.commandes!, 0);
  return {
    lignes, nb: ventes.length, commandes: ventes.length ? commandes : null,
    ca: ventes.length ? ca : null, panier: commandes ? ca / commandes : null,
    depense: pub.length ? pub.reduce((s,j) => s + Math.round(j.depense! * 100),0) / 100 : null,
    joursPub: pub.length,
  };
}
