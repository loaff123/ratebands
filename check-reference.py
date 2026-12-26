"""Check every scored benchmark reference against independent SymPy intervals."""
import json
from pathlib import Path
from sympy import Poly, Rational, symbols

data=json.loads(Path('evidence/comparison.json').read_text())
assert data['domain']==[-0.5,1.5]
x=symbols('x')
count=0
for p in data['panels']:
    poly=Poly.from_list([Rational(s) for s in p['flows']],gens=x)
    roots=poly.intervals(eps=Rational(1,10**18),inf=Rational(1,2),sup=Rational(5,2))
    assert len(roots)==len(p['reference']),p['id']
    for ((lo,hi),order),ref in zip(roots,p['reference'],strict=True):
        assert abs(float((lo+hi)/2-1)-ref)<1e-14,p['id']
        count+=1
assert count==data['totals']['expected']
print('SymPy matches',count,'distinct in-window roots across',len(data['panels']),'inputs')
