const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const levels=require('../levels')
const ctx=vm.createContext({})
for(const file of ['art','layout'])vm.runInContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),ctx)

test('多层错落牌堆：高低不同、半遮半露、完全叠合且移除不移位',()=>{
 const sizes=[18.5,14,12.7],counts=[8,20,28]
 levels.forEach(([b],i)=>{
  assert.equal(b.length,counts[i])
  const piles=vm.runInContext(`arrangements[${i}].piles`,ctx)
  const initialHeights=vm.runInContext(`arrangements[${i}].heights`,ctx)
  assert.deepEqual(Array.from(initialHeights),b.map(a=>a.length),'固定层级需要与初始牌堆高度一致')
  const heights=new Set(b.map(a=>a.length))
  assert.ok(heights.size>=4)
  let hasCoveredPile=false,halfExposed=false
  b.forEach((a,j)=>{
   const cards=ctx.positions(i,j,a.length)
   assert.equal(cards.length,a.length)
   for(const {x,y,size,height} of cards){
    assert.equal(size,sizes[i])
    assert.ok(x>=0&&y>=0&&x+size<=100.001&&y+size<=100.001)
    assert.ok(height<=a.length)
   }
   for(let n=1;n<a.length;n++){
    const rest=ctx.positions(i,j,n)
    assert.deepEqual(rest.map(c=>[c.x,c.y]),cards.slice(-n).map(c=>[c.x,c.y]))
   }
   if(piles[j][2]===0&&a.length>1){
    hasCoveredPile=true
    assert.equal(new Set(cards.map(c=>c.x+','+c.y)).size,1)
   }
   if(piles[j][2]!==0&&a.length>1){
    for(const {x,y} of cards){
     const dx=Math.abs(x-piles[j][0]),dy=Math.abs(y-piles[j][1])
     if((dx>.35*sizes[i]&&dx<.55*sizes[i])||(dy>.35*sizes[i]&&dy<.55*sizes[i]))halfExposed=true
    }
   }
  })
  assert.ok(hasCoveredPile,'每关应存在完全叠起、看不到的底牌')
  assert.ok(halfExposed,'每关应存在错开约半张牌、露出一半的被压牌')
  const html=ctx.renderBoard(b,i)
  const exposed=Array.from(ctx.exposedPiles(b,i))
  assert.equal(html.match(/class="card top"/g).length,exposed.length)
  assert.equal(html.match(/class="card under"/g).length,b.flat().length-exposed.length)
  assert.equal(html.match(/aria-disabled="true"/g).length,b.flat().length-exposed.length)
  assert.equal(html.match(/aria-disabled="false"/g),null)
  const topRects=exposed.map(j=>ctx.positions(i,j,b[j].length)[0])
  for(let a=0;a<topRects.length;a++)for(let c=a+1;c<topRects.length;c++)assert.equal(ctx.overlaps(topRects[a],topRects[c]),false,'可点顶牌不应互相重叠')
  assert.equal(exposed.length,[8,20,22][i])
  assert.equal(b.flat().length-exposed.length,[10,100,191][i])
  assert.equal(html.match(/<svg|class="cat"/g).length,b.flat().length)
  assert.doesNotMatch(html,/NaN|undefined|<text|paper/)
 })
})

test('顶牌只要被任意更高层牌压住一个角就不亮、不进入可点列表',()=>{
 assert.equal(ctx.overlaps({x:0,y:0,size:10},{x:9.9,y:9.9,size:10}),true)
 assert.equal(ctx.overlaps({x:0,y:0,size:10},{x:10,y:0,size:10}),false)
 const b=levels[2][0],exposed=Array.from(ctx.exposedPiles(b,2))
 assert.deepEqual([1,4,6,10,14,20].filter(i=>exposed.includes(i)),[])
 for(const i of [1,4,6,10,14,20]){
  const own=ctx.positions(2,i,b[i].length)[0]
  const ownZ=ctx.layerZ(2,i,own.h)
  const blocker=exposed.find(j=>{
   const p=ctx.positions(2,j,b[j].length)[0]
   return ctx.layerZ(2,j,p.h)>ownZ&&ctx.overlaps(own,p)
  })
  assert.ok(blocker!==undefined,'被压住的牌应有更高层的实际遮挡者')
 }
 const html=ctx.renderBoard(b,2)
 for(const i of [1,4,6,10,14,20]){
  const pileHtml=html.split('data-id="'+i+'"')[0]
  const tag=pileHtml.slice(pileHtml.lastIndexOf('<div'))
  assert.match(tag,/class="card under"/)
  assert.match(tag,/aria-disabled="true"/)
 }
})

test('点击别的牌后，原本亮着的牌不会被新翻出的牌反压变灰',()=>{
 const b=structuredClone(levels[0][0])
 assert.deepEqual(Array.from(ctx.exposedPiles(b,0)),[0,1,2,3,4,5,6,7])
 b[3].shift()
 const after=Array.from(ctx.exposedPiles(b,0))
 assert.ok(after.includes(2),'点击牌堆3后，原来亮着的牌堆2不应熄灭')
 assert.equal(after.includes(3),false,'新翻出的牌堆3仍被牌堆2压住，不应误亮')
 const html=ctx.renderBoard(b,0)
 assert.match(html,/class="card top"[^>]*data-id="2" data-depth="0"/)
 assert.match(html,/class="card under"[^>]*aria-disabled="true" data-id="3" data-depth="0"/)
 for(let level=0;level<3;level++){
  const board=structuredClone(levels[level][0])
  for(let turn=0;turn<40;turn++){
   const before=Array.from(ctx.exposedPiles(board,level))
   if(!before.length)break
   const pick=before[turn%before.length]
   board[pick].shift()
   const now=new Set(ctx.exposedPiles(board,level))
   for(const i of before){
    if(i!==pick&&board[i].length)assert.ok(now.has(i),`第${level+1}关牌堆${i}由亮变灰`)
   }
  }
 }
})

test('灰牌样式与归档碎裂特效样式齐全',()=>{
 const css=fs.readFileSync(__dirname+'/../styles.css','utf8')
 assert.match(css,/\.under\{[^}]*grayscale\([^)]*\)[^}]*pointer-events:none/)
 assert.match(css,/\.fly-card\{[^}]*position:fixed/)
 assert.match(css,/\.fly-card\.pair\.snap\{/)
 assert.match(css,/\.crack\{/)
 assert.match(css,/\.burst-ring\{/)
 assert.match(css,/\.shard\{/)
 assert.match(css,/\.slot\.staging\{/)
})

test('十二款猫咪和礼盒各有独立图案，统一使用浅白底',()=>{
 assert.equal(new Set(Array.from({length:13},(_,k)=>ctx.art(k))).size,13)
 const paints=vm.runInContext('paints',ctx)
 assert.equal(paints.length,13)
 assert.equal(new Set(paints).size,1)
 const rgb=paints[0].match(/../g).map(x=>parseInt(x,16))
 assert.ok(rgb.every(v=>v>=240))
})

test('浅白新版卡面在棋盘和暂存区使用同一份本地素材',()=>{
 for(const [id,file] of [[1,'duo-white.png'],[6,'tabby-white.png'],[10,'duo-white.png'],[0,'cats-white.png']]){
  assert.ok(ctx.art(id).includes('assets/'+file))
  assert.ok(fs.statSync(__dirname+'/../assets/'+file).size>0)
  assert.ok(ctx.renderBoard([[id]],2).includes(ctx.art(id)))
 }
})
