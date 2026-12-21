/** Pure display helpers for pumps. */

/** "01 · 34M", "02 · 28M" or "04 · Line", from the unit number and boom size. */
export function getPumpDisplayName(pump: {
  unitNumber: string;
  boomSize?: number;
  type?: string;
  boomLength?: string;
}): string {
  if (!pump) return '';
  const rawUnit = pump.unitNumber || '';
  const cleanUnit = rawUnit.includes('·') ? rawUnit.split('·')[0].trim() : rawUnit.trim();

  if (pump.boomSize && Number(pump.boomSize) > 0) {
    return `${cleanUnit} · ${pump.boomSize}M`;
  }
  const match = pump.boomLength?.match(/(\d+)\s*M/i);
  if (match) {
    return `${cleanUnit} · ${match[1]}M`;
  }
  if (pump.type === 'line_pump' || pump.boomLength?.toLowerCase().includes('line')) {
    return `${cleanUnit} · Line`;
  }
  return cleanUnit;
}

/** "$195 / hr", or "Not set". */
export function formatHourlyRate(rate: number | string | undefined | null): string {
  return rate === undefined || rate === null || rate === '' ? 'Not set' : `$${rate} / hr`;
}

/** "4.0 hrs". A pump without its own minimum goes by the company's. */
export function formatMinHours(hours: number | string | undefined | null): string {
  return hours === undefined || hours === null || hours === '' ? 'Company minimum' : `${Number(hours).toFixed(1)} hrs`;
}
