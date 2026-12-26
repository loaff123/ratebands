import {atRate,money} from './engine.mjs'
import {analyze,csvLimit,num,parse} from './model.mjs'

self.onmessage=({data})=>{
  const {id}=data
  try{
    let {rows}=data
    if(data.file){
      if(data.file.size>csvLimit) throw Error('CSV limit 8192 bytes / 文件过大')
      const raw=new FileReaderSync().readAsArrayBuffer(data.file)
      rows=parse(new TextDecoder('utf8',{fatal:true}).decode(raw))
    }
    const a=money(data.from),b=money(data.to)
    if(a<=-100000000n||b>1000000000000n||a>=b) throw Error('Check chart bounds / 请检查图表范围')
    const result=analyze(rows)
    const series=[]
    for(let i=0n;i<=160n;i++){
      const r=a*(160n-i)+b*i
      const point=atRate(rows,r,16000000000n).map(num)
      if(!point.every(Number.isFinite)){series.length=0;break}
      series.push(point)
    }
    postMessage({id,rows,result,series})
  }catch(e){postMessage({id,error:e.message})}
}
