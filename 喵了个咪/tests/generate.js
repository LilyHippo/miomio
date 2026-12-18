const levels=require('../levels')
const layout=require('../layout')
const {moves,step,search}=require('../game-engine')

const runCount=100
const seed=20261218

function rng(value){
 let state=value>>>0
 return ()=>{
  state=(state+0x6d2b79f5)>>>0
  let t=Math.imul(state^state>>>15,1|state)
  t=(t+Math.imul(t^t>>>7,61|t))^t
  return((t^t>>>14)>>>0)/4294967296
 }
}

function countIn(cards,k){
 let count=0
 for(const card of cards)if(card===k)count++
 return count
}

function firstMove(b,r,cap,level){
 let board=b
 let rack=r
 while(board.flat().length){
  const legal=moves(board,rack,cap,true,level)
  if(!legal.length)return false
  ;[board,rack]=step(board,rack,legal[0])
 }
 return rack.length===0
}

function randomMove(b,r,cap,level,rand){
 let board=b
 let rack=r
 while(board.flat().length){
  const legal=moves(board,rack,cap,true,level)
  if(!legal.length)return false
  const clearing=legal.filter(move=>move.length===2)
  const pool=clearing.length?clearing:legal
  ;[board,rack]=step(board,rack,pool[Math.floor(rand()*pool.length)])
 }
 return rack.length===0
}

function lookaheadMove(b,r,cap,level,rand){
 let board=b
 let rack=r
 while(board.flat().length){
  const legal=moves(board,rack,cap,true,level)
  if(!legal.length)return false
  const exposedBefore=new Set(layout.exposedPiles(board,level))
  let bestScore=-Infinity
  let bestMove=legal[0]
  for(const move of legal){
   const [nextBoard,nextRack]=step(board,rack,move)
   const exposed=layout.exposedPiles(nextBoard,level)
   const visible=new Set(exposed)
   const counts={}
   for(const card of nextRack)counts[card]=(counts[card]||0)+1
   let score=0
   if(move.length===2)score+=2000
   if(moves(nextBoard,nextRack,cap,true,level).some(next=>next.length===2))score+=500
   score+=(cap-nextRack.length)*12
   for(const [card,count] of Object.entries(counts)){
    const shown=visible.has(+card)
    if(count===2)score+=shown?160:-35
    if(count===1)score+=shown?35:-15
   }
   for(const pile of exposed){
    if(exposedBefore.has(pile))continue
    const count=countIn(nextRack,nextBoard[pile][0])
    if(count===1)score+=40
    if(count===2)score+=80
   }
   if(nextBoard[move[0]]?.length){
    const count=countIn(nextRack,nextBoard[move[0]][0])
    if(count===1)score+=25
    if(count===2)score+=60
   }
   if(nextRack.length>=cap)score-=500
   score+=rand()*2
   if(score>bestScore){bestScore=score;bestMove=move}
  }
  ;[board,rack]=step(board,rack,bestMove)
 }
 return rack.length===0
}

function winRate(b,level,policy,runs,offset){
 const rand=rng(seed+level*1000+offset)
 let wins=0
 for(let i=0;i<runs;i++)if(policy(b,[],7,level,rand))wins++
 return wins/runs*100
}

function averageSearch(b,level){
 const started=performance.now()
 let result
 const rounds=20
 for(let i=0;i<rounds;i++)result=search(b,[],{cap:7,level,limit:1,budget:100000})
 return {nodes:result.nodes,ms:(performance.now()-started)/rounds,complete:result.complete,count:result.count}
}

function averageClick(b,level){
 const move=moves(b,[],7,false,level)[0]
 for(let i=0;i<200;i++){
  moves(b,[],7,false,level)
  step(b,[],move)
 }
 const rounds=5000
 const started=performance.now()
 for(let i=0;i<rounds;i++){
  moves(b,[],7,false,level)
  step(b,[],move)
 }
 return (performance.now()-started)/rounds*1000
}

levels.forEach(([b],level)=>{
 const exposed=layout.exposedPiles(b,level)
 const tops={}
 for(const pile of exposed)tops[b[pile][0]]=(tops[b[pile][0]]||0)+1
 const maxSame=Math.max(...Object.values(tops))
 const heights=b.map(pile=>pile.length)
 const solved=averageSearch(b,level)
 console.log('\n第 '+(level+1)+' 关')
 console.log('  牌面：'+b.flat().length+' 张 / '+b.length+' 个牌堆 / 堆高 '+Math.min(...heights)+'～'+Math.max(...heights)+' / '+exposed.length+' 张亮牌')
 console.log('  开局：'+new Set(b.flat()).size+' 种图案，每种亮牌最多 '+maxSame+' 张')
 console.log('  首解搜索：'+solved.nodes+' 节点，单次约 '+solved.ms.toFixed(2)+' ms，'+(solved.complete&&solved.count?'已证明可解':'预算内未完成'))
 console.log('  普通点击：约 '+averageClick(b,level).toFixed(1)+' µs（只检查亮牌与 7 格暂存）')
 console.log('  固定顺序（能消就消）：'+(firstMove(b,[],7,level)?'通关':'未通关')+'（1 次）')
 console.log('  能消就消、其余随机：'+winRate(b,level,randomMove,runCount,1).toFixed(0)+'%（'+runCount+' 次）')
 console.log('  一步前瞻（只看亮牌）：'+winRate(b,level,lookaheadMove,runCount,2).toFixed(0)+'%（'+runCount+' 次）')
})

console.log('\n策略说明：固定顺序每次取第一个合法操作；随机策略完成三消后优先消除，否则随机选亮牌；一步前瞻只评估下一手可见牌与暂存区，不调用 search()。')
