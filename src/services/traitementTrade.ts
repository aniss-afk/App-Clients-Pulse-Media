import type { Fiche, Operation } from './trade';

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
    case 'trade': return 'Offre acceptée · Crédit boutique';
    case 'cash': return 'Offre acceptée · Virement';
    case 'refus': return 'Offre refusée';
  }
}

export const verificationRequise =
  'Le vendeur doit vérifier son adresse e-mail dans son espace avant de recevoir l’offre.';

// L’API vérifie à nouveau les droits et la révision. Aucune action financière
// n’est ouverte depuis la console, quel que soit le rôle renvoyé.
export function verifierOperation(d: Fiche, op: Operation) {
  switch (op.action) {
    case 'controle':
    case 'virement':
    case 'credit':
      return 'Les contrôles et les règlements sont gérés hors de cet espace.';
    case 'suivi':
      if (!suiviManquant(d)) return 'Le suivi de ce colis ne peut plus être complété.';
      break;
    case 'publier':
      if (d.lie === false) return verificationRequise;
      break;
  }
}
