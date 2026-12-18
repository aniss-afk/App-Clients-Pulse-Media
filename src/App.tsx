import { Modules, SiModule } from './Modules';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Porte } from './auth/Porte';
import { Invitation } from './auth/Invitation';
import { Coquille } from './Coquille';
import { Accueil } from './pages/Accueil';
import { Outils } from './pages/Outils';
import { Creations } from './pages/Creations';
import { Performances } from './pages/Performances';
import { Createurs } from './pages/Createurs';
import { Rapport } from './pages/Rapport';
import { Reglages } from './pages/Reglages';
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

export function App() {
  return (
    <Routeur>
      <Routes>
        {/* L'invitation vit hors de la porte : la personne n'a pas
            encore de compte, c'est ce lien qui vient le créer. */}
        <Route path="/nouveau-mot-de-passe" element={<NouveauMotDePasse />} />
        <Route path="/invitation/:jeton" element={<Invitation onEntre={() => window.location.assign(import.meta.env.MODE === 'maquette' ? '#/' : '/')} />} />
        <Route path="*" element={<Porte><Modules><Routes>
        {/* Le rapport imprimable sort de la coquille : une page seule,
            sans barre latérale, faite pour le PDF. */}
        <Route path="/rapports/:mois" element={<SiModule chemin="/rapports"><Rapport /></SiModule>} />
        <Route element={<Coquille />}>
          <Route index element={<Accueil />} />
          <Route path="portefeuille/ensemble" element={null} />
          <Route path="portefeuille/ensemble/performance" element={null} />
          <Route path="portefeuille/boutique" element={null} />
          <Route path="portefeuille/boutique/performance" element={null} />
          <Route path="portefeuille/boutique/dossiers" element={null} />
          {/* Conserver /outils pour les retours OAuth qui portent un fragment. */}
          <Route path="outils" element={<Outils />} />
          <Route path="reglages/outils" element={<Outils />} />
          <Route path="creations" element={<SiModule chemin="/creations"><Creations /></SiModule>} />
          <Route path="createurs" element={<SiModule chemin="/createurs"><Createurs /></SiModule>} />
          <Route path="suivi" element={<Navigate to="/" replace />} />
          <Route path="reglages" element={<Reglages />} />
          {/* Les anciennes adresses mènent là où leur contenu a été
              repris : un lien envoyé par email ne doit pas tomber sur
              une page morte. */}
          <Route path="performance" element={<Performances />} />
          <Route path="rapports" element={<Navigate to="/reglages#documents" replace />} />
          <Route path="journal" element={<Navigate to="/" replace />} />
          <Route path="roadmap" element={<Navigate to="/" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes></Modules></Porte>} />
      </Routes>
    </Routeur>
  );
}
