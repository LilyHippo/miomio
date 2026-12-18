let guided=false,guide,animating=false,runId=0
let s,L,total,used=false,free=false,unlocked=false,selected=null,moving=false,drag
let soundContext=null,soundBus=null,soundNoise=null,audioPrimed=false

function getSound(){
 if(soundContext)return soundContext
 try{
  const scope=typeof window!=='undefined'?window:globalThis
  const Audio=scope.AudioContext||scope.webkitAudioContext
  if(!Audio)return null
  soundContext=new Audio()
  soundBus=soundContext.createGain()
  soundBus.gain.value=.82
  soundBus.connect(soundContext.destination)
 }catch{soundContext=null;return null}
 return soundContext
}
function wakeSound(ctx){
 if(!ctx||ctx.state==='running')return
 try{const p=ctx.resume();if(p?.catch)p.catch(()=>{})}catch{}
}
function primeAudio(){
 const ctx=getSound()
 if(!ctx)return null
 wakeSound(ctx)
 if(!audioPrimed){
  audioPrimed=true
  try{
   const src=ctx.createBufferSource(),silent=ctx.createGain()
   src.buffer=ctx.createBuffer(1,1,ctx.sampleRate||44100)
   silent.gain.value=0
   src.connect(silent);silent.connect(ctx.destination);src.start(0)
  }catch{audioPrimed=false}
 }
 return ctx
}
if(typeof document!=='undefined'&&typeof document.addEventListener==='function'){
 for(const type of ['pointerdown','touchstart','touchend','click','keydown'])document.addEventListener(type,primeAudio,{capture:true,passive:true})
 document.addEventListener('visibilitychange',()=>{if(soundContext&&!document.hidden)wakeSound(soundContext)})
}
function soundChirp(ctx,type,from,to,when,dur,level,attack=.004,hold=0){
 const osc=ctx.createOscillator(),amp=ctx.createGain()
 osc.type=type
 osc.frequency.setValueAtTime(from,when)
 osc.frequency.exponentialRampToValueAtTime(to,when+dur)
 amp.gain.setValueAtTime(.0001,when)
 amp.gain.exponentialRampToValueAtTime(level,when+attack)
 if(hold)amp.gain.setValueAtTime(level,when+attack+hold)
 amp.gain.exponentialRampToValueAtTime(.0001,when+dur)
 osc.connect(amp);amp.connect(soundBus)
 osc.start(when);osc.stop(when+dur+.03)
}
function soundNoiseSource(ctx){
 if(!soundNoise){
  const len=Math.max(1,Math.floor(ctx.sampleRate*.16))
  soundNoise=ctx.createBuffer(1,len,ctx.sampleRate)
  const data=soundNoise.getChannelData(0)
  let seed=20261218
  for(let i=0;i<len;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed/2147483648-1}
 }
 const src=ctx.createBufferSource();src.buffer=soundNoise;return src
}
function playTapSound(ctx,t){
 soundChirp(ctx,'triangle',760,500,t,.105,.24,.004,.022)
 soundChirp(ctx,'sine',1520,1010,t,.075,.06,.003,.015)
}
function playPopSound(ctx,t){
 const src=soundNoiseSource(ctx),bp=ctx.createBiquadFilter(),ng=ctx.createGain()
 bp.type='bandpass';bp.frequency.setValueAtTime(1500,t);bp.Q.value=.95
 ng.gain.setValueAtTime(.0001,t)
 ng.gain.exponentialRampToValueAtTime(.18,t+.004)
 ng.gain.exponentialRampToValueAtTime(.0001,t+.052)
 src.connect(bp);bp.connect(ng);ng.connect(soundBus)
 src.start(t);src.stop(t+.07)
 soundChirp(ctx,'sine',290,980,t,.105,.18,.007,.024)
 soundChirp(ctx,'triangle',145,420,t,.09,.06,.007,.02)
 soundChirp(ctx,'sine',680,1420,t+.06,.085,.075,.006,.018)
}
function playVoiceSyllable(ctx,t,dur,vowel,fStart,fMid,fEnd,level){
 const saw=ctx.createOscillator(),tri=ctx.createOscillator()
 const f1=ctx.createBiquadFilter(),f2=ctx.createBiquadFilter()
 const g1=ctx.createGain(),g2=ctx.createGain(),g3=ctx.createGain()
 const env=ctx.createGain(),lp=ctx.createBiquadFilter()
 saw.type='sawtooth';tri.type='triangle'
 for(const osc of [saw,tri]){
  osc.frequency.setValueAtTime(fStart,t)
  osc.frequency.exponentialRampToValueAtTime(fMid,t+dur*.28)
  osc.frequency.exponentialRampToValueAtTime(fEnd,t+dur)
 }
 const a=vowel==='a'
 f1.type=f2.type='bandpass'
 f1.frequency.setValueAtTime(a?1020:540,t)
 f1.frequency.exponentialRampToValueAtTime(a?780:430,t+dur)
 f1.Q.value=a?3.3:2.8
 f2.frequency.setValueAtTime(a?1720:920,t)
 f2.frequency.exponentialRampToValueAtTime(a?1260:740,t+dur)
 f2.Q.value=a?5.2:4.2
 g1.gain.value=.85;g2.gain.value=.48;g3.gain.value=.2
 saw.connect(f1).connect(g1).connect(env)
 saw.connect(f2).connect(g2).connect(env)
 tri.connect(g3).connect(env)
 lp.type='lowpass';lp.frequency.value=2700;lp.Q.value=.4
 env.connect(lp);lp.connect(soundBus)
 env.gain.setValueAtTime(.0001,t)
 env.gain.exponentialRampToValueAtTime(level,t+.045)
 env.gain.setValueAtTime(level*.86,t+dur*.5)
 env.gain.exponentialRampToValueAtTime(.0001,t+dur)
 saw.start(t);tri.start(t);saw.stop(t+dur+.03);tri.stop(t+dur+.03)
 const vibrato=ctx.createOscillator(),depth=ctx.createGain()
 vibrato.frequency.value=5.4
 depth.gain.setValueAtTime(0,t)
 depth.gain.linearRampToValueAtTime(a?3:9,t+dur*.4)
 vibrato.connect(depth);depth.connect(saw.frequency);depth.connect(tri.frequency)
 vibrato.start(t);vibrato.stop(t+dur+.03)
}
function playAohSound(ctx,t){
 playVoiceSyllable(ctx,t,.29,'a',555,770,625,.24)
 playVoiceSyllable(ctx,t+.325,.43,'o',545,570,365,.23)
}
function playSfx(kind,delay=0){
 const ctx=primeAudio()
 if(!ctx)return
 const t=ctx.currentTime+.005+Math.max(0,delay)
 if(kind==='tap')playTapSound(ctx,t)
 else if(kind==='pop')playPopSound(ctx,t)
 else if(kind==='aoh')playAohSound(ctx,t)
}

function copyBoard(board){return board.map(pile=>pile.slice())}
function start(n=0){
 if(!free)unlocked=false
 L=n;guided=false;animating=false;runId++
 clearGuide()
 if(typeof document.querySelectorAll==='function')document.querySelectorAll('.fly-card,.shard,.burst-ring,.tap-hand').forEach(el=>el.remove())
 const b=copyBoard(levels[n][0])
 total=b.flat().length
 // Shuffle animal artwork without changing the carefully dealt pile layout.
 const key=Array.from({length:12},(_,i)=>i)
 for(let i=11;i;i--){let j=Math.floor(Math.random()*(i+1));[key[i],key[j]]=[key[j],key[i]]}
 s={cap:7,p:[0,0,0],b:b.map(a=>a.map(k=>key[k]??12)),r:[],o:[],level:n}
 draw()
}
function draw(){
 if(animating)return
 selected=null;moving=false
 clearGuide()
 nav.hidden=!unlocked
 const left=s.b.flat().length+s.r.length
 count.textContent='剩余 '+left/3+' 组'
 meter.max=total
 meter.value=total-left
 percent.textContent=Math.floor(100*meter.value/total)+'%'
 board.innerHTML=renderBoard(s.b,L)
 rack.innerHTML=Array.from({length:s.cap},(_,i)=>'<div class="slot" style="background:'+(i<s.r.length?'#'+paints[s.r[i]]:'#edcfa2')+'" data-id="'+(-1-i)+'">'+(i<s.r.length?art(s.r[i]):'')+'</div>').join('')
 items.innerHTML=L===2?s.p.map((v,i)=>'<button '+(v?'':'disabled')+' onclick="use('+i+')">'+['扩格','消一组','移牌'][i]+' ×'+v+'</button>').join(''):''
 if(!L&&!guided&&left)teach()
}
function clearGuide(){
 guide?.remove();guide=null
 if(typeof board.querySelectorAll==='function')board.querySelectorAll('.hint').forEach(el=>el.classList.remove('hint'))
}
function guideTriple(){
 const groups={}
 for(const i of visiblePiles(s.b,s.level)){
  const k=s.b[i][0]
  if(!groups[k])groups[k]=[]
  groups[k].push(i)
  if(groups[k].length===3)return groups[k].slice()
 }
 return null
}
function teach(){
 if(!board.querySelector||typeof document.createElement!=='function')return
 const triple=guideTriple()
 if(!triple)return
 const cards=triple.map(i=>board.querySelector('.top[data-id="'+i+'"]'))
 if(cards.some(c=>!c))return
 guided=true
 cards.forEach(c=>c.classList.add('hint'))
 const hand=document.createElement('span')
 hand.className='tap-hand'
 hand.setAttribute('aria-hidden','true')
 hand.textContent='👆'
 guide=hand
 cards[1].append(hand)
}
function reward(k){if(k===12)s.p[Math.floor(Math.random()*3)]++}
function refuse(){
 if(!rack.animate)return
 rack.animate([{transform:'translateX(0)'},{transform:'translateX(-2.5%)'},{transform:'translateX(2.5%)'},{transform:'translateX(0)'}],{duration:220})
}
function archiveLayout(rects,count,cap,matches){
 const total=count+1
 const gap=rects.length>1?Math.max(0,rects[1].left-rects[0].right):rects[0].width*.04
 let slots
 if(total<=rects.length){
  slots=rects.slice(0,total).map(r=>({left:r.left,top:r.top,width:r.width,height:r.height}))
 }else{
  const left=rects[0].left,right=rects[Math.min(cap,rects.length)-1].right,top=rects[0].top,height=rects[0].height
  const width=(right-left-gap*(total-1))/total
  slots=Array.from({length:total},(_,i)=>({left:left+i*(width+gap),top:top+(height-width)/2,width,height:width}))
 }
 const groupStart=Math.max(0,Math.min(matches.length?Math.min(...matches):0,total-3))
 const group=slots.slice(groupStart,groupStart+3)
 const freeSlots=slots.filter((_,i)=>i<groupStart||i>=groupStart+3)
 let freeAt=0
 const targets=Array.from({length:count},(_,i)=>{
  const at=matches.indexOf(i)
  return at>=0?group[at]:freeSlots[freeAt++]
 })
 const finalTargets=Array.from({length:count},(_,i)=>matches.includes(i)?null:rects[i-matches.filter(m=>m<i).length])
 return {
  slots,
  targets,
  incoming:group[2],
  group,
  groupStart,
  finalTargets
 }
}
function timing(){
 const reduce=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches
 if(reduce)return {fly:110,shift:110,hold:35,snap:60,shatter:130,settle:130,shards:5}
 const compact=typeof matchMedia==='function'&&matchMedia('(max-width: 640px)').matches
 return compact?{fly:220,shift:220,hold:70,snap:110,shatter:280,settle:240,shards:8}:{fly:270,shift:270,hold:95,snap:140,shatter:380,settle:300,shards:14}
}
function wait(ms){return new Promise(resolve=>setTimeout(resolve,ms))}
function play(el,frames,opts){
 if(typeof el.animate!=='function')return Promise.resolve()
 const a=el.animate(frames,opts)
 return new Promise(resolve=>{
  let done=false
  const finish=()=>{if(!done){done=true;resolve()}}
  if(a.finished)a.finished.then(finish,finish)
  else{a.onfinish=finish;a.oncancel=finish}
 })
}
function rectOf(el){const r=el.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}}
function toTransform(from,to){
 const dx=to.left+to.width/2-(from.left+from.width/2)
 const dy=to.top+to.height/2-(from.top+from.height/2)
 const scale=to.width/from.width
 return {dx,dy,scale,css:`translate(${dx}px,${dy}px) scale(${scale})`}
}
function poseCss(dx,dy,scale,rotate=0){return `translate(${dx}px,${dy}px) scale(${scale}) rotate(${rotate}deg)`}
function setPose(el,css){
 (el.getAnimations?.()||[]).forEach(a=>a.cancel())
 if(css)el.style.transform=css
}
async function animateCard(el,base,from,to,duration,opts={}){
 const start=toTransform(base,from),end=toTransform(base,to)
 const lift=opts.lift||0,rotate=opts.rotate||0
 if(Math.abs(end.dx-start.dx)<.05&&Math.abs(end.dy-start.dy)<.05&&Math.abs(end.scale-start.scale)<.001&&!lift&&!rotate){
  setPose(el,end.css);return end
 }
 const frames=lift||rotate?[
  {transform:start.css,opacity:1,offset:0},
  {transform:`translate(${end.dx}px,${end.dy-lift}px) scale(${end.scale}) rotate(${rotate}deg)`,opacity:1,offset:.58},
  {transform:end.css,opacity:1,offset:1}
 ]:[
  {transform:start.css,opacity:1},
  {transform:end.css,opacity:1}
 ]
 await play(el,frames,{duration,delay:opts.delay||0,easing:opts.easing||'cubic-bezier(.22,.78,.25,1)',fill:'forwards'})
 setPose(el,end.css)
 return end
}
async function flyCard(el,from,to,duration){
 const tf=toTransform(from,to)
 const lift=-Math.min(64,Math.max(12,Math.abs(tf.dy)*.16+from.height*.08))
 await play(el,[
  {transform:'translate(0px,0px) scale(1) rotate(0deg)',opacity:1,offset:0},
  {transform:poseCss(tf.dx*.56,tf.dy*.56+lift,(1+tf.scale)/2,-4),opacity:1,offset:.55},
  {transform:tf.css,opacity:1,offset:1}
 ],{duration,easing:'cubic-bezier(.2,.72,.24,1)',fill:'forwards'})
 setPose(el,tf.css)
 return tf
}
function cloneCard(node,rect,extra=''){
 const el=document.createElement('div')
 el.className='card fly-card '+extra
 el.setAttribute?.('aria-hidden','true')
 el.innerHTML=typeof node==='string'?node:node.innerHTML
 const c=node.style?.getPropertyValue?.('--color'),bg=node.style?.backgroundColor
 if(c)el.style.setProperty('--color',c)
 if(bg)el.style.backgroundColor=bg
 Object.assign(el.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'})
 document.body.append(el)
 return el
}
function addCracks(el){
 const crack=document.createElement('span')
 crack.className='crack'
 crack.innerHTML='<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 42 39 31 43 18 31 6M52 43 66 29 63 16 83 7M49 51 31 58 23 72 8 80M54 53 70 63 75 77 93 86M51 45 53 63 46 80 54 96"/></svg>'
 el.append(crack)
}
function canAnimate(source){
 return typeof document.createElement==='function'&&typeof requestAnimationFrame==='function'&&source&&typeof source.getBoundingClientRect==='function'&&rack.children?.[0]?.getBoundingClientRect().width>0
}
function burst(areas,T,cleanup){
 const left=Math.min(...areas.map(a=>a.left)),right=Math.max(...areas.map(a=>a.left+a.width))
 const top=Math.min(...areas.map(a=>a.top)),bottom=Math.max(...areas.map(a=>a.top+a.height))
 const cx=(left+right)/2,cy=(top+bottom)/2-Math.max(1,Math.max(...areas.map(a=>a.height))*.05)
 const w=Math.max(Math.max(...areas.map(a=>a.width))*1.15,(right-left)*.72),jobs=[]
 for(let r=0;r<2;r++){
  const ring=document.createElement('div')
  ring.className='burst-ring'
  ring.setAttribute?.('aria-hidden','true')
  const size=w*(1.2+r*.3)
  Object.assign(ring.style,{left:cx-size/2+'px',top:cy-size/2+'px',width:size+'px',height:size+'px'})
  document.body.append(ring);cleanup.push(()=>ring.remove())
  jobs.push(play(ring,[
   {transform:'scale(.35)',opacity:0,offset:0},
   {transform:'scale(.72)',opacity:.92,offset:.22},
   {transform:'scale(1.3)',opacity:0,offset:1}
  ],{duration:T.shatter*(r?.88:.76),delay:r?T.shatter*.08:0,easing:'cubic-bezier(.18,.7,.3,1)',fill:'forwards'}))
 }
 const shapes=[
  'polygon(12% 0,100% 18%,72% 100%,0 68%)',
  'polygon(0 8%,88% 0,100% 88%,24% 100%)',
  'polygon(50% 0,100% 48%,58% 100%,0 74%,12% 22%)',
  'polygon(0 0,100% 12%,76% 78%,22% 100%)'
 ]
 const palettes=['#fffdf8','#fdf3df','#f4e4c8','#ffe8ba','#ffd1c1']
 for(let i=0;i<T.shards;i++){
  const ang=i/T.shards*Math.PI*2+(i%2?.22:-.16)
  const size=w*(.11+(i%4)*.032)
  const dist=w*(.52+(i%5)*.13)
  const shard=document.createElement('div')
  shard.className='shard'
  shard.setAttribute?.('aria-hidden','true')
  Object.assign(shard.style,{
   left:cx+Math.cos(ang)*w*.18-size/2+'px',
   top:cy+Math.sin(ang)*w*.15-size/2+'px',
   width:size+'px',height:size*(i%2?.82:1.18)+'px',
   clipPath:shapes[i%shapes.length],
   background:`linear-gradient(135deg,#fff 0%,${palettes[i%palettes.length]} 58%,#e4c9a0 100%)`
  })
  document.body.append(shard);cleanup.push(()=>shard.remove())
  const spin=(i%2?1:-1)*(90+(i*47)%170)
  jobs.push(play(shard,[
   {transform:'translate(0px,0px) rotate(0deg) scale(.82)',opacity:0,offset:0},
   {transform:`translate(${Math.cos(ang)*dist*.48}px,${Math.sin(ang)*dist*.48}px) rotate(${spin*.45}deg) scale(1)`,opacity:1,offset:.32},
   {transform:`translate(${Math.cos(ang)*dist}px,${Math.sin(ang)*dist+w*.22}px) rotate(${spin}deg) scale(.28)`,opacity:0,offset:1}
  ],{duration:T.shatter*(.78+(i%3)*.07),delay:T.shatter*.04+(i%3)*T.shatter*.025,easing:'cubic-bezier(.16,.62,.3,1)',fill:'forwards'}))
 }
 return Promise.all(jobs)
}
async function animateMatch(source,from,k,matches,T,cleanup,run){
 const count=s.r.length
 const slots=Array.from(rack.children).map(rectOf)
 if(!count||matches.length<2||matches.some(i=>!slots[i]))return
 const plan=archiveLayout(slots,count,s.cap,matches)
 const incoming=cloneCard(source,from,'incoming')
 incoming.style.zIndex='86'
 addCracks(incoming)
 cleanup.push(()=>incoming.remove())
 const cards=[]
 for(let idx=0;idx<count;idx++){
  const slot=rack.children[idx]
  if(!slot)continue
  const base=slots[idx],isMatch=matches.includes(idx)
  const el=cloneCard(slot,base,isMatch?'pair':'rack-move')
  el.style.zIndex=isMatch?'83':String(60+idx)
  slot.classList.add('staging')
  cleanup.push(()=>slot.classList.remove('staging'))
  cleanup.push(()=>el.remove())
  if(isMatch)addCracks(el)
  cards.push({idx,el,base,to:plan.targets[idx],isMatch})
 }
 const groupCards=matches.map(idx=>{
  const card=cards.find(c=>c.idx===idx)
  return card?{...card,ord:matches.indexOf(idx)}:null
 })
 groupCards.push({idx:-1,el:incoming,base:from,to:plan.incoming,isMatch:true,ord:2})
 if(groupCards.some(c=>!c))return
 const shifts=cards.map(c=>{
  const moved=Math.abs(c.to.left-c.base.left)>.4||Math.abs(c.to.top-c.base.top)>.4||Math.abs(c.to.width-c.base.width)>.4
  if(!moved){setPose(c.el,toTransform(c.base,c.to).css);return Promise.resolve()}
  return animateCard(c.el,c.base,c.base,c.to,T.shift,{lift:c.base.height*.11,easing:'cubic-bezier(.2,.75,.25,1)'})
 })
 await Promise.all([flyCard(incoming,from,plan.incoming,T.fly),...shifts])
 if(run!==runId)return
 await wait(T.hold)
 if(run!==runId)return
 const groupRect=groupCards.map(c=>c.to)
 const gx=groupRect.reduce((n,r)=>n+r.left+r.width/2,0)/groupRect.length
 const gy=groupRect.reduce((n,r)=>n+r.top+r.height/2,0)/groupRect.length
 const snaps=groupCards.map(c=>{
  const tf=toTransform(c.base,c.to),cx=c.to.left+c.to.width/2,cy=c.to.top+c.to.height/2,dir=c.ord-1
  const snap={dx:tf.dx+(gx-cx)*.08,dy:tf.dy+(gy-cy)*.08-4,scale:tf.scale*1.06,rot:dir*4}
  return {card:c,tf,snap,pose:poseCss(snap.dx,snap.dy,snap.scale,snap.rot)}
 })
 for(const {card} of snaps)card.el.classList.add('pair','snap')
 await Promise.all(snaps.map(({card,tf,pose})=>play(card.el,[
  {transform:tf.css,filter:'brightness(1)',offset:0},
  {transform:pose,filter:'brightness(1.16) drop-shadow(0 0 10px #ffe4a3)',offset:1}
 ],{duration:T.snap,easing:'cubic-bezier(.25,.8,.3,1)',fill:'forwards'})))
 for(const {card,pose} of snaps){setPose(card.el,pose);card.el.style.filter='brightness(1.12)'}
 if(run!==runId)return
 await wait(Math.max(20,T.hold*.3))
 if(run!==runId)return
 for(const {card} of snaps)card.el.classList.add('cracking')
 const bursts=burst(groupRect,T,cleanup)
 const settleDelay=Math.min(70,T.shatter*.18)
 const settles=cards.filter(c=>!c.isMatch).map(c=>{
  const target=plan.finalTargets[c.idx]
  if(!target)return Promise.resolve()
  return animateCard(c.el,c.base,c.to,target,T.settle,{delay:settleDelay,easing:'cubic-bezier(.22,.78,.25,1)'})
 })
 const shatterFrames=(snap,dir)=>[
  {transform:poseCss(snap.dx,snap.dy,snap.scale,snap.rot),opacity:1,filter:'brightness(1.12)',offset:0},
  {transform:poseCss(snap.dx+dir*5,snap.dy-5,snap.scale*1.11,snap.rot+dir*5),opacity:1,filter:'brightness(1.34) drop-shadow(0 0 12px #ffe1a0)',offset:.2},
  {transform:poseCss(snap.dx+dir*14,snap.dy+8,snap.scale*.62,snap.rot+dir*18),opacity:0,filter:'blur(4px) brightness(1.25)',offset:1}
 ]
 await Promise.all([
  ...snaps.map(({card,snap})=>play(card.el,shatterFrames(snap,snap.rot/4),{duration:T.shatter,easing:'cubic-bezier(.2,.68,.3,1)',fill:'forwards'})),
  bursts,...settles
 ])
}
async function animateInsertion(source,from,T,cleanup){
 const slot=rack.children[s.r.length]
 if(!slot)return
 const el=cloneCard(source,from,'incoming')
 cleanup.push(()=>el.remove())
 await flyCard(el,from,rectOf(slot),T.fly)
}
async function animatePlacement(source,i,k,matches,next,nextOrigins,run){
 const cleanup=[()=>{source.style.visibility=''}]
 const T=timing()
 try{
  const from=rectOf(source)
  if(matches.length<2)await animateInsertion(source,from,T,cleanup)
  else await animateMatch(source,from,k,matches,T,cleanup,run)
 }catch(e){}
 finally{
  cleanup.forEach(fn=>{try{fn()}catch{}})
  if(run===runId){
   s.b=next[0];s.r=next[1];s.o=nextOrigins
   if(matches.length>=2)reward(k)
   animating=false
   check()
  }
 }
}
function place(i){
 if(animating||i<0||!s.b[i]?.length)return false
 if(!visiblePiles(s.b,s.level).includes(i))return false
 playSfx('tap')
 const k=s.b[i][0],matches=s.r.map((x,idx)=>x===k?idx:-1).filter(idx=>idx>=0)
 if(matches.length<2&&s.r.length>=s.cap){refuse();return false}
 const source=typeof board.querySelector==='function'?board.querySelector('.top[data-id="'+i+'"]'):null
 const next=step(s.b,s.r,[i])
 const origins=Array.isArray(s.o)&&s.o.length===s.r.length?s.o:[]
 const removed=matches.length>=2?matches.slice(0,2):[]
 const nextOrigins=matches.length>=2?origins.filter((_,idx)=>!removed.includes(idx)):[...origins,i]
 guided=true
 clearGuide()
 if(!canAnimate(source)){
  s.b=next[0];s.r=next[1];s.o=nextOrigins
  if(matches.length>=2){reward(k);playSfx('pop')}
  check()
  return true
 }
 animating=true
 selected=null;moving=false
 const current=runId
 source.style.visibility='hidden'
 if(matches.length>=2){
  const T=timing()
  playSfx('pop',(T.fly+T.hold+T.snap+Math.max(20,T.hold*.3))/1000)
 }
 animatePlacement(source,i,k,matches,next,nextOrigins,current)
 return true
}
function clickCard(el){
 if(animating)return
 const i=+el.dataset.id
 if(i<0)return
 if(!visiblePiles(s.b,s.level).includes(i))return
 if(moving){
  if(!selected){selected=el;el.classList.add('selected');playSfx('tap');return}
  const j=+selected.dataset.id
  if(i===j){playSfx('tap');draw();return}
  playSfx('tap')
  s.b[i].unshift(s.b[j].shift());s.p[2]--;check();return
 }
 place(i)
}
document.onpointerdown=e=>{
 let el=e.target.closest('.top,.slot')
 if(!el||el.classList?.contains('under')||drag||pop.open||e.button!==0||animating)return
 clearGuide();e.preventDefault();try{el.setPointerCapture?.(e.pointerId)}catch{}
 drag={el,x:e.clientX,y:e.clientY,id:e.pointerId}
}
document.onpointermove=e=>{
 if(drag?.id!==e.pointerId||moving||animating||+drag.el.dataset.id<0)return
 if(!drag.ghost&&Math.hypot(drag.x-e.clientX,drag.y-e.clientY)>9){
  let g=drag.ghost=drag.el.cloneNode(true)
  g.className='card ghost';g.style.cssText='--color:'+drag.el.style.getPropertyValue('--color')+';'+'width:'+drag.el.offsetWidth+'px;height:'+drag.el.offsetHeight+'px;z-index:60'
  document.querySelector('main').append(g)
 }
 if(drag.ghost){drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px'}
}
document.onpointercancel=()=>{drag?.ghost?.remove();drag=null}
document.onpointerup=e=>{
 if(drag?.id!==e.pointerId)return
 let {el,ghost}=drag;drag=null
 if(!ghost)return clickCard(el)
 ghost.remove()
 if(!rack.contains(document.elementFromPoint(e.clientX,e.clientY)))return
 place(+el.dataset.id)
}
function use(i){
 if(animating)return
 draw()
 if(i===2){moving=true;items.lastChild.classList.add('selected');return}
 s.p[i]--
 if(!i){s.cap++}
 else{
  const all=s.b.flat().concat(s.r),kinds=[...new Set(all)].filter(k=>all.filter(x=>x===k).length>=3)
  const k=kinds[Math.floor(Math.random()*kinds.length)]
  for(let n=0;n<3;n++){
   const at=s.r.indexOf(k)
   if(at>=0){s.r.splice(at,1);if(Array.isArray(s.o))s.o.splice(at,1)}
   else{const a=s.b.find(a=>a.includes(k));a?.splice(a.indexOf(k),1)}
  }
  reward(k)
  playSfx('pop')
 }
 check()
}
function show(title,msg,...choices){
pop.innerHTML='<h2>'+title+'</h2><p>'+msg+'</p>'
for(let [label,fn] of choices){let b=document.createElement('button');b.textContent=label;b.onclick=()=>{closeDialog();fn?.()};pop.append(b)}
openDialog()
}
function openDialog(){
 if(typeof pop.showModal==='function'){
  if(pop.open)pop.close?.()
  pop.showModal()
  return
 }
 pop.setAttribute?.('open','');pop.classList?.add('fallback');pop.open=true
}
function closeDialog(){
 if(typeof pop.close==='function'){pop.close();return}
 pop.removeAttribute?.('open');pop.classList?.remove('fallback');pop.open=false
}
pop.oncancel=e=>e.preventDefault()
function reset(){free=false;used=false;start()}
function menu(){if(!unlocked)return show('探索尚未解锁','依次通过三关，即可自由选择难度。',['继续挑战'])
show('自由探索','选择难度将开启新的一局。',...['简单','中等','困难'].map((x,i)=>[x,()=>{free=true;used=false;start(i)}]),[s.b.flat().length?'返回':'重新闯关',s.b.flat().length?null:reset])}
function solvableBoard(b,cap,level){
 return search(b,[],{cap,level,limit:1,budget:3000}).count>0
}
function restoreRackToOrigins(b,cards,origins){
 if(!Array.isArray(origins)||origins.length!==cards.length)return null
 if(origins.some(i=>!Number.isInteger(i)||i<0||i>=b.length))return null
 const next=copyBoard(b)
 for(let j=cards.length-1;j>=0;j--)next[origins[j]].unshift(cards[j])
 return next
}
function scatterRackCards(b,cards,spread){
 const next=copyBoard(b)
 if(!next.length)return {board:next,placed:[]}
 const order=cards.map((_,i)=>i)
 for(let i=order.length-1;i;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
 const piles=next.map((_,i)=>i)
 if(spread)for(let i=piles.length-1;i;i--){const j=Math.floor(Math.random()*(i+1));[piles[i],piles[j]]=[piles[j],piles[i]]}
 const placed=[]
 for(const j of order){
  const at=spread&&piles.length?piles.splice(Math.floor(Math.random()*piles.length),1)[0]:Math.floor(Math.random()*next.length)
  next[at].unshift(cards[j])
  placed.push(at)
 }
 return {board:next,placed}
}
function regroupRemaining(b,cards){
 const next=b.map(()=>[])
 const counts={}
 for(const k of b.flat().concat(cards))counts[k]=(counts[k]||0)+1
 let pile=0
 for(const key of Object.keys(counts).sort((a,b)=>+a-+b)){
  const k=+key
  for(let n=0;n<Math.floor(counts[key]/3);n++){
   next[pile++%next.length].unshift(k,k,k)
  }
  for(let n=0;n<counts[key]%3;n++)next[0].push(k)
 }
 return next
}
function revive(){
 const cards=s.r.slice(),board=copyBoard(s.b),cap=s.cap,level=s.level
 const exposed=(b,piles)=>{
  const shown=new Set(visiblePiles(b,level))
  return [...new Set(piles)].every(i=>shown.has(i))
 }
 const exact=restoreRackToOrigins(board,cards,s.o)
 let next=exact&&exposed(exact,s.o)&&solvableBoard(exact,cap,level)?exact:null
 if(!next){
  const deadline=Date.now()+160
  let fallback=null
  for(let attempt=0;attempt<80;attempt++){
   if(attempt&&Date.now()>=deadline)break
   const candidate=scatterRackCards(board,cards,attempt%2===0)
   if(!solvableBoard(candidate.board,cap,level))continue
   if(!fallback)fallback=candidate.board
   if(exposed(candidate.board,candidate.placed)){next=candidate.board;break}
  }
  if(!next)next=fallback
 }
 if(!next)next=regroupRemaining(board,cards)
 s.b=next;s.r=[];s.o=[]
 draw()
}
function check(){
 draw()
 if(!s.b.flat().length&&!s.r.length){
if(free)return show('挑战成功！','',['继续探索',menu],['再玩一次',()=>start(L)])
if(L<2)return show('消除成功！','所有三连组合都消除了，下一关继续加油。',['下一关',()=>start(L+1)])
unlocked=true
draw();try{speechSynthesis.speak(new SpeechSynthesisUtterance('恭喜您！通关啦！！'))}catch{}
return show('恭喜您！通关啦！！','自由探索已解锁',['自由探索',menu],['重新闯关',reset])
}
 if(!blocked(s)||s.p[0]||s.p[1]||(s.p[2]&&s.b.filter(a=>a.length).length>1))return
 if(used){playSfx('aoh');return show('挑战结束','复活机会已用完。',['从第一关重新开始',reset])}
 used=true
 playSfx('aoh')
 show('复活机会','您有一次复活机会，是否使用？',['是',revive],['否',reset])
}
start()
