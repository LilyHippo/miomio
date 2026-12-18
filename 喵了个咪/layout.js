// A pile is [left %, top %, shape]. Seat 0 sits at the anchor; later seats
// scatter around it. Repeating seats make deep cards completely hidden, while
// half-card offsets expose the edge of the cards directly under the top one.
const shapes=[
 [[0,0]],
 [[0,0],[.47,.04],[-.44,.06],[.10,.46],[-.06,-.46],[.32,.32]],
 [[0,0],[-.46,.06],[.44,.02],[-.12,.44],[.12,-.44],[-.32,.30]],
 [[0,0],[.30,-.34],[-.32,.30],[.42,.10],[-.36,-.12],[.08,.44]],
 [[0,0],[.42,-.12],[-.40,.14],[.34,.26],[-.26,-.36],[.02,.45]],
 [[0,0],[.46,-.04],[.40,.14],[-.44,.04],[-.36,.18],[.06,.42]]
]
const arrangements=[
 {size:18.5,heights:[1,2,3,2,2,2,2,4],piles:[
  [7,20,1],[29,18,0],[51,22,5],[73.5,19,4],
  [14,61,2],[36,59,2],[58,64,2],[80,61,3]
 ]},
 {size:14,heights:[2,4,6,8,10,1,3,5,8,13,3,4,5,7,11,1,2,4,10,13],piles:[
  [5.5,15,0],[24,17,2],[42,14.5,3],[60.5,16,4],[79.5,15,4],
  [8,37,1],[26.5,35.5,3],[45,38,3],[63,36,3],[81.5,35,5],
  [5.5,56.5,4],[24,58,5],[42,55,3],[60.5,57,4],[79.5,56,1],
  [8,75.5,1],[26.5,77,4],[45,74.5,4],[63,77,1],[81,75.5,3]
 ]},
 {size:12.7,heights:[1,2,4,6,8,13,19,2,3,5,6,9,11,18,1,3,4,7,9,12,18,2,3,4,5,7,15,16],piles:[
  [4.5,12.5,1],[20,11,3],[35.5,13.5,0],[51,12,1],[66.5,14,3],[82.5,12,4],
  [6.5,29.5,2],[22,27.5,2],[37.5,30,4],[53,28,5],[68.5,29,2],[84.5,27.5,1],
  [4.5,44.5,5],[20,42.5,4],[35.5,45,4],[51,43,3],[66.5,45,5],[82.5,42.5,5],
  [6.5,61,3],[22,59.5,2],[37.5,62,2],[68.5,61.5,1],[84.5,59.5,5],
  [5.5,77.5,1],[36.5,76,5],[52,78,3],[67.5,76.5,2],[83.5,75.5,3]
 ]}
]
function positions(level,i,count){
 const {size,piles}=arrangements[level]
 const [left,top,kind]=piles[i]
 const shape=shapes[kind]
 const result=[]
 for(let j=0;j<count;j++){
  const h=count-1-j
  const [dx,dy]=shape[h%shape.length]
  const x=Math.max(0,Math.min(100-size,left+dx*size))
  const y=Math.max(0,Math.min(100-size,top+dy*size))
  result.push({x:+x.toFixed(3),y:+y.toFixed(3),size,h,height:count})
 }
 return result
}
function overlaps(a,b){
 const ox=Math.min(a.x+a.size,b.x+b.size)-Math.max(a.x,b.x)
 const oy=Math.min(a.y+a.size,b.y+b.size)-Math.max(a.y,b.y)
 return ox>1e-6&&oy>1e-6
}
// Every card keeps a fixed layer derived from its original depth and pile, so
// removing a card never changes the relative stacking order of surviving cards.
function layerZ(level,pile,h){
 const depth=arrangements[level].heights[pile]-1-h
 return 100000-depth*64+pile
}
function exposedPiles(b,level){
 const all=[]
 b.forEach((a,i)=>positions(level,i,a.length).forEach(({x,y,size,h},j)=>{
  all.push({i,j,x,y,size,z:layerZ(level,i,h)})
 }))
 return all.filter(c=>!c.j&&!all.some(o=>o.z>c.z&&overlaps(c,o))).map(c=>c.i)
}
function renderBoard(b,level){
 const all=[]
 b.forEach((a,i)=>positions(level,i,a.length).forEach(({x,y,size,h},j)=>{
  all.push({i,j,k:a[j],x,y,size,z:layerZ(level,i,h)})
 }))
 return all.map(c=>{
  const covered=all.some(o=>o.z>c.z&&overlaps(c,o))
  return `<div class="card ${covered?'under':'top'}" aria-label="${names[c.k]}"${covered?' aria-disabled="true"':''} data-id="${c.i}" data-depth="${c.j}" style="left:${c.x}%;top:${c.y}%;width:${c.size}%;z-index:${c.z};--color:#${paints[c.k]}">${art(c.k)}</div>`
 }).join('')
}
if(typeof module!=='undefined')module.exports={positions,exposedPiles,renderBoard,overlaps,layerZ,shapes,arrangements}
