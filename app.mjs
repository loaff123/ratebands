import {cashCases} from './examples.mjs'
import {decimal,midpoint,files,price,amountText,parts} from './model.mjs'
import {draw} from './profile.mjs'

const $=id=>document.getElementById(id)
const put=(id,s)=>$(id).textContent=s
const words=Array.from(document.querySelectorAll('[data-zh]'),el=>[el,el.textContent])
const t=(en,cn)=>zh?cn:en
const label=()=>[t('Low','下限'),t('Base','基准'),t('High','上限')]
const names=()=>[t('Closure cost · simulated','关停成本 · 模拟'),t('Touching root · simulated','重根 · 模拟'),t('Close roots · simulated','极近零点 · 模拟'),t('Negative IRR · simulated','负收益率 · 模拟')]
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;return e}
const polarity=q=>{const n=parts(q)[0];return n>0n?1:n<0n?-1:0}
const short=s=>s.includes('.')?s.replace(/0+$/,'').replace(/\.$/,''):s
const symbol=s=>['−','0','+'][s+1]
const worker=new Worker('./worker.mjs',{type:'module'})
let zh=false,seq=0,items=cashCases([]),saved,active,source,custom=false,focus='',state=''
function options(){
  const id=source?.id??'closure'
  $('source').replaceChildren(...items.map((p,i)=>new Option(p.issue?t('US Treasury ','美国国债 ')+p.id:names()[i],p.id)))
  if(id==='file') $('source').add(new Option(t('Imported CSV','导入文件'),'file'))
  $('source').value=id
}
function story(){
  const e=$('story')
  if(custom||source.id==='file'){
    e.textContent=t('Custom cash flows · Rates and amounts are per period.','自定义现金流 · 金额和折现率都按每期计算。')
    return
  }
  const note=source.issue
  if(note){
    e.textContent=t('Treasury · '+note.issue+' to '+note.maturity+' · One period is six months. Published nominal annual yield '+note.yield+'%. ',
      '美国国债 · '+note.issue+' 至 '+note.maturity+' · 每期半年。公布的名义年收益率为 '+note.yield+'%。')
    const a=el('a',t('Auction result','拍卖结果'))
    a.href=note.url
    a.target='_blank';a.rel='noopener noreferrer'
    e.append(a)
  }else{
    e.textContent={
      closure:t('Simulated · Pay 100 today, receive 230 next period, then pay 131.7 to 132.2 to close the project. Try a 15% discount rate.',
        '模拟 · 现在支出 100，下期收入 230，末期关停支出 131.7 至 132.2。试试将折现率调到 15%。'),
      touch:t('Simulated · A change of 0.01 to the final cost can turn a double root into two roots or none.',
        '模拟 · 末期成本变化 0.01 就能让一个二重根变成两个零点，或完全消失。'),
      cluster:t('Simulated · Two break-even rates are only 0.0001 percentage points apart.','模拟 · 两个盈亏平衡点只相差 0.0001 个百分点。'),
      decline:t('Simulated · The receipt is smaller than the initial outlay. Inspect negative rates.','模拟 · 回款小于初始支出，查看负折现率区间。')
    }[source.id]
  }
}
function showRows(rows){
  $('inputs').replaceChildren(...rows.map((row,i)=>{
    const tr=el('tr')
    tr.append(el('th',String(i)))
    row.forEach((v,j)=>{
      const cell=el('td'),field=el('input')
      field.maxLength=21
      field.value=v;field.id='v'+i+'_'+j
      field.setAttribute('aria-label',t('Period ','第 ')+i+t(' ',' 期 ')+label()[j])
      field.oninput=()=>{custom=true;story();dirty()}
      cell.append(field);tr.append(cell)
    })
    return tr
  }))
  $('add').disabled=rows.length>=61
  $('remove').disabled=rows.length<=1
}
const readRows=()=>Array.from($('inputs').rows,tr=>Array.from(tr.querySelectorAll('input'),i=>i.value))
function stateView(key,msg=''){
  state=key
  $('error').hidden=key!=='error'
  put('error',msg)
  $('status').hidden=!['busy','edit'].includes(key)
  put('status',key==='edit'?t('Inputs changed. Recalculate to refresh the audit.','输入已修改，请重新计算。'):t('Isolating all roots…','正在分离所有零点…'))
  $('results').hidden=$('audit').hidden=key!=='ready'
  $('apply').disabled=key==='busy'
}
function dirty(){
  seq++;active=null;stateView('edit')
}
function start(file){
  const id=++seq
  active=null;stateView('busy')
  worker.postMessage({id,rows:readRows(),file,from:$('from').value,to:$('to').value})
}
function restore(){
  const {rows,rate,range}=saved
  showRows(rows)
  $('from').value=range[0];$('to').value=range[1]
  $('rate').value=rate
  custom=false;story();start()
}
function choose(item){
  source=item
  options()
  const range={cluster:['9.99998','10.00012'],decline:['-40','10'],touch:['7','13'],closure:['4','26']}[item.id]??['0','5']
  saved={...item,range}
  restore()
}
function verdict([l,,h]){
  if(l>0) return t('Always positive','始终为正')
  if(h<0) return t('Always negative','始终为负')
  if(l===h) return t('Break-even','恰好持平')
  if(l===0) return t('Nonnegative','非负')
  if(h===0) return t('Nonpositive','非正')
  return t('Sign depends on flows','正负取决于现金流')
}
function drawPlot(){
  if(!active) return
  const {from,to}=active,rate=$('rateError').hidden?Number($('rate').value):null
  put('plotNote',draw($('chart'),active,rate,t))
  const outside=rate!==null&&(rate<Number(from)||rate>Number(to))
  if(outside) $('plotNote').append(t(' Selected rate is outside the window.',' 所选折现率在图表范围外。'))
  $('slide').value=rate===null?500:Math.round((rate-Number(from))*1000/(Number(to)-Number(from)))
  $('slide').setAttribute('aria-valuetext',outside?t('Outside chart','图表外'):$('rate').value+'%')
}
function rateChanged(){
  if(!active) return
  let p
  try{p=price(active.rows,$('rate').value)}
  catch(e){
    $('calculation').hidden=$('audit').hidden=true
    $('rateError').hidden=false
    put('rateError',t('Enter a decimal rate above −100% up to 1000000%, with up to six places.','输入大于 −100% 且不高于 1000000% 的折现率，最多 6 位小数。'))
    drawPlot();return
  }
  $('rateError').hidden=true
  $('calculation').hidden=$('audit').hidden=false
  $('values').replaceChildren(...p.npv.map((q,i)=>{
    const v=el('div')
    v.append(el('small',label()[i]+t(' NPV','净现值')),el('b',amountText(q),polarity(q)<0?'negative':''))
    return v
  }))
  put('decision',verdict(p.npv.map(polarity)))
  const q=p.finalMargin[1]
  put('margin',t('Base final-period margin ','基准末期余量 ')+amountText(q)+t(' · Positive means room for extra cost. Negative means a shortfall.',' · 正数为可追加成本，负数为缺口。'))
  drawPlot()
}
function render(){
  const {events,signs}=active.result
  const base=events.filter(e=>e.multiplicity[1])
  const all=label().filter((_,j)=>signs.every(s=>s[j]===0))
  const coupon=!custom&&source.issue
  put('count',signs[0][1]===0?t('Base zero at every rate','基准在所有利率均为零'):t('Base roots · ','基准零点 · ')+base.length)
  let info=t('Rates above −100% per period. Percentages are rounded. The exact bounds use unit rates, so 1/10 means 10%.',
    '覆盖每期大于 −100% 的利率。百分数为近似值，精确界限采用单位利率，1/10 表示 10%。')
  if(coupon&&base.length===1) info=t('Implied nominal annual yield ','回算名义年收益率 ')+decimal(midpoint(base[0]),8,200n)+'%. '+info
  if(all.length) info+=t(' Zero at all rates: ',' 恒为零：')+all.join(' / ')
  put('summary',info)
  const tags=events.map(e=>short(e.percent))
  $('roots').replaceChildren(...events.map((e,i)=>{
    const card=el('details'),h=el('summary')
    const roles=e.multiplicity.map((m,j)=>m?label()[j]+(m>1?' ×'+m:''):'').filter(Boolean)
    h.append(el('span','#'+(i+1),'idx'),el('b',tags[i]+'%'),el('span',roles.join(' · ')),
      el('small',e.multiplicity.some(m=>m%2)?t('Crosses','穿过'):t('Touches','相切')))
    const desc=el('p',t('Exact enclosing interval ','精确包围区间 ')+'['+e.lo+', '+e.hi+']')
    card.append(h,desc,el('p',label().map((s,j)=>s+' '+symbol(e.signs[j])).join('   /   ')))
    return card
  }))
  if(!events.length) $('roots').append(el('p',t('No isolated roots. See the signs below.','没有孤立零点，符号见下表。')))
  $('bandRows').replaceChildren(...signs.map((s,i)=>{
    const row=el('tr','',s[0]>0?'safe':'')
    row.append(el('td',(i?'#'+i:'−100%')+' → '+(i===events.length?'∞':'#'+(i+1))))
    for(const v of s) row.append(el('td',symbol(v),v<0?'negative':''))
    row.append(el('td',verdict(s)))
    return row
  }))
  rateChanged()
}
worker.onmessage=({data})=>{
  if(data.id!==seq) return
  if(data.error){stateView('error',data.error);return}
  if(focus){
    source={id:'file'}
    saved={rows:data.rows,rate:'10',range:['0','30']}
    $('rate').value='10'
    custom=false;options();showRows(data.rows);story()
    focus=''
  }
  active={...data,from:$('from').value,to:$('to').value}
  stateView('ready')
  render()
}
worker.onerror=()=>{active=null;stateView('error',t('Calculation failed. Reload the page.','计算失败，请刷新。'))}
$('lang').onclick=()=>{
  zh=!zh
  document.documentElement.lang=t('en','zh-CN')
  document.title=t('RateBands · Cash flow audit','RateBands · 现金流审计')
  $('lang').lang=t('zh-CN','en')
  put('lang',t('简体中文','English'))
  for(const [e,en] of words) e.textContent=t(en,e.dataset.zh)
  options();story();showRows(readRows())
  stateView(state,$('error').textContent)
  if(active) render()
}
$('source').onchange=()=>{
  const v=items.find(x=>x.id===$('source').value)
  if(v){focus='';choose(v)}
}
$('import').onclick=()=>$('upload').click()
$('upload').onchange=()=>{
  const f=$('upload').files[0]
  $('upload').value=''
  if(f){focus='file';$('from').value='0';$('to').value='30';start(f)}
}
$('apply').onclick=()=>{focus='';start()}
$('restore').onclick=()=>{focus='';restore()}
$('add').onclick=()=>{
  const rows=readRows()
  rows.push(['0','0','0'])
  showRows(rows);custom=true;story();dirty()
  $('v'+(rows.length-1)+'_0').focus()
}
$('remove').onclick=()=>{showRows(readRows().slice(0,-1));custom=true;story();dirty()}
for(const id of ['from','to']) $(id).oninput=dirty
$('rate').oninput=rateChanged
$('slide').oninput=()=>{
  const a=Number(active.from),b=Number(active.to)
  $('rate').value=short((a+(b-a)*Number($('slide').value)/1000).toFixed(6))
  rateChanged()
}
for(const [id,name] of Object.entries({flows:'flows.csv',rootsFile:'roots.csv',bandsFile:'bands.csv',json:'audit.json'})){
  $(id).onclick=()=>{
    const body=files(active.rows,{...active.result,hurdle:$('rate').value})[name]
    const link=el('a')
    link.download=name
    link.href=URL.createObjectURL(new Blob([body],{type:name.endsWith('.csv')?'text/csv':'application/json'}))
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
}
new ResizeObserver(()=>drawPlot()).observe($('chart'))
choose(items[0])
try{
  const r=await fetch('./examples/auctions.json')
  if(!r.ok) throw Error('Missing examples')
  items=cashCases(await r.json());options()
}catch{
  $('story').append(t(' Treasury data unavailable.',' 国债数据加载失败。'))
}
