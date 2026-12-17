import {chromium} from 'playwright-core'
import {openGame} from '../server/storage.js'
import {createApp} from '../server/http.js'
import * as rules from '../core/game.js'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdir} from 'node:fs/promises'
const db=openGame(rules,{file:':memory:'})
const server=createApp(db,{log:()=>{}}).listen(0,'127.0.0.1')
await once(server,'listening')
const url='http://127.0.0.1:'+server.address().port
const errors=[]
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']})
await mkdir('evidence',{recursive:true})
try{
  for(const [width,height] of [[390,844],[320,568],[430,932]]){
    const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'zh-CN'})
    page.setDefaultTimeout(3500)
    page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
    const button=k=>page.locator('[data-do="'+k+'"]').first()
    const tap=k=>button(k).click()
    const fit=async name=>{
      await page.waitForTimeout(150)
      const rect=await page.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight,document.querySelector('dialog').scrollWidth])
      console.log(width,name,...rect)
      if(width===390)await page.screenshot({path:'evidence/'+name+'.png'})
      assert.ok(rect[0]<=width && rect[2]<=width)
    }
    await page.goto(url)
    await button('edit').waitFor()
    await fit('start')
    await tap('edit')
    await page.fill('#nickname','小树')
    await page.selectOption('#outfit','青蓝')
    await tap('save')
    await tap('join')
    await button('admit').waitFor()
    await fit('shop')
    await tap('admit')
    await page.getByText(/收留了/).first().waitFor()
    await tap('map')
    await fit('map')
    await tap('explore:home')
    await button('deeper').waitFor()
    await page.reload()
    await tap('deeper')
    await page.getByText(/第 2 处/).waitFor()
    await tap('return')
    await tap('exchange')
    await page.locator('.note').filter({hasText:/换到/}).waitFor()
    await tap('build')
    await tap('build:gate')
    await page.getByText(/开店 4\/4|店铺手记/).first().waitFor()
    await tap('people')
    await page.locator('[data-do^="talk:"]').click()
    await tap('choose:0')
    await tap('night')
    await tap('rest')
    await page.locator('.note').filter({hasText:/夜间结算/}).waitFor()
    await tap('social')
    await fit('street')
    await tap('close')
    await tap('stock')
    await tap('close')
    await tap('log')
    await fit('log')
    await tap('close')
    await page.context().setOffline(true)
    await tap('pass')
    await button('retry').waitFor()
    await page.context().setOffline(false)
    await page.locator('.note').filter({hasText:/道别/}).waitFor()
    await page.reload()
    await page.locator('.note').filter({hasText:/道别/}).waitFor()
    await page.close()
  }
  assert.deepEqual(errors,[])
  console.log('PASS',browser.version())
}finally{
  await browser.close()
  server.close()
  db.close()
}
