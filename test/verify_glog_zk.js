const assert = require('assert');
const fs = require('fs');
const path = require('path');

const WAD = 1000000000000000000n;
const ANCHOR = [
  5545177444479562475n, 5666426688112432160n, 5780743515792329384n, 5888877958332880920n,
  5991464547107981987n, 6089044875446845993n, 6182084906716631707n, 6270988431858299382n,
  6356107660695891239n, 6437751649736401498n, 6516193076042964091n, 6591673732008658148n,
  6664409020350407848n, 6734591659972948054n, 6802394763324310751n, 6867974408970292492n
];

// 1. Cross-check ANCHOR constants against Circom and Solidity files
const circomSrc = fs.readFileSync(path.join(__dirname, '..', 'circuits', 'glog_zk.circom'), 'utf8');
const solSrc = fs.readFileSync(path.join(__dirname, '..', 'contracts', 'GlogZK.sol'), 'utf8');
for (let i = 0; i < 16; i++) {
  const val = ANCHOR[i].toString();
  assert(circomSrc.includes(val), `Missing anchor[${i}] in glog_zk.circom`);
  assert(solSrc.includes(val), `Missing anchor[${i}] in GlogZK.sol`);
}

function isqrt(x) {
  let r = 16n;
  while ((r + 1n) * (r + 1n) <= x) r += 1n;
  return r;
}

// 2. Exact Circom GlogZKChamber16 arithmetic including 4x4 bilinear anchor interpolation
function glogChamber16Exact(uNum) {
  const u = BigInt(uNum);
  const S = isqrt(u);
  const Ssq = S * S;
  const rem = u - Ssq;
  assert(rem >= 0n && rem <= 63n, `rem out of 6-bit range for u=${uNum}`);
  assert(2n * S - rem >= 0n && 2n * S - rem <= 63n, `2S-rem out of 6-bit range for u=${uNum}`);

  const idx = Number(S - 16n);
  const b0 = BigInt((idx >> 0) & 1);
  const b1 = BigInt((idx >> 1) & 1);
  const b2 = BigInt((idx >> 2) & 1);
  const b3 = BigInt((idx >> 3) & 1);
  const p01 = b0 * b1;
  const p23 = b2 * b3;

  const L = [];
  for (let i = 0; i < 4; i++) {
    const a0 = ANCHOR[i], a1 = ANCHOR[i + 4], a2 = ANCHOR[i + 8], a3 = ANCHOR[i + 12];
    L.push(a0 + (a1 - a0) * b2 + (a2 - a0) * b3 + (a0 - a1 - a2 + a3) * p23);
  }
  const anchor = L[0] + (b0 - p01) * (L[1] - L[0]) + (b1 - p01) * (L[2] - L[0]) + p01 * (L[3] - L[0]);
  assert.strictEqual(anchor, ANCHOR[idx], `Bilinear lookup mismatch at idx=${idx}`);

  const den = u + Ssq;
  assert(den < 2048n, `den >= 2^11 for u=${uNum}`);
  const q = (2n * WAD * rem) / den;
  const e = (2n * WAD * rem) % den;
  assert.strictEqual(q * den + e, 2n * WAD * rem);
  assert(e >= 0n && e < den);

  return anchor + q;
}

let maxAbsErr = 0;
let maxRelErrPct = 0;
let count = 0;

for (let u = 256; u <= 1023; u++) {
  const lnWad = glogChamber16Exact(u);
  const approx = Number(lnWad) / 1e18;
  const exact = Math.log(u);
  const absErr = Math.abs(approx - exact);
  const relErrPct = (absErr / exact) * 100;
  if (absErr > maxAbsErr) maxAbsErr = absErr;
  if (relErrPct > maxRelErrPct) maxRelErrPct = relErrPct;
  count++;
}

assert.strictEqual(count, 768);
assert(maxRelErrPct < 0.0025, `Relative error exceeded 0.0025%: ${maxRelErrPct}`);

// 3. Check required repo files exist
const requiredFiles = [
  'README.md', 'LICENSE', 'circuits/glog_zk.circom', 'contracts/GlogZK.sol',
  'js/glog_zk.js', 'benchmarks/glog_zk_results.json', 'paper/GlogZK_Paper.tex', 'paper/GlogZK_Paper.pdf'
];
for (const rel of requiredFiles) {
  assert(fs.existsSync(path.join(__dirname, '..', rel)), `Missing required file: ${rel}`);
}

console.log(`PASS: ${count}/768 inputs in [256, 1023] verified (exact 4x4 bilinear + 11-bit remainder).`);
console.log(`PASS: All 16 anchors match across Circom and Solidity; all ${requiredFiles.length} repo files present.`);
console.log(`Max abs error: ${maxAbsErr.toFixed(8)}, Max rel error: ${maxRelErrPct.toFixed(6)}%`);
