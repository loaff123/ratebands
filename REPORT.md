# When a single IRR hides a decision boundary

The simulated closure example has two base IRRs. The base NPV is positive strictly between 10% and 20%. If the final payment can be anywhere from 131.7 to 132.2, **every** admissible NPV is positive only between about **12.763932% and 17.236068%**. Exactly at either lower-envelope root the worst case breaks even. A zero of an envelope is distinct from a zero of the base case.

[Microsoft's IRR documentation](https://support.microsoft.com/en-us/excel/functions/irr-function) describes an iterative, guess-based calculation. [Damodaran, chapter 5, illustration 5.19](https://pages.stern.nyu.edu/~adamodar/pdfiles/acf3E/book/ch5.pdf#page=36) discusses multiple rates of return. These motivate a check on the full sign pattern. The practical need for this particular interface remains a hypothesis. No user study was conducted.

## Model and implementation

For net amounts c₀ through cₙ and x = 1 + r > 0, multiply NPV by xⁿ. The resulting polynomial P(x) = c₀xⁿ + … + cₙ has the same sign and the same root multiplicities there. P is also the spare terminal payment in units of final-period money at that rate. Positive discount weights imply that the all-low and all-high amounts attain the extrema over the closed box. Every intermediate value is attainable by interpolation. Strict pointwise ordering between any two unequal ordered columns rules out a shared finite root. The method locates boundaries of these envelopes and of the base curve. Other individual cash-flow choices can break even anywhere the envelope contains zero.

1. **engine.mjs** scales to integer millionths. Drop leading zeros and remove factors of x at the excluded pole. The identically zero polynomial has zero sign everywhere and no isolated roots. Zero or one sign variation gives a shortcut by Descartes' rule. Otherwise, build a Sturm chain with negated pseudo-remainders normalized by positive factors. Factor out repeated roots using polynomial gcds and square-free decomposition. This retains the order of each root.
2. Count positive roots of each square-free factor using variations on half-open intervals up to a strict Cauchy bound. Bisect and refine with exact integer signs. Returned closed rational enclosures have width at most 2⁻⁵⁴ in unit rates. Resolve zero, separate overlapping enclosures and prevent straddling representable chart limits. Reuse identical columns. Evaluate interior mediants, then check parity and ordered signs. A curve without a root at an event retains its adjacent sign there.
3. **model.mjs** validates plain text, calculates rational hurdle values and prepares deterministic exports. Rounded percentages use bracket midpoints. The plot counts markers using rational comparisons before rendering pixels. **worker.mjs** runs isolation and samples 161 points away from the UI thread. **app.mjs** ignores stale responses and hides obsolete results. **profile.mjs** draws approximate SVG, flagging overlaps or out-of-range values. The CLI imports the same modules without a browser.
4. **Limits.** The solver can refuse an input after 50,000 subdivisions or when another refinement needs a denominator already over 2⁵¹². Labels have a 180-decimal guard. No partial root list is returned. The integer remainder chain can be expensive well before these limits. Timings below are observations, not worst-case guarantees. The CLI test constructs 2x⁶⁰ − (10⁸x − 1)² in millionths. Its near-pole pair exceeds the isolation budget. A user should keep this unresolved, never silently merge those roots.

## Evidence against the [criteria](ACCEPTANCE.md)

* **Real examples.** [Nine Treasury results](DATA.md) cover standard fixed coupons, full regular half-years and no accrued interest. The JavaScript roots round to the published nominal annual yields. Independent 60-digit Decimal bisection and price reconstruction gave a maximum absolute annual discrepancy of 0.000000159325301 percentage points, below 0.001. Five corrupt records were rejected. [Raw checks](evidence/auctions.json). These published prices and yields are linked by pricing conventions. This checks implementation and rounding, with no claim of forecasting performance.
* **Independent symbolic comparison.** Seed 924317 produced 633 distinct panels. SymPy intervals and independent rational evaluation verified 1,992 curve roots including 354 repeated, 186 even, 877 negative-rate and 102 zero-rate roots. Counts overlap. Merging identical events gave 1,502 point checks and 2,135 open bands. The verifier checks the square-free part at both rational endpoints and compares root counts, multiplicities and signs. Small cases used 108,399 corner combinations at 1,429 band samples. All 20 deliberate corruptions were rejected. [Breakdown](evidence/oracle.json).
* **Review.** A boundary error surfaced with −900000000000 followed by 989999999999.999900. The true root just below 10% was counted in a chart starting at 10% after rounding. The engine now separates selectable boundaries and the renderer compares exact fractions. Regression tests cover this example and 24 nearby or exact positions at eight boundaries. Overlong negative amounts previously risked silent browser truncation to a valid 20-character amount. Inputs now preserve at least one invalid extra character. CLI checks alter each of the four exports in turn, reject malformed files and verify that existing output survives.
* **Product.** Chromium tests refresh a project subpath at widths 320, 390, 768 and 1366. They check keyboard navigation, labelled controls, chart geometry, Chinese and English, errors, local processing after disconnect, four downloads against the CLI, request origins, asset digests and the console. These checks cover emulated viewport sizes. Physical devices, other browser engines and screen-reader sessions remain untested. The page includes no analytics or external runtime libraries. Following an external source link leaves the page.

### Same inputs, different methods

[Every input, output and mismatch](evidence/comparison.json) · [Timing](evidence/timing.json) · [Stress](evidence/stress.json)

Seed 402816 generated a deliberately difficult mix of 4 simulated examples, 9 auctions, 72 constructed quadratics and 48 mixed polynomials of degree 3–12. Each method received the same base column, one logical CPU and a 5 s ceiling per case. Method order rotated. Score distinct roots on [−50%, 150%], matching one to one within 10⁻⁸ in unit rates. The exact method also solves outside that window. SymPy independently verified all 120 in-window roots on 133 inputs. The baselines are simple implementations here. No commercial product was benchmarked.

| Method | Exact count and locations within tolerance, cases | Missed | Unmatched outputs | Median ms | Maximum ms |
|---|---:|---:|---:|---:|---:|
| Integer isolation | 133 | 0 | 0 | 0.09148 | 7.8774 |
| Newton from 10%, up to 50 steps | 85 | 49 | 10 | 0.00125 | 3.3265 |
| Newton from 21 evenly spaced guesses | 110 | 0 | 43 | 0.01232 | 2.3605 |
| 400 cells, sign changes and bisection | 90 | 56 | 1 | 0.00623 | 0.8458 |

The exact method had the slowest median. The 21-start method found every reference here, but near a double root it sometimes reported two candidates for one rate. For example, the touching case yielded approximately 0.09999999387 and 0.10000001046. The single-start method missed the second root in the closure case. Sign-change grids can skip a tangency or two close crossings in a single cell. These counts depend on the inputs, tolerance and stopping rules. They do not estimate failure rates in ordinary budgets.

On Linux x64, AMD EPYC 9V74, Node 24.22.3, seven separate dense degree-60 panels with three amount columns took 206–317 ms each, median 286.819 ms. Peak process RSS was 74,884 KiB against 262,144 KiB. Stress uses one process and excludes startup, file I/O and browser rendering.

## Reproduce from the source directory

See [runtime.lock](runtime.lock). The application uses built-ins. For the optional Linux verification suite, use Python 3.12, a Chromium executable named `chromium` on PATH, and the pinned [requirements](requirements.txt). SymPy and mpmath use BSD licences. Playwright uses Apache-2.0. Its Python dependencies include greenlet, pyee and typing_extensions under their respective licences. No dependency is redistributed. Install into a separate environment once. Then the tests run offline.

```sh
set -eu
python3 -m venv ../rate-venv
. ../rate-venv/bin/activate
python -m pip install -r requirements.txt
run=$(mktemp -d)
node --test verify.mjs
node cli.mjs demo "$run/demo" > "$run/demo.json"
cmp "$run/demo.json" evidence/demo.json
node cli.mjs check "$run/demo/flows.csv" 2 "$run/demo"
python -I -B check-cli.py
python -I -B check-auctions.py > "$run/auctions.json"
cmp "$run/auctions.json" evidence/auctions.json
python -I -B oracle.py > "$run/oracle.json"
cmp "$run/oracle.json" evidence/oracle.json
taskset -c 0 node benchmark.mjs > "$run/comparison.json" 2> "$run/timing.json"
cmp "$run/comparison.json" evidence/comparison.json
python -I -B check-reference.py
taskset -c 0 node benchmark.mjs --stress
python -B browser.py "$run/screens"
python -I -B release.py "$run/RateBands.zip"
```

Use an available CPU number if CPU 0 is unavailable. Compare timings separately. Floating-point baseline output can differ across runtimes. The ZIP contains an SHA-256 manifest. Extract it in a clean directory, run `sha256sum -c MANIFEST.sha256` inside RateBands and repeat the commands. With the same Python and zlib versions, rebuilding should produce the same bytes.
