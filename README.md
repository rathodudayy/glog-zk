# Glog-ZK: 50-Constraint Quadratic-Chamber Logarithm for ZK Circuits & On-Chain Arithmetic

**Author:** Udaybhansinh Rathod ([ORCID: 0009-0005-5042-4586](https://orcid.org/0009-0005-5042-4586))  
**Paper:** [GlogZK_Paper.pdf](paper/GlogZK_Paper.pdf) ([LaTeX source](paper/GlogZK_Paper.tex))  
**Framework:** Geometric Prime Square (GPS) — [Paper I](https://doi.org/10.5281/zenodo.25553144) · [Paper II](https://doi.org/10.5281/zenodo.25553326) · [Paper III](https://doi.org/10.5281/zenodo.25556585)

`Glog-ZK` computes the natural logarithm $\ln(x)$ in $10^{18}$ WAD fixed-point using **pure integer arithmetic** — zero floating-point operations, zero Taylor loops, and only **50 R1CS constraints** (`49` variables) in Circom 2.1.

## Why It Matters

Standard fixed-point logarithm circuits in ZK-SNARKs use degree-8 to degree-11 polynomial or Chebyshev approximations (~350–900 R1CS constraints). `Glog-ZK` replaces high-degree polynomials with the **Quadratic-Chamber Padé-[1/1] identity**:

$$\ln(x) \approx 2\ln(S) + \frac{2(u - S^2)}{u + S^2} + k\ln(4)$$

where $x$ is normalized by $4^k$ into $u \in [256, 1024)$, $S = \lfloor \sqrt{u} \rfloor \in [16, 31]$, and each term maps directly to verified code:
1. **Chamber Verification ([`glog_zk.circom#L41-L54`](circuits/glog_zk.circom#L41-L54)):** $S^2 \le u < (S+1)^2$ via two 6-bit range checks (`rem = u - S^2`, `2S - rem`).
2. **Bilinear $4 \times 4$ Anchor Lookup ([`glog_zk.circom#L56-L75`](circuits/glog_zk.circom#L56-L75)):** `idx = S - 16` in `[0..15]` uses only **5 non-linear multiplications**.
3. **Single-Division Padé-[1/1] Residual ([`glog_zk.circom#L77-L93`](circuits/glog_zk.circom#L77-L93) · [`GlogZK.sol#L121-L135`](contracts/GlogZK.sol#L121-L135)):** $q(u + S^2) + e = 2 \cdot \mathrm{WAD} \cdot (u - S^2)$ with $0 \le e < u + S^2$.

### Why Is the Max Relative Error `0.002401%` (`0.000136` abs)?
Inside chamber $S$, writing $u = S^2(1 + \delta)$ with $\delta = (u - S^2)/S^2 < 2/S$, the Padé-[1/1] truncation error is:

$$\ln(1 + \delta) - \frac{2\delta}{2 + \delta} = \frac{\delta^3}{12} - \frac{\delta^4}{8} + \cdots$$

At the worst point in $[256, 1024)$ — the upper edge of the smallest chamber $S = 16$ ($u = 288$, $\delta = 32/256 = 1/8$) — $\delta^3/12 = 1/6144 \approx 0.000163$, and the full series gives `0.00013598` absolute error (`0.002401%` relative). Shifting the band to $S \in [64, 127]$ (`glog64`) shrinks $\delta$ by $4\times$ and the cubic error by **$64\times$** to `< 0.0000764%`.

## Verified Benchmarks

| Metric | Value | Scope / Notes |
| --- | --- | --- |
| **Circom R1CS Cost** | **50 constraints** (`49` vars) | BN254 scalar field (`circuits/glog_zk.circom`) |
| **Exhaustive Domain Check** | **768 / 768 passed** | All integers $u \in [256, 1023]$ |
| **Max Relative Error (R1CS)** | **0.002401%** | Max abs error `0.00013598` |
| **`glog16` / `glog64` Sweep** | **< 0.004704%** / **< 0.0000764%** | Tested up to $2^{128} - 1$ |
| **Shannon Entropy ($H_{\text{GPS}}$)** | **$\le 3.45 \times 10^{-7}$ abs error** | Uniform, Zipf, Prime-gap, Near-deterministic |
| **JS BigInt Throughput** | **1,205,160 ops/sec** | `100,000` ops in `83 ms` |

## Repository Layout

- `circuits/glog_zk.circom` — Circom 2.1.6 `GlogZKChamber16` template (`50` R1CS constraints)
- `contracts/GlogZK.sol` — Solidity `^0.8.20` $O(1)$-gas `glogWad(uint256)` & `entropyWad(uint256[])`
- `js/glog_zk.js` — Standalone BigInt reference engine & benchmark runner
- `benchmarks/glog_zk_results.json` — Verified accuracy, entropy, and throughput logs
- `test/verify_glog_zk.js` — Exhaustive self-check across `[256, 1023]`
- `paper/GlogZK_Paper.tex` & `paper/GlogZK_Paper.pdf` — Technical manuscript

## Worked Formula Examples

### Example 1: Direct Band Input ($u = 300$)
1. Chamber index: $S = \lfloor \sqrt{300} \rfloor = 17$, so $S^2 = 289$ and $\mathrm{rem} = 300 - 289 = 11$.
2. Denominator: $\mathrm{den} = u + S^2 = 300 + 289 = 589$.
3. Anchor lookup: $A(17) = \mathrm{round}(2\ln(17) \cdot 10^{18}) = 5666426688112432160$.
4. Padé-[1/1] residual: $q = \lfloor 2 \cdot 10^{18} \cdot 11 / 589 \rfloor = 37351443123938879$.
5. Result: $A(17) + q = 5.703778131\ldots \times 10^{18}$ vs. $\ln(300) \approx 5.703782475$ (**0.000076% error**).

### Example 2: Solidity & Circom Usage
```solidity
import "./GlogZK.sol";

uint256 lnMillion = GlogZK.glogWad(1_000_000); // ~13.815510213e18 (0.000003% err)
uint256[] memory w = new uint256[](4);
w[0] = 10; w[1] = 20; w[2] = 30; w[3] = 40;
uint256 H = GlogZK.entropyWad(w); // deterministic Shannon entropy in 1e18 nats
```

```circom
include "circuits/glog_zk.circom";
// Instantiates GlogZKChamber16: 50 R1CS constraints on u in [256, 1024)
```

## Quick Verification

```bash
node test/verify_glog_zk.js
```

## References

1. U. Rathod, *The Geometric Prime Square Framework (Paper I)*, Zenodo, 2026. [doi:10.5281/zenodo.25553144](https://doi.org/10.5281/zenodo.25553144)
2. U. Rathod, *The Geometric Prime Square Framework (Paper II)*, Zenodo, 2026. [doi:10.5281/zenodo.25553326](https://doi.org/10.5281/zenodo.25553326)
3. U. Rathod, *The Geometric Prime Square Framework (Paper III)*, Zenodo, 2026. [doi:10.5281/zenodo.25556585](https://doi.org/10.5281/zenodo.25556585)
4. G. A. Baker Jr. and P. Graves-Morris, *Padé Approximants*, 2nd ed., Cambridge University Press, 1996.
5. J. Groth, *On the Size of Pairing-Based Non-Interactive Arguments*, EUROCRYPT 2016, Springer.
6. J. E. Volder, *The CORDIC Trigonometric Computing Technique*, IRE Trans. Electronic Computers, 1959.
7. C. E. Shannon, *A Mathematical Theory of Communication*, Bell System Technical Journal, 1948.

