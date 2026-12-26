import {columns,money,solve,atRate,fraction} from './engine.mjs'
export const header='period,low,base,high'
export const csvLimit=8192

export function parse(text){
  if(typeof text!=='string'||text.length>csvLimit) throw Error('CSV limit 8192 bytes / 文件过大')
  const lines=text.replace(/^\uFEFF/,'').replaceAll('\r\n','\n').split('\n')
  if(lines.at(-1)==='') lines.pop()
  if(lines.shift()!==header) throw Error('Header / 表头 '+header)
  const rows=lines.map((s,i)=>{
    const [t,...row]=s.split(',')
    if(t!==String(i)) throw Error('Expected period / 应为第 '+i+' 期')
    return row
  })
  columns(rows)
  return rows
}
export const serialize=rows=>[header,...rows.map((r,i)=>[i,...r].join(','))].join('\n')+'\n'
export const parts=q=>q.split('/').map(BigInt)
export function num(q){
  const [n,d]=q.split('/')
  if(n.length<300&&d.length<300) return Number(n)/Number(d)
  const a=n.replace('-','')
  const q0=Number(a.slice(0,17))/Number(d.slice(0,17))
  const exponent=Math.max(0,a.length-17)-Math.max(0,d.length-17)
  const [mant,power]=q0.toExponential().split('e')
  return Number((n.startsWith('-')?'-':'')+mant+'e'+(exponent+Number(power)))
}
export function decimal(q,places=6,scale=1n){
  let [n,d]=parts(q)
  const value=n*scale
  const pos=value<0n?-value:value
  const digits=((2n*pos*10n**BigInt(places)+d)/(2n*d)).toString().padStart(places+1,'0')
  const negative=value<0n&&BigInt(digits)!==0n
  return (negative?'-':'')+(places?digits.slice(0,-places)+'.'+digits.slice(-places):digits)
}
export function midpoint(e){
  const [a,b]=parts(e.lo),[c,d]=parts(e.hi)
  return fraction(a*d+b*c,2n*b*d)
}
export function auction(a){
  const count=2*(Number(a.maturity.slice(0,4))-Number(a.issue.slice(0,4)))
  const c=money(a.coupon)
  const rows=Array.from({length:count+1},(_,i)=>{
    const v=i===0?'-'+a.price:decimal(fraction(c+(i===count?200000000n:0n),2000000n))
    return [v,v,v]
  })
  columns(rows)
  return rows
}
export function price(rows,percent){
  const p=money(percent),d=100000000n
  if(p<=-d||p>1000000n*1000000n) throw Error('Enter a rate above −100% and at most 1000000% / 输入折现率超出范围')
  const npv=atRate(rows,p,d)
  const periods=BigInt(rows.length-1)
  const finalMargin=npv.map(q=>{
    const [a,b]=parts(q)
    return fraction(a*(d+p)**periods,b*d**periods)
  })
  return {percent,npv,finalMargin}
}
export function analyze(rows){
  const r=solve(rows)
  const events=r.events.map((e,i)=>{
    const signs=e.multiplicity.map((m,j)=>m?0:r.signs[i][j])
    if(signs[0]>signs[1]||signs[1]>signs[2]) throw Error('Invalid event bounds')
    return {...e,signs}
  })
  // Avoid rounding a genuine small rate to zero or a near-pole rate to −100%.
  // These are approximate midpoints. Exact decisions use the original inputs.
  for(let places=12;events.length;places+=4){
    const labels=events.map(e=>decimal(midpoint(e),places,100n))
    if(labels.some((x,i)=>{
      // Preserve the distinction between an exact selectable rate and a nearby root.
      if(/^0+$/.test(x.split('.')[1].slice(6))){
        const [a,b]=parts(events[i].lo),[c,d]=parts(events[i].hi)
        if(a*d!==b*c||a*100000000n%b!==0n) return true
      }
      return x===labels[i-1]
    })){
      if(places>=180) throw Error('Display precision exceeded')
      continue
    }
    for(const [i,e] of events.entries()) e.percent=labels[i]
    break
  }
  return {...r,events}
}
export function files(rows,result){
  const roots=['event,rate_lower,rate_upper,approx_percent,low_order,base_order,high_order,low_sign,base_sign,high_sign']
  result.events.forEach((e,i)=>roots.push([i+1,e.lo,e.hi,e.percent,...e.multiplicity,...e.signs].join(',')))
  const bands=['left_event,right_event,sample_rate,low_sign,base_sign,high_sign']
  result.signs.forEach((s,i)=>bands.push([i||'minus100pct',i===result.events.length?'infinity':i+1,result.samples[i],...s].join(',')))
  return {'flows.csv':serialize(rows),'roots.csv':roots.join('\n')+'\n','bands.csv':bands.join('\n')+'\n',
    'audit.json':JSON.stringify({rows,...result,...(result.hurdle!==undefined?{atHurdle:price(rows,result.hurdle)}:{})},null,2)+'\n'}
}
export function amountText(q){
  const [n,d]=parts(q)
  if(n!==0n&&(n<0n?-n:n)*1000000n<d) return n<0n?'(−0.000001, 0)':'(0, 0.000001)'
  return decimal(q)
}
export function summary(rows,r,percent){
  const values=price(rows,percent)
  const counts=[0,1,2].map(j=>r.signs.every(s=>!s[j])?'all':r.events.filter(e=>e.multiplicity[j]).length)
  return {periods:rows.length-1,distinctRates:counts,basePercent:r.events.filter(e=>e.multiplicity[1]).map(e=>e.percent),
    percent,npv:values.npv.map(amountText),npvSigns:values.npv.map(q=>Math.sign(Number(parts(q)[0]))),finalMargin:values.finalMargin.map(amountText)}
}
