import assert from 'node:assert/strict'
import auctions from './examples/auctions.json' with {type:'json'}
import {cashCases} from './examples.mjs'
import {analyze,midpoint,num} from './model.mjs'

const seed=402816
let state=seed
const draw=limit=>Math.floor(((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)*limit)
const domain=[-.5,1.5],tol=1e-8

// Solve NPV itself rather than a rescaled polynomial for both comparators.
function evaluate(c,r){
  const v=1/(1+r)
  let y=0,d=0
  for(let i=c.length-1;i>=0;i--){
    d=d*v-y*v*v
    y=c[i]+y*v
  }
  return [y,d]
}
function newton(c,r=.10){
  for(let i=0;i<50;i++){
    const [v,d]=evaluate(c,r)
    if(v===0) return [r]
    if(d===0) return []
    const next=r-v/d
    if(!Number.isFinite(next)||next<=-1) return []
    if(Math.abs(next-r)<1e-13) return [next]
    r=next
  }
  return []
}
function multi(c){
  const roots=[]
  for(let i=0;i<=20;i++){
    const [x]=newton(c,(i-5)/10)
    if(x!==undefined&&!roots.some(y=>Math.abs(x-y)<=tol)) roots.push(x)
  }
  return roots.sort((a,b)=>a-b)
}
function grid(c){
  const roots=[]
  let a=domain[0],f=evaluate(c,a)[0]
  if(f===0) roots.push(a)
  for(let i=1;i<=400;i++){
    const b=domain[0]+i*(domain[1]-domain[0])/400,g=evaluate(c,b)[0]
    if(g===0) roots.push(b)
    if(f*g<0){
      let l=a,h=b
      for(let j=0;j<60;j++){
        const m=(l+h)/2
        if(evaluate(c,m)[0]*f>0) l=m
        else h=m
      }
      roots.push((l+h)/2)
    }
    a=b;f=g
  }
  return roots
}
function compare(found,expected){
  const pending=expected.slice(),falsePos=[]
  for(const x of found){
    const i=pending.findIndex(y=>Math.abs(x-y)<=tol)
    if(i<0) falsePos.push(x)
    else pending.splice(i,1)
  }
  return {found,missed:pending,falsePos}
}
function cases(){
  const inputs=cashCases(auctions).map(c=>({id:c.id,flows:c.rows.map(row=>row[1])}))
  // Force a tangency off grid, two simple roots inside a cell, or no root.
  for(let i=0;i<72;i++){
    const a=530+draw(1850)
    const b=a+(i%3===0?0:1+draw(3))
    const flow=i%3===2?[1000000,-2000*a,a*a+draw(20)+1]:[1000000,-1000*(a+b),a*b]
    inputs.push({id:'quadratic-'+i,flows:flow.map(String)})
  }
  for(let i=0;i<48;i++){
    const a=Array.from({length:4+draw(10)},()=>draw(20001)-10000)
    inputs.push({id:'mixed-'+i,flows:a.map(String)})
  }
  return inputs
}
function trial(){
  const panels=[],times=[],methods=['exact','newton','multi','grid']
  const totals={expected:0,newton:{missed:0,falsePos:0,perfect:0},multi:{missed:0,falsePos:0,perfect:0},grid:{missed:0,falsePos:0,perfect:0}}
  for(const [i,{id,flows}] of cases().entries()){
    const c=flows.map(Number),rows=flows.map(v=>[v,v,v])
    const run=[()=>analyze(rows).events.map(e=>num(midpoint(e))),()=>newton(c),()=>multi(c),()=>grid(c)]
    const answers={},ms={}
    for(let j=0;j<4;j++){
      const h=(j+i)%4,start=performance.now()
      answers[methods[h]]=run[h]().filter(x=>domain[0]<=x&&x<=domain[1])
      ms[methods[h]]=performance.now()-start
      assert.ok(ms[methods[h]]<5000)
    }
    times.push(ms)
    totals.expected+=answers.exact.length
    const details={id,flows,reference:answers.exact}
    for(const name of ['newton','multi','grid']){
      const v=compare(answers[name],answers.exact)
      details[name]=v
      for(const k of ['missed','falsePos']) totals[name][k]+=v[k].length
      totals[name].perfect+=Number(!v.missed.length&&!v.falsePos.length)
    }
    panels.push(details)
  }
  const timing={}
  for(const name of methods){
    const a=times.map(t=>t[name]).sort((x,y)=>x-y)
    timing[name]={medianMs:a[(a.length-1)/2],maxMs:a.at(-1)}
  }
  console.error(JSON.stringify({node:process.version,platform:process.platform,timing},null,2))
  console.log(JSON.stringify({seed,domain,tol,count:panels.length,totals,panels},null,2))
}
function stress(){
  const trials=[]
  for(let i=0;i<7;i++){
    const rows=Array.from({length:61},()=>{
      const x=draw(20000001)-10000000
      return [x-10,x,x+20].map(String)
    })
    const start=performance.now(),r=analyze(rows),ms=performance.now()-start
    trials.push({ms:+ms.toFixed(3),events:r.events.length,steps:r.steps})
    assert.ok(ms<5000)
  }
  const peakKiB=process.resourceUsage().maxRSS
  console.log(JSON.stringify({seed,node:process.version,platform:process.platform,arch:process.arch,
    trials,medianMs:trials.map(t=>t.ms).sort((a,b)=>a-b)[3],peakKiB},null,2))
  assert.ok(peakKiB<262144)
}
if(process.argv[2]==='--stress') stress()
else trial()
