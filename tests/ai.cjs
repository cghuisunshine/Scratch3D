// Browser integration with an intercepted endpoint. No artwork leaves the browser.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const fs=require('node:fs/promises')
const parts=[
 {name:'Chassis',kind:'box',width:100,height:8,depth:34,x:0,y:0,z:-12,rgb:[202,49,49]},
 {name:'Cab',kind:'box',width:25,height:42,depth:31,x:-30,y:0,z:10,rgb:[25,132,210]},
 {name:'Window',kind:'box',width:12,height:13,depth:42,x:-30,y:0,z:18,rgb:[44,60,88],cut:true},
 {name:'Boiler',kind:'barrel',width:60,height:26,depth:26,x:10,y:0,z:4,rgb:[25,132,210]},
 ...[-30,-8,14].map(x=>({name:'Wheel',kind:'wheel',x,y:16,z:-18,pair:true,width:19,depth:7,height:19,rgb:[53,80,222]}))
]
async function test(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage({viewport:{width:1280,height:880}})
  const errors=[],requests=[]
  const url='https://example.test/vision'
  page.on('pageerror',e=>errors.push(e))
  page.setDefaultTimeout(30000)
  await page.route(/^https?:/,async route=>{
   const req=route.request()
   requests.push({url:req.url(),data:req.postDataJSON()})
   const response=requests.length!==2?'\x60\x60\x60json\n'+JSON.stringify({parts})+'\n\x60\x60\x60':'{"parts":[{"kind":"script"}]}'
   await route.fulfill({json:{ok:true,response},headers:{'Access-Control-Allow-Origin':'*'}})
  })
  // Simulate a cached pre-AI handler for the old, unversioned script URL.
  await page.route('**/editor.js',route=>route.fulfill({
   contentType:'application/javascript',
   body:"document.getElementById('trainMode').onchange=e=>e.target.value='relief'"
  }))
  await page.goto(pathToFileURL('index.html').href)
  await page.click('#menuToggle')
  assert.equal(await page.inputValue('#aiEndpoint'),'')
  await page.click('#aiCancel')
  await page.click('#thomas')
  await page.selectOption('#trainMode','ai')
  await page.waitForSelector('#aiError')
  assert(await page.isDisabled('#aiSubmit'))
  assert(await page.isHidden('#aiEndpoint'))
  assert.equal(requests.length,0)
  await page.click('#aiCancel')
  await page.click('#menuToggle')
  await page.fill('#aiEndpoint','javascript:alert(1)')
  await page.click('#aiSubmit')
  await page.waitForSelector('#aiError')
  await page.fill('#aiEndpoint',url)
  await page.click('#aiSubmit')
  await page.reload()
  await page.click('#thomas')
  await page.selectOption('#trainMode','ai')
  await page.waitForSelector('#aiRequest')
  assert(await page.isHidden('#aiEndpoint'))
  assert(await page.isHidden('label[for=aiEndpoint]'))
  assert.equal(await page.inputValue('#aiEndpoint'),'')
  assert(!(await page.innerText('#aiDialog')).includes(url))
  await page.click('#aiCancel')
  await page.waitForFunction(()=>model.train&&$('trainMode').value==='solid')
  assert.equal(requests.length,0)
  await page.selectOption('#trainMode','ai')
  await page.fill('#aiNotes','Make windows')
  await page.click('#aiSubmit')
  await page.waitForFunction(()=>isSmart(current)&&current.surface.smart.ai)
  assert.equal(requests.length,1)
  const {data}=requests[0]
  assert.equal(requests[0].url,url)
  assert.deepEqual(Object.keys(data).sort(),['filename','image','message','mime_type'])
  assert.equal(data.mime_type,'image/jpeg')
  assert.match(data.image,/^\/9j/)
  assert.match(data.message,/Make windows/)
  assert.equal(await page.evaluate(()=>current.surface.smart.parts.length),parts.length)
  const [d]=await Promise.all([page.waitForEvent('download'),page.click('#export')])
  const stl=await fs.readFile(await d.path()),count=stl.readUInt32LE(80)
  assert(count>0&&count<=250000)
  assert.equal(stl.length,count*50+84)
  if(process.env.PENFORM_CAPTURE){
   await d.saveAs('/private/tmp/ai-test.stl')
   await page.screenshot({path:'/private/tmp/ai-result.png'})
  }
  await page.selectOption('#trainMode','smart')
  await page.waitForFunction(()=>isSmart(current)&&!current.surface.smart.ai)
  await page.selectOption('#trainMode','ai')
  await page.waitForFunction(()=>current.surface.smart.ai)
  assert.equal(requests.length,1)
  await page.click('#aiRefine')
  await page.click('#aiSubmit')
  await page.waitForFunction(()=>$('warning').textContent.includes('Previous model retained'))
  assert.equal(await page.evaluate(()=>model.tris.length),count)
  await page.click('#artOpen')
  await page.waitForFunction(()=>$('method').value==='ai')
  await page.click('#applyArt')
  await page.click('#aiCancel')
  await page.click('#close')
  await page.setViewportSize({width:360,height:780})
  await page.click('#menuToggle')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360)
  if(process.env.PENFORM_CAPTURE)await page.screenshot({path:'/private/tmp/ai-menu.png'})
  await page.click('#aiClose')
  await page.setViewportSize({width:1280,height:880})
  await page.click('#demoArt')
  await page.selectOption('#method','ai')
  await page.click('#applyArt')
  await page.click('#aiSubmit')
  await page.waitForFunction(()=>isSmart(current)&&current.surface.smart.ai&&!$('modal').open)
  await page.click('#compareMode')
  await page.waitForFunction(()=>isSmart(current)&&!current.surface.smart.ai)
  await page.click('#compareMode')
  await page.waitForFunction(()=>current.surface.smart.ai)
  assert.equal(requests.length,3)

  // Exercise the same selector on imported costumes, Pen projects and images.
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect x="5" y="5" width="150" height="90" fill="#2380cb"/></svg>'
  const files=await page.evaluate(svg=>{
   const target={name:'Box',costumes:[{name:'Box',md5ext:'box.svg',dataFormat:'svg'}],currentCostume:0,blocks:{}}
   const project={targets:[{...target,isStage:true,name:'Stage'},target]}
   const canvas=document.createElement('canvas')
   canvas.getContext('2d').fillRect(10,10,200,120)
   return {sb3:[...zipSync({'project.json':strToU8(JSON.stringify(project)),'box.svg':strToU8(svg)})],pen:[...sample(1)],png:canvas.toDataURL().split(',')[1]}
  },svg)
  for(const [name,buffer] of [['Box.sb3',Buffer.from(files.sb3)],['Art.svg',Buffer.from(svg)],['Image.png',Buffer.from(files.png,'base64')],['Star.sb3',Buffer.from(files.pen)]]){
   const pen=name==='Star.sb3'
   await page.setInputFiles('#file',{name,mimeType:'application/octet-stream',buffer})
   await page.waitForFunction(n=>current.name===n&&model!==null,name.split('.')[0])
   assert(await page.isVisible('#trainMode'))
   assert.equal(await page.inputValue('#trainMode'),pen?'pen':'smart')
   assert.equal(await page.locator('#trainMode option[value=solid]').count(),0)
   await page.selectOption('#trainMode','ai')
   await page.waitForSelector('#aiRequest')
   await page.click('#aiCancel')
   await page.waitForFunction(()=>!$('trainMode').disabled)
   assert.equal(await page.inputValue('#trainMode'),pen?'pen':'smart')
   if(pen){
    await page.selectOption('#trainMode','smart')
    await page.waitForFunction(()=>isSmart(current))
    assert(await page.evaluate(()=>current.surface.parts[0].i===current.penIndex))
   }
   if(name.endsWith('.sb3')){
    await page.selectOption('#trainMode','ai')
    await page.click('#aiSubmit')
    await page.waitForFunction(()=>current.surface.smart.ai)
    await page.selectOption('#trainMode','smart')
    await page.waitForFunction(()=>isSmart(current)&&!current.surface.smart.ai)
   }
   if(pen){
    await page.selectOption('#trainMode','pen')
    await page.waitForFunction(()=>!current.surface&&current.lines&&model)
   }
  }
  assert.equal(requests.length,5)
  await page.click('#menuToggle')
  assert.equal(await page.inputValue('#aiEndpoint'),url)
  await page.fill('#aiEndpoint','')
  await page.click('#aiSubmit')
  await page.reload()
  await page.click('#menuToggle')
  assert.equal(await page.inputValue('#aiEndpoint'),'')
  assert.deepEqual(errors,[])
  console.log('AI settings, request consent, editable parts, cached switching, invalid response and mobile passed.',count,'triangles')
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
