// Run from the repository root with Playwright and Chrome installed.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const fs=require('node:fs/promises')

async function test(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e))
  page.setDefaultTimeout(15000)
  await page.goto(pathToFileURL('index.html').href)
  async function checkPrintPlacement(){
   await page.click('#slice')
   assert.equal(await page.textContent('#printError'),'')
   assert(await page.isEnabled('#runPrint'))
   await page.click('#closePrint')
  }
  const car='<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150"><rect x="10" y="55" width="180" height="50" fill="#ed4337"/><rect x="50" y="22" width="94" height="34" fill="#3497df"/><circle cx="50" cy="103" r="22" fill="#222"/><circle cx="150" cy="103" r="22" fill="#222"/></svg>'
  const bytes=await page.evaluate(svg=>{
   const t={name:'Vehicle',costumes:[{name:'car',dataFormat:'svg',md5ext:'toy.svg'}],blocks:{},currentCostume:0,visible:true}
   const targets=[{...t,isStage:true,name:'Stage'},t,{...t,name:'Thumbnail'}]
   return [...zipSync({'project.json':strToU8(JSON.stringify({targets})),'toy.svg':strToU8(svg)})]
  },car)
  await page.setInputFiles('#file',{name:'Novel.sb3',mimeType:'application/zip',buffer:Buffer.from(bytes)})
  await page.waitForFunction(()=>current.name==='Novel'&&isSmart(current))
  assert.equal(await page.evaluate(()=>current.surface.parts.length),1)
  assert.equal(await page.evaluate(()=>current.surface.smart.parts.filter(p=>p.kind==='wheel'&&p.pair).length),2)
  await checkPrintPlacement()
  await page.click('#componentCount')
  await page.selectOption('#component','1')
  await page.fill('#part-depth','38')
  await page.click('#applyComponent')
  await page.waitForFunction(()=>current.surface.smart.parts[1].depth===38)
  await page.click('#resetComponent')
  await page.waitForFunction(()=>current.surface.smart.parts[1].depth!==38)
  await page.evaluate(()=>{$('applyComponent').click();$('stopBuild').click()})
  await page.waitForFunction(()=>$('warning').textContent.includes('cancelled'))
  await page.click('#componentCount')
  await page.click('#batch')
  await page.click('#pack')
  assert.match(await page.textContent('#report'),/Prepared 1 plate/)
  await page.click('#close')
  await page.click('#artOpen')
  await page.selectOption('#method','sil')
  await page.click('#applyArt')
  await page.waitForFunction(()=>!!model.layers)
  await checkPrintPlacement()
  await page.click('#thomas')
  await page.waitForFunction(()=>model.train)
  await page.selectOption('#trainMode','smart')
  await page.waitForFunction(()=>isSmart(current))
  assert.equal(await page.evaluate(()=>current.surface.smart.parts.filter(p=>p.kind==='wheel').length),3)
  assert(await page.evaluate(()=>current.surface.smart.parts.some(p=>p.kind==='barrel')))
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('#export')])
  const stl=await fs.readFile(await download.path())
  const count=stl.readUInt32LE(80)
  assert(count>0&&count<=250000)
  assert.equal(stl.length,84+50*count)
  await page.selectOption('#trainMode','relief')
  await page.waitForFunction(()=>!!model.layers)
  await page.click('#samples button:first-child')
  assert(await page.evaluate(()=>!!current.lines&&!!model))
  await page.click('#thomas')
  await page.waitForFunction(()=>model.train)
  for(const width of [1280,390]){
   await page.setViewportSize({width,height:800})
   await page.click('#help')
   const guide=page.locator('#modal .teacherTopics')
   assert(await guide.getByText('Prepare Print for Thomas 3D').isVisible())
   assert.deepEqual(await guide.locator('details[open] ol li h3').allInnerTexts(),[
    'Select Thomas → 3D train.',
    'Click Prepare Print below Download STL.',
    'Set Supports → Auto.',
    'Click Slice model.',
    'Review the layers, confirm the settings and click Download G-code.'
   ])
   for(const topic of (await guide.locator('details summary').all()).slice(1))await topic.click()
   assert(await page.evaluate(()=>$('modal').scrollWidth<=$('modal').clientWidth))
   await page.click('#guidePrint')
   assert.equal(await page.innerText('#printName'),'Thomas')
   await page.click('#closePrint')
  }
  assert.deepEqual(errors,[])
  console.log('Offline import, component editing, cancellation, batch, modes and STL passed.')
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
