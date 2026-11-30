// v5 の撮影（拳法家の場面と日報）。node shot5.mjs [w] [h]  → shots/v5-WxH-*.png
import './mute-auto.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
const ROOT = import.meta.dirname, PORT = 5503
const W = +(process.argv[2] || 390), H = +(process.argv[3] || 844), tag = `${W}x${H}`
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 400))
const b = await chromium.launch(MUTE_LAUNCH), ctx = await b.newContext({ viewport: { width: W, height: H }, locale: 'ja-JP', hasTouch: W < 1000, isMobile: W < 1000 }); await muteContext(ctx)
const p = await ctx.newPage(); const errs = []
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => window.__tiReady && TI.charsReady, null, { timeout: 15000 })
await p.evaluate(() => document.fonts.ready)
const snap = async n => { await p.evaluate(() => TI.dbg.render()); await p.waitForTimeout(450); await p.screenshot({ path: `${ROOT}/shots/v5-${tag}-${n}.png` }) }
await p.evaluate(() => { TI.dbg.start(3); TI.dbg.pause(true); TI.S.tut = -1; TI.dbg.addCrowd(6); TI.dbg.skipTo(11); let n = 0; while (TI.CUR.st !== 'ready' && n++ < 400) TI.dbg.tick(1); TI.dbg.step(30) }); await snap('kenpo-arrive')
await p.evaluate(() => { let n = 0; while (TI.CUR.ph !== 'bar' && n++ < 600) TI.dbg.tick(1); TI.dbg.step(12) }); await snap('kenpo-punch1')
await p.evaluate(() => { TI.dbg.move(TI.dbg.dodgeDir()); TI.dbg.step(40) }); await snap('kenpo-punch2')
await p.evaluate(() => { for (let i = 0; i < 400 && TI.CUR && TI.CUR.k === 'kenpo' && TI.CUR.ph !== 'back'; i++) { const c = TI.CUR; if (c.ph === 'bar' && !TI.dbg.free().includes(TI.S.spot) && c.pt < c.pdur - 0.2) TI.dbg.move(TI.dbg.dodgeDir()); TI.dbg.tick(1) } TI.dbg.step(20) }); await snap('kenpo-after')
await p.evaluate(() => { TI.dbg.give(); TI.dbg.step(80) }); await snap('kenpo-given')
await p.evaluate(() => { TI.dbg.step(120) }); await snap('after-leave')
await p.evaluate(() => { TI.dbg.set({ money: { ...TI.S.money, paid: 13, buyers: 21, crowdMax: 9, stars: [5, 5, 4, 4, 1, 5, 5, 3, 4, 5, 5, 4, 5], stolen: 2, broke: 1, refund: 1, bulk: 5000, pen: { sign: 1, mom: 0, heal: 0, clean: 0 } } }); TI.dbg.end(); TI.dbg.step(200); TI.dbg.toResult() }); await p.waitForTimeout(600)
await p.evaluate(() => { TI.dbg.reveal() }); await p.waitForTimeout(800); await snap('report')
console.log(JSON.stringify(await p.evaluate(() => TI.state())), errs)
await b.close(); server.kill()
