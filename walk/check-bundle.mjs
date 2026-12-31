/**
 * Fails when an ALLI Walk bundle has anything about money, tokens, accounts or a server in it.
 *
 *   node walk/check-bundle.mjs <folder of an `expo export`>
 *
 * The Metro resolver already keeps the member app's modules out. This reads what really came out of the
 * build, so a shared file that starts to mention a price is caught too. Export with --no-bytecode.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const WORDS = [
  /usdt/i, /allicoin/i, /\bbep-?20\b/i, /bscscan/i, /0x823fd06a/i, /withdraw/i, /\bdeposit/i, /referral/i, /commission/i,
  /\bstak(e|ed|ing)\b/i, /membership/i, /wallet/i, /\bmnemonic\b/i, /private ?key/i, /JsonRpcProvider/, /alliapp\.io/i, /allicoin\.io/i, /api\.trilumi/i, /\/api\/(me|auth|public)\b/,
];

const folder = process.argv[2];
const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.js') || f.endsWith('.hbc'));
if (files.length === 0) {
  console.error(`No bundle in ${folder}`);
  process.exit(1);
}

let found = 0;
for (const file of files) {
  if (file.endsWith('.hbc')) {
    console.error(`${file} is bytecode, which cannot be read reliably. Export with --no-bytecode.`);
    process.exit(1);
  }
  // Without the names of icons: Google's font (account_balance_wallet:59472) and ALLI's set (wallet:{size:24).
  const text = readFileSync(join(folder, file), 'utf8').replace(/\b[a-z0-9_]+:\d{4,6}\b|\b\w+:\{size:24/g, '');
  for (const word of WORDS) {
    const all = [...text.matchAll(new RegExp(word.source, `${word.flags}g`))];
    if (all.length === 0) continue;
    found += all.length;
    const at = all[0].index;
    console.error(`${word} ×${all.length}: …${text.slice(Math.max(0, at - 60), at + 60).replace(/\s+/g, ' ')}…`);
  }
  console.warn(`${file}: ${(text.length / 1e6).toFixed(2)} MB read`);
}
if (found > 0) {
  console.error(`\n${found} mentions that do not belong in ALLI Walk.`);
  process.exit(1);
}
console.warn('Nothing about money, tokens, accounts or a server.');
