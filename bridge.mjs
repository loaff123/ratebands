import {readFileSync} from 'node:fs'
import {analyze} from './model.mjs'
const cases=JSON.parse(readFileSync(0,'utf-8'))
console.log(JSON.stringify(cases.map(rows=>analyze(rows))))
