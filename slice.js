// A new worker owns each job. Only geometry and bounded numbers cross into it.
function sliceWorker(){
 const fail=reason=>{throw Error(reason)}
 self.onunhandledrejection=e=>{e.preventDefault();postMessage({error:String(e.reason)})}
 self.onmessage=async({data})=>{
  try{await run(data)}catch(e){postMessage({error:String(e.message||e)})}
 }
 async function run({vertices,x,y,height,layer,infill,nozzle,bed,adhesion,support}){
  if(![x,y,height,layer,infill,nozzle,bed].every(Number.isFinite)||
     ![.16,.2,.24].includes(layer)||infill<0||infill>100||nozzle<190||nozzle>220||
     bed<45||bed>65||height>250||height<layer)fail('Check the PLA settings and model height.')
  const {conf,FDM,newWidget,worker}=self.penKiri
  const widget=newWidget().setInWorker().loadVertices(vertices)
  // Kiri normally dispatches these independent projections to a worker pool.
  // Reuse its local implementation so file:// never loads another script.
  widget.computeShadowStack=async function(levels,progress,angle,step){
   const cache=this.cache.shadow_stack={}
   for(const [i,z] of levels.entries()){
    cache[z-.005]=this.computeShadowAtZ(z-.005,z+step,undefined,angle)
    progress((i+1)/levels.length)
   }
  }
  worker.cache[widget.id]=widget
  widget.anno={extruder:0}
  widget.move(x,y,0,true)
  const device=conf.defaults.fdm.d,process=conf.defaults.fdm.p
  Object.assign(device,{
   deviceName:'Ender-3 V3 SE',bedWidth:220,bedDepth:220,maxHeight:250,
   gcodePre:['G21','G90','M82','G92 E0'],gcodeLayer:[';LAYER:{layer}'],gcodeFeature:[';TYPE:{feature}']
  })
  Object.assign(process,{
   firstSliceHeight:layer,sliceHeight:layer,sliceFillSparse:infill/100,
   outputBedTemp:bed,outputTemp:nozzle,outputRetractDist:.8,outputRetractSpeed:40,outputRetractDwell:0,
   firstLayerRate:20,firstLayerFillRate:20,outputFeedrate:50,outputFinishrate:40,outputSeekrate:80,
   sliceSupportType:support?'auto':'disabled',outputBrimCount:adhesion==='none'?0:adhesion==='brim'?6:2,
   outputBrimOffset:adhesion==='brim'?0:2
  })
  const settings=widget.settings={mode:'FDM',controller:{},render:false,filter:{FDM:'internal'},
   device,process,widget:{[widget.id]:{}},time:Date.now()}
  let last=-1
  function progress(value){
   const n=Math.floor(value*100)
   if(n>last){postMessage({progress:n});last=n}
  }
  await new Promise((resolve,reject)=>FDM.slice(settings,widget,v=>progress(.7*v),e=>e?reject(Error(e)):resolve()))
  if(!widget.slices?.length)fail('No printable layers. Check thickness and orientation.')
  FDM.slicePost(settings,()=>{})
  await FDM.prepare([widget],settings,v=>progress(.7+.25*v))
  const chunks=[]
  await FDM.export(worker.current.print,s=>chunks.push(s))
  progress(.96)
  const result=review(chunks.join('\n'),{nozzle,bed,height,layer})
  result.seconds=worker.current.print.time
  postMessage(result,result.layers.map(a=>a.buffer))
 }

 // Accept only absolute linear motion and layer annotations from Kiri. The
 // printer-specific start and end sequences are fixed here, outside the engine.
 function review(raw,{nozzle,bed,height,layer}){
  const start='G21\nG90\nM82\nG92 E0\n'
  const src=raw.replace(/\r/g,'')
  if(!src.includes(start)||src.slice(0,src.indexOf(start)).split('\n').some(s=>s.trim()&&!s.trim().startsWith(';')))fail('Missing slicer startup sequence.')
  const lines=['; PenForm experimental | Ender-3 V3 SE | 0.4 mm | 1.75 mm PLA',
   '; Kiri:Moto 4.7.0','G21','G90','M82','M220 S100','M221 S100','M107',
   'M140 S'+bed,'M104 S150','M190 S'+bed,'G28','M420 S1','G92 E0',
   'G1 Z2 F600','G1 X3 Y20 F4800','M109 S'+nozzle,'G1 Z0.28 F600',
   'G1 Y100 E8 F1200','G1 X3.6 F2400','G1 Y20 E16 F1200','G92 E0','G1 Z2 F600']
  let x=3.6,y=20,z=2,e=0,f=0,type=0,moves=null,printed=false,first=true
  const layers=[]
  function finishLayer(){
   if(!moves)return
   if(!printed)fail('Empty layer. Check for floating parts or features smaller than the nozzle.')
   layers.push(new Float32Array(moves))
  }
  for(let line of src.slice(src.indexOf(start)+start.length).split('\n')){
   if(line.startsWith(';LAYER:')){
    finishLayer()
    if(+line.slice(7)!==layers.length)fail('Unexpected layer order.')
    moves=[];printed=false;lines.push(line)
    if(layers.length===2)lines.push('M106 S255')
    continue
   }
   if(line.startsWith(';TYPE:')){
    type=/support/i.test(line)?2:/fill/i.test(line)?1:0
    lines.push(line);continue
   }
   line=line.split(';')[0].trim()
   if(!line)continue
   const [cmd,...args]=line.split(/\s+/)
   if(cmd!=='G1'||!args.length)fail('Unexpected command from slicer: '+cmd)
   const move={}
   for(const arg of args){
    if(!/^[XYZEF]-?\d+(\.\d+)?$/.test(arg)||arg[0] in move)fail('Invalid motion parameter.')
    move[arg[0]]=Number(arg.slice(1))
   }
   const {X=x,Y=y,Z=z,E=e,F=f}=move
   const d=Math.hypot(X-x,Y-y),delta=E-e
   if(!(X>=0&&X<=220&&Y>=0&&Y<=220&&Z>0&&Z<=250&&F>0&&F<=4800))
    fail('Toolpath outside printer limits. Reduce the size or centre the model.')
   if((d&&(X<6||Y<.25||X>219.75||Y>219.75))||delta<-.801||delta>(d?d*.12+.002:.801))
    fail('Check bed clearance, extrusion and the model scale.')
   const approach=d&&first
   if(d){
    if(!moves)fail('Missing layer information.')
    if(approach){
     if(delta!==0)fail('Unexpected initial extrusion.')
     // Travel above the purge line before descending at the first XY point.
     lines.push('G1 X'+X+' Y'+Y+' F4800','G1 Z'+Z+' F600')
     first=false
    }
    if(delta>0){
     if(Math.abs(Z-(layers.length+1)*layer)>.01)fail('Unexpected print height.')
     printed=true
    }
    moves.push(x,y,X,Y,delta>0?type:3)
   }
   if(!approach&&(!first||'E' in move)){
    const speed=Math.min(F,'Z' in move?600:!d?2400:4800)
    lines.push(line.replace(/ F[\d.]+/,'')+' F'+speed)
   }
   x=X;y=Y;z=Z;e=E;f=F
  }
  finishLayer()
  if(!layers.length||Math.abs(layers.length*layer-height)>layer+.01||e<=0)
   fail('Incomplete toolpaths. Check for missing or thin features.')
  lines.push('G1 E'+(e-.8).toFixed(4)+' F1800','G1 Z'+Math.min(250,z+5).toFixed(3)+' F600',
   'M104 S0','M140 S0','M107','G1 X10 Y215 F4200','M84','')
  return {g:lines.join('\n'),fil:e+16,layers}
 }
}
