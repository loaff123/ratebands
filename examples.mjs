import {auction} from './model.mjs'
const fixed=v=>[v,v,v]
export function cashCases(issues){
  return [
    {id:'closure',rate:'12',rows:[fixed('-100'),fixed('230'),['-132.2','-132','-131.7']]},
    {id:'touch',rate:'10',rows:[fixed('-100'),fixed('220'),['-121.01','-121','-120.99']]},
    {id:'cluster',rate:'10.00005',rows:[fixed('-10000000000'),fixed('22000010000'),fixed('-12100011000')]},
    {id:'decline',rate:'0',rows:[fixed('-100'),['76','80','84']]},
    ...issues.map(issue=>({id:issue.id,issue,rows:auction(issue),rate:'2'}))
  ]
}
