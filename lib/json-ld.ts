/**
 * Sérialise un schéma JSON-LD pour une balise <script>. Chaque « < » devient
 * « \u003c » : un texte qui contient « </script> » (avis, FAQ, nom) ne peut
 * pas sortir de la balise, et le JSON relu reste le même.
 */
export function serialiserJsonLd(schema: unknown): string {
  return JSON.stringify(schema).replace(/</g, "\\u003c");
}
