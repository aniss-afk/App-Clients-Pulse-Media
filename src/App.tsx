import type { ReactNode } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useDonnees } from './donnees';
import { Porte } from './auth/Porte';
import { Invitation } from './auth/Invitation';
import { Coquille } from './Coquille';
import { Accueil } from './pages/Accueil';
import { Outils } from './pages/Outils';
import { Creations } from './pages/Creations';
import { Suivi } from './pages/Suivi';
import { Createurs } from './pages/Createurs';
import { Rapport } from './pages/Rapport';
import { Reglages } from './pages/Reglages';
import { Confidentialite } from './pages/Confidentialite';
import { NouveauMotDePasse } from './auth/NouveauMotDePasse';

/**
 * L'espace client.
 *
 * Tout passe par la porte, y compris le rapport imprimable : un
 * rapport mensuel se partage par lien, et un lien qui ouvrirait les
 * chiffres d'une marque sans connexion serait une fuite. Ce que la
 * marque voit ensuite est décidé par les politiques de la base, pas
 * par le routeur.
 */
/* La maquette (`--mode maquette`) route par le hash : servie en fichiers statiques, elle s'ouvre depuis n'importe quelle adresse. */
const Routeur = import.meta.env.MODE === 'maquette' ? HashRouter : BrowserRouter;

/* La page Créateurs n'existe que pour une marque qui a l'option (réglée par l'agence) : sinon, retour à l'accueil. */
function SiCreateurs({ children }: { children: ReactNode }) {
  const { marque } = useDonnees();
  if (!marque) return null;
  return marque.optionCreateurs ? <>{children}</> : <Navigate to="/" replace />;
}

export function App() {
  return (
    <Routeur>
      <Routes>
        {/* L'invitation vit hors de la porte : la personne n'a pas
            encore de compte, c'est ce lien qui vient le créer. */}
        <Route path="/nouveau-mot-de-passe" element={<NouveauMotDePasse />} />
        <Route path="/invitation/:jeton" element={<Invitation onEntre={() => window.location.assign(import.meta.env.MODE === 'maquette' ? '#/' : '/')} />} />
        <Route path="*" element={<Porte><Routes>
        {/* Le rapport imprimable sort de la coquille : une page seule,
            sans barre latérale, faite pour le PDF. */}
        <Route path="/rapports/:mois" element={<Rapport />} />
        <Route element={<Coquille />}>
          <Route index element={<Accueil />} />
          <Route path="outils" element={<Outils />} />
          <Route path="creations" element={<Creations />} />
          <Route path="createurs" element={<SiCreateurs><Createurs /></SiCreateurs>} />
          <Route path="suivi" element={<Suivi />} />
          <Route path="reglages" element={<Reglages />} />
          <Route path="confidentialite" element={<Confidentialite />} />
          {/* Les anciennes adresses mènent là où leur contenu a été
              repris : un lien envoyé par email ne doit pas tomber sur
              une page morte. */}
          <Route path="performance" element={<Accueil performances />} />
          <Route path="rapports" element={<Navigate to="/" replace />} />
          <Route path="journal" element={<Navigate to="/suivi" replace />} />
          <Route path="roadmap" element={<Navigate to="/suivi" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes></Porte>} />
      </Routes>
    </Routeur>
  );
}
