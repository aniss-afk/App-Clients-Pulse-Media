import { ExternalLink } from 'lucide-react';
import { CONFIDENTIALITE } from '../auth/supabase';
import { Bloc, Ligne, Lignes, Rangee, Titre } from '../ui/qg';

/**
 * Confidentialité, côté marque : ce que les scripts Pulse mesurent sur la
 * boutique et ce que la marque doit en dire à ses visiteurs. Réservé aux
 * clients connectés ; la politique générale reste sur le site public.
 */
export function Confidentialite() {
  return (
    <>
      <Titre titre="Confidentialité" />
      <Rangee sens="gauche">
        <Bloc titre="Scripts Pulse sur votre boutique">
          <Lignes>
            <Ligne
              titre="Compteur d'arrivées"
              sous="Pour tous les visiteurs, sans identifiant ni cookie : une arrivée, sa page et son référent."
            />
            <Ligne
              titre="Suivi Pulse"
              sous="Avec l'accord du visiteur (bandeau Shopify) ou hors Europe : identifiant de visite gardé 13 mois, pages ouvertes, produits mis au panier, étapes du paiement, commande, empreinte chiffrée de l'e-mail."
            />
            <Ligne
              titre="Regard Pulse"
              sous="Sans accord : mesure d'audience anonyme, rien n'est écrit sur le téléphone. Avec accord : rattachement de la visite à la commande. Jamais de saisie, ni pages compte, panier, contact ou paiement."
            />
            <Ligne
              titre="Conservation"
              sous="Détail des événements 30 jours, pages vues en résumé 13 mois. Ni adresse IP ni agent utilisateur gardés."
            />
            <Ligne
              titre="Opposition"
              sous="Global Privacy Control, Do Not Track et le lien de refus de votre politique coupent Regard Pulse ; le Suivi Pulse suit le bandeau d'accord Shopify."
            />
            <Ligne
              titre="Mode étendu"
              sous="Seulement à votre demande : mesure complète sans attendre l'accord du visiteur. Hors exemption de la CNIL, sous votre responsabilité."
            />
          </Lignes>
        </Bloc>
        <Bloc titre="Rôles">
          <Lignes>
            <Ligne titre="Votre marque" sous="Responsable du traitement pour les visiteurs de votre boutique : bandeau d'accord et politique de confidentialité." />
            <Ligne titre="Pulse Media" sous="Sous-traitant : mesure pour votre seul compte, aucune revente, suppression sur demande sous 30 jours." />
            <Ligne
              titre="Politique de Pulse Media"
              fin={
                <a href={CONFIDENTIALITE} target="_blank" rel="noreferrer" title="Ouvrir la politique de confidentialité" aria-label="Ouvrir la politique de confidentialité" className="grid h-[34px] w-[34px] place-items-center rounded-pill border border-line text-ink-muted hover:text-ink">
                  <ExternalLink className="h-4 w-4" strokeWidth={1.7} aria-hidden />
                </a>
              }
            />
          </Lignes>
        </Bloc>
      </Rangee>
      <Bloc titre="À ajouter à votre politique de confidentialité">
        <div className="space-y-3 text-sm leading-relaxed text-ink-muted">
          <p>
            Mesure d'audience et publicité. Notre agence, Pulse Media (SAS, 1 Mail de l'Ourcq, 77270 Villeparisis), mesure pour notre compte la
            fréquentation de la boutique et l'efficacité de nos publicités. Sans votre accord, la mesure est anonyme et rien n'est enregistré sur
            votre appareil. Avec votre accord, un identifiant de visite (conservé 13 mois) relie vos pages vues et votre commande à la publicité
            qui vous a amené. Les données détaillées sont conservées 30 jours et ne sont jamais revendues.
          </p>
          <p>
            Pour refuser toute mesure sur cet appareil, cliquez sur ce lien :{' '}
            <code className="break-all rounded bg-inset px-1.5 py-0.5 text-xs text-ink">{`<a href="#" onclick="localStorage.setItem('regard_refus','1');return false;">Refuser la mesure d'audience</a>`}</code>
          </p>
        </div>
      </Bloc>
    </>
  );
}
