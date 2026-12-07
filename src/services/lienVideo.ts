export function lienVideoExterne(valeur: unknown): string | null {
  if (typeof valeur !== 'string') return null;
  try {
    const url = new URL(valeur);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
