import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']})
const page=await browser.newPage({offline:true,viewport:{width:375,height:812},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
page.setDefaultTimeout(3500)
const errors=[],requests=[]
page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
const url='https://solo.invalid/'
const body=await readFile(process.argv[2]||'dist/changming.html')
await page.route(url,route=>route.fulfill({body,contentType:'text/html; charset=utf-8'}))
page.on('request',r=>{if(r.url()!==url)requests.push(r.url())})
const tap=k=>page.locator('[data-do="'+k+'"]').first().click()
try{
  await page.goto(url)
  await tap('random')
  await tap('skip')
  await tap('admit')
  await tap('stock')
  await tap('craft:coop')
  await tap('stock')
  await tap('craft:feed')
  await tap('build')
  await tap('layout')
  await tap('move:0:1')
  await tap('map')
  await tap('explore:school')
  await page.reload()
  await tap('return')
  await tap('night')
  await tap('rest')
  await page.reload()
  await tap('log')
  for(const word of ['捡回鸡蛋','调整了','小学','收留了'])await page.locator('.entries').filter({hasText:word}).waitFor()
  await tap('close')
  await page.screenshot({path:'evidence/solo.png'})
  assert.deepEqual(errors,[])
  assert.deepEqual(requests,[])
  console.log('PASS 375×812 · 加载独立 HTML · 断网模式 · 0 个外部请求 · 2 次刷新恢复')
}finally{
  await browser.close()
}
