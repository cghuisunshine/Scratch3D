// Run from the repository root with Playwright and Chrome installed.
// Intercept the clipboard to avoid overwriting the user's clipboard.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const fs=require('node:fs/promises')

async function test(){
 const prompt=await fs.readFile('modeling-prompt.md','utf8')
 const source=await fs.readFile('build-train.py','utf8')
 const expected=prompt+'\n## build-train.py\n\n```python\n'+source+'```\n'
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage()
  const errors=[],requests=[]
  page.on('pageerror',e=>errors.push(e))
  await page.addInitScript(()=>{
   window.copies=[]
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
    async writeText(text){window.copies.push(text)}
   }})
  })
  page.on('request',r=>requests.push(r.url()))
  page.setDefaultTimeout(10000)
  if(!process.env.PENFORM_URL)await page.context().setOffline(true)
  await page.goto(process.env.PENFORM_URL||pathToFileURL('index.html').href)
  const loaded=requests.length
  await page.click('#menuToggle')
  assert.equal(await page.locator('#aiDefault').count(),0)
  await page.fill('#aiEndpoint','invalid')
  await page.click('#copyPrompt')
  await page.getByText('✓ Copied!',{exact:false}).waitFor()
  assert.deepEqual(await page.evaluate(()=>window.copies),[expected])
  assert.equal(await page.inputValue('#aiEndpoint'),'invalid')
  await page.click('#aiClose')
  await page.setViewportSize({width:360,height:780})
  await page.click('#menuToggle')
  await page.click('#copyPrompt')
  assert.equal(await page.evaluate(()=>window.copies[1]),expected)
  await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('Denied')}})
  await page.click('#copyPrompt')
  await page.waitForSelector('#copyText')
  assert.equal(await page.locator('#copyText').evaluate(t=>t.value.slice(t.selectionStart,t.selectionEnd)),expected)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360)
  await page.click('#aiClose')
  await page.click('#thomas')
  await page.selectOption('#trainMode','ai')
  await page.waitForSelector('#aiRequest')
  assert.equal(await page.isVisible('#copyPrompt'),false)
  await page.click('#aiCancel')
  assert.equal(requests.length,loaded)
  assert.deepEqual(errors,[])
  console.log('Copy contents, mobile, fallback, settings cleanup and no requests passed.',expected.length,'characters')
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
