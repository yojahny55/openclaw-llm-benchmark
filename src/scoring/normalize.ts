/**
 * Shared text normalization: trim whitespace and lowercase.
 * Used by exact_match and contains scoring methods.
 */
export function normalize(text: string): string {
  return text.trim().toLowerCase();
}
