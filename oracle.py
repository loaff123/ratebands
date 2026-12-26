"""Independent exact checks for the Node rate bands. Run from any directory."""
from collections import Counter
from copy import deepcopy
from fractions import Fraction
from functools import lru_cache
from itertools import product
import json
from math import comb
from pathlib import Path
from random import Random
import re
import subprocess
import sys

from sympy import Poly, Symbol, ZZ

ROOT = Path(__file__).resolve().parent
X = Symbol("x")
SEED = 924317
SCALE = 10**6
TOL = Fraction(1, 10**12)


def require(ok, reason):
    if not ok:
        raise AssertionError(reason)


def amount(n):
    """Format an integer in millionths without an intermediate float."""
    require(abs(n) <= 999_999_999_999 * SCALE, "test generator exceeded input cap")
    whole, rest = divmod(abs(n), SCALE)
    return (("-" if n < 0 else "") + f"{whole}.{rest:06}").rstrip("0").rstrip(".")


def fixed(c):
    return [[str(x)] * 3 for x in c]


def cases():
    # Constant signs, the excluded pole, coincident roots and close but
    # distinct rates. Rational factors in close have roots about 1e-16 apart.
    close = 10**8
    for c in (
        [1], [-1], [0], [1, 0], [-1, 0], [0, 0], [1, -1], [0, 1, -4, 4, 0, 0],
        [-100, 230, -132], [-1000, 800, 1000, 1300, -2200],
        [1, -4, 6, -4, 1], [1, 0, -2, 0, 1], [1, -3, -1],
        [999999999999, "-0.000001"], ["-0.000001", 999999999999],
        [amount(v) for v in (close*(close+1), -2*close*(close+2)-1, (close+1)*(close+2))],
        [amount((-1)**i * comb(60, i)) for i in range(61)],
        [1]+[0]*59+[-1],
    ):
        yield "edge", fixed(c)
    for panel in (
        [["-1", "0", "1"], ["0"] * 3],
        [["0", "0", "0"], ["-1", "0", "0"], ["-1", "0", "1"]],
        [["-1"] * 3, ["1", "1", "2"]],
        [["-1"] * 3, ["1", "2", "2"]],
        [["-999999999999"] * 3, ["999999999998", "999999999998.000001", "999999999998.000002"]],
    ):
        yield "edge", panel
    for c in product(range(-2, 3), repeat=3):
        yield "quadratic", fixed(c)
    rng = Random(SEED)
    for _ in range(96):
        c = [rng.choice([-1, 1])]
        for _ in range(rng.randint(1, 4)):
            a, b = rng.randint(1, 17), rng.randint(-5, 20)
            for _ in range(rng.randint(1, 3)):
                c = [a*u - b*v for u, v in zip(c+[0], [0]+c)]
        yield "factored", fixed(map(amount, c))
    for _ in range(384):
        panel = []
        for _ in range(rng.randint(2, 13)):
            base = rng.randint(-200, 200)*10**rng.randint(0, 6)
            lo = base - rng.choice([0, 1, rng.randint(0, 10_000_000)])
            hi = base + rng.choice([0, 1, rng.randint(0, 10_000_000)])
            panel.append(list(map(amount, (lo, base, hi))))
        yield "bounded", panel
    for _ in range(5):
        panel = []
        for _ in range(61):
            center = rng.randint(-10**11, 10**11)
            panel.append(list(map(amount, (center-10, center, center+10))))
        yield "dense", panel


def parse_bound(s):
    require(type(s) is str and re.fullmatch(r"-?[0-9]+(?:/[1-9][0-9]*)?", s),
            "invalid rational endpoint")
    # x = 1 + r maps the rate domain onto the positive reals.
    return 1 + Fraction(s)


@lru_cache(maxsize=2048)
def reference(column):
    poly = Poly.from_list(list(column), X, domain=ZZ)
    if poly.is_zero:
        return (), ()
    # Strip roots at x=0. Their financial interpretation is the excluded
    # rate of -100%. No other root or sign on the positive axis changes.
    while poly.TC() == 0:
        poly = poly.exquo(Poly(X, X, domain=ZZ))
    roots = poly.intervals(inf=0)
    return roots, tuple(map(int, poly.sqf_part().all_coeffs()))


def evaluate(c, x):
    # Exact sign of p(x), scaled by a positive power of the denominator.
    u, v = x.numerator, x.denominator
    y, den = 0, 1
    for a in c:
        y = y*u + den*a
        den *= v
    return y


def verify(panel, report):
    counts = Counter()
    rows = [[int(Fraction(v)*SCALE) for v in row] for row in panel]
    events = report["events"]
    require(type(events) is list, "events must be a list")
    last = 0
    samples = []
    brackets = [[], [], []]
    claimed = report["samples"]
    require(type(claimed) is list and len(claimed) == len(events)+1, "wrong sample count")
    for j, e in enumerate(events):
        lo, hi = parse_bound(e["lo"]), parse_bound(e["hi"])
        require(last < lo <= hi and hi-lo <= TOL, "invalid or overlapping interval")
        require(last < parse_bound(claimed[j]) < lo, "sample outside open band")
        samples.append((last + lo)/2)
        last = hi
        m = e["multiplicity"]
        require(type(m) is list and len(m) == 3 and
                all(type(k) is int and k >= 0 for k in m) and any(m), "multiplicities")
        for i, k in enumerate(m):
            if k:
                brackets[i].append((lo, hi, k))
    require(last < parse_bound(claimed[-1]), "last sample outside open band")
    samples.append(last + 1)
    counts["events"] = len(events)
    for i, column in enumerate(zip(*rows)):
        roots, coeffs = reference(column)
        counts["zero_curves"] += not coeffs
        require(len(brackets[i]) == len(roots), f"wrong root count in curve {i}")
        for (lo, hi, k), ((left, right), mult) in zip(brackets[i], roots):
            require(mult == k, "wrong root multiplicity")
            require(Fraction(left) <= hi and Fraction(right) >= lo, "missed reference interval")
            # Overlap alone is insufficient. A zero or a sign change of
            # the square-free part proves that a root is inside. Disjoint
            # intervals plus the exact count prove that each has only one.
            require(evaluate(coeffs, lo)*evaluate(coeffs, hi) <= 0, "bracket misses root")
            counts["curve_roots"] += 1
            counts["repeated"] += k > 1
            counts["even"] += k % 2 == 0
            counts["negative_rate"] += bool(right <= 1 and left < 1)
            counts["zero_rate"] += lo <= 1 <= hi and evaluate(coeffs, Fraction(1)) == 0

    # A curve without this root is continuous and has constant sign over
    # the disjoint bracket. Evaluate its value at the left endpoint.
    for event in events:
        x = parse_bound(event["lo"])
        expected = []
        for k, col in zip(event["multiplicity"], zip(*rows)):
            v = sum(c*x**(len(rows)-1-i) for i,c in enumerate(col))
            expected.append(0 if k else int(v>0)-int(v<0))
        require(event["signs"] == expected and all(type(v) is int for v in event["signs"]),
                "wrong event signs")
        counts["point_checks"] += 1

    require(type(report["signs"]) is list and len(report["signs"]) == len(samples),
            "wrong number of open bands")
    for x, signs in zip(samples, report["signs"]):
        # Directly discount the cash flows, retaining the exact denominator.
        factors = [x.denominator**i * x.numerator**(len(rows)-1-i) for i in range(len(rows))]
        values = [sum(v*f for v, f in zip(col, factors)) for col in zip(*rows)]
        require(type(signs) is list and all(type(s) is int for s in signs)
                and signs == [(v > 0)-(v < 0) for v in values], "wrong open-band signs")
        counts["open_bands"] += 1
        if len(rows) <= 9:
            terms = [sorted({lo*f, hi*f}) for (lo, _, hi), f in zip(rows, factors)]
            corners = [sum(choice) for choice in product(*terms)]
            require(min(corners) == values[0] <= values[1] <= values[2] == max(corners),
                    "independent box extrema")
            counts["corner_bands"] += 1
            counts["corners"] += len(corners)
    return counts


def controls():
    panel = [["-1"]*3, ["1", "2", "3"]]
    valid = dict(events=[dict(lo=f"{i}/1", hi=f"{i}/1",
                              signs=[(j>i)-(j<i) for j in range(3)],
                              multiplicity=[int(j == i) for j in range(3)]) for i in range(3)],
                 samples=["-1/2", "1/2", "3/2", "3/1"],
                 signs=[[1,1,1], [-1,1,1], [-1,-1,1], [-1,-1,-1]])
    verify(panel, valid)
    edits = [
        lambda r: r["events"][0]["signs"].__setitem__(0, 1),
        lambda r: r["events"].pop(),
        lambda r: r["events"].reverse(),
        lambda r: r["events"].append(r["events"][-1]),
        lambda r: r["events"][1].update(lo="0/1"),
        lambda r: r["events"][0].update(lo="-1/1"),
        lambda r: r["events"][0].update(hi="1/1000"),
        lambda r: r["events"][0].update(lo="1/10", hi="1/10"),
        lambda r: r["events"][0].update(lo="0/0"),
        lambda r: r["events"][2].update(multiplicity=[0, 0, 2]),
        lambda r: r["events"][2].update(multiplicity=[0, 1, 0]),
        lambda r: r["events"][2].update(multiplicity=[0, 0, True]),
        lambda r: r["events"][2].update(multiplicity=[0, 0, 0]),
        lambda r: r["samples"].pop(),
        lambda r: r["samples"].__setitem__(1, "0/1"),
        lambda r: r["samples"].__setitem__(-1, "2/1"),
        lambda r: r["signs"].pop(),
        lambda r: r["signs"][0].pop(),
        lambda r: r["signs"][1].__setitem__(1, -1),
        lambda r: r["signs"][-1].__setitem__(0, False),
    ]
    for edit in edits:
        bad = deepcopy(valid)
        edit(bad)
        try:
            verify(panel, bad)
        except AssertionError:
            continue
        raise AssertionError("corruption accepted")
    return len(edits)


def main():
    rejected = controls()
    jobs = list(cases())
    require(len({json.dumps(p) for _, p in jobs}) == len(jobs), "duplicate test panel")
    stats = Counter()
    for start in range(0, len(jobs), 20):
        chunk = jobs[start:start+20]
        p = subprocess.run(["node", "bridge.mjs"], cwd=ROOT,
                           input=json.dumps([panel for _, panel in chunk]), text=True,
                           check=True, timeout=120, stdout=subprocess.PIPE)
        for j, ((name, panel), result) in enumerate(zip(chunk, json.loads(p.stdout), strict=True)):
            try:
                stats.update(verify(panel, result))
            except Exception:
                print(json.dumps(dict(index=start+j, name=name, panel=panel)), file=sys.stderr)
                raise
    print(json.dumps(dict(seed=SEED, panels=len(jobs), independent_counts=dict(stats),
                          cases=dict(Counter(tag for tag, _ in jobs)),
                          corruptions_rejected=rejected), indent=2))


if __name__ == "__main__":
    main()
