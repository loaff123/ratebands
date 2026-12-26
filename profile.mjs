import {money,fraction} from './engine.mjs'
import {midpoint,parts,num} from './model.mjs'

// Brackets from the solver do not straddle selectable boundaries.
export function position(event,from,to){
  const [n,d]=parts(midpoint(event)),a=money(from),b=money(to)
  const span=(b-a)*d,offset=n*100000000n-a*d
  return offset<0n||offset>span?null:num(fraction(offset,span))
}
// Rendering uses approximate pixels. All classifications come from engine.mjs.
export function draw(chart,data,rate,t){
  chart.replaceChildren()
  const {series,result,from,to}=data
  if(!series.length) return t('Chart exceeds numeric display range. See exact signs below.','图表数值超出显示范围，请查看精确符号。')
  const width=chart.getBoundingClientRect().width
  const height=chart.getBoundingClientRect().height
  if(!width||!height) return ''
  const left=width<450?59:75,right=width-23,top=18,bottom=height-31
  const add=(tag,attrs,text='')=>{
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
    for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,v)
    el.textContent=text;chart.append(el)
  }
  const line=(x1,y1,x2,y2,c)=>add('line',{x1,y1,x2,y2,class:c})
  const label=(x,y,text,anchor='middle')=>add('text',{x,y,'text-anchor':anchor},text)
  const a=Number(from),b=Number(to)
  const x=v=>left+(right-left)*(v-a)/(b-a)
  const max=Math.max(...series.flat().map(Math.abs))||1
  const hi=Math.max(0,...series.map(p=>p[2]/max)),lo=Math.min(0,...series.map(p=>p[0]/max))
  const gap=hi-lo||1
  const lower=lo-.08*gap,upper=hi+.08*gap
  const y=v=>bottom-(v/max-lower)/(upper-lower)*(bottom-top)
  const fmt=v=>v===0?'0':Math.abs(v)<1e-3||Math.abs(v)>=1e5?v.toExponential(1):String(+v.toPrecision(3))
  for(let i=0;i<=4;i++){
    const value=(lo+gap*i/4)*max
    if(Math.abs(y(value)-y(0))<15||!Number.isFinite(value)) continue
    line(left,y(value),right,y(value),'grid')
    label(left-9,y(value)+4,fmt(value),'end')
  }
  const coords=j=>series.map((p,i)=>(left+i*(right-left)/160)+','+y(p[j]))
  add('polygon',{points:coords(0).concat(coords(2).reverse()).join(' '),class:'envelope'})
  line(left,y(0),right,y(0),'zero')
  label(left-9,y(0)+4,'0','end')
  add('polyline',{points:coords(1).join(' '),class:'baseLine'})
  const length=Math.max(from.length,to.length)
  const ticks=right-left<(length+2)*20?1:width<470||right-left<(length+2)*40?2:4
  const decimals=Math.max(0,Math.min(8,Math.ceil(-Math.log10((b-a)/ticks))+1))
  for(let i=0;i<=ticks;i++){
    const v=a+(b-a)*i/ticks
    label(left+(right-left)*i/ticks,height-7,(i===0?from:i===ticks?to:Number(v.toFixed(decimals)))+'%',i===ticks?'end':i===0?'start':'middle')
  }
  let shown=0,crowded=false,prev=-Infinity
  for(const e of result.events){
    const f=position(e,from,to)
    if(f===null) continue
    shown++
    const u=left+(right-left)*f
    if(u-prev<10) crowded=true
    prev=u
    const base=e.multiplicity[1]>0
    add('circle',{cx:u,cy:y(0),r:base?5:3.2,class:base?'baseDot':'limitDot'})
  }
  if(rate!==null&&rate>=a&&rate<=b) line(x(rate),top,x(rate),bottom,'marker')
  const warning=crowded?t('Some markers overlap. ','部分标记重叠。 '):''
  return warning+t('Sampled view · '+shown+' of '+result.events.length+' distinct roots in view. Use the exact interval table below.',
    '采样曲线 · 窗口含 '+shown+' / '+result.events.length+' 个不同零点。精确符号见下方区间表。')
}
