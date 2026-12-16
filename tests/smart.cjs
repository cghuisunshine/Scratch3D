// Run with node tests/smart.cjs. No browser, network or npm dependencies.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const ctx={postMessage:m=>ctx.result=m}
vm.runInNewContext(fs.readFileSync(__dirname+'/../smart-worker.js','utf8')+';smartWorker()',ctx)
function layer(name,draw){
 const w=200,h=150,pixels=new Uint8Array(4*w*h)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const rgb=draw(x,y)
  if(rgb)pixels.set([...rgb,255],4*(y*w+x))
 }
 return {w,h,pixels,name}
}
const red=[230,50,45],blue=[30,90,190],ink=[35,35,42]
const shapes={
 ball:[layer('Ball',(x,y)=>Math.hypot(x-100,y-75)<59&&red)],
 car:[layer('Car',(x,y)=>Math.min(Math.hypot(x-52,y-105),Math.hypot(x-148,y-105))<21?ink:
  x>12&&x<188&&y>59&&y<=105?red:x>53&&x<142&&y>=30&&y<=59?blue:null)],
 house:[layer('House',(x,y)=>y>=65&&y<140&&x>38&&x<162?blue:y<=65&&Math.abs(x-100)<(y-5)*1.25?red:null)],
 robot:[layer('Torso',(x,y)=>x>65&&x<135&&y>43&&y<105&&blue),
 layer('Head',(x,y)=>x>=73&&x<=127&&y>7&&y<=45&&red),
 ...[-1,1].flatMap(s=>[layer('Arm',(x,y)=>Math.abs(x-100-s*42)<11&&y>45&&y<90&&red),
 layer('Leg',(x,y)=>Math.abs(x-100-s*23)<12&&y>=99&&y<141&&ink)])],
 irregular:[layer('Leaf',(x,y)=>Math.hypot(x-100,y-75)<48+15*Math.sin(5*Math.atan2(y-75,x-100))&&blue)]
}
for(const [name,layers] of Object.entries(shapes)){
 ctx.onmessage({data:{layers}})
 const m=ctx.result
 assert(!m.error,m.error)
 const kinds=m.parts.map(p=>p.kind)
 console.log(name,kinds,m.indices.length/3,m.issues)
 assert(m.volume>0&&m.indices.length<=750000)
 assert(!m.issues.some(s=>s.includes('separate')))
 if(name==='car')assert.equal(m.parts.filter(p=>p.pair&&p.kind==='wheel').length,2)
 if(name==='house')assert(kinds.includes('wedge'))
 if(name==='ball')assert(kinds.includes('ellipsoid')&&Math.max(...m.dims)-Math.min(...m.dims)<2)
 if(name==='robot')assert.equal(kinds.length,6)
 if(name==='irregular')assert(kinds.includes('profile'))
}
ctx.onmessage({data:{layers:[layer('Empty',()=>null)]}})
assert(ctx.result.error)
const separate=[layer('Pieces',(x,y)=>Math.min(Math.hypot(x-40,y-75),Math.hypot(x-160,y-75))<21&&blue)]
ctx.onmessage({data:{layers:separate}})
assert(ctx.result.issues.some(s=>s.includes('separate')))
