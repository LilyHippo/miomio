// Fur, markings and paper are independent so the silhouette stays legible.
const names='暹罗猫 缅因猫 橘猫 奶牛猫 白猫 黑猫 狸花猫 蓝猫 三花猫 布偶猫 草莓猫 玳瑁猫 礼盒'.split(' ')
const paints=Array(13).fill('fcf9f3')
function art(k){
 if(k===6)return '<span class="cat"><span class="cat-art" style="background:url(assets/tabby-white.jpg) center/cover"></span></span>'
 if(k===1||k===10)return `<span class="cat"><span class="cat-art" style="background:url(assets/duo-white.jpg) ${k===1?'left':'right'} center/200% 100%"></span></span>`
 if(k===12)return '<svg viewBox="0 0 100 100" stroke="#8b4733" stroke-width="3"><path fill="#f17468" d="M50 33Q3 21 27 10Q42 5 50 33Q61 4 76 12Q91 31 50 33M16 34H84V87H16ZM11 32H89V48H11Z"/><path fill="#fff4ce" d="M42 32H58V87H42Z"/></svg>'
 // Keep a one-percent inset to avoid seams at fractional card sizes.
 const x=100*(1.02*(k%4)+.01)/3.08
 const y=100*(1.02*Math.floor(k/4)+.01)/2.06
 return `<span class="cat"><span class="cat-art" style="background-image:url(assets/cats-white.jpg);background-position:${x}% ${y}%"></span></span>`
}
