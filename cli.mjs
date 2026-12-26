import {mkdirSync,readFileSync,writeFileSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {cashCases} from './examples.mjs'
import {analyze,summary,files,parse,csvLimit,midpoint,decimal} from './model.mjs'
import auctions from './examples/auctions.json' with {type:'json'}

function read(file,limit){
  const st=statSync(file)
  if(!st.isFile()||st.size>limit) throw Error('Invalid file type or size')
  return readFileSync(file)
}
function main([action,...args]){
  const usage='demo [NEW_DIR] | sample ID [NEW_DIR] | run CSV PERCENT [NEW_DIR] | check CSV PERCENT DIR'
  const cases=cashCases(auctions)
  let rows,rate,issue
  if(action==='demo'||action==='sample'){
    const id=action==='demo'?'T10-20241105':args.shift()
    const chosen=cases.find(x=>x.id===id)
    if(!chosen) throw Error('Expected '+cases.map(x=>x.id).join(', '))
    ;({rows,rate,issue}=chosen)
  }else if(action==='run'||action==='check'){
    if(args.length<2) throw Error(usage)
    rows=parse(new TextDecoder('utf8',{fatal:true}).decode(read(args.shift(),csvLimit)))
    rate=args.shift()
  }else throw Error(usage)
  const dir=args.shift(),check=action==='check'
  if(args.length||dir===''||check&&!dir) throw Error(usage)
  const result=analyze(rows)
  result.hurdle=rate
  const out=summary(rows,result,rate)
  if(issue){
    out.auction=issue.id
    out.nominalAnnualPercent=decimal(midpoint(result.events[0]),8,200n)
    out.publishedAnnualPercent=issue.yield
  }
  if(dir){
    const data=files(rows,result)
    if(!check) mkdirSync(dir)
    for(const [name,body] of Object.entries(data)){
      const path=join(dir,name)
      if(check){
        if(!read(path,4000000).equals(Buffer.from(body))) throw Error('Mismatch '+name)
      }else writeFileSync(path,body,{flag:'wx'})
    }
  }
  console.log(JSON.stringify({...out,...(check?{verified:true}:{})},null,2))
}
try{main(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=2}
