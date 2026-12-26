import test from 'node:test'
import assert from 'node:assert/strict'
import {atRate,columns,fraction,money,solve} from './engine.mjs'
import {analyze,csvLimit,decimal,files,header,midpoint,num,parse,parts,price,serialize,summary} from './model.mjs'
import {cashCases} from './examples.mjs'
import auctions from './examples/auctions.json' with {type:'json'}

const fixed=x=>[String(x),String(x),String(x)]
const flows=(...xs)=>xs.map(fixed)
const cases=cashCases(auctions)
const sample=id=>cases.find(x=>x.id===id).rows
const sign=n=>n<0n?-1:n>0n?1:0
const cmp=(q,r)=>{
  const [n,d]=parts(q),[a,b]=parts(r)
  return sign(n*b-a*d)
}
function encloses(event,exact){
  assert.ok(cmp(event.lo,exact)<=0 && cmp(event.hi,exact)>=0,'lost '+exact)
  assert.ok(cmp(event.lo,event.hi)<=0)
  const [a,b]=parts(event.lo),[c,d]=parts(event.hi)
  assert.ok((c*b-a*d)*10n**12n<=b*d)
}

// Direct discounted sum in integer millionths, independent of Horner evaluation.
function discounted(rows,n,d){
  return [0,1,2].map(j=>{
    const last=BigInt(rows.length-1)
    let total=0n
    for(let i=0;i<rows.length;i++){
      const t=BigInt(i)
      total+=money(rows[i][j])*d**t*(n+d)**(last-t)
    }
    return fraction(total,1000000n*(n+d)**last)
  })
}

test('decimal cash inputs preserve all six places beyond Number safe precision',()=>{
  assert.equal(money('-999999999998.999999'),-999999999998999999n)
  assert.equal(money('999999999999'),999999999999000000n)
  assert.equal(money('0.000001'),1n)
  assert.equal(money('-0.000'),0n)
  for(const s of [0n,0,true,null,undefined,[],{},'',' ','-','-0.','01','.1','1e3','1,000',
      '0.0000001','3 ',' 5','999999999999.000001','1000000000000','NaN','Infinity','="1"']){
    assert.throws(()=>money(s))
  }
})

test('rate fractions reduce and decimal ties round away from zero',()=>{
  assert.equal(fraction(0n,17n),'0/1')
  assert.equal(fraction(-42n,36n),'-7/6')
  assert.throws(()=>fraction(2n,0n))
  assert.throws(()=>fraction(2n,-1n))
  assert.equal(decimal('1/8',2),'0.13')
  assert.equal(decimal('-1/8',2),'-0.13')
  assert.equal(decimal('-1/201',2),'0.00')
  assert.equal(decimal('199/200',2),'1.00')
  assert.equal(decimal('1/8',0,100n),'13')
})

test('row shape, sparse cells and independent bounds are enforced',()=>{
  for(const x of [null,[],new Array(1),[new Array(3)],[['1','2']],[['1','2','3','4']],
    [['3','2','3']],[['1','3','2']],Array(62).fill(fixed(1))]){
    assert.throws(()=>columns(x))
  }
  const rows=Array(61).fill(['-999999999998.999999','0','999999999998.999999'])
  const text=serialize(rows)
  assert.ok(text.length<csvLimit)
  assert.deepEqual(parse(text),rows)
})

test('CSV accepts BOM, CRLF, optional final newline and rejects ambiguous rows',()=>{
  const t=header+'\n0,-1.500,0,1\n1,0,0,0\n'
  assert.equal(serialize(parse('\uFEFF'+t.replaceAll('\n','\r\n'))),t)
  assert.deepEqual(parse(t.trimEnd()),parse(t))
  for(const body of ['', '1,0,0,0','00,0,0,0','0,1,,2','0,0,0,0,','0,0,0,0\n0,0,0,0',
      '0,1,2,3\n2,1,2,3','0,"1",2,3','0,=1,2,3','0,0,0,0\n\n','0,0,0,0\r']){
    assert.throws(()=>parse(header+'\n'+body))
  }
  assert.throws(()=>parse('period,high,base,low\n0,1,1,1'))
  assert.throws(()=>parse(t+'0'.repeat(csvLimit)))
})

test('strict domain, zero-time costs and long finite discounted sums',()=>{
  for(const [n,d] of [[-5n,5n],[-6n,5n],[1n,0n],[7n,-3n]]) assert.throws(()=>atRate(flows(1),n,d))
  assert.deepEqual(atRate(flows('-2.5'),-99999999n,100000000n),fixed('-5/2'))
  for(const p of ['-100','-100.000001','1000000.000001','-1e-6']) assert.throws(()=>price(flows(1),p))
  const long=[...flows('-0.000001','999999999999'),...Array(58).fill(fixed(0)),fixed('0.000001')]
  for(const pct of ['-99.999999','-88.123456','0','999999.999999','1000000']){
    const n=money(pct),d=100000000n
    const exact=discounted(long,n,d)
    assert.deepEqual(atRate(long,n,d),exact)
    assert.deepEqual(price(long,pct).npv,exact)
  }
})

test('plot conversion avoids Infinity / Infinity and double exponents',()=>{
  const d=10n**420n
  for(const s of [1n,-1n]){
    const q=fraction(s*(3n*d+1n),2n*d)
    assert.ok(Math.abs(num(q)-Number(s)*1.5)<1e-14)
  }
  assert.equal(num(fraction(1n,10n**301n)),1e-301)
  assert.equal(num(fraction(-1n,10n**310n)),-1e-310)
  const long=[...flows('-0.000001','999999999999'),...Array(58).fill(fixed(0)),fixed('0.000001')]
  const q=price(long,'999999.999999').npv[1]
  assert.ok(Math.abs(num(q)-99990000.999899)<1e-5)
})

test('small nonzero NPV retains its sign even below the cash input resolution',()=>{
  const rows=[fixed(0),['-0.000001','0','0.000001']]
  const r=summary(rows,analyze(rows),'200')
  assert.deepEqual(r.npvSigns,[-1,0,1])
  assert.deepEqual(r.npv,['(−0.000001, 0)','0.000000','(0, 0.000001)'])
  assert.deepEqual(r.finalMargin,['-0.000001','0.000000','0.000001'])
})

test('closure exposes all seven open regimes and exact end-period margin',()=>{
  const rows=sample('closure'),r=analyze(rows)
  assert.deepEqual(r.signs,[[-1,-1,-1],[-1,-1,1],[-1,1,1],[1,1,1],[-1,1,1],[-1,-1,1],[-1,-1,-1]])
  assert.deepEqual(r.events.map(e=>e.signs),[[-1,-1,0],[-1,0,1],[0,1,1],[0,1,1],[-1,0,1],[-1,-1,0]])
  encloses(r.events[1],'1/10')
  encloses(r.events[4],'1/5')
  assert.deepEqual(summary(rows,r,'12').distinctRates,[2,2,2])
  const v=price(rows,'12')
  assert.deepEqual(v.npv,['-25/784','25/196','575/1568'])
  assert.deepEqual(v.finalMargin,['-1/25','4/25','23/50'])
  // Subtract the allowable fee at maturity. One micro-unit more turns NPV negative.
  for(const [delta,expected] of [[0n,0],[1n,-1],[-1n,1]]){
    const adjusted=flows(-100,230,decimal(fraction(-132160000n-delta,1000000n)))
    assert.equal(sign(parts(price(adjusted,'12').npv[1])[0]),expected)
  }
})

test('touching the hurdle changes no open signs and leaves zero fee headroom',()=>{
  const rows=sample('touch'),r=analyze(rows)
  assert.deepEqual(r.events.map(x=>x.multiplicity),[[0,0,1],[0,2,0],[0,0,1]])
  assert.deepEqual(r.signs[1],r.signs[2])
  assert.deepEqual(r.events[1].signs,[-1,0,1])
  assert.deepEqual(price(rows,'10').finalMargin,['-1/100','0/1','1/100'])
  assert.deepEqual(summary(rows,r,'10').distinctRates,[0,1,2])
})

test('cluster has a narrow strictly positive band despite cancellation',()=>{
  const rows=sample('cluster'),r=analyze(rows)
  assert.equal(r.events.length,2)
  encloses(r.events[0],'1/10')
  encloses(r.events[1],'100001/1000000')
  assert.deepEqual(r.signs,[[-1,-1,-1],[1,1,1],[-1,-1,-1]])
  assert.deepEqual(price(rows,'10.00005').finalMargin,fixed('1/400'))
})

test('negative rates are retained, negative and zero discount factors excluded',()=>{
  const r=analyze(sample('decline'))
  assert.equal(r.events.length,3)
  for(const [i,q] of ['-6/25','-1/5','-4/25'].entries()) encloses(r.events[i],q)
  assert.deepEqual(solve(flows(1,2,1,0,0)).events,[])
  assert.deepEqual(solve(flows(1,-1,1)).events,[])
})

test('zero polynomial, nonzero constant and mixed zero columns stay distinct',()=>{
  for(const [rows,counts] of [[flows(0,0),['all','all','all']],[flows(-1),[0,0,0]],
      [[['-3','0','1'],fixed(0)],[0,'all',0]],[[['0','0','1'],fixed(0)],['all','all',0]]]){
    const r=analyze(rows)
    assert.equal(r.events.length,0)
    assert.deepEqual(summary(rows,r,'0').distinctRates,counts)
  }
})

test('leading and trailing zero periods preserve roots, only delays change present value',()=>{
  const rows=flows(-100,230,-132)
  const expected=analyze(rows)
  for(const shifted of [[fixed(0),...rows],[...rows,fixed(0)]]){
    const r=analyze(shifted)
    assert.deepEqual(r.signs,expected.signs)
    assert.deepEqual(r.events,expected.events)
  }
  assert.deepEqual(atRate([...rows,fixed(0)],1n,2n),atRate(rows,1n,2n))
  assert.deepEqual(atRate([fixed(0),...rows],1n,2n),fixed('-32/9'))
})

test('time reversal reciprocates growth factors, scaling by a negative flips signs',()=>{
  const original=flows(2,-7,3) // (2x-1)(x-3)
  const r=analyze(original),reversed=analyze(original.toReversed())
  encloses(r.events[0],'-1/2')
  encloses(r.events[1],'2/1')
  encloses(reversed.events[0],'-2/3')
  encloses(reversed.events[1],'1/1')
  assert.deepEqual(analyze(flows(-6,21,-9)).signs,r.signs.map(a=>a.map(x=>-x)))
})

test('high multiplicities and a zero-rate crossing survive factorization',()=>{
  let coeff=[1]
  for(const factor of [[2,-1],[2,-1],[1,-1],[1,-1],[1,-1],[1,-3]]){
    coeff=Array.from({length:coeff.length+1},(_,i)=>factor[0]*(coeff[i]??0)+factor[1]*(coeff[i-1]??0))
  }
  const r=analyze(flows(...coeff))
  assert.deepEqual(r.events.map(e=>e.multiplicity),[[2,2,2],[3,3,3],[1,1,1]])
  for(const [i,q] of ['-1/2','0/1','2/1'].entries()) encloses(r.events[i],q)
  assert.deepEqual(r.signs[0],r.signs[1])
  assert.notDeepEqual(r.signs[1],r.signs[2])
})

test('display preserves tiny signed rates, exact zero and distance from the pole',()=>{
  const pole=analyze(flows('999999999999','-0.000001')).events[0]
  const d=999999999999000000n
  encloses(pole,fraction(1n-d,d))
  assert.match(pole.percent,/^-99\.9{15}/)
  for(const [s,value] of [[-1,'999999999997.999999'],[0,'999999999998'],[1,'999999999998.000001']]){
    const e=analyze(flows('-999999999998',value)).events[0]
    encloses(e,fraction(BigInt(s),999999999998000000n))
    assert.equal(Math.sign(Number(e.percent)),s)
    assert.ok(Math.abs(Number(e.percent)-s*1e-16)<1e-25)
  }
})

test('identical columns merge whereas micro-unit differences stay disjoint',()=>{
  const rows=[fixed('-999999999999'),['999999999998','999999999998.000001','999999999998.000002']]
  const r=analyze(rows)
  assert.equal(r.events.length,3)
  assert.equal(new Set(r.events.map(e=>e.percent)).size,3)
  for(const [i,e] of r.events.entries()){
    encloses(e,fraction(-1000000n+BigInt(i),999999999999000000n))
    if(i) assert.ok(cmp(r.events[i-1].hi,e.lo)<0)
  }
  const merged=analyze([fixed(-100),['10','10.0','10.000000']])
  assert.equal(merged.events.length,1)
  assert.deepEqual(merged.events[0].multiplicity,[1,1,1])
})

test('arbitrary-precision export keeps events that collapse to one binary64 rate',()=>{
  const rows=[...flows('-0.000001','999999999999'),...Array(4).fill(fixed(0)),['0','0.000001','0.000002']]
  const report=analyze(rows)
  const exact=999999999999000000n-1n
  encloses(report.events[0],fraction(exact,1n))
  assert.deepEqual(atRate(rows,exact,1n).map(x=>sign(parts(x)[0])),[0,1,1])
  const labels=files(rows,report)['roots.csv'].trim().split('\n').slice(1).map(line=>line.split(',')[3])
  assert.equal(new Set(labels).size,3)
  assert.equal(new Set(labels.map(Number)).size,1)
  assert.deepEqual(report.signs,[[1,1,1],[-1,1,1],[-1,-1,1],[-1,-1,-1]])
})

test('well-separated input times can force unresolved rate separation and explicit refusal',()=>{
  const rows=[...flows('-0.000001','999999999999'),...Array(10).fill(fixed(0)),['0','0.000001','0.000001']]
  assert.throws(()=>solve(rows),/limit/i)
  assert.deepEqual(price(rows,'0').finalMargin,['999999999998999999/1000000','999999999999/1','999999999999/1'])
})

test('all nine original Treasury issues recover their published nominal yield',()=>{
  const bonds=cases.filter(c=>c.issue)
  assert.equal(bonds.length,9)
  for(const {rows,issue} of bonds){
    const n=2*(Number(issue.maturity.slice(0,4))-Number(issue.issue.slice(0,4)))
    assert.equal(rows.length,n+1)
    assert.deepEqual(rows[0],fixed('-'+issue.price))
    for(let i=1;i<=n;i++) for(const v of rows[i])
      assert.equal(money(v)*2n,money(issue.coupon)+(i===n?200000000n:0n))
    const r=analyze(rows)
    assert.equal(r.events.length,1)
    const root=r.events[0]
    assert.deepEqual(root.multiplicity,[1,1,1])
    assert.deepEqual(r.signs,[[1,1,1],[-1,-1,-1]])
    assert.equal(decimal(midpoint(root),3,200n),issue.yield)
    assert.ok(Math.abs(Number(root.percent)*2-Number(issue.yield))<0.001)
  }
})

test('all case summaries and exports agree with exact discounted samples',()=>{
  for(const {rows,rate} of cases){
    const report=analyze(rows)
    report.hurdle=rate
    const out=files(rows,report)
    assert.deepEqual(parse(out['flows.csv']),rows)
    const audit=JSON.parse(out['audit.json'])
    assert.deepEqual(audit.rows,rows)
    assert.deepEqual(audit.events,report.events)
    assert.deepEqual(audit.signs,report.signs)
    assert.equal(audit.hurdle,rate)
    assert.deepEqual(audit.atHurdle,price(rows,rate))
    const roots=out['roots.csv'].trim().split('\n').slice(1)
    const bands=out['bands.csv'].trim().split('\n').slice(1)
    assert.equal(roots.length,report.events.length)
    assert.equal(bands.length,report.events.length+1)
    for(const [i,q] of report.samples.entries()){
      const [n,d]=parts(q)
      const exact=discounted(rows,n,d)
      assert.deepEqual(atRate(rows,n,d),exact)
      assert.deepEqual(report.signs[i],exact.map(v=>sign(parts(v)[0])))
      assert.equal(bands[i],[i||'minus100pct',i===roots.length?'infinity':i+1,q,...report.signs[i]].join(','))
      if(i){
        const e=report.events[i-1]
        assert.ok(cmp(e.hi,q)<0)
        assert.equal(roots[i-1],[i,e.lo,e.hi,e.percent,...e.multiplicity,...e.signs].join(','))
      }
      if(i<roots.length) assert.ok(cmp(q,report.events[i].lo)<0)
    }
  }
})

import {position} from './profile.mjs'
test('do not round a root across an editable chart boundary',()=>{
  for(const [last,side] of [['989999999999.999900',-1],['990000000000',0],['990000000000.000001',1]]){
    const rows=flows('-900000000000',last)
    const [e]=analyze(rows).events
    assert.equal(position(e,'10','30')===null,side<0)
    assert.equal(position(e,'0','10')===null,side>0)
    assert.equal(cmp(midpoint(e),'1/10'),side)
    assert.equal(/^10\.0+$/.test(e.percent),!side)
    assert.equal(sign(parts(price(rows,'10').npv[1])[0]),side)
  }
})
test('positions at both extremes and either side of selectable micro-percent rates',()=>{
  const exact=n=>(n<0n?'-':'')+decimal(fraction(n<0n?-n:n,1000000n))
  for(const t of [-99999999n,-33333333n,-1n,0n,1n,12345678n,100000000n,999999999999n]){
    for(const delta of [-1n,0n,1n]){
      // 10,000,000 initial units place +/-0.000001 strictly inside a chart tick.
      const [e]=analyze(flows('-10000000',exact((t+100000000n)*100000n+delta))).events
      const f=position(e,exact(t),exact(t+1n))
      assert.equal(f===null,delta<0n)
      assert.equal(f===0,delta===0n)
    }
  }
})
