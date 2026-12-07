# Charte commune

La charte du QG, partagée par `apps/clients` et `apps/createurs`.

- `charte.css` : polices Satoshi, jetons CSS sur `:root`, titres, focus, sélection. À importer en tête du CSS de l'espace.
- `tailwind.cjs` : preset Tailwind. Il garde les noms historiques des espaces (`cream`, `paper`, `ink`, `red-ink`, `vert`…) et les fait pointer sur les jetons du QG.
- `jetons.cjs` : les valeurs, en clair.
- `jeton.ts` : lecture d'un jeton au rendu (graphiques SVG).

Changer une couleur : la changer dans `src/espaces/agence/qg/qg.css`, `charte.css` et `jetons.cjs`. `npm run test:charte` (racine) casse tant que les trois ne disent pas la même chose, et `garde:charte` refuse une couleur écrite en dur dans un espace.
