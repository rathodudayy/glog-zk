# Glog-ZK — 50-Constraint Natural Logarithm (`ln`) for Circom, ZK-SNARKs & Solidity

**Pure-rational, float-free `ln(x)` and Shannon entropy in `50` R1CS constraints (Circom 2.1) and $O(1)$ gas (Solidity `uint256` WAD).**

[![Release v1.0.0](https://img.shields.io/badge/release-v1.0.0-blue)](https://github.com/rathodudayy/glog-zk/releases/tag/v1.0.0)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![ORCID](https://img.shields.io/badge/ORCID-0009--0005--5042--4586-brightgreen)](https://orcid.org/0009-0005-5042-4586)

**Author:** Udaybhansinh Rathod  
**Technical Paper:** [GlogZK_Paper.pdf](paper/GlogZK_Paper.pdf) ([LaTeX](paper/GlogZK_Paper.tex))  
**Mathematical Foundation:** Geometric Prime Square (GPS) Trilogy — [Paper I](https://doi.org/10.5281/zenodo.25553144) · [Paper II](https://doi.org/10.5281/zenodo.25553326) · [Paper III](https://doi.org/10.5281/zenodo.25556585)

---

## Why Developers Use `Glog-ZK`

Evaluating $\ln(x)$ inside **ZK-SNARK circuits (Circom / Groth16 / PLONK)** or **EVM smart contracts (Solidity)** is slow and expensive because neither environment has native floating-point arithmetic.

`Glog-ZK` replaces degree-8..11 polynomials and iterative CORDIC loops with a single **Quadratic-Chamber Padé-[1/1] step**:

$$\ln(x) \approx 2\ln(S) + \frac{2(u - S^2)}{u + S^2} + k\ln(4)$$

where $x$ is normalized by $4^k$ into $u \in [256, 1024)$, $S = \lfloor \sqrt{u} \rfloor \in [16, 31]$, and:
1. **Chamber Check ([`glog_zk.circom#L41-L54`](circuits/glog_zk.circom#L41-L54)):** Verifies $S^2 \le u < (S+1)^2$ via two 6-bit range checks (`rem = u - S^2`, `2S - rem`).
2. **Bilinear $4 \times 4$ Anchor Lookup ([`glog_zk.circom#L56-L75`](circuits/glog_zk.circom#L56-L75)):** `idx = S - 16` in `[0..15]` uses only **5 non-linear multiplications**.
3. **Single-Division Padé-[1/1] Residual ([`glog_zk.circom#L77-L93`](circuits/glog_zk.circom#L77-L93) · [`GlogZK.sol#L121-L135`](contracts/GlogZK.sol#L121-L135)):** Checks $q(u + S^2) + e = 2 \cdot \mathrm{WAD} \cdot (u - S^2)$ with $0 \le e < u + S^2$.

### Comparison Against Conventional Fixed-Point Logarithm Methods

| Method | ZK Cost (R1CS) | On-Chain Execution | Max Rel Error (`[256, 1024)`) |
| --- | --- | --- | --- |
| Degree 8–11 Polynomial / Chebyshev | ~350–900+ constraints | Heavy polynomial / loop | Depends on degree |
| Iterative CORDIC / Bit-Search | High depth & loop gates | $O(\log x)$ iterations | Precision-dependent |
| **`GlogZKChamber16` (This Repo)** | **50 constraints (`49` vars)** | **$O(1)$ time & gas (`GlogZK.sol`)** | **`0.002401%` (`0.00013598` abs)** |
| **`glog64` Variant (6-bit anchor)** | Low-bit extension | $O(1)$ time & gas | **`< 0.0000764%`** |

---

## Use Cases

* **ZK-ML & Verifiable AI:** Proving `softmax`, `cross-entropy` loss, `KL divergence`, and `log-probabilities` inside Groth16 / Circom without blowing up constraint budgets.
* **DeFi, AMMs & Prediction Markets:** Deterministic $O(1)$-gas `ln(x)` for **LMSR market makers**, **logarithmic bonding curves**, and on-chain volatility/liquidity curves.
* **On-Chain & ZK Shannon Entropy:** `GlogZK.entropyWad(weights)` computes exact 18-decimal (`WAD`) Shannon entropy $H_{\text{GPS}}$ in nats with zero IEEE-754 floating-point drift.

---

## Why Is the Error Bounded at `0.002401%`?

Writing $u = S^2(1 + \delta)$ with $\delta = (u - S^2)/S^2 < 2/S$, the Padé-[1/1] remainder is:

$$\ln(1 + \delta) - \frac{2\delta}{2 + \delta} = \frac{\delta^3}{12} - \frac{\delta^4}{8} + \cdots$$

At the worst point in $[256, 1024)$ — the upper edge of $S = 16$ ($u = 288$, $\delta = 32/256 = 1/8$) — $\delta^3/12 = 1/6144 \approx 0.000163$, and the exact series gives `0.00013598` abs error (**`0.002401%`** relative). Increasing the anchor band from $S \in [16, 31]$ (`glog16`) to $S \in [64, 127]$ (`glog64`) shrinks $\delta$ by $4\times$ and the cubic error by **$64\times$** to `< 0.0000764%`.

---

## Quick Start & Examples

### 1. Run Exhaustive Verification (`768 / 768` inputs in `[256, 1023]`)

```bash
node test/verify_glog_zk.js
```

### 2. Worked Calculation ($u = 300$)
1. Chamber index: $S = \lfloor \sqrt{300} \rfloor = 17$, so $S^2 = 289$ and $\mathrm{rem} = 11$.
2. Denominator: $\mathrm{den} = u + S^2 = 589$.
3. Anchor: $A(17) = \mathrm{round}(2\ln(17)\cdot 10^{18}) = 5666426688112432160$.
4. Padé-[1/1] quotient: $q = \lfloor 2\cdot 10^{18} \cdot 11 / 589 \rfloor = 37351443123938879$.
5. Output: $A(17) + q = 5.703778131\ldots \times 10^{18}$ vs. $\ln(300) \approx 5.703782475$ (**`0.000076%`** relative error).

### 3. Solidity (`contracts/GlogZK.sol`)

```solidity
import "./GlogZK.sol";

uint256 lnMillion = GlogZK.glogWad(1_000_000); // ~13.815510213e18 (0.000003% err)
uint256[] memory w = new uint256[](4);
w[0] = 10; w[1] = 20; w[2] = 30; w[3] = 40;
uint256 H = GlogZK.entropyWad(w); // deterministic Shannon entropy in 1e18 nats
```

### 4. Circom (`circuits/glog_zk.circom`)

```circom
include "circuits/glog_zk.circom";
// Instantiates GlogZKChamber16: 50 R1CS constraints on u in [256, 1024)
```

---

## Verified Benchmarks ([`benchmarks/glog_zk_results.json`](benchmarks/glog_zk_results.json))

| Metric | Value | Scope / Notes |
| --- | --- | --- |
| **Circom R1CS Cost** | **50 constraints** (`49` vars) | BN254 scalar field ([`glog_zk.circom`](circuits/glog_zk.circom)) |
| **Exhaustive Domain Check** | **768 / 768 passed** | All integers $u \in [256, 1023]$ |
| **Max Relative Error (R1CS)** | **0.002401%** | Max abs error `0.00013598` |
| **`glog16` / `glog64` Sweep** | **< 0.004704%** / **< 0.0000764%** | Tested up to $2^{128} - 1$ |
| **Shannon Entropy ($H_{\text{GPS}}$)** | **$\le 3.45 \times 10^{-7}$ abs error** | Uniform, Zipf, Prime-gap, Near-deterministic |
| **JS BigInt Throughput** | **1,205,160 ops/sec** | `100,000` ops in `83 ms` |

---

## Repository Structure

* [`circuits/glog_zk.circom`](circuits/glog_zk.circom) — Circom 2.1.6 `GlogZKChamber16` template (`50` R1CS constraints)
* [`contracts/GlogZK.sol`](contracts/GlogZK.sol) — Solidity `^0.8.20` $O(1)$-gas `glogWad(uint256)` & `entropyWad(uint256[])`
* [`js/glog_zk.js`](js/glog_zk.js) — Standalone BigInt reference engine & benchmark runner
* [`benchmarks/glog_zk_results.json`](benchmarks/glog_zk_results.json) — Verified accuracy, entropy, and throughput logs
* [`test/verify_glog_zk.js`](test/verify_glog_zk.js) — Exhaustive self-check across `[256, 1023]`
* [`paper/GlogZK_Paper.pdf`](paper/GlogZK_Paper.pdf) & [`paper/GlogZK_Paper.tex`](paper/GlogZK_Paper.tex) — Technical manuscript

---

## References

1. U. Rathod, *The Geometric Prime Square Framework (Paper I)*, Zenodo, 2026. [doi:10.5281/zenodo.25553144](https://doi.org/10.5281/zenodo.25553144)
2. U. Rathod, *The Geometric Prime Square Framework (Paper II)*, Zenodo, 2026. [doi:10.5281/zenodo.25553326](https://doi.org/10.5281/zenodo.25553326)
3. U. Rathod, *The Geometric Prime Square Framework (Paper III)*, Zenodo, 2026. [doi:10.5281/zenodo.25556585](https://doi.org/10.5281/zenodo.25556585)
4. G. A. Baker Jr. and P. Graves-Morris, *Padé Approximants*, 2nd ed., Cambridge University Press, 1996.
5. J. Groth, *On the Size of Pairing-Based Non-Interactive Arguments*, EUROCRYPT 2016, Springer.
6. J. E. Volder, *The CORDIC Trigonometric Computing Technique*, IRE Transactions on Electronic Computers, 1959.
7. C. E. Shannon, *A Mathematical Theory of Communication*, Bell System Technical Journal, 1948.
