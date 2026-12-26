"""Offline checks against fixed-rate original-issue US Treasury results."""
from datetime import date, datetime
from decimal import Decimal, localcontext, ROUND_HALF_UP
from pathlib import Path
import json
import re

INPUT = Path(__file__).resolve().parent / 'examples/auctions.json'
ROOT = 'https://www.treasurydirect.gov/instit/annceresult/press/preanre/'
TOL = Decimal('0.001')


def require(ok, why):
    if not ok:
        raise ValueError(why)


def number(row, key, pattern):
    text = row[key]
    require(isinstance(text, str) and re.fullmatch(pattern, text), 'Bad ' + key)
    value = Decimal(text)
    require(value > 0, 'Expected positive ' + key)
    return value


def audit(row):
    match = re.fullmatch(r'T(2|3|5|7|10|30)-([0-9]{8})', row['id'])
    require(match, 'Unexpected ID')
    years, stamp = match.groups()
    auction = datetime.strptime(stamp, '%Y%m%d').date()
    require(re.fullmatch(re.escape(ROOT + stamp[:4] + '/R_' + stamp) + r'_[0-9]+\.pdf', row['url']),
            'Source and auction date differ')
    start, end = date.fromisoformat(row['issue']), date.fromisoformat(row['maturity'])
    require(0 < (start - auction).days <= 15, 'Unexpected auction to issue lag')
    # The selected issues use Jan/Jul 31 or May/Nov 15. No day-count adjustment.
    require((start.month, start.day) in {(1, 31), (7, 31), (5, 15), (11, 15)},
            'Unsupported coupon date')
    periods = 2 * int(years)
    index = start.year * 12 + start.month - 1 + 6 * periods
    require(date(index // 12, index % 12 + 1, start.day) == end, 'Tenor mismatch')
    coupon = number(row, 'coupon', r'[0-9]{1,2}(?:\.[0-9]{1,3})?')
    price = number(row, 'price', r'[0-9]{1,3}\.[0-9]{6}')
    target = number(row, 'yield', r'[0-9]{1,2}\.[0-9]{3}')

    def present_value(y):
        # y is the nominal annual yield in percent. Face value is 100.
        q = 1 / (1 + y / 200)
        return 100 * q**periods + coupon / 2 * sum(q**t for t in range(1, periods + 1))

    low, high = Decimal(0), Decimal(100)
    require(present_value(low) > price > present_value(high), 'Unbracketed yield')
    for _ in range(150):
        mid = (low + high) / 2
        if present_value(mid) > price:
            low = mid
        else:
            high = mid
    estimate = (low + high) / 2
    error = abs(estimate - target)
    require(error < TOL, 'Annual yield failed the tolerance')
    require(estimate.quantize(Decimal('0.001'), rounding=ROUND_HALF_UP) == target,
            'Rounded yield mismatch')
    rebuilt = present_value(target).quantize(Decimal('0.000001'), rounding=ROUND_HALF_UP)
    require(rebuilt == price, 'Rounded price mismatch')
    return dict(id=row['id'], periods=periods, semiannual_coupon=str(coupon / 2),
                published_pct=str(target), recovered_pct=f'{estimate:.15f}',
                absolute_error_pp=f'{error:.15f}', repriced_per_100=str(rebuilt))


def main():
    rows = json.loads(INPUT.read_text(encoding='utf-8'))
    require(len(rows) == len({r['id'] for r in rows}) == 9, 'Missing or duplicate case')
    with localcontext() as ctx:
        ctx.prec = 60
        results = [audit(row) for row in rows]
        # Non-matching maturity, wrong price, wrong yield, swapped source and early issue.
        for damaged in [dict(maturity='2034-11-14'), dict(price='99.220076'),
                        {'yield': '4.348'}, dict(url=rows[1]['url']), dict(issue='2024-05-15')]:
            try:
                audit({**rows[0], **damaged})
            except ValueError:
                continue
            raise RuntimeError('Corrupted example was accepted')
        report = dict(cases=len(results), precision_digits=ctx.prec, bisections=150,
                      corruption_checks=5, tolerance_pp=str(TOL),
                      max_absolute_error_pp=max((r['absolute_error_pp'] for r in results), key=Decimal),
                      results=results)
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
