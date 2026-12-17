/** Un lien d'installation n'est suivi que s'il mène chez Shopify. */
export function lienShopifySur(lien: string | null | undefined): string | null {
  if (!lien) return null;
  try {
    const u = new URL(lien);
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && /(^|\.)(shopify\.com|myshopify\.com)$/.test(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}
