// 宣伝用のプレイ動画（縦 1080x1920）を撮る。自動操作で実時間に遊ぶ。node promo/capture.mjs → promo/out/raw.webm
// 流れ: タイトル → 最初の客を2人ほど → 拳法家（劇画に切り替わる連打）→ 大統領 → 売上日報
import '../mute-auto.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync, readdirSync, renameSync } from 'node:fs'
import { MUTE_LAUNCH, muteContext } from '../mute.mjs'
const ROOT = new URL('..', import.meta.url).pathname, OUT = ROOT + 'promo/out/', PORT = 5507
mkdirSync(OUT, { recursive: true })
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 500))
const b = await chromium.launch({ ...MUTE_LAUNCH, args: [...(MUTE_LAUNCH.args || []), '--use-gl=angle', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ja-JP', recordVideo: { dir: OUT, size: { width: 1080, height: 1920 } } })
await muteContext(ctx)
const p = await ctx.newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message))
const T0 = Date.now(), mark = m => console.log(((Date.now() - T0) / 1000).toFixed(1) + 's ' + m)
await p.goto(`http://localhost:${PORT}/`)
await p.waitForFunction(() => window.__tiReady && TI.charsReady, null, { timeout: 30000 })
await p.addScriptTag({ path: ROOT + 'bot.js' })
mark('title'); await p.waitForTimeout(2500)
await p.click('#bStart'); mark('start')
await p.evaluate(() => { TI.S.tut = -1 })
// 人の速さで遊ぶ（反応 0.2〜0.27 秒）
await p.evaluate(() => { window.__botT = setInterval(() => { try { TIBot.tick({ rt: [12, 16], give: 'skill' }) } catch (e) {} }, 1000 / 60) })
await p.waitForFunction(() => TI.S.ci >= 2, null, { timeout: 60000 }).catch(() => {})
mark('customer 3')
await p.waitForTimeout(1500)
// 拳法家へ
await p.waitForFunction(() => !TI.CUR || TI.CUR.st !== 'ready' || TI.CUR.ph === 'idle' || TI.CUR.ph === 'wait', null, { timeout: 20000 }).catch(() => {})
await p.evaluate(() => { TI.dbg.addCrowd(5); TI.dbg.skipTo(11) }); mark('kenpo')
await p.waitForFunction(() => TI.CUR && TI.CUR.k !== 'kenpo', null, { timeout: 60000 }).catch(() => {})
mark('after kenpo')
await p.waitForFunction(() => TI.S.mode !== 'play', null, { timeout: 60000 }).catch(() => {})
mark('result'); await p.waitForTimeout(5000)
await p.evaluate(() => clearInterval(window.__botT))
console.log('state', JSON.stringify(await p.evaluate(() => TI.state())).slice(0, 300))
console.log('errs', errs.length, errs.slice(0, 3).join(' | '))
const v = p.video(); await ctx.close(); await b.close(); server.kill()
const path = await v.path(); renameSync(path, OUT + 'raw.webm'); console.log(OUT + 'raw.webm')
