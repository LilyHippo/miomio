const test=require('node:test')
const assert=require('node:assert/strict')
const levels=require('../levels')
const layout=require('../layout')
const {solve,search,moves,step,blocked}=require('../game-engine')

test('三关在7格暂存的三消规则下可解，优先排序完成三连的操作',()=>{
 levels.forEach(([b],level)=>{
  const r=search(b,[],{cap:7,level,limit:1,budget:100000})
  assert.equal(r.count,1,'第 '+(level+1)+' 关应可解')
  assert.equal(r.complete,true,'第 '+(level+1)+' 关求解不应超预算')
  assert.ok(r.nodes<10000,'第 '+(level+1)+' 关搜索节点应可控')
 })
 assert.deepEqual(moves([[3,2],[1]],[1,1],7,true),[[1,-1],[0]])
})

test('两张同款留在暂存区，第三张亮牌自动完成三消',()=>{
 assert.deepEqual(step([[1]],[],[0]),[[[]],[1]])
 assert.deepEqual(step([[1]],[1],[0]),[[[]],[1,1]])
 assert.deepEqual(step([[1]],[1,1],[0]),[[[]],[]])
 assert.deepEqual(step([[1]],[1,1,2],[0]),[[[]],[2]])
 assert.deepEqual(step([[1]],[1,1],[0,-1]),[[[]],[]])
 let [b,r]=step([[1],[2],[1],[1]],[],[0])
 assert.deepEqual(r,[1])
 ;[b,r]=step(b,r,[2])
 assert.deepEqual(b,[[],[2],[],[1]])
 assert.deepEqual(r,[1,1])
 ;[b,r]=step(b,r,[3])
 assert.deepEqual(b,[[],[2],[],[]])
 assert.deepEqual(r,[])
 assert.equal(solve([[]],[],Infinity,new Map(),7),1)
 assert.equal(solve([[]],[1],Infinity,new Map(),7),0)
})

test('7格暂存、满格完成三连、满格死局及扩格',()=>{
 const r=[0,1,2,3,4,5,6],two=[0,1,2,3,4,5,5]
 assert.equal(blocked({b:[[2],[8]],r,cap:7}),true)
 assert.deepEqual(moves([[2],[8]],r,7),[])
 assert.equal(blocked({b:[[5],[8]],r:two,cap:7}),false)
 assert.deepEqual(moves([[5],[8]],two,7),[[0,-1]])
 assert.equal(blocked({b:[[5],[8]],r:two,cap:8}),false)
 assert.deepEqual(step([[5],[8]],two,[0]),[[[],[8]],[0,1,2,3,4]])
})

test('亮牌只生成进入暂存或完成三连的移动',()=>{
 assert.deepEqual(moves([[3,2],[1]],[],7),[[0],[1]])
 assert.deepEqual(moves([[3,2],[1]],[1],7,true),[[0],[1]])
 assert.deepEqual(moves([[1],[2]],[1,1],7,true),[[0,-1],[1]])
 assert.deepEqual(moves([[3,2],[1]],[],7).filter(m=>m.length===2),[])
})

test('第一关合法路径遵守自动三消规则并存在多种解法',()=>{
 let wins=0,max=0,steps=0
 function walk(b,r,n){
  if(wins>=30||steps>=5000)return
  steps++
  if(!b.flat().length){assert.equal(r.length,0);wins++;max=Math.max(max,n);return}
  assert.equal(blocked({b,r,cap:7,level:0}),r.length===7&&moves(b,r,7,false,0).length===0)
  for(const m of moves(b,r,7,true,0))walk(...step(b,r,m),n+Number(m.length===1))
 }
 walk(levels[0][0],[],0)
 assert.ok(wins>1&&max>2)
})

test('满7格时最后一张同款仍能完成消除并清空',()=>{
 const r=[0,1,2,3,4,5,5]
 assert.equal(blocked({b:[[5]],r,cap:7}),false)
 assert.equal(blocked({b:[[7]],r,cap:7}),true)
 assert.deepEqual(step([[5]],r,[0]),[[[]],[0,1,2,3,4]])
 assert.equal(moves([[5]],r,7).length,1)
})

test('被其他亮牌压住任意一角的牌堆不生成可点操作',()=>{
 const b=levels[2][0]
 const exposed=layout.exposedPiles(b,2)
 const open=moves(b,[],7,false,2).map(m=>m[0])
 assert.deepEqual(open,exposed)
 assert.equal(open.length,22)
 for(const i of [1,4,6,10,14,20])assert.ok(!open.includes(i),'被压住的牌堆 '+i+' 仍可点')
 for(const i of [1,4,6,10,14,20]){
  const own=layout.positions(2,i,b[i].length)[0]
  const ownZ=layout.layerZ(2,i,own.h)
  assert.ok(exposed.some(j=>{
   const p=layout.positions(2,j,b[j].length)[0]
   return layout.layerZ(2,j,p.h)>ownZ&&layout.overlaps(own,p)
  }),'牌堆 '+i+' 应被更高层亮牌压住')
  const k=b[i][0]
  assert.deepEqual(moves(b,[k,k],7,true,2).filter(m=>m[0]===i),[],'灰牌即使同款也不能取出')
 }
 assert.equal(moves(b,[],7).length,b.filter(a=>a.length).length,'未指定关卡时兼容旧的纯逻辑牌堆')
})

test('搜索预算耗尽时标记为未完成，不会伪装成已证明无解',()=>{
 const r=search(levels[2][0],[],{cap:7,level:2,limit:1,budget:5})
 assert.equal(r.complete,false)
 assert.equal(r.aborted,true)
 assert.equal(r.count,0)
})
