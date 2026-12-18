// Each pile is stored top first. Only cards with no overlapping card of a
// higher layer are exposed. Three matching cards clear automatically: two may
// wait in the rack, and the third can be taken from any exposed pile.
const geometry=typeof module!=='undefined'&&typeof require==='function'?require('./layout'):null
function visiblePiles(b,level){
 if(level==null)return b.map((a,i)=>a.length?i:-1).filter(i=>i>=0)
 return (geometry||{exposedPiles}).exposedPiles(b,level)
}
function countIn(r,k){
 let n=0
 for(const x of r)if(x===k)n++
 return n
}
function removeTwo(r,k){
 for(let n=0;n<2;n++){
  const at=r.indexOf(k)
  if(at>=0)r.splice(at,1)
 }
}
function moves(b,r,cap=7,pairsFirst=false,level){
 const out=[]
 visiblePiles(b,level).forEach(i=>{
  const k=b[i][0],n=countIn(r,k)
  if(n>=2)out.push([i,-1])
  else if(r.length<cap)out.push([i])
 })
 if(pairsFirst)out.sort((x,y)=>Number(x.length===1)-Number(y.length===1))
 return out
}
function step(b,r,[i,j]){
 b=b.map(a=>a.slice());r=r.slice()
 if(i<0)return [b,r]
 const k=b[i].shift(),matching=j===-1||j===undefined&&countIn(r,k)>=2
 if(matching)removeTwo(r,k)
 else r.push(k)
 return [b,r]
}
// Play uses moves/step. Bounded search verifies revive candidates and powers
// tests and balance statistics; it never runs on regular clicks or animations.
function search(b,r,{d=Infinity,cap=7,level,limit=2,budget=Infinity,memo=new Map()}={}){
 let nodes=0,aborted=false
 function go(b,r,left){
  if(aborted)return 0
  if(++nodes>budget){aborted=true;return 0}
  if(!b.some(a=>a.length))return r.length?0:1
  const key=b.map(a=>a.join('.')).join('|')+'/'+r.slice().sort((a,b)=>a-b).join(',')+'/'+left+'/'+cap+'/'+level
  if(memo.has(key))return memo.get(key)
  let n=0
  for(const m of moves(b,r,cap,true,level)){
   const cost=+(m.length===1)
   if(cost>left)continue
   n+=go(...step(b,r,m),left-cost)
   if(n>=limit||aborted)break
  }
  if(!aborted)memo.set(key,n)
  return n
 }
 const count=go(b,r,d)
 return {count,complete:!aborted,nodes,aborted,memo:memo.size}
}
function solve(b,r,d=Infinity,memo=new Map(),cap=7,level){
 return search(b,r,{d,cap,level,limit:Infinity,memo}).count
}
// A full rack can still be rescued by an exposed card that completes two in the rack.
function blocked({b,r,cap=7,level}){
 return r.length>=cap&&moves(b,r,cap,false,level).length===0
}
if(typeof module!=='undefined')module.exports={moves,step,solve,search,blocked}
