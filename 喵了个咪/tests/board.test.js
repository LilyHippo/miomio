const test=require('node:test')
const assert=require('node:assert/strict')
const levels=require('../levels')
const layout=require('../layout')
const {search,moves}=require('../game-engine')

for(const [i,[b]] of levels.entries())test('单盘三消数量、多层牌堆与可解性 '+(i+1),()=>{
 const cats=new Set(b.flat().filter(k=>k!==12))
 assert.equal(cats.size,[5,10,10][i])
 assert.equal(b.length,[8,20,28][i])
 assert.equal(b.flat().length,[18,120,213][i])
 assert.equal(b.flat().filter(k=>k===12).length,[0,0,3][i])
 const sol=search(b,[],{cap:7,level:i,limit:1,budget:100000})
 assert.equal(sol.count,1)
 assert.equal(sol.complete,true)
 for(const k of new Set(b.flat()))assert.equal(b.flat().filter(x=>x===k).length%3,0)
 const heights=b.map(a=>a.length)
 assert.equal(Math.min(...heights),1)
 assert.ok(Math.max(...heights)>=[4,13,19][i])
 assert.ok(new Set(heights).size>=4)
})

test('第一关开局含一组三张同款，二三关每种亮牌恰好两张',()=>{
 levels.forEach(([b],level)=>{
  const exposed=layout.exposedPiles(b,level),tops={}
  for(const i of exposed)tops[b[i][0]]=(tops[b[i][0]]||0)+1
  assert.equal(exposed.length,[8,20,22][level])
  assert.equal(Math.max(...Object.values(tops)),[3,2,2][level])
  if(level)assert.ok(Object.values(tops).every(n=>n===2),'第二、三关亮牌应为每种两张')
  else assert.ok(Object.values(tops).some(n=>n===3),'第一关应有一组可直接点选的三张同款用于指引')
  assert.equal(Object.keys(tops).length,[5,10,11][level])
  assert.deepEqual(moves(b,[],7,false,level).filter(m=>m.length===2),[],'空暂存区时不应有直接消除操作')
 })
})

test('按三消路径清空即过关，不会补发新牌',()=>{
 const fs=require('node:fs'),vm=require('node:vm')
 const ctx=vm.createContext({structuredClone,document:{},...Object.fromEntries('board rack meter percent count items pop nav'.split(' ').map(k=>[k,{}]))})
 for(const name of ['levels','art','layout','game-engine','app'])vm.runInContext(fs.readFileSync(__dirname+'/../'+name+'.js','utf8'),ctx)
 vm.runInContext(`
 if(!nav.hidden)throw Error('旧存档提前显示探索')
 let results=0;show=()=>{results++}
 for(const n of [1,2]){
  start(n)
  if(s.cap!==7)throw Error('默认暂存格不是7个')
  let last=0
  while(s.b.flat().length){
   if(!nav.hidden)throw Error("通关前显示探索")
   const m=moves(s.b,s.r,s.cap,true,n).find(m=>search(...step(s.b,s.r,m),{cap:s.cap,level:n,limit:1,budget:100000}).count>0)
   if(!m)throw Error('no solution')
   ;[s.b,s.r]=step(s.b,s.r,m)
   check()
   if(meter.value<last)throw Error('progress reset')
   last=meter.value
  }
  if(nav.hidden!==(n!==2))throw Error('通关入口错误')
  if(results!==n||total!==[18,120,213][n]||s.r.length||last!==total||percent.textContent!=='100%'||count.textContent!=='剩余 0 组')throw Error('unfinished')
 }
 reset();if(!nav.hidden)throw Error("重新闯关入口未隐藏")
 `,ctx)
})
