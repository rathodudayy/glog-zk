const assert = require('assert');

const WAD = 1000000000000000000n;
const ANCHOR = [];
for (let S = 16; S <= 31; S++) {
  ANCHOR.push(BigInt(Math.round(2 * Math.log(S) * 1e18)));
}

function isqrt(x) {
  let r = 16n;
  while ((r + 1n) * (r + 1n) <= x) r += 1n;
  return r;
}

function glogChamber16(uNum) {
  const u = BigInt(uNum);
  const S = isqrt(u);
  const Ssq = S * S;
  const rem = u - Ssq;
  assert(rem >= 0n && rem <= 2n * S, `Chamber bounds failed for u=${uNum}`);

  const idx = Number(S - 16n);
  const anchor = ANCHOR[idx];
  const den = u + Ssq;
  const q = (2n * WAD * rem) / den;
  const e = (2n * WAD * rem) % den;
  assert(q * den + e === 2n * WAD * rem);
  assert(e >= 0n && e < den);

  return anchor + q;
}

let maxAbsErr = 0;
let maxRelErrPct = 0;
let count = 0;

for (let u = 256; u <= 1023; u++) {
  const lnWad = glogChamber16(u);
  const approx = Number(lnWad) / 1e18;
  const exact = Math.log(u);
  const absErr = Math.abs(approx - exact);
  const relErrPct = (absErr / exact) * 100;
  if (absErr > maxAbsErr) maxAbsErr = absErr;
  if (relErrPct > maxRelErrPct) maxRelErrPct = relErrPct;
  count++;
}

assert.strictEqual(count, 768);
assert(maxRelErrPct < 0.0036, `Relative error exceeded bound: ${maxRelErrPct}`);
console.log(`PASS: ${count}/768 inputs in [256, 1023] verified.`);
console.log(`Max abs error: ${maxAbsErr.toFixed(8)}, Max rel error: ${maxRelErrPct.toFixed(6)}%`);
