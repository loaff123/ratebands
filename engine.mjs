// Equally spaced net amounts, in millionths. Polynomials use descending powers
// of x = 1 + rate. Work on x>0 so clearing the denominator preserves signs.
const abs=x=>x<0n?-x:x
const sign=x=>x<0n?-1:x>0n?1:0
const unit=1000000n
function gcd(a,b){
  a=abs(a); b=abs(b)
  while(b) [a,b]=[b,a%b]
  return a
}
export function fraction(n,d){
  if(d<=0n) throw Error('Nonpositive denominator')
  const g=gcd(n,d)
  return (n/g)+'/'+(d/g)
}
export function money(s){
  if(typeof s!=='string'||s.length>20||! /^-?(0|[1-9]\d{0,11})(\.\d{1,6})?$/.test(s))
    throw Error('Use signed decimal amounts, up to 12 digits and 6 places / 金额最多 12 位整数、6 位小数')
  const [i,f='']=s.replace(/^-/,'').split('.')
  const m=BigInt(i)*unit+BigInt(f.padEnd(6,'0'))
  if(m>999999999999n*unit) throw Error('Amount exceeds 999999999999 / 金额过大')
  return s.startsWith('-')?-m:m
}
export function columns(rows){
  if(!Array.isArray(rows)||rows.length<1||rows.length>61) throw Error('Use 1–61 rows / 需要 1–61 行')
  const out=[[],[],[]]
  for(const row of rows){
    if(!Array.isArray(row)||row.length!==3) throw Error('Expected low,base,high / 需要下限、基准、上限')
    const v=Array.from(row,money)
    if(v[0]>v[1]||v[1]>v[2]) throw Error('Require low ≤ base ≤ high / 下限 ≤ 基准 ≤ 上限')
    v.forEach((x,i)=>out[i].push(x))
  }
  return out
}

function trim(p){
  const i=p.findIndex(x=>x!==0n)
  return i===-1?[]:p.slice(i)
}
function primitive(p){
  const t=trim(p)
  let g=0n
  for(const x of t){g=gcd(g,x);if(g===1n) return t}
  return t.map(x=>x/g)
}
function derivative(p){return p.slice(0,-1).map((x,i)=>x*BigInt(p.length-1-i))}
// Positive scaling is essential to the sign variation test when b leads negative.
function negativeRem(a,b){
  let r=a.slice()
  const lead=abs(b[0])
  for(let i=0;i<=a.length-b.length;i++){
    if(!r[i]) continue
    const factor=b[0]<0n?-r[i]:r[i]
    for(let j=i+1;j<r.length;j++) r[j]=lead*r[j]-(b[j-i]??0n)*factor
    r[i]=0n
  }
  return primitive(r.map(x=>-x))
}
function chain(a,b){
  const seq=[a]
  while(b.length){
    seq.push(b)
    if(b.length===1) break
    ;[a,b]=[b,negativeRem(a,b)]
  }
  return seq
}
function exactDivide(a,b){
  if(b.length===1) return a
  const r=a.slice(),q=[]
  for(let i=0;i<=a.length-b.length;i++){
    const factor=r[i]/b[0]
    q.push(factor)
    for(let j=0;j<b.length;j++) r[i+j]-=b[j]*factor
  }
  if(r.some(x=>x!==0n)) throw Error('Internal factorization mismatch')
  return primitive(q)
}
function changes(signs){
  let prev=0,n=0
  for(const v of signs) if(v){
    if(prev&&prev!==v) n++
    prev=v
  }
  return n
}
function factors(poly){
  const p=primitive(poly)
  while(p.at(-1)===0n) p.pop()
  if(p.length<2) return []
  const v=changes(p.map(sign))
  if(!v) return []
  if(v===1) return [{p,m:1,single:true}]
  const seq=chain(p,primitive(derivative(p)))
  let g=seq.at(-1)
  if(g.length===1) return [{p,m:1,seq}]
  // Square-free decomposition. Each surviving factor has one multiplicity.
  let w=exactDivide(p,g)
  const pieces=[]
  for(let m=1;w.length>1;m++){
    if(m>=p.length) throw Error('Internal multiplicity overflow')
    const y=chain(w,g).at(-1), z=exactDivide(w,y)
    if(z.length>1) pieces.push({p:z,m,seq:chain(z,primitive(derivative(z)))})
    w=y;g=exactDivide(g,y)
  }
  return pieces
}
function evalInt(p,n,d){
  let y=p[0],power=1n
  for(let i=1;i<p.length;i++){
    power*=d
    y=y*n+p[i]*power
  }
  return y
}
function variations(seq,n,d){return changes(seq.map(p=>sign(evalInt(p,n,d))))}
const halt=()=>{throw Error('Isolation work limit reached / 区间细分超过上限')}
function isolate(piece,work){
  const {p,seq,single}=piece
  const max=p.slice(1).reduce((a,b)=>a>abs(b)?a:abs(b),0n)
  const upper=2n+max/abs(p[0]) // strictly outside the Cauchy bound
  const left=single?1:variations(seq,0n,1n)
  const right=single?0:changes(seq.map(row=>sign(row[0])))
  const stack=[{a:0n,b:upper,d:1n,left,right}],roots=[]
  // For a square-free polynomial V(a)-V(b) counts roots in (a,b].
  while(stack.length){
    const {a,b,d,left,right}=stack.pop()
    if(left===right) continue
    if(left<right) throw Error('Invalid variation')
    if(left-right===1){
      const end=sign(evalInt(p,b,d))
      roots.push({...piece,a:end?a:b,b,d,end})
      continue
    }
    work(d)
    const mid=a+b,q=2n*d,v=variations(seq,mid,q)
    stack.push({a:mid,b:2n*b,d:q,left:v,right},{a:2n*a,b:mid,d:q,left,right:v})
  }
  return roots
}
function refine(z,work){
  if(z.a===z.b) return
  work(z.d)
  const mid=z.a+z.b,q=z.d*2n
  const s=sign(evalInt(z.p,mid,q))
  z.a=s===0?mid:s===z.end?2n*z.a:mid
  z.b=s===0?mid:s===z.end?mid:2n*z.b
  z.d=q
}
function intervals(polys){
  const roots=[],known=new Map()
  let steps=0
  function work(d){
    if(++steps>50000||d>1n<<512n) halt()
  }
  for(const [i,poly] of polys.entries()){
    const key=poly.join(',')
    if(known.has(key)){
      for(const z of roots) z.mult[i]=z.mult[known.get(key)]
      continue
    }
    known.set(key,i)
    for(const f of factors(poly)){
      for(const z of isolate(f,work)){
        z.mult=[0,0,0];z.mult[i]=z.m
        // Separate zero explicitly. The left edge of (a,b] is excluded.
        if(z.a<z.d&&z.b>=z.d&&evalInt(z.p,1n,1n)===0n) z.a=z.b=z.d
        while(z.b!==z.a){
          const w=(z.b-z.a)<<54n
          if(z.a>=w&&z.d>=w&&(z.b+w<=z.d||z.d+w<=z.a)){
            // At most one selectable chart boundary can lie in (a,b].
            // Keep it outside the bracket or record a rational root exactly.
            const scale=100000000n,k=z.a*scale/z.d+1n
            if(k*z.d>z.b*scale) break
            if(evalInt(z.p,k,scale)===0n){
              z.a=z.b=k;z.d=scale
              break
            }
          }
          refine(z,work)
        }
        roots.push(z)
      }
    }
  }
  // Unequal componentwise ordered flows give strictly ordered NPVs on x>0.
  // Only identical columns can share a root. Refine overlapping enclosures.
  for(;;){
    roots.sort((x,y)=>sign(x.a*y.d-y.a*x.d))
    let separate=true
    for(let i=1;i<roots.length;i++){
      const x=roots[i-1],y=roots[i]
      if(x.b*y.d>=y.a*x.d){
        if(x.a===x.b&&y.a===y.b) throw Error('Unexpected shared root')
        separate=false
        refine(x,work);refine(y,work)
      }
    }
    if(separate) break
  }
  return {roots,steps}
}
export function solve(rows){
  const polys=columns(rows),{roots,steps}=intervals(polys)
  const events=roots.map(z=>({lo:fraction(z.a-z.d,z.d),hi:fraction(z.b-z.d,z.d),multiplicity:z.mult}))
  const signs=[],samples=[]
  for(let i=0;i<=roots.length;i++){
    const l=roots[i-1],r=roots[i]
    // Interior mediant in x space, with 0/1 and 1/0 at the ends.
    const n=(l?.b??0n)+(r?.a??1n),d=(l?.d??1n)+(r?.d??0n)
    const s=polys.map(p=>sign(evalInt(p,n,d)))
    if(s[0]>s[1]||s[1]>s[2]) throw Error('Invalid bounds')
    if(i) for(let j=0;j<3;j++){
      if(signs[i-1][j]*(l.mult[j]%2?-1:1)!==s[j]) throw Error('Multiplicity mismatch')
    }
    signs.push(s)
    samples.push(fraction(n-d,d))
  }
  return {events,signs,samples,steps}
}
export function atRate(rows,rNum,rDen){
  const n=rNum+rDen,d=rDen
  if(d<=0n||n<=0n) throw Error('Rate must exceed −100% / 折现率必须大于 −100%')
  return columns(rows).map(p=>fraction(evalInt(p,n,d),unit*n**BigInt(p.length-1)))
}
