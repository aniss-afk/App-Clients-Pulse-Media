import type { Fiche, Operation, Equipe, Piece } from './trade';

export function suiviManquant(d: Fiche) {
  return (d.etape === 'attente' || d.etape === 'transit') && !d.envoi.aller;
}

export function contactPrealable(d: Fiche) {
  return d.etape === 'etiquette' && (
    (d.details.nombre ?? 0) > 500 ||
    /500\s*\+|(?:plus de|>)\s*500/i.test(d.details.volume + ' ' + d.lot)
  );
}

export function reponseVendeur(d: Fiche) {
  switch (d.choix) {
    case 'trade': return 'Offre acceptée · Carte cadeau';
    case 'cash': return 'Offre acceptée · Virement';
    case 'refus': return 'Offre refusée';
  }
}

export const verificationRequise =
  'Le vendeur doit vérifier son adresse e-mail dans son espace avant de recevoir l’offre.';

// La route d’exploitation ne peut jamais régler un dossier. Les commandes
// financières passent par la route dédiée, avec les versions vérifiées.
export function verifierOperation(d: Fiche, op: Operation) {
  switch (op.action) {
    case 'controle':
    case 'virement':
    case 'credit':
      return 'Utilisez le contrôle des justificatifs pour effectuer cette opération.';
    case 'suivi':
      if (!suiviManquant(d)) return 'Le suivi de ce colis ne peut plus être complété.';
      break;
    case 'publier':
      if (d.lie === false) return verificationRequise;
      break;
  }
}

export const referenceValide = (s: string) => /^[A-Za-z0-9_-]{6,45}$/.test(s);

export function peutExaminer(equipe: Equipe, d: Fiche) {
  return (equipe.role === 'finance' || equipe.role === 'responsable') &&
    equipe.justificatifsActifs === true && !d.test && d.lie !== false &&
    (d.choix === 'cash' || d.choix === 'trade') && (d.etape === 'controle' || d.etape === 'regler');
}

export function piecesRequises(d: Fiche, pieces: Piece[]): Piece['type'][] {
  const identite: Piece['type'][] = pieces.some(p => p.type === 'identite') ? ['identite'] : ['recto', 'verso'];
  return d.choix === 'cash' ? [...identite, 'rib'] : identite;
}
