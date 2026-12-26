"""Exercise the actual command line, including refusal and tamper detection."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import subprocess

root = Path(__file__).resolve().parent
def run(*args, error=None):
    p=subprocess.run(['node',root/'cli.mjs',*args],capture_output=True,text=True,timeout=10)
    if error is None:
        assert p.returncode==0,p.stderr
        return json.loads(p.stdout)
    assert p.returncode==2 and not p.stdout and error in p.stderr,p

with TemporaryDirectory() as tmp:
    d=Path(tmp)
    trusted=root/'examples/closure.csv'
    out=d/'result'
    run('run',trusted,'12',out)
    run('run',trusted,'12',out,error='EEXIST')
    run('check',trusted,'12.0',out,error='Mismatch')
    for file in ['audit.json','flows.csv','roots.csv','bands.csv']:
        f=out/file
        raw=f.read_bytes()
        f.write_bytes(raw.replace(b'1',b'2',1))
        run('check',trusted,'12',out,error='Mismatch '+file)
        f.write_bytes(raw)
    assert run('check',trusted,'12',out)['verified']
    reject=d/'invalid'
    run('run',root/'examples/broken.csv','12',reject,error='period')
    for r in ['-100','1000001','']:
        run('run',trusted,r,reject,error='rate' if r else 'decimal')
    src=d/'bad.csv'
    for data,msg in [(b'X'*8193,'size'),(b'\xff','utf-8')]:
        src.write_bytes(data)
        run('run',src,'0',reject,error=msg)
    # The two near-pole roots would need more precision than the work guard allows.
    amounts={0:'0.000002',58:'-10000000000',59:'200',60:'-0.000001'}
    src.write_text('period,low,base,high\n'+''.join(
        str(i)+(','+amounts.get(i,'0'))*3+'\n' for i in range(61)))
    run('run',src,'0',reject,error='Isolation work limit')
    assert not reject.exists()
print('PASS CLI round trip, refusal, four changed files, bad inputs and preservation')
