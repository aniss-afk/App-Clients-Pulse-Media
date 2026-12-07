import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const VRAI_CLIENT = fileURLToPath(new URL('./src/auth/supabase.ts', import.meta.url));
const FAUX_CLIENT = fileURLToPath(new URL('./src/maquette/supabase.ts', import.meta.url));

/**
 * La maquette (`vite build --mode maquette`) : le module client
 * Supabase est remplacé par un faux client en mémoire, servi avec des
 * données simulées. Rien d'autre ne change dans le code ; en mode
 * normal, ce greffon n'est pas chargé.
 */
function maquette(): Plugin {
  return {
    name: 'pulse-maquette',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || importer === FAUX_CLIENT || !source.includes('supabase')) return null;
      const resolu = await this.resolve(source, importer, { ...options, skipSelf: true });
      return resolu?.id === VRAI_CLIENT ? FAUX_CLIENT : null;
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'maquette' ? [maquette()] : [])],
  /* Servie comme fichiers statiques, depuis n'importe quelle adresse. */
  ...(mode === 'maquette' ? { base: './', build: { outDir: 'dist-maquette' } } : {}),
  // La charte commune vit hors de l'application (packages/charte).
  server: { fs: { allow: ['.', './packages'] } },
  optimizeDeps: { exclude: ['lucide-react'] },
}));
