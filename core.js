const {C,earcut,zipSync,unzipSync,strToU8,strFromU8}=V,rad=Math.PI/180
function check(ok,msg){if(!ok)throw Error(msg)}
function read(bytes){
 let zip=unzipSync(bytes,{filter:f=>f.name==='project.json'&&f.originalSize<5000000})
 check(zip['project.json'],'Choose an .sb3 with a project.json smaller than 5 MB.')
 return JSON.parse(strFromU8(zip['project.json']))
}
function trace(project){
 let segments=[],globals={},budget=50000,found=0
 function tick(){check(--budget>0,'Project too complex. Reduce the number of repeats.')}
 const truth=v=>typeof v==='string'?!['','0','false'].includes(v.toLowerCase()):!!v
 const cmp=(a,b)=>{let n=v=>typeof v==='string'&&!v.trim()?NaN:Number(v),x=n(a),y=n(b)
 if(!Number.isNaN(x)&&!Number.isNaN(y))return x-y
 x=String(a).toLowerCase();y=String(b).toLowerCase();return x===y?0:x<y?-1:1}
 const lists=t=>Object.fromEntries(Object.entries(t.lists||{}).map(([k,[name,l]])=>[k,[...l]]))
 const shared=lists(project.targets.find(t=>t.isStage)||{})
 const listText=l=>l.join(l.every(x=>typeof x==='string'&&x.length===1)?'':' ')
 const index=(i,l)=>{check(!['any','random'].includes(i),'Choose a fixed list item for a repeatable print.');return i==='last'?l-1:Math.floor(Number(i))-1}
 const used=new Set(),stop=Symbol()
 const vars=t=>Object.fromEntries(Object.entries(t.variables||{}).map(([k,[n,v]])=>[k,v]))
 const stage=project.targets.find(t=>t.isStage)
 globals=vars(stage||{})
 for(const t of project.targets){
 let blocks=t.blocks,local=t.isStage?globals:vars(t),x=t.x||0,y=t.y||0,d=t.direction??90,z=0,down=false
 const own=lists(t),list=k=>Object.hasOwn(own,k)?own[k]:shared[k],defs=new Map()
 let args=new Map()
 for(let b of Object.values(blocks))if(b.opcode==='procedures_definition'){
 let proto=blocks[b.inputs.custom_block[1]].mutation
 defs.set(proto.proccode,{body:b.next,names:JSON.parse(proto.argumentnames),defaults:JSON.parse(proto.argumentdefaults||'[]')})
 }
 const direction=v=>{let a=((v+180)%360+360)%360-180;return a===-180?180:a}
 let get=k=>Object.hasOwn(local,k)?local[k]:globals[k]
 function num(v){let a=Number(v);check(Number.isFinite(a)&&Math.abs(a)<1e9,'Check the numbers in your Scratch calculations.');return a}
 function expr(a){
 tick()
 if(Array.isArray(a))return a[0]===12?get(a[2]):a[0]===13?listText(list(a[2])):a[1]
 let b=blocks[a];check(b,'A block is missing an input.')
 used.add(b.opcode)
 let L=()=>list(b.fields.LIST[1])
 let r=k=>expr(b.inputs[k]?.[1]),n=k=>num(r(k))
 switch(b.opcode){
 case 'argument_reporter_boolean':case 'argument_reporter_string_number':return args.get(b.fields.VALUE[0])??0
 case 'operator_and':return truth(r('OPERAND1'))&&truth(r('OPERAND2'))
 case 'operator_or':return truth(r('OPERAND1'))||truth(r('OPERAND2'))
 case 'operator_not':return !truth(r('OPERAND'))
 case 'operator_join':{let a=String(r('STRING1'))+r('STRING2');check(a.length<10000,'Text is too long.');return a}
 case 'operator_letter_of':return String(r('STRING')).charAt(Math.floor(n('LETTER'))-1)
 case 'operator_length':return String(r('STRING')).length
 case 'operator_contains':return String(r('STRING1')).toLowerCase().includes(String(r('STRING2')).toLowerCase())
 case 'data_listcontents':return listText(L())
 case 'data_itemoflist':return L()[index(r('INDEX'),L().length)]??''
 case 'data_lengthoflist':return L().length
 case 'data_itemnumoflist':case 'data_listcontainsitem':{let v=r('ITEM'),j=L().findIndex(a=>cmp(a,v)===0);return b.opcode==='data_itemnumoflist'?j+1:j>=0}
 case 'motion_xposition':return x
 case 'motion_yposition':return y
 case 'motion_direction':return direction(d)
 case 'data_variable':return get(b.fields.VARIABLE[1])
 case 'operator_add':return n('NUM1')+n('NUM2')
 case 'operator_subtract':return n('NUM1')-n('NUM2')
 case 'operator_multiply':return n('NUM1')*n('NUM2')
 case 'operator_divide':return n('NUM1')/n('NUM2')
 case 'operator_mod':{let m=n('NUM2');return ((n('NUM1')%m)+m)%m}
 case 'operator_round':return Math.round(n('NUM'))
 case 'operator_lt':return cmp(r('OPERAND1'),r('OPERAND2'))<0
 case 'operator_gt':return cmp(r('OPERAND1'),r('OPERAND2'))>0
 case 'operator_equals':return cmp(r('OPERAND1'),r('OPERAND2'))===0
 case 'operator_mathop':{let k=b.fields.OPERATOR[0],v=n('NUM');if(['sin','cos','tan'].includes(k))return Math[k](v*rad);if(['abs','floor','sqrt'].includes(k))return Math[k](v);if(['asin','acos','atan'].includes(k))return Math[k](v)/rad
 if(k==='ln')return Math.log(v)
 if(k==='log')return Math.log10(v)
 if(k==='e ^')return Math.exp(v)
 if(k==='10 ^')return 10**v
 if(k==='ceiling')return Math.ceil(v);throw Error('Unsupported math function '+k)}
 default:throw Error('Unsupported input '+b.opcode)
 }}
 function move(a,b){num(a);num(b);if(down&&Math.hypot(a-x,b-y)>1e-6){check(segments.length<3500,'Limit the drawing to 3,500 lines.');segments.push([x,y,a,b,z])}x=a;y=b}
 function run(id,depth=0){
 check(depth<40,'Too many nested loops.')
 while(id){
 tick();let b=blocks[id],i=b.inputs,N=k=>num(expr(i[k]?.[1])),sub=k=>run(i[k]?.[1],depth+1)
 used.add(b.opcode)
 let R=k=>expr(i[k]?.[1])
 switch(b.opcode){
 case 'procedures_call':{
 let def=defs.get(b.mutation.proccode)
 check(def,'Missing My Block definition.')
 let ids=JSON.parse(b.mutation.argumentids),old=args
 let nextArgs=def.names.map((name,j)=>[name,i[ids[j]]?R(ids[j]):def.defaults[j]])
 args=new Map(nextArgs)
 try{run(def.body,depth+1)}finally{args=old}
 break}
 case 'control_repeat_until':while(!truth(R('CONDITION'))){tick();sub('SUBSTACK')}break
 case 'control_stop':if(b.fields.STOP_OPTION[0]!=='other scripts in sprite')throw stop;break
 case 'data_addtolist':case 'data_deleteoflist':case 'data_deletealloflist':case 'data_insertatlist':case 'data_replaceitemoflist':{
 let l=list(b.fields.LIST[1]),op=b.opcode
 check(l&&l.length<=10000,'Missing or oversized list.')
 if(op==='data_addtolist')l.push(R('ITEM'))
 else if(op==='data_deletealloflist')l.length=0
 else {let v=R('INDEX'),j=index(v,l.length+(op==='data_insertatlist'?1:0))
 if(v==='all'&&op==='data_deleteoflist')l.length=0
 else if(j>=0&&j<=l.length){
 if(op==='data_deleteoflist')l.splice(j,1)
 if(op==='data_insertatlist')l.splice(j,0,R('ITEM'))
 if(op==='data_replaceitemoflist'&&j<l.length)l[j]=R('ITEM')
 }}
 break}
 case 'data_showlist':case 'data_hidelist':case 'data_showvariable':case 'data_hidevariable':
 case 'looks_say':case 'looks_sayforsecs':case 'looks_think':case 'looks_thinkforsecs':case 'motion_setrotationstyle':
 case 'looks_switchcostumeto':case 'looks_nextcostume':case 'looks_setsizeto':case 'looks_changesizeby':
 case 'looks_cleargraphiceffects':case 'looks_changeeffectby':case 'looks_seteffectto':case 'sound_play':case 'sound_playuntildone':case 'sound_stopallsounds':break
 case 'pen_clear':segments=[];break
 case 'pen_penDown':down=true;break
 case 'pen_penUp':down=false;break
 case 'pen_setPenColorToColor':case 'pen_setPenSizeTo':case 'pen_changePenSizeBy':case 'pen_changePenColorParamBy':case 'pen_setPenColorParamTo':case 'looks_hide':case 'looks_show':case 'control_wait':break
 case 'motion_gotoxy':case 'motion_glidesecstoxy':move(N('X'),N('Y'));break
 case 'motion_setx':move(N('X'),y);break
 case 'motion_sety':move(x,N('Y'));break
 case 'motion_changexby':move(x+N('DX'),y);break
 case 'motion_changeyby':move(x,y+N('DY'));break
 case 'motion_pointindirection':d=N('DIRECTION');break
 case 'motion_turnright':d+=N('DEGREES');break
 case 'motion_turnleft':d-=N('DEGREES');break
 case 'motion_movesteps':{let l=N('STEPS');move(x+l*Math.sin(d*rad),y+l*Math.cos(d*rad));break}
 case 'control_repeat':for(let j=0,m=Math.round(N('TIMES'));j<m;j++){tick();sub('SUBSTACK')}break
 case 'control_if':case 'control_if_else':if(truth(expr(i.CONDITION?.[1])))sub('SUBSTACK');else sub('SUBSTACK2');break
 case 'data_setvariableto':case 'data_changevariableby':{let [name,k]=b.fields.VARIABLE,v=b.opcode==='data_changevariableby'?N('VALUE')+(Number(get(k))||0):R('VALUE');(Object.hasOwn(local,k)?local:globals)[k]=v;if(name==='Z')z=num(v);break}
 default:throw Error('Unsupported block '+b.opcode+'. Try a simple Pen drawing.')
 }
 id=b.next
 }}
 check(!Object.values(blocks).some(b=>b.opcode==='pen_stamp'),'Stamp needs costume geometry. Use Pen down and movement instead.')
 if(!Object.values(blocks).some(b=>b.opcode==='pen_penDown'))continue
 for(let b of Object.values(blocks))if(b.opcode==='event_whenflagclicked'){if(!b.next)continue;let first=blocks[b.next];if(first.opcode==='pen_clear'&&!first.next)continue;found++;try{run(b.next)}catch(e){if(e!==stop)throw e}}
 }
 check(found===1,'Use one green-flag script on a sprite with Pen down.')
 check(segments.length,'No lines found. Add Pen down before moving the sprite.')
 segments.blocks=[...used].sort()
 return segments
}
function sample(kind){
 let blocks={},count=0
 function chain(list,parent){
 let first=null,prev=null
 for(let [opcode,key,value,body] of list){
 let id='b'+(++count),inputs={},b=blocks[id]={opcode,inputs,fields:{},parent:prev||parent,next:null,shadow:false,topLevel:!prev&&!parent}
 if(!first)first=id
 if(prev)blocks[prev].next=id
 if(b.topLevel)Object.assign(b,{x:60,y:50})
 if(key)inputs[key]=[1,[4,String(value)]]
 if(body)inputs.SUBSTACK=[2,chain(body,id)]
 prev=id
 }return first}
 let M=n=>['motion_movesteps','STEPS',n],R=n=>['motion_turnright','DEGREES',n],L=(n,...a)=>['control_repeat','TIMES',n,a]
 let designs=[L(12,L(2,L(12,M(8),R(10)),R(60)),R(30)),L(5,M(160),R(144)),L(6,M(55),R(45),M(32),R(180),M(32),R(-90),M(32),R(180),M(32),R(45),M(27),R(180),M(82),R(-120)),L(9,L(4,M(85),R(90)),R(40))]
 if(kind===4)designs[4]=['procedures_call']
 if(kind===5)designs[5]=['control_repeat_until']
 chain([['event_whenflagclicked'],['pen_clear'],['looks_hide'],['pen_penDown'],designs[kind]],null)
 if(kind===4){
 // Nested My Blocks exercise. Each definition has its own parameter scope.
 const add=(opcode,parent,fields={})=>{
 let key='b'+(++count);blocks[key]={opcode,parent,next:null,inputs:{},fields,topLevel:false,shadow:false};return key}
 function procedure(name,y,body){
 let id=chain([['procedures_definition'],...body],null),proto=add('procedures_prototype',id)
 blocks[id].y=y;blocks[id].inputs.custom_block=[1,proto]
 let param=add('argument_reporter_string_number',proto,{VALUE:['size',null]})
 blocks[param].shadow=true
 let mut={tagName:'mutation',children:[],proccode:name+' %s',argumentids:'["arg"]',warp:'false'}
 Object.assign(blocks[proto],{shadow:true,inputs:{arg:[1,param]},mutation:{...mut,argumentnames:'["size"]',argumentdefaults:'[""]'}})
 return mut
 }
 let outer=procedure('orbit',240,[['pen_penUp'],L(36,M(15),['pen_penDown'],['procedures_call'],['pen_penUp'],R(10))])
 let inner=procedure('square',620,[L(4,M(0),R(90))])
 let calls=Object.keys(blocks).filter(id=>blocks[id].opcode==='procedures_call')
 function input(id){return [3,add('argument_reporter_string_number',id,{VALUE:['size',null]}),[4,'0']]}
 Object.assign(blocks[calls[0]],{mutation:outer,inputs:{arg:[1,[10,'10']]}})
 Object.assign(blocks[calls[1]],{mutation:inner,inputs:{arg:input(calls[1])}})
 let move=Object.keys(blocks).find(id=>blocks[id].inputs.STEPS?.[1][1]==='0')
 blocks[move].inputs.STEPS=input(move)
 }
 if(kind===5){
 let loop=blocks.b5
 loop.inputs={CONDITION:[2,'done'],SUBSTACK:[2,chain([M(30),R(60),['data_changevariableby','VALUE',1]],'b5')]}
 let extra=(id,opcode,parent,inputs,fields={})=>blocks[id]={opcode,next:null,parent,inputs,fields,topLevel:false,shadow:false}
 let variable={VARIABLE:['step','v']},list={LIST:['lengths','l']}
 extra('done','operator_not','b5',{OPERAND:[2,'small']})
 extra('small','operator_lt','done',{OPERAND1:[3,[12,'step','v'],[10,'']],OPERAND2:[3,'count',[10,'']]})
 extra('count','data_lengthoflist','small',{},list)
 extra('item','data_itemoflist','b6',{INDEX:[3,'inc',[7,'1']]},list)
 extra('inc','operator_add','item',{NUM1:[3,[12,'step','v'],[4,'']],NUM2:[1,[4,'1']]})
 blocks.b6.inputs.STEPS=[3,'item',[4,'30']];blocks.b8.fields=variable
 extra('init','data_setvariableto','b4',{VALUE:[1,[10,'0']]},variable)
 blocks.b4.next='init';blocks.init.next='b5';loop.parent='init'
 }
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><circle cx="1" cy="1" r="1"/></svg>',asset='7a7a233b16625bd3bd41277c5fb73bef',costumes=[{name:'dot',dataFormat:'svg',assetId:asset,md5ext:asset+'.svg',rotationCenterX:1,rotationCenterY:1}]
 let target={variables:{},lists:{},broadcasts:{},comments:{},currentCostume:0,costumes,sounds:[],volume:100}
 let p={targets:[{...target,isStage:true,name:'Stage',blocks:{},layerOrder:0,tempo:60,videoTransparency:50,videoState:'off',textToSpeechLanguage:null},{...target,isStage:false,name:'Pen',blocks,x:0,y:0,direction:90,size:100,visible:false,draggable:false,rotationStyle:'all around',layerOrder:1}],monitors:[],extensions:['pen'],meta:{semver:'3.0.0',vm:'0.2.0',agent:'PenForm'}}
 if(kind===5){p.targets[1].variables={v:['step',0]};p.targets[1].lists={l:['lengths',[42,76,42,76,42,76]]}}
 return zipSync({'project.json':strToU8(JSON.stringify(p)),[asset+'.svg']:strToU8(svg)})
}
const S=1000,pt=(x,y)=>({X:Math.round(x*S),Y:Math.round(y*S)})
function boolean(a,b=[],type=1){
 let c=new C.Clipper(2),tree=new C.PolyTree()
 c.AddPaths(a,0,true);c.AddPaths(b,1,true);c.Execute(type,tree,1,1)
 return C.JS.PolyTreeToExPolygons(tree)
}
function flat(poly){return poly.flatMap(p=>[p.outer,...p.holes])}
function off(paths,delta,open=false){
 let co=new C.ClipperOffset(2,20),out=[]
 co.AddPaths(paths,C.JoinType.jtRound,open?C.EndType.etOpenRound:C.EndType.etClosedPolygon)
 co.Execute(out,delta*S);return out
}
function bounds(paths){let b=C.Clipper.GetBounds(paths);return [(b.right-b.left)/S,(b.bottom-b.top)/S]}
function build(lines,width,stroke,height,mode,label=""){
 let xs=lines.flatMap(l=>[l[0],l[2]]),ys=lines.flatMap(l=>[l[1],l[3]]),
 x=(Math.max(...xs)+Math.min(...xs))/2,y=(Math.max(...ys)+Math.min(...ys))/2,
 scale=(width-stroke)/2/Math.max(Math.max(...xs)-x,Math.max(...ys)-y),groups=new Map()
 for(let [a,b,c,d,h] of lines){
 let z=mode==='stack'?h:0
 check(z>=0&&z<=100,'Keep Z between 0 and 100 mm.')
 if(!groups.has(z))groups.set(z,[])
 let paths=groups.get(z),A=pt((a-x)*scale,(b-y)*scale),B=pt((c-x)*scale,(d-y)*scale),last=paths.at(-1)
 if(A.X===B.X&&A.Y===B.Y)continue
 if(last&&last.at(-1).X===A.X&&last.at(-1).Y===A.Y)last.push(B)
 else paths.push([A,B])
 }
 check(groups.size<=60&&groups.has(0),'Start drawing at Z = 0 and use up to 60 levels.')
 let layers=[],levels=[...groups.keys()].sort((a,b)=>a-b)
 for(let [i,z] of levels.entries()){
 let paths=off(groups.get(z),stroke/2,true)
 check(paths.length,'Drawing too small.')
 if(mode==='solid')paths=boolean(paths).map(p=>p.outer)
 layers.push({z,end:levels[i+1]??z+height,paths:flat(boolean(paths))})
 }
 let [w,h]=bounds(layers[0].paths)
 if(mode==='plate'){
 let H=h/2+3,W=w/2+3
 layers.unshift({z:0,end:1.2,paths:[[pt(-W,-H),pt(W,-H),pt(W,H),pt(-W,H)]]})
 layers[1].z=1.2;layers[1].end+=1.2
 if(label){
 let plate=layers[0].paths
 plate[0][0]=pt(-W,-H-10);plate[0][1]=pt(W,-H-10)
 let chars=Array.from(label).map(c=>letters[c]||letters[' ']),len=chars.reduce((a,b)=>a+b[0],0),step=Math.min(.075,(w+1)/len)
 check(step>=.048,'Shorten the file name or enlarge the plate for readable text.')
 let rows=[],offset=-len/2
 for(let [advance,rings] of chars){
 for(let ring of rings)rows.push(ring.map(([x,y])=>pt((x+offset)*step,-H-5-(y+27)*step)))
 offset+=advance
 }
 check(rows.length,'Use Latin letters or numbers for the engraving.')
 layers[0].end=.6
 layers.splice(1,0,{z:.6,end:1.2,paths:flat(boolean(plate,flat(boolean(rows)),2))})
 }
 }
 return mesh(layers)
}
function mesh(layers){
 let tris=[],volume=0,issues=[],all=layers.flatMap(l=>l.paths),[w,h]=bounds(all),depth=layers.at(-1).end
 function cap(poly,z,up){
 for(let p of poly){
 let pts=[],holes=[]
 for(let ring of [p.outer,...p.holes]){
 if(pts.length)holes.push(pts.length/2)
 for(let q of ring)pts.push(q.X/S,q.Y/S)
 }
 // Rotate only the triangulation coordinates to avoid collinear hole bridges.
 let inds=earcut(pts.map((a,i)=>i%2?a+pts[i-1]*.17320508:a-pts[i+1]*.17320508),holes),P=i=>[pts[inds[i]*2],pts[inds[i]*2+1],z]
 for(let j=0;j<inds.length;j+=3)tris.push([P(j),P(j+(up?1:2)),P(j+(up?2:1))])
 }}
 for(let [i,{paths,z,end}] of layers.entries()){
 let prev=layers[i-1]?.paths||[],next=layers[i+1]?.paths||[]
 cap(boolean(paths,prev,2),z,false);cap(boolean(paths,next,2),end,true)
 if(i&&boolean(paths,off(prev,0.45),2).length)issues.push('Overhangs may need support.')
 if(!i&&boolean(paths).length>1)issues.push('Separate pieces detected. Choose Backing plate to join them.')
 for(let ring of paths){
 volume+=C.Clipper.Area(ring)/S/S*(end-z)
 for(let j=0;j<ring.length;j++){
 let a=ring[j],b=ring[(j+1)%ring.length],A=[a.X/S,a.Y/S,z],B=[b.X/S,b.Y/S,z],D=[A[0],A[1],end],E=[B[0],B[1],end]
 tris.push([A,B,E],[A,E,D])
 }}
 check(tris.length<250000,'Too many surfaces. Use fewer lines.')
 }
 check(volume>0,'Empty shape.')
 let edges=new Map()
 for(let face of tris)for(let i=0;i<3;i++){
 let a=face[i].join(),b=face[(i+1)%3].join(),k=a<b?a+'|'+b:b+'|'+a
 edges.set(k,(edges.get(k)||0)+1)
 }
 if([...edges.values()].some(n=>n!==2))issues.push('Mesh edges need review. Repair the STL in your slicer or adjust line width.')
 return {tris,layers,w,h,depth,volume,issues:[...new Set(issues)]}
}
function normal([a,b,c]){
 let [x,y,z]=b.map((v,i)=>v-a[i]),[u,v,w]=c.map((v,i)=>v-a[i]),n=[y*w-z*v,z*u-x*w,x*v-y*u],l=Math.hypot(...n)||1
 return n.map(e=>e/l)
}
function stl(m){
 let buf=new Uint8Array(84+50*m.tris.length),dv=new DataView(buf.buffer),p=84
 if(m.credit)buf.set(strToU8(m.credit).subarray(0,80))
 dv.setUint32(80,m.tris.length,true)
 for(let tri of m.tris){for(let v of [...normal(tri),...tri.flat()]){dv.setFloat32(p,v,true);p+=4}p+=2}
 return buf
}
