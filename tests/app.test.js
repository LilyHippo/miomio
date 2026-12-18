const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')

function mount(){
 const ctx=vm.createContext({structuredClone,console,document:{},...Object.fromEntries('board rack meter percent count items pop nav'.split(' ').map(k=>[k,{}]))})
 for(const name of ['levels','art','layout','game-engine','app'])vm.runInContext(fs.readFileSync(__dirname+'/../'+name+'.js','utf8'),ctx)
 ctx.show=()=>{}
 return ctx
}

function fakeElement(tag='div'){
 const classes=new Set(),style={}
 style.setProperty=(k,v)=>{style[k]=v}
 style.getPropertyValue=k=>style[k]||''
 const el={tag,style,dataset:{},attrs:{},children:[]}
 Object.defineProperty(el,'className',{get(){return [...classes].join(' ')},set(v){classes.clear();String(v||'').split(/\s+/).filter(Boolean).forEach(x=>classes.add(x))}})
 Object.defineProperty(el,'innerHTML',{get(){return el._html||''},set(v){el._html=String(v)}})
 el.classList={add(...xs){xs.forEach(x=>classes.add(x))},remove(...xs){xs.forEach(x=>classes.delete(x))},contains(x){return classes.has(x)}}
 el.setAttribute=(k,v)=>{el.attrs[k]=v}
 el.append=(...nodes)=>{for(const n of nodes){n.parent=el;el.children.push(n)}}
 el.remove=()=>{el.removed=true;if(el.parent){const at=el.parent.children.indexOf(el);if(at>=0)el.parent.children.splice(at,1)}}
 el.getAnimations=()=>[]
 return el
}

function animatedMount(){
 const created=[],animations=[],body=fakeElement('body')
 const document={
  body,
  createElement(tag){
   const el=fakeElement(tag)
   el.animate=(frames,opts)=>{animations.push({el,frames,opts,className:el.className});return {finished:Promise.resolve(),cancel(){}}}
   created.push(el)
   return el
  },
  querySelectorAll:()=>[],
  querySelector:()=>null
 }
 const stubs=Object.fromEntries('board rack meter percent count items pop nav'.split(' ').map(k=>[k,{}]))
 stubs.pop.showModal=()=>{};stubs.pop.close=()=>{}
 const ctx=vm.createContext({structuredClone,console,document,setTimeout,clearTimeout,requestAnimationFrame:()=>0,matchMedia:()=>({matches:true}),...stubs})
 for(const name of ['levels','art','layout','game-engine','app'])vm.runInContext(fs.readFileSync(__dirname+'/../'+name+'.js','utf8'),ctx)
 ctx.show=()=>{}
 return {ctx,created,animations,body,rack:stubs.rack,board:stubs.board}
}

function guideMount(){
 const body=fakeElement('body'),board=fakeElement('div'),cards=new Map(),animations=[]
 board.querySelector=selector=>{
  const id=Number(selector.match(/^\.top\[data-id="(\d+)"\]$/)?.[1])
  if(!Number.isFinite(id))return null
  if(!cards.has(id)){
   const el=fakeElement('div')
   el.className='card top';el.dataset.id=String(id)
   cards.set(id,el)
  }
  return cards.get(id)
 }
 board.querySelectorAll=selector=>selector==='.hint'?[...cards.values()].filter(el=>el.classList.contains('hint')):[]
 const document={
  body,
  createElement(tag){
   const el=fakeElement(tag)
   el.animate=(frames,opts)=>{animations.push({el,frames,opts});return {finished:Promise.resolve(),cancel(){}}}
   return el
  },
  querySelectorAll:()=>[]
 }
 const stubs=Object.fromEntries('rack meter percent count items pop nav'.split(' ').map(k=>[k,{}]))
 const ctx=vm.createContext({structuredClone,console,document,...stubs,board})
 for(const name of ['levels','art','layout','game-engine','app'])vm.runInContext(fs.readFileSync(__dirname+'/../'+name+'.js','utf8'),ctx)
 ctx.show=()=>{}
 return {ctx,body,board,cards,animations}
}

test('点击第三张同款才自动消失，下方始终是7格暂存区和组数进度',()=>{
 const ctx=mount()
 vm.runInContext(`
 start(0)
 if(s.cap!==7)throw Error('容量不是7')
 if((rack.innerHTML.match(/class="slot"/g)||[]).length!==7)throw Error('没有渲染7个格子')
 if(count.textContent!=='剩余 6 组')throw Error('进度文案应使用组数')
 s={cap:7,p:[0,0,0],b:[[2],[2],[2]],r:[]}
 clickCard({dataset:{id:'0'}})
 if(JSON.stringify(s.r)!=='[2]'||s.b[0].length)throw Error('首张没有进入暂存')
 if(JSON.stringify(s.o)!=='[0]')throw Error('首张没有记录来源牌堆')
 clickCard({dataset:{id:'1'}})
 if(JSON.stringify(s.r)!=='[2,2]'||s.b[1].length)throw Error('两张同款应留在暂存区而不是提前消失')
 if(JSON.stringify(s.o)!=='[0,1]')throw Error('第二张来源牌堆记录错误')
 clickCard({dataset:{id:'2'}})
 if(s.r.length||s.b[2].length||s.b.flat().length)throw Error('第三张同款没有自动完成三消')
 if(s.o.length)throw Error('三消后应清理对应来源记录')
 `,ctx)
})

test('7格暂存满时不同牌被拦截，已有两张同款仍可完成三消',()=>{
 const ctx=mount()
 vm.runInContext(`
 start(0)
 s={cap:7,p:[0,0,0],b:[[0],[1],[2],[3],[4],[5],[6],[7]],r:[]}
 for(let i=0;i<7;i++)clickCard({dataset:{id:String(i)}})
 if(JSON.stringify(s.r)!=='[0,1,2,3,4,5,6]'||s.b.flat().length!==1)throw Error('未填满7格')
 clickCard({dataset:{id:'7'}})
 if(s.r.length!==7||s.b[7][0]!==7)throw Error('满格仍接受了不同牌')
 s.r=[0,1,2,3,4,5,5]
 s.b[7]=[5]
 clickCard({dataset:{id:'7'}})
 if(JSON.stringify(s.r)!=='[0,1,2,3,4]'||s.b[7].length)throw Error('满格时第三张同款未完成三消')
 `,ctx)
})

test('归档布局把三张同款排在一起，满格时临时压紧再回到标准7格',()=>{
 const ctx=mount()
 vm.runInContext(`
  const rects=Array.from({length:7},(_,i)=>({left:100+i*50,top:20,width:44,height:44}))
  const p=archiveLayout(rects,4,7,[0,2])
  if(p.slots.length!==5||p.group.length!==3)throw Error('三消归档应临时容纳5张并组成3张组')
  if(p.group[0].left!==rects[0].left||p.group[1].left!==rects[1].left||p.incoming.left!==rects[2].left)throw Error('三张同款没有连续归档')
  if(p.targets[0].left!==rects[0].left||p.targets[2].left!==rects[1].left||p.incoming.left!==rects[2].left)throw Error('暂存区两张同款没有靠拢到新牌')
  if(p.targets[1].left!==rects[3].left||p.targets[3].left!==rects[4].left)throw Error('旁边卡牌没有移开让位')
  if(p.finalTargets[0]!==null||p.finalTargets[2]!==null||p.finalTargets[1].left!==rects[0].left||p.finalTargets[3].left!==rects[1].left)throw Error('消除后余牌没有归位')
  const full=archiveLayout(rects,7,7,[3,5])
  if(full.slots.length!==8||full.group.length!==3)throw Error('满格归档应临时容纳8张并组成3张组')
  if(Math.abs((full.incoming.left-full.targets[5].left)-(full.targets[5].left-full.targets[3].left))>.01)throw Error('满格时三张同款未连续紧邻')
  if(full.incoming.left+full.incoming.width>rects[6].left+rects[6].width+.01)throw Error('临时归档超出牌架')
  if(full.finalTargets[0].left!==rects[0].left||full.finalTargets[4].left!==rects[3].left||full.finalTargets[6].left!==rects[4].left)throw Error('满格消除后余牌未平滑收回')
 `,ctx)
})

test('被压住的牌直接调用place也拿不出，动画期间拦截重复点击',()=>{
 const ctx=mount()
 vm.runInContext(`
  start(2)
  const visible=visiblePiles(s.b,s.level)
  const hidden=s.b.findIndex((pile,i)=>pile.length&&!visible.includes(i))
  if(hidden<0)throw Error('第三关应存在被压住的灰牌')
  const before=JSON.stringify(s.b)
  if(place(hidden)!==false)throw Error('灰牌仍可被取出')
  if(JSON.stringify(s.b)!==before)throw Error('拦截灰牌时不应改动牌局')
  s={cap:7,p:[0,0,0],b:[[2],[2],[2]],r:[]}
  animating=true
  if(place(0)!==false)throw Error('动画期间仍接受点击')
  animating=false
 `,ctx)
})

test('第一关指引同时高亮三张同款亮牌，并用小手点击而不是拖动卡牌',()=>{
 const {ctx,cards,animations}=guideMount()
 vm.runInContext('start(0)',ctx)
 const triple=vm.runInContext('guideTriple()',ctx)
 assert.ok(Array.isArray(triple)&&triple.length===3,'教学关应有一组三张同款亮牌')
 assert.equal(new Set(triple.map(id=>vm.runInContext('s.b['+id+'][0]',ctx))).size,1)
 assert.ok(triple.every(id=>vm.runInContext('visiblePiles(s.b,s.level)',ctx).includes(id)))
 const hinted=[...cards.values()].filter(el=>el.classList.contains('hint'))
 assert.equal(hinted.length,3,'三张匹配的牌应一起高亮')
 assert.deepEqual(hinted.map(el=>+el.dataset.id).sort((a,b)=>a-b),Array.from(triple).sort((a,b)=>a-b))
 const hands=hinted.flatMap(el=>el.children.filter(child=>child.classList.contains('tap-hand')))
 assert.equal(hands.length,1,'应只有一个小手提示点击')
 assert.equal(hands[0].textContent,'👆')
 assert.equal(animations.length,0,'指引不应播放拖牌动画')
 vm.runInContext('clearGuide()',ctx)
 assert.equal(hinted.filter(el=>el.classList.contains('hint')).length,0)
 assert.equal(hands[0].removed,true)
})

test('确认复活后把暂存牌放回原牌堆，保留已消除进度且仍然可解',()=>{
 const ctx=mount()
 ctx.show=(...args)=>{ctx.prompt=args}
 vm.runInContext(`
 start(0)
 s={cap:7,p:[0,0,0],level:0,b:[[],[1,4],[1,3,0],[0],[2],[2],[],[]],r:[4,2,4,1,3,0,3],o:[4,6,3,0,7,6,7]}
 used=false
 check()
 `,ctx)
 const prompt=ctx.prompt
 assert.equal(prompt[0],'复活机会')
 assert.equal(prompt[1],'您有一次复活机会，是否使用？')
 assert.equal(prompt[1].includes('已经没有'),false)
 assert.equal(prompt[2][0],'是')
 prompt[2][1]()
 assert.equal(vm.runInContext('JSON.stringify(s.r)',ctx),'[]')
 assert.equal(vm.runInContext('JSON.stringify(s.o)',ctx),'[]')
 assert.equal(vm.runInContext('JSON.stringify(s.b)',ctx),JSON.stringify([[1],[1,4],[1,3,0],[4,0],[4,2],[2],[2,0],[3,3]]))
 assert.equal(vm.runInContext('s.b.flat().length',ctx),15)
 assert.equal(vm.runInContext('total',ctx),18)
 assert.equal(vm.runInContext('meter.value',ctx),3)
 assert.equal(vm.runInContext('count.textContent',ctx),'剩余 5 组')
 assert.equal(vm.runInContext('percent.textContent',ctx),'16%')
 assert.equal(vm.runInContext('search(s.b,[],{cap:s.cap,level:s.level,limit:1,budget:100000}).count',ctx),1)
 assert.equal(vm.runInContext('L',ctx),0)
})

test('原来源无法放回时，复活会把暂存牌随机分散到牌堆并保证可解',()=>{
 const ctx=mount()
 ctx.show=(...args)=>{ctx.prompt=args}
 vm.runInContext(`
 start(0)
 let __seed=1
 Math.random=()=>{__seed=(Math.imul(__seed,1664525)+1013904223)>>>0;return __seed/4294967296}
 s={cap:7,p:[0,0,0],level:0,b:[[],[1,4],[1,3,0],[0],[2],[2],[],[]],r:[4,2,4,1,3,0,3],o:[]}
 used=false
 check()
 `,ctx)
 const original=[[],[1,4],[1,3,0],[0],[2],[2],[],[]]
 const before=vm.runInContext('JSON.stringify(s.b.flat().concat(s.r).sort((a,b)=>a-b))',ctx)
 ctx.prompt[2][1]()
 assert.equal(vm.runInContext('JSON.stringify(s.r)',ctx),'[]')
 assert.equal(vm.runInContext('JSON.stringify(s.o)',ctx),'[]')
 assert.equal(vm.runInContext('JSON.stringify(s.b.flat().sort((a,b)=>a-b))',ctx),before)
 assert.equal(vm.runInContext('s.b.flat().length',ctx),15)
 assert.equal(vm.runInContext('s.b.length',ctx),8)
 assert.equal(vm.runInContext('search(s.b,[],{cap:s.cap,level:s.level,limit:1,budget:100000}).count',ctx),1)
 const scattered=JSON.parse(vm.runInContext('JSON.stringify(s.b)',ctx))
 original.forEach((pile,i)=>{
  if(pile.length)assert.deepEqual(scattered[i].slice(-pile.length),pile,'随机分散不应打乱原有牌堆底部的牌')
 })
 assert.equal(vm.runInContext('meter.value',ctx),3)
 assert.equal(vm.runInContext('total',ctx),18)
})

test('保底重排保留全部剩余牌，并生成可解的牌堆',()=>{
 const ctx=mount()
 vm.runInContext(`
 start(0)
 s={cap:7,p:[0,0,0],level:0,b:[[],[1,4],[1,3,0],[0],[2],[2],[],[]],r:[4,2,4,1,3,0,3],o:[]}
 const fallback=regroupRemaining(s.b,s.r)
 if(fallback.flat().length!==15)throw Error('保底重排不能丢牌')
 if(JSON.stringify(fallback.flat().sort((a,b)=>a-b))!==JSON.stringify(s.b.flat().concat(s.r).sort((a,b)=>a-b)))throw Error('保底重排改变了剩余牌型')
 if(search(fallback,[],{cap:7,level:0,limit:1,budget:100000}).count!==1)throw Error('保底重排仍不可解')
 `,ctx)
})

test('重新开始保持关卡牌堆顺序，只随机卡图且进度按组显示',()=>{
 const ctx=mount()
 vm.runInContext(`
 for(const n of [0,1,2])for(let k=0;k<4;k++){
  start(n)
  const heights=s.b.map(a=>a.length).join(',')
  const expected=levels[n][0].map(a=>a.length).join(',')
  if(heights!==expected)throw Error('牌堆顺序被重新打乱，难度会失控')
 }
 start(1)
 if(count.textContent!=='剩余 40 组')throw Error('第二关进度应按组显示')
 `,ctx)
})

test('命中暂存时不直接消失：先移开旁牌并三张归档，再碎裂透明消失',async()=>{
 const {ctx,created,animations,rack,board}=animatedMount()
 vm.runInContext('s={cap:7,p:[0,0,0],b:[[1,9]],r:[0,1,2,1]};runId++',ctx)
 rack.children=Array.from({length:7},(_,i)=>{
  const slot=fakeElement('div')
  slot.className='slot';slot.dataset.id=String(-1-i);slot.innerHTML='<span class="cat"></span>';slot.style.backgroundColor='rgb(252, 249, 243)'
  slot.getBoundingClientRect=()=>({left:100+i*50,top:20,width:44,height:44})
  return slot
 })
 const source=fakeElement('div')
 source.className='card top';source.dataset.id='0';source.innerHTML='<span class="cat"></span>';source.style.setProperty('--color','#fcf9f3')
 source.getBoundingClientRect=()=>({left:200,top:10,width:40,height:40})
 board.querySelector=()=>source

 assert.equal(vm.runInContext('place(0)',ctx),true)
 assert.equal(vm.runInContext('animating',ctx),true)
 assert.equal(vm.runInContext('JSON.stringify(s.r)',ctx),'[0,1,2,1]','归档和碎裂前状态不应提前改变')
 assert.equal(vm.runInContext('JSON.stringify(s.b)',ctx),'[[1,9]]')
 assert.equal(source.style.visibility,'hidden')
 assert.ok(rack.children.slice(0,4).every(slot=>slot.classList.contains('staging')),'暂存区原卡应先隐藏并进入归档舞台')
 assert.equal(created.filter(el=>el.classList.contains('fly-card')&&el.classList.contains('rack-move')).length,2)
 assert.equal(created.filter(el=>el.classList.contains('fly-card')&&el.classList.contains('pair')).length,2,'两张暂存同款先进入归档组')
 assert.equal(created.filter(el=>el.classList.contains('fly-card')&&el.classList.contains('incoming')).length,1)

 await new Promise(resolve=>setTimeout(resolve,240))
 assert.equal(vm.runInContext('animating',ctx),false)
 assert.equal(vm.runInContext('JSON.stringify(s.r)',ctx),'[0,2]')
 assert.equal(vm.runInContext('JSON.stringify(s.b)',ctx),'[[9]]')
 assert.equal(source.style.visibility,'')
 const pairClones=created.filter(el=>el.classList.contains('fly-card')&&el.classList.contains('pair'))
 assert.equal(pairClones.length,3,'两张暂存牌和新飞入的牌应组成三张归档组')
 assert.ok(pairClones.every(el=>el.classList.contains('snap')&&el.classList.contains('cracking')))
 assert.ok(pairClones.every(el=>el.children.some(child=>child.classList.contains('crack'))),'三张归档牌都应带裂纹节点')
 assert.equal(created.filter(el=>el.classList.contains('burst-ring')).length,2)
 assert.equal(created.filter(el=>el.classList.contains('shard')).length,5)
 assert.ok([...pairClones,...created.filter(el=>el.classList.contains('rack-move')),...created.filter(el=>el.classList.contains('burst-ring')||el.classList.contains('shard'))].every(el=>el.removed),'动画临时节点应在结束后清理')

 const snapAnims=animations.filter(a=>a.className.includes('snap')&&!a.className.includes('cracking')&&a.el.classList.contains('fly-card'))
 const shatterAnims=animations.filter(a=>a.className.includes('cracking')&&a.el.classList.contains('fly-card'))
 const moveAnims=animations.filter(a=>a.el.classList.contains('rack-move'))
 const burstAnims=animations.filter(a=>a.el.classList.contains('shard')||a.el.classList.contains('burst-ring'))
 assert.equal(snapAnims.length,3,'三张同款应共同播放靠拢动画')
 assert.equal(shatterAnims.length,3,'三张同款应共同播放碎裂消失动画')
 assert.ok(shatterAnims.every(a=>a.frames.at(-1).opacity===0&&String(a.frames.at(-1).filter).includes('blur')))
 assert.ok(moveAnims.length>=2,'旁牌应先移开，消除后再归位')
 assert.ok(moveAnims.some(a=>a.frames.at(-1).transform.includes('translate(100px')),'旁牌应先向右让出归档位')
 assert.ok(moveAnims.some(a=>a.frames.at(-1).transform.includes('translate(-50px')),'消除后旁牌应向左收回空位')
 assert.ok(animations.indexOf(moveAnims[0])<animations.indexOf(snapAnims[0]))
 assert.ok(animations.indexOf(snapAnims[0])<animations.indexOf(burstAnims[0]))
 assert.ok(animations.indexOf(burstAnims[0])<animations.indexOf(shatterAnims[0]))
})

test('暂存区满7格时三张同款仍能临时归档并完整播放碎裂消失',async()=>{
 const {ctx,created,rack,board}=animatedMount()
 vm.runInContext('s={cap:7,p:[0,0,0],b:[[3]],r:[0,1,2,3,4,3,5]};runId++',ctx)
 rack.children=Array.from({length:7},(_,i)=>{
  const slot=fakeElement('div')
  slot.className='slot';slot.dataset.id=String(-1-i);slot.innerHTML='<span class="cat"></span>';slot.style.backgroundColor='rgb(252, 249, 243)'
  slot.getBoundingClientRect=()=>({left:100+i*50,top:20,width:44,height:44})
  return slot
 })
 const source=fakeElement('div')
 source.className='card top';source.dataset.id='0';source.innerHTML='<span class="cat"></span>';source.style.setProperty('--color','#fcf9f3')
 source.getBoundingClientRect=()=>({left:200,top:10,width:40,height:40})
 board.querySelector=()=>source

 assert.equal(vm.runInContext('place(0)',ctx),true)
 assert.equal(vm.runInContext('JSON.stringify(s.r)',ctx),'[0,1,2,3,4,3,5]')
 assert.equal(created.filter(el=>el.classList.contains('fly-card')&&el.classList.contains('rack-move')).length,5)
 await new Promise(resolve=>setTimeout(resolve,240))
 assert.equal(vm.runInContext('animating',ctx),false)
 assert.equal(vm.runInContext('JSON.stringify(s.r)',ctx),'[0,1,2,4,5]')
 assert.equal(vm.runInContext('JSON.stringify(s.b)',ctx),'[[]]')
 assert.equal(created.filter(el=>el.classList.contains('fly-card')&&el.classList.contains('pair')).length,3)
 assert.equal(created.filter(el=>el.classList.contains('shard')).length,5)
 assert.equal(created.filter(el=>el.classList.contains('burst-ring')).length,2)
})

test('第三关道具按三消移除整组，扩格会增加暂存容量',()=>{
 const ctx=mount()
 vm.runInContext(`
 start(2)
 if(!items.innerHTML.includes('消一组'))throw Error('道具仍显示旧的配对文案')
 s={cap:7,p:[1,1,1],b:[[3,3,3],[0,0,0]],r:[]}
 L=2
 use(1)
 if(s.p[1]!==0||s.b.flat().length!==3||new Set(s.b.flat()).size!==1)throw Error('消一组没有移除三张同款')
 s={cap:7,p:[1,0,0],b:[[1,1,1]],r:[0,0,0]}
 use(0)
 if(s.cap!==8||s.p[0]!==0)throw Error('扩格没有增加暂存容量')
 `,ctx)
})

test('手机端首次触摸解锁音频，点击、消除与失败音效均可合成',()=>{
 const listeners={},sources=[],oscillators=[],gains=[],contexts=[]
 let destination,resumeCalls=0
 const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){}})
 const node=(extra={})=>({...extra,connect(target){this.target=target;return target}})
 function gainNode(){
  const gain=node({gain:param()})
  gains.push(gain)
  return gain
 }
 function FakeAudioContext(){
  this.state='suspended';this.currentTime=0;this.sampleRate=44100
  this.destination=destination=node()
  this.resume=()=>{resumeCalls++;this.state='running';return Promise.resolve()}
  this.createGain=gainNode
  this.createOscillator=()=>{const osc=node({type:'',frequency:param(),start(){},stop(){}});oscillators.push(osc);return osc}
  this.createBiquadFilter=()=>node({type:'',frequency:param(),Q:{value:0}})
  this.createBuffer=(channels,length,sampleRate)=>({channels,length,sampleRate,getChannelData:()=>new Float32Array(length)})
  this.createBufferSource=()=>{const src=node({buffer:null,start(){},stop(){}});sources.push(src);return src}
  contexts.push(this)
 }
 const document={hidden:false,addEventListener(type,fn){listeners[type]=fn}}
 const stubs=Object.fromEntries('board rack meter percent count items pop nav'.split(' ').map(k=>[k,{}]))
 const ctx=vm.createContext({console,document,setTimeout,clearTimeout,AudioContext:FakeAudioContext,...stubs})
 for(const name of ['levels','art','layout','game-engine','app'])vm.runInContext(fs.readFileSync(__dirname+'/../'+name+'.js','utf8'),ctx)
 for(const type of ['pointerdown','touchstart','touchend','click','keydown'])assert.equal(typeof listeners[type],'function',type+' 应负责解锁音频')
 assert.equal(contexts.length,0,'未交互前不应创建音频上下文')
 listeners.pointerdown()
 const audio=contexts[0]
 assert.ok(audio)
 assert.equal(resumeCalls,1,'首次触摸应恢复挂起的音频上下文')
 assert.equal(sources.length,1,'首次触摸应播放一帧静音缓冲解锁移动端音频')
 assert.equal(sources[0].buffer.length,1)
 assert.equal(gains.find(g=>g.gain.value===0).target,destination)
 listeners.touchstart()
 assert.equal(sources.length,1,'重复触摸不应重复播放解锁缓冲')
 vm.runInContext(`playSfx('tap');playSfx('pop');playSfx('aoh')`,ctx)
 assert.equal(oscillators.length,11,'点击2、泡泡3、啊哦6个振荡器')
 assert.equal(sources.length,2,'泡泡声应追加一段噪声缓冲')
 audio.state='interrupted'
 listeners.visibilitychange()
 assert.equal(resumeCalls,2,'页面从后台回来后应恢复被系统打断的音频')
})
