// Run with Playwright and Chrome installed. All print jobs stay on this machine.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const fs=require('node:fs/promises')
const http=require('node:http')
const path=require('node:path')

async function test(){
 const browser=await chromium.launch({channel:'chrome'})
 const server=http.createServer(async(req,res)=>{
  try{
   const file=path.basename(req.url.split('?')[0])
   res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html')
   res.end(await fs.readFile(file))
  }catch{res.writeHead(404);res.end()}
 })
 try{
  const p=await browser.newPage(),errors=[],requests=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())})
  await p.goto(pathToFileURL('index.html').href)
  await p.context().setOffline(true)
  await p.click('#slice')
  async function slice(){
   assert.equal(await p.textContent('#printError'),'')
   await p.click('#runPrint')
   await p.waitForSelector('#printProgress',{state:'hidden',timeout:150000})
   assert.equal(await p.textContent('#printError'),'')
   assert(await p.isVisible('#reviewLayers'))
   assert(await p.isDisabled('#gc'))
   console.log(await p.innerText('#printName'),await p.innerText('#printStats'))
  }
  async function download(){
   await p.check('#confirm')
   const pending=p.waitForEvent('download')
   await p.click('#gc')
   const download=await pending
   assert.match(download.suggestedFilename(),/^[\w-]{1,16}\.gcode$/)
   return fs.readFile(await download.path(),'utf8')
  }
  await p.click('#useCube')
  await slice()
  const g=await download()
  assert.equal(g.match(/^;LAYER:/gm).length,100)
  assert.match(g,/M190 S60\nG28\nM420 S1/)
  assert.match(g,/M109 S200/)
  assert.match(g,/M104 S0\nM140 S0\nM107\nG1 X10 Y215 F4200\nM84\n$/)
  assert.match(g,/;TYPE:sparse infill/)
  for(const [,axis,n] of g.matchAll(/ ([XYZ])(-?[\d.]+)/g))assert(+n>=0&&+n<=(axis==='Z'?250:220))
  await p.click('#playLayers')
  await p.waitForFunction(()=>+$('layer').value>1)
  await p.click('#playLayers')
  await p.fill('#pX','105')
  assert(await p.isDisabled('#gc'))
  assert(await p.isDisabled('#runPrint'))
  await p.click('#centrePlate')
  await p.fill('#pScale','1300')
  assert(await p.isDisabled('#runPrint'))
  await p.click('#useModel')
  await p.click('#runPrint');await p.click('#runPrint')
  assert(await p.isHidden('#printProgress'))
  assert(await p.isHidden('#printReady'))
  await slice()
  const {binary,ascii}=await p.evaluate(()=>{
   const v=printCube(),tris=[]
   for(let i=0;i<v.length;i+=9)tris.push([0,3,6].map(j=>Array.from(v.slice(i+j,i+j+3))))
   return {binary:[...stl({tris})],ascii:'solid box\n'+tris.map(t=>'facet normal 0 0 0\nouter loop\n'+t.map(v=>'vertex '+v.join(' ')).join('\n')+'\nendloop\nendfacet').join('\n')+'\nendsolid box'}
  })
  for(const [name,data] of [['hole',ascii.replace(/facet normal[^]*?endfacet/,'')],['bad','bad'],['binary',binary],['ascii',ascii]]){
   await p.setInputFiles('#stlFile',{name:name+'.stl',mimeType:'model/stl',buffer:Buffer.from(data)})
   await p.waitForFunction(()=>!!$('printError').textContent||!$('runPrint').disabled)
   if(name==='hole'||name==='bad')assert(await p.isDisabled('#runPrint'))
   else assert.equal(await p.innerText('#printDims'),'20 × 20 × 20 mm')
  }
  await p.click('#turnX');await p.fill('#pX','10')
  await p.selectOption('#pLayer','0.24')
  await p.click('#printAdvanced summary')
  await p.fill('#pNozzle','205');await p.fill('#pBed','55')
  await p.selectOption('#pAdhesion','none')
  await slice()
  const moved=await download()
  assert.match(moved,/M109 S205/);assert.match(moved,/M190 S55/)
  assert.match(moved,/X110\.2/)
  await p.selectOption('#pLayer','0.20')
  await p.selectOption('#pSupport','Auto')
  for(const [name,code] of [['Thomas','train'],['Edward','engine']]){
   await p.evaluate(({name,code})=>{
    current={name};model=code==='train'?makeTrain(50):glbModel(edwardPreset(code),60)
    $('useModel').click()
   },{name,code})
   await slice()
   assert.match(await download(),/;TYPE:support/)
  }
  assert.deepEqual(requests,[])
  await p.context().setOffline(false)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  await p.goto('http://127.0.0.1:'+server.address().port+'/PenForm/index.html')
  await p.click('#slice');await p.click('#useCube');await slice()
  await p.setViewportSize({width:390,height:844})
  assert(await p.evaluate(()=>$('printDesk').scrollWidth<=$('printDesk').clientWidth))
  assert.deepEqual(errors,[])
  console.log('Print tests passed offline and over HTTP.')
 }finally{server.close();await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
