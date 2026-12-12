import type { TokenSymbol } from '@/services/chain';

/** Token amounts: enough precision to be honest, few enough digits to read. */
export function formatToken(amount: number | string, symbol?: TokenSymbol): string {
  const n = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(n)) return symbol ? `0 ${symbol}` : '0';

  const digits = n === 0 ? 2 : Math.abs(n) < 1 ? 4 : Math.abs(n) < 1000 ? 2 : 0;
  const text = n.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return symbol ? `${text} ${symbol}` : text;
}

/** Decimals staff chose for small Garden rewards (Garden settings), set from the Garden view. Null until it arrives. */
let rewardDecimals: number | null = null;
export function setRewardDecimals(decimals: number | null | undefined): void {
  rewardDecimals = typeof decimals === 'number' && Number.isInteger(decimals) && decimals >= 1 && decimals <= 18 ? decimals : null;
}

/**
 * A Garden reward (what a tree pays at a sale). From 0.1 up it shows one decimal (12.8). Below that it is rounded to the
 * decimals staff set (6: 0.000123), and one too small for them reads "< 0.000001" rather than 0. Before the setting has
 * arrived a small reward shows every digit that matters. Zero is just 0.
 */
export function formatReward(amount: number | string): string {
  const n = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(n) || n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 0.1) return n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (rewardDecimals !== null) {
    const fixed = a.toFixed(rewardDecimals);
    if (Number(fixed) === 0) return `< 0.${'0'.repeat(rewardDecimals - 1)}1`;
    const text = fixed.replace(/0+$/, '').replace(/\.$/, '');
    return n < 0 ? `-${text}` : text;
  }
  // Up to 8 significant digits, written out in full (never 3e-7), without trailing zeros.
  const p = Number(a.toPrecision(8));
  const decimals = Math.min(18, -Math.floor(Math.log10(p)) + 7);
  const text = p.toFixed(decimals).replace(/0+$/, '').replace(/\.$/, '');
  return n < 0 ? `-${text}` : text;
}

/** A reward received, with a plus sign: +0.000123, or "< 0.000001" alone when it is too small to show. */
export function formatRewardIn(amount: number | string): string {
  const text = formatReward(amount);
  return text.startsWith('<') ? text : `+${text}`;
}

/** Fiat prices in the marketplace. */
export function formatFiat(amount: number, currency = 'USD'): string {
  return amount.toLocaleString('en-US', { style: 'currency', currency });
}

export function formatPoints(points: number): string {
  return Math.round(points).toLocaleString('en-US');
}

/**
 * Stars, to the ledger's precision: "3", "0.5", "12.25". Whole stars show no
 * decimals, so the run quest still reads as it always did.
 */
export function formatStars(stars: number): string {
  if (!Number.isFinite(stars)) return '0';
  const rounded = Math.round(stars * 100) / 100;
  return rounded.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** Metres -> km with one decimal, the unit runners actually think in. */
export function formatDistance(metres: number): string {
  return (metres / 1000).toFixed(2);
}

/** Seconds -> mm:ss, or h:mm:ss past an hour. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/** Pace in min/km — the number a runner checks mid-run. */
export function formatPace(metresPerSecond: number): string {
  if (metresPerSecond <= 0.1) return '--:--';
  const secondsPerKm = 1000 / metresPerSecond;
  if (secondsPerKm > 3600) return '--:--';
  const m = Math.floor(secondsPerKm / 60);
  const s = Math.round(secondsPerKm % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** 0x1234…cdef */
export function shortAddress(address: string, lead = 6, tail = 4): string {
  if (address.length <= lead + tail + 2) return address;
  return `${address.slice(0, lead)}…${address.slice(-tail)}`;
}

/** Speed in km/h — the figure the run screen shows beside pace. */
export function formatSpeedKmh(metresPerSecond: number): string {
  if (!Number.isFinite(metresPerSecond) || metresPerSecond <= 0) return '0.0';
  return (metresPerSecond * 3.6).toFixed(1);
}

/** Money amounts that are always shown to the cent (commissions, USDT totals): "1,007.47". */
export function formatMoney(amount: number): string {
  if (!Number.isFinite(amount)) return '0.00';
  return amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
