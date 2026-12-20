export const MAX_BERAT_GRAM = 1_000_000;

export function hitungSubtotal(beratGram: number, hargaPerKg: number): number {
  return Math.round((beratGram * hargaPerKg) / 1000);
}
