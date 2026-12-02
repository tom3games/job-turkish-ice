import './mute-auto.mjs'  // テスト中は絶対に音を出さない（playwright を無音に差し替え）
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// 全部の検証。node verify.mjs（約2分）
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const ROOT = import.meta.dirname
mkdirSync(ROOT + '/shots', { recursive: true })
const PORT = Number(process.env.VPORT || 5501)
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
await new Promise(r => setTimeout(r, 400))
const URL0 = `http://localhost:${PORT}/`
let pass = 0, fail = 0
const results = []
async function t(name, fn) {
  try { const r = await fn(); if (r === false) throw new Error('false'); pass++; results.push(`ok   ${name}${r && r !== true ? '  ' + JSON.stringify(r) : ''}`) }
  catch (e) { fail++; results.push(`FAIL ${name}  ${e.message.split('\n')[0]}`) }
}
const expect = (c, msg) => { if (!c) throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg)) }
let QS = ''
async function open(browser, opts = {}) {
  const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 390, height: 844 }, ...opts })
  await muteContext(ctx)
  await ctx.addInitScript(() => { try { localStorage.clear() } catch (e) {} })
  const p = await ctx.newPage(); p.errs = []
  p.on('pageerror', e => p.errs.push('pageerror ' + e.message))
  p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()) })
  p.on('requestfailed', r => { if (!/fonts\.(googleapis|gstatic)|tom3games\.github\.io\/.*og\.png/.test(r.url())) p.errs.push('reqfail ' + r.url()) })
  await p.goto(URL0 + QS); await p.waitForFunction(() => window.__tiReady && TI.charsReady, null, { timeout: 15000 })
  return p
}
const overflow = p => p.evaluate(() => {
  const W = document.documentElement.clientWidth, bad = []
  for (const el of document.querySelectorAll('main:not([hidden]) *')) {
    if (el.closest('[hidden]') || (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true }))) continue
    const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) bad.push((el.id || el.className || el.tagName) + ':' + Math.round(r.left) + '-' + Math.round(r.right))
  }
  return { sw: document.documentElement.scrollWidth, W, bad: bad.slice(0, 5) }
})
const fit = q => q.evaluate(() => {
  const H = innerHeight, de = document.documentElement, over = []
  if (de.scrollHeight > H + 1) over.push('page:' + de.scrollHeight)
  for (const el of document.querySelectorAll('main:not([hidden]) button,main:not([hidden]) canvas,#moreBox:not([hidden]) a')) { if (!el.offsetParent) continue; const r = el.getBoundingClientRect(); if (r.bottom > H + 1 || r.top < -1) over.push((el.id || el.className) + ':' + Math.round(r.top) + '-' + Math.round(r.bottom)) }
  return { H, over: over.slice(0, 6) }
})
const variance = (p, sel) => p.evaluate(sel => {
  const c = document.querySelector(sel), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
  let s = 0, s2 = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 13) { const v = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; s += v; s2 += v * v; n++ }
  return Math.round(s2 / n - (s / n) ** 2)
}, sel)
const SIZES = [[360, 640, 'small'], [390, 844, 'phone'], [844, 390, 'land'], [667, 375, 'land-se'], [768, 1024, 'tab'], [1440, 900, 'pc']]
const ev = (q, f, a) => q.evaluate(f, a)
const down = (q, sel) => q.evaluate(sel => document.querySelector(sel).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1 })), sel)

const browser = await chromium.launch(MUTE_LAUNCH)
const p = await open(browser)
await t('起動時にエラーが出ない', async () => { expect(p.errs.length === 0, p.errs.join('|')) })
await t('ブラウザの拡大が起きない（viewport・ピンチ・Ctrl+ホイール・Ctrl+プラス）', async () => {
  const r = await ev(p, () => {
    const vp = document.querySelector('meta[name=viewport]').content
    const g = new Event('gesturestart', { cancelable: true }); document.dispatchEvent(g)
    const w = new WheelEvent('wheel', { ctrlKey: true, deltaY: -10, bubbles: true, cancelable: true }); window.dispatchEvent(w)
    const k = new KeyboardEvent('keydown', { key: '+', ctrlKey: true, bubbles: true, cancelable: true }); window.dispatchEvent(k)
    return { vp, gesture: g.defaultPrevented, wheel: w.defaultPrevented, key: k.defaultPrevented, ta: getComputedStyle(document.documentElement).touchAction, us: getComputedStyle(document.body).userSelect }
  })
  expect(/user-scalable=no/.test(r.vp) && r.gesture && r.wheel && r.key && r.ta === 'manipulation' && r.us === 'none', r); return r
})
await t('OGP 一式がある（og:image は og.png）', async () => {
  const r = await ev(p, () => ({ ok: ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'].every(k => !!document.querySelector(`meta[property="${k}"]`)) && !!document.querySelector('meta[name="twitter:card"]'), img: document.querySelector('meta[property="og:image"]').content }))
  expect(r.ok && /job-turkish-ice\/og\.png/.test(r.img), r)
})
await t('og.png が 1200x630 で置いてある', async () => { const r = await ev(p, async () => { const i = new Image(); i.src = 'og.png'; await i.decode(); return [i.naturalWidth, i.naturalHeight] }); expect(r[0] === 1200 && r[1] === 630, r); return r })
await t('タイトル: 文言とマスター', async () => { const r = await ev(p, () => ({ logo: document.querySelector('.logo .main').textContent, lead: document.querySelector('[data-t=lead]').textContent })); expect(r.logo.includes('トルコ') && r.lead.includes('からかって') && !r.lead.includes('大統領'), r); return r.logo })
await t('タイトル・遊び方・ページの説明（meta/OGP）に大統領の文字が無い（初見で驚かせる）と拳法家の文字も無い', async () => { const r = await ev(p, () => { const T = TI.D.T; const txt = [document.querySelector('#vTitle').textContent, document.querySelector('#vHow').textContent, ...[...document.querySelectorAll('meta[name=description],meta[property^="og:"],meta[name^="twitter:"]')].map(m => m.content), T.ja.lead, T.ja.how1, T.ja.how2, T.ja.how3, T.en.lead, T.en.how1, T.en.how2, T.en.how3, ...Object.keys(T.ja).filter(k => /^tut/.test(k)).map(k => T.ja[k] + T.en[k])].join('|'); return /大統領|President|拳法|kenpo|karate/i.test(txt) ? txt.match(/.{0,20}(大統領|President|拳法|kenpo|karate).{0,20}/i)[0] : '' }); expect(!r, r) })
await t('ゲージ（バー・メーター）が無い', async () => { const n = await ev(p, () => document.querySelectorAll('progress,meter,[class*=bar],[class*=gauge],[class*=meter]').length); expect(n === 0, n) })
await t('遊び方: 3つの手順に 十字キー・泣く/キレる。大統領のネタバレ（大統領・閉店）は書かない', async () => { await p.click('#bHow'); const r = await ev(p, () => document.querySelector('#vHow').textContent); await p.click('#bHowBack'); expect(/十字キー/.test(r) && /伸びてきた瞬間/.test(r) && /行列/.test(r) && /先払い/.test(r) && /泣く/.test(r) && !/大統領|閉店|拳法|給料|チップ/.test(r), r.slice(0, 200)) })
await t('出勤: 遊ぶ画面・十字キー5つと渡す（44px 以上）・時計と人数', async () => {
  await p.click('#bStart'); await p.waitForTimeout(200)
  const r = await ev(p, () => ({ mode: TI.S.mode, play: !document.querySelector('#vPlay').hidden, n: document.querySelector('#hCust').textContent + document.querySelector('#hOf').textContent, btn: ['#dU', '#dD', '#dL', '#dR', '#dC', '#bGive'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().width)), old: !!document.querySelector('#bOffer,#bPull') }))
  expect(r.mode === 'play' && r.play && r.btn.every(w => w >= 44) && r.n === '1/13' && !r.old, r); return r
})
await t('1人目が歩いてきて注文を言う。アイスは真ん中、案内は「客の手をよく見る」', async () => {
  const r = await ev(p, () => { TI.dbg.pause(true); let n = 0; while (TI.CUR.st !== 'ready' && n++ < 300) TI.dbg.step(1); TI.dbg.step(5); return { c: TI.dbg.cust(), hint: document.querySelector('#hint').textContent } })
  expect(r.c.st === 'ready' && r.c.spot === 'C' && r.c.line && /手をよく見る/.test(r.hint), r); return { line: r.c.line, hint: r.hint }
})
await t('十字キー: 上で上へ、反対の下で真ん中へ戻る、上から左は左へ', async () => {
  const r = await ev(p, () => { const out = []; for (const d of ['U', 'D', 'U', 'L', 'C']) { TI.dbg.move(d); TI.dbg.step(14); out.push(TI.S.spot) } TI.CUR.irk = 0; TI.CUR.idles = 0; return out })
  expect(JSON.stringify(r) === '["U","C","U","L","C"]', r); return r
})
await t('手を構えたら狙いを決め、伸び始めた瞬間に十字キーで逃がすと「スカッ」・行列が1人増える・鐘（赤の「今！」案内）。かわしてもチップは出ない', async () => {
  const r = await ev(p, () => { const b0 = TI.Snd.played.bell || 0, n0 = TI.dbg.crowd(); TI.dbg.toLunge(); TI.dbg.step(1); const hint = document.querySelector('#hint').textContent, red = document.querySelector('#hint').classList.contains('now'); TI.dbg.move(TI.dbg.dodgeDir()); TI.dbg.resolve(); TI.dbg.step(30); return { hint, red, c: TI.dbg.cust(), bell: (TI.Snd.played.bell || 0) - b0, n: TI.dbg.crowd() - n0, net: TI.calcResult().net, paid: TI.S.money.paid } })
  expect(/今/.test(r.hint) && r.red && r.c.teases === 1 && r.n === 1 && r.bell === 1 && r.c.tip === 0 && r.net === 500 && r.paid === 1, r); return { line: r.c.line, queue: r.n }
})
await t('手が伸びきる寸前に逃がすと「ギリギリ」で行列が2人増える（1人目の1人と合わせて3人）', async () => {
  const r = await ev(p, () => { TI.dbg.dodge(true); return { c: TI.dbg.cust(), close: TI.S.money.close, n: TI.dbg.crowd() } })
  expect(r.c.teases === 2 && r.close === 1 && r.n === 3, r); return r.n
})
await t('限界の手前で顔（マーク）と一言が変わり、そこで渡すと「ちょうどいい」＝行列が全員買う。買った人数が出る', async () => {
  const r = await ev(p, () => {
    const c = TI.CUR; while (c.left > 0) TI.dbg.dodge(false)
    TI.dbg.step(100)
    const warn = { emo: TI.dbg.cust().emo, line: TI.dbg.cust().line, hint: document.querySelector('#hint').textContent, flash: document.querySelector('#bGive').classList.contains('flash') }
    const q = TI.dbg.crowd(), b0 = TI.S.money.buyers; TI.dbg.give(); TI.dbg.step(60)
    const say = TI.dbg.txtLog().filter(x => x.ch === 'ono').map(x => x.text + '|' + x.sub)
    return { warn, q, done: TI.dbg.cust() && TI.dbg.cust().done, bought: TI.S.money.buyers - b0, say, tut: TI.S.tut, stars: TI.S.money.stars.slice() }
  })
  expect(r.warn.emo === 'anger' && /もうええって|そろそろ/.test(r.warn.line) && /渡す/.test(r.warn.hint) && r.warn.flash && r.done === 'given' && r.q >= 4 && r.bought === r.q && r.say.some(x => x.startsWith(`行列から${r.q}人|+¥${(r.q * 500).toLocaleString('en-US')}`)) && r.tut === -1 && r.stars.at(-1) === 5, r); return r
})
await t('次の客が並びから前へ来る（2人目=子ども）', async () => { const r = await ev(p, () => { TI.dbg.step(120); let n = 0; while (TI.CUR.st !== 'ready' && n++ < 300) TI.dbg.step(1); return TI.dbg.cust() }); expect(r && r.i === 1 && r.k === 'kid' && r.st === 'ready', r); return r.line })
await t('子どもは2回目で限界のマーク（涙）、超えるとギャン泣き・返金・★1', async () => {
  const r = await ev(p, () => {
    const c = TI.CUR; c.pat = c.left = 1
    TI.dbg.dodge(false); const warn = TI.dbg.cust().emo
    const b0 = TI.S.money.broke, cry0 = TI.Snd.played.cry || 0
    TI.dbg.toLunge(); TI.dbg.move(TI.dbg.dodgeDir()); TI.dbg.resolve(); TI.dbg.step(10)
    return { warn, c: TI.dbg.cust(), broke: TI.S.money.broke - b0, refund: TI.S.money.refund, star1: TI.S.money.star1, cry: (TI.Snd.played.cry || 0) - cry0, ono: [...document.querySelectorAll('#fx .ono')].map(e => e.textContent).join('|') }
  })
  expect(r.warn === 'tear' && r.c.done === 'broke' && r.c.tip === 0 && r.broke === 1 && r.refund === 1 && r.star1 === 1 && r.cry >= 1 && /ギャン泣き/.test(r.ono), r); return { line: r.c.line }
})
const READY = `let n = 0; while (TI.CUR.st !== 'ready' && n++ < 400) TI.dbg.tick(1)`
await t('【本人の指摘】手を構えてから同じ場所に置いたままだと、避けた判定にならず取られる', async () => {
  const r = await ev(p, R => {
    const out = []
    TI.dbg.skipTo(4); eval(R)
    TI.dbg.reachNow(); TI.dbg.step(3); TI.dbg.move('U'); TI.dbg.resolve(); TI.dbg.step(5); out.push(TI.dbg.cust())
    TI.dbg.skipTo(8); eval(R)
    TI.dbg.resolve(); TI.dbg.step(5); out.push(TI.dbg.cust())
    return out
  }, READY)
  expect(r.every(c => c.done === 'stolen' && c.teases === 0), r); return r.map(c => c.done + '@' + c.spot)
})
await t('構えの間に連打しても稼げない（狙い直して手が遅れ、イライラでヤンキーは2回でキレる）', async () => {
  const r = await ev(p, R => {
    TI.dbg.skipTo(3); eval(R)
    const lines = [], dirs = ['U', 'L', 'R', 'D']; let k = 0
    for (let i = 0; i < 60 * 12 && TI.CUR && TI.CUR.st === 'ready'; i++) { if (i % 6 === 0) TI.dbg.move(dirs[k++ % 4]); TI.dbg.tick(1); if (TI.CUR.lastLine !== lines.at(-1)) lines.push(TI.CUR.lastLine) }
    return { c: TI.dbg.cust(), lines }
  }, READY)
  expect(r.c.done === 'broke' && r.c.teases === 0 && r.c.idles === 2 && r.lines.length >= 3, r); return r.lines
})
await t('動かさないと取られる。取られてもお金は減らない（アイス代は先払い・経費に出ない・行列が散るだけ）', async () => {
  const r = await ev(p, ([F, R]) => { eval(F); TI.dbg.skipTo(2); eval(R); TI.dbg.addCrowd(4); const net0 = TI.calcResult().net, s0 = TI.S.money.stolen, q = TI.dbg.crowd(), boo0 = TI.Snd.played.boo || 0; TI.dbg.resolve(); TI.dbg.step(40); const res = TI.calcResult(); return { c: TI.dbg.cust(), stolen: TI.S.money.stolen - s0, net0, net1: res.net, exp: res.slip.exp.reduce((a, x) => a + x.yen, 0), q, after: TI.dbg.crowd(), boo: (TI.Snd.played.boo || 0) - boo0, refund: TI.S.money.refund } }, ['TI.dbg.start(4); TI.dbg.pause(true); TI.S.tut = -1', READY])
  expect(r.c.k === 'granny' && r.c.done === 'stolen' && r.stolen === 1 && r.net0 === 500 && r.net1 === 500 && r.exp === 0 && r.refund === 0 && r.q === 4 && r.after === 0 && r.boo === 1, r); return { net: r.net1, crowd: r.q + '→' + r.after }
})
await t('おばあちゃんは何回遊んでも笑う（7回で満足して帰る・ちょうどいい＝行列が全員買う）', async () => {
  const r = await ev(p, R => { TI.dbg.skipTo(2); eval(R); const lines = []; const b0 = TI.S.money.buyers; for (let k = 0; k < 7 && TI.CUR.st === 'ready'; k++) { TI.dbg.dodge(false); lines.push(TI.dbg.cust().line) } TI.dbg.step(40); return { c: TI.dbg.cust(), lines, after: TI.dbg.crowd(), bought: TI.S.money.buyers - b0 } }, READY)
  expect(r.c.done === 'cap' && r.c.teases === 7 && r.bought >= 5 && r.bought <= 10 && r.after === 0, r); return r.lines.slice(-2)
})
await t('千手観音: 金色で腕12本。2〜3か所を同時に狙い、空いている場所が必ず残る（60回）', async () => {
  const r = await ev(p, R => {
    TI.dbg.skipTo(6); eval(R)
    const c = TI.CUR, sizes = {}, frees = []
    for (let i = 0; i < 60; i++) { TI.dbg.set({ spot: ['C', 'U', 'D', 'L', 'R'][i % 5], spotT: 1 }); TI.dbg.reachNow(); TI.dbg.toLunge(); sizes[c.aim.length] = (sizes[c.aim.length] || 0) + 1; frees.push(TI.dbg.free().length); c.ph = 'idle'; c.irk = 0; c.idles = 0 }
    return { arms: c.c.arms.length, gold: c.c.root.getObjectByProperty('isSkinnedMesh', true).material.metalness, sizes, minFree: Math.min(...frees), hands: c.c.grab.length }
  }, READY)
  expect(r.arms === 12 && r.gold > 0.5 && r.minFree >= 2 && Object.keys(r.sizes).every(s => s === '2' || s === '3') && r.hands === 4, r); return r
})
await t('千手観音: 空いている場所へ逃げればかわせる、狙われている別の場所へ動くと取られる', async () => {
  const r = await ev(p, () => {
    const c = TI.CUR; TI.dbg.dodge(false); const t1 = c.teases
    TI.dbg.toLunge(); const aimed = c.aim.find(x => x !== TI.S.spot); TI.dbg.set({ spot: aimed, spotT: 1 }); TI.dbg.resolve(); TI.dbg.step(5)
    return { t1, done: c.done, aim: c.aim, spot: TI.S.spot }
  })
  expect(r.t1 === 1 && r.done === 'stolen', r); return r
})
const FRESH = `TI.dbg.start(4); TI.dbg.pause(true); TI.S.tut = -1`
const RDY = `{ let n = 0; while (TI.CUR.st !== 'ready' && n++ < 400) TI.dbg.step(1) }`
await t('行列: かわすほど増え、渡すと行列が買う。日報に「行列の売上」（買った人数×500円）', async () => {
  const r = await ev(p, ([F, R]) => { eval(F); TI.dbg.skipTo(4); eval(R); const c = TI.CUR; c.pat = c.left = 3; const n0 = TI.dbg.crowd(); for (let k = 0; k < 3; k++) TI.dbg.dodge(false); TI.dbg.step(120); const n3 = TI.dbg.crowd(); TI.dbg.give(); TI.dbg.step(60); const row = TI.calcResult().slip.sales.find(x => /行列の売上/.test(x.label)); return { n0, n3, bought: TI.S.money.buyers, row, crowdMax: TI.S.money.crowdMax, left: TI.dbg.crowd() } }, [FRESH, RDY])
  expect(r.n0 === 0 && r.n3 >= 3 && r.bought === r.n3 && r.row && r.row.yen === r.bought * 500 && r.row.note.includes(`${r.bought}人`) && r.crowdMax >= 3 && r.left === 0, r); return r
})
await t('行列: ふつうに渡す（限界の手前）と半分だけ買い、遊ばずに渡すと0人。残りは見物を続ける', async () => {
  const r = await ev(p, ([F, R]) => { eval(F); TI.dbg.skipTo(4); eval(R); const c = TI.CUR; c.pat = c.left = 4; TI.dbg.dodge(false); TI.dbg.dodge(false); const q = TI.dbg.crowd(); TI.dbg.give(); TI.dbg.step(60); const half = TI.S.money.buyers, stay = TI.dbg.crowd()
    TI.dbg.step(120); eval(R); const b1 = TI.S.money.buyers; TI.dbg.give(); TI.dbg.step(60); return { q, half, stay, none: TI.S.money.buyers - b1 } }, [FRESH, RDY])
  expect(r.q >= 2 && r.half === Math.round(r.q * 0.5) && r.stay === r.q - r.half && r.none === 0, r); return r
})
await t('行列: ふつうに渡したあと残った人は次の客にも残り、取られるとサッと散る（ブーイング）', async () => {
  const r = await ev(p, ([F, R]) => { eval(F); TI.dbg.skipTo(4); eval(R); const c = TI.CUR; c.pat = c.left = 4; TI.dbg.addCrowd(4); TI.dbg.dodge(false); TI.dbg.give(); TI.dbg.step(200); eval(R); const keep = TI.dbg.crowd(); const b0 = TI.Snd.played.boo || 0; TI.dbg.resolve(); TI.dbg.step(5); const done = TI.dbg.cust().done; TI.dbg.step(240); return { keep, k: TI.CUR && TI.CUR.k, done, after: TI.dbg.crowd(), boo: (TI.Snd.played.boo || 0) - b0 } }, ['TI.dbg.start(4); TI.dbg.pause(true); TI.S.tut = -1', READY])
  expect(r.keep >= 2 && r.done === 'stolen' && r.after === 0 && r.boo === 1, r); return r
})
await t('行列が10人いても fps が落ちすぎない（GPU を使うヘッドレス・0人の85%以上か50以上）', async () => {
  const gb = await chromium.launch({ channel: 'chromium', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
  const gc = await gb.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); await muteContext(gc); const gp = await gc.newPage()
  await gp.goto(URL0); await gp.waitForFunction(() => window.__tiReady && TI.charsReady, null, { timeout: 15000 })
  const fps = () => gp.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2500) requestAnimationFrame(f); else res(Math.round(n / 2.5)) }; requestAnimationFrame(f) }))
  await gp.evaluate(() => { TI.dbg.start(4); TI.S.tut = -1; TI.dbg.skipTo(4); TI.CUR.ph = 'wait'; TI.CUR.pt = 999 }); await gp.waitForTimeout(1200)
  const a = await fps()
  await gp.evaluate(() => { TI.dbg.addCrowd(10); TI.CUR.pt = 999 }); await gp.waitForTimeout(3000)
  const b2 = await fps(), n = await gp.evaluate(() => TI.dbg.crowd()); await gb.close()
  expect(n === 10 && (b2 >= a * 0.85 || b2 >= 50), { a, b: b2, n }); return { fps0: a, fps10: b2, n }
})
await t('フェイント: 最初の伸びに釣られると本物が速くなって取られやすい。合図（肩が沈む・よっ）を待てばかわせる', async () => {
  const run = (react) => ev(p, ([F, R, react]) => {
    eval(F); TI.dbg.skipTo(4); eval(R); const c = TI.CUR
    const r0 = TI.S.rand; TI.S.rand = () => 0; c.ph = 'wind'; c.pt = 0.01; c.feinted = false; c.aim = ['C']; TI.dbg.step(2); TI.S.rand = r0
    const feint = c.ph === 'feint', tellAtFeint = c.tell
    if (react) { TI.dbg.step(4); TI.dbg.move('U') }
    let n = 0; while (c.ph !== 'lunge' && n++ < 300) TI.dbg.step(1)
    const tell = c.tell > 0, pdur = c.pdur, hup0 = TI.Snd.played.hup
    for (let i = 0; i < 16; i++) TI.dbg.step(1)          // 0.27秒で反応
    if (c.ph === 'lunge') TI.dbg.move(TI.dbg.dodgeDir())
    TI.dbg.resolve(); TI.dbg.step(5)
    return { feint, tellAtFeint, tell, pdur: +pdur.toFixed(2), fooled: c.fooled, done: c.done || 'dodged', teases: c.teases }
  }, [FRESH, RDY, react])
  const a = await run(true), b = await run(false)
  expect(a.feint && b.feint && !a.tellAtFeint && a.tell && b.tell && a.fooled && !b.fooled && a.pdur < b.pdur * 0.7 && a.done === 'stolen' && b.teases === 1, { a, b }); return { reacted: a.done, waited: b.done + ' teases=' + b.teases }
})
await t('フェイントは前半ほぼ無く、後半ほど増える', async () => { const r = await ev(p, () => { const K = TI.D.FEINT; return K }); expect(r.from >= 3 && r.p1 > r.p0, r); return r })
await t('両手で来るヤンキー（後半）: 1本目だけかわすと2本目に取られる。両方かわすと「両手かわし」で行列2人', async () => {
  const run = (both) => ev(p, ([F, R, both]) => {
    eval(F); TI.dbg.skipTo(7); eval(R); const c = TI.CUR
    const r0 = TI.S.rand; TI.S.rand = () => 0.99; TI.dbg.toLunge(); TI.S.rand = r0
    c.dbl = true; c.second = false
    TI.dbg.move(TI.dbg.dodgeDir()); let n = 0; while (!c.second && c.ph === 'lunge' && n++ < 200) TI.dbg.step(1)
    const second = c.second
    if (both) TI.dbg.move(TI.dbg.dodgeDir())
    TI.dbg.resolve(); TI.dbg.step(5)
    return { second, done: c.done || 'dodged', crowd: TI.dbg.crowd() }
  }, [FRESH, RDY, both])
  const a = await run(false), b = await run(true)
  expect(a.second && a.done === 'stolen' && b.done === 'dodged' && b.crowd === 2, { a, b }); return { one: a.done, both: b.crowd }
})
await t('カップル: 彼女は笑い、彼氏のイライラが先に限界（合図→胸ぐら・クリーニング代）', async () => {
  const r = await ev(p, ([F, R]) => { eval(F); TI.dbg.skipTo(8); eval(R); const c = TI.CUR; c.bfLeft = c.bfPat = 2; c.left = c.pat = 5; const seen = []; while (c.st === 'ready' && c.teases < 6) { TI.dbg.dodge(false); seen.push([c.lastLine, c.bf.lastLine, c.bf.emoK]) } return { seen, done: c.done, pen: TI.S.money.pen.clean, kick: !!TI.S.kick, ded: TI.calcResult().slip.exp.filter(d => d.yen > 0).map(d => d.label) } }, [FRESH, RDY])
  const warn = r.seen.find(s => s[2] === 'anger')
  expect(r.done === 'broke' && r.pen === 1 && warn && /次やったら/.test(warn[1]) && /彼女/.test(r.seen.at(-1)[1]) && r.ded.includes('クリーニング代'), r); return r.seen.map(s => s[1])
})
await t('カップル: 二人分を先払い（1,000円）。彼氏の限界の合図で渡すと「ちょうどいい」＝行列が全員買う', async () => {
  const r = await ev(p, ([F, R]) => { eval(F); TI.dbg.skipTo(8); eval(R); const c = TI.CUR; c.bfLeft = c.bfPat = 2; c.left = c.pat = 5; const paid = TI.S.money.paid; TI.dbg.dodge(false); TI.dbg.dodge(false); const q = TI.dbg.crowd(); TI.dbg.give(); TI.dbg.step(60); return { paid, n: c.n, q, done: c.done, bought: TI.S.money.buyers, star: TI.S.money.stars.at(-1) } }, [FRESH, RDY])
  expect(r.done === 'given' && r.paid === 2 && r.n === 2 && r.bought === r.q && r.q >= 2 && r.star === 5, r); return r
})
const breakAt = (i, setup = '') => ev(p, ([F, R, i, setup]) => { eval(F); TI.dbg.skipTo(i); eval(R); const c = TI.CUR; eval(setup); c.left = 0; if (c.bf) c.bfLeft = 9; const sign0 = 0; TI.dbg.dodge(false); TI.dbg.step(60); return { k: c.k, done: c.done, pen: { ...TI.S.money.pen }, kick: TI.S.lastKick, sign: TI.S.mode && document.querySelector('canvas') && 0, ded: TI.calcResult().slip.exp.filter(d => d.yen > 0).map(d => d.label + d.yen) } }, [FRESH, RDY, i, setup])
await t('キレた時のマイナス: ヤンキーは屋台を蹴って看板が落ちる「看板の修理代」', async () => { const r = await breakAt(3); const fell = await ev(p, () => TI.signVisible()); expect(r.done === 'broke' && r.pen.sign === 1 && fell && r.ded.some(d => /看板の修理代2000/.test(d)) && r.ded.some(d => /返金500/.test(d)), { r, fell }); return r.ded })
await t('キレた時のマイナス: 子どもが泣くとお母さんが来てクレーム「おわびのアイスもう1個」', async () => { const r = await breakAt(1); const mom = await ev(p, () => !!(TI.CUR && TI.CUR.mom) || TI.LINE.length >= 0 && [...document.querySelectorAll('#fx .sb')].some(e => /うちの子/.test(e.textContent))); expect(r.done === 'broke' && r.pen.mom === 1 && mom && r.ded.some(d => /お母さんのクレーム500/.test(d)), { r, mom }); return r.ded })
await t('キレた時: カップルの彼女は返金（二人分1,000円）＋★1の口コミ。行列の上限が1減り、次の客の我慢も1減る', async () => {
  const r = await breakAt(8); const nx = await ev(p, () => { const cap = TI.dbg.crowdCap(), star1 = TI.S.money.star1; TI.dbg.step(200); let n = 0; while ((!TI.CUR || TI.CUR.st !== 'ready') && n++ < 400) TI.dbg.step(1); TI.CUR.ph = 'wait'; TI.CUR.pt = 99; TI.dbg.step(90); return { k: TI.CUR.k, pat: TI.CUR.pat, base: TI.D.KINDS[TI.CUR.k].pat, wary: !!TI.CUR.wary, cap, star1, refund: TI.S.money.refund } })
  expect(nx.star1 === 1 && nx.cap === 9 && nx.refund === 2 && r.ded.some(d => /返金1000/.test(d)) && nx.k === 'granny' && nx.pat === nx.base - 1 && nx.wary, { r, nx }); return { ded: r.ded, next: nx }
})
await t('キレた時のマイナス: 千手観音は千手ビンタで店員が吹っ飛ぶ「治療費」', async () => { const r = await breakAt(6); expect(r.done === 'broke' && r.pen.heal === 1 && r.kick === 'fly' && r.ded.some(d => /治療費3000/.test(d)), r); return r.ded })
await t('経費の行が多すぎる時は「そのほかの出費」にまとめて紙に収める', async () => { const r = await ev(p, () => { Object.assign(TI.S.money, { broke: 5, refund: 5, pen: { sign: 1, mom: 1, heal: 1, clean: 1 } }); TI.S.incident = true; const d = TI.calcResult().slip.exp.filter(x => x.yen > 0); TI.S.incident = false; return d.map(x => x.label) }); expect(r.length <= 5 && r.includes('そのほかの出費'), r); return r })

const KEN = `TI.dbg.start(100 + SEED); TI.dbg.pause(true); TI.S.tut = -1; TI.dbg.skipTo(11); { let n = 0; while (TI.CUR.st !== 'ready' && n++ < 400) TI.dbg.tick(1) }`
await t('拳法家（11人目）: 構えから8〜12発・毎発ちがう場所・毎発の合図（肩・拳の光）・5か所すべてを狙う（30回）', async () => {
  const r = await ev(p, js => {
    const lens = [], aims = new Set(); let repeat = 0, tellOk = 0, chase = 0, total = 0, fist = []
    for (let k = 0; k < 30; k++) {
      eval(js.replace('SEED', k)); const cu = TI.CUR
      const log = TI.dbg.barrage(14)
      lens.push(cu.bN); if (log.length === cu.bN) tellOk++
      for (let i = 0; i < log.length; i++) { aims.add(log[i]); if (i && log[i] === log[i - 1]) repeat++ }
      fist.push(+cu.pdur.toFixed(3))
    }
    return { min: Math.min(...lens), max: Math.max(...lens), repeat, tellOk, aims: [...aims].sort().join(''), fist: [Math.min(...fist), Math.max(...fist)] }
  }, KEN)
  expect(r.min >= 8 && r.max <= 12 && r.repeat === 0 && r.tellOk === 30 && r.aims === 'CDLRU' && r.fist[0] >= 0.3 && r.fist[1] <= 0.4, r); return r
})
await t('拳法家: 1発ごとに肩が沈む合図と拳の光が出る（毎発 tellN が増え、光る板が見える）', async () => {
  const r = await ev(p, js => {
    eval(js.replace('SEED', 1)); const cu = TI.CUR; const seen = [], glow = []; let last = -1, w = 0
    for (let i = 0; i < 4000 && TI.CUR === cu && cu.ph !== 'back' && cu.st === 'ready'; i++) {
      if (cu.ph === 'bar') { if (cu.bI !== last) { last = cu.bI; w = 0; seen.push([cu.bI, cu.tellN, +cu.tell.toFixed(2)]) } if (++w === 14 && cu.aim.includes(TI.S.spot)) TI.dbg.move(TI.dbg.dodgeDir()); if (w === 6) glow.push(cu.c.fistG.visible) }
      TI.dbg.tick(1)
    }
    return { seen: seen.length, ok: seen.every(([i, t, tell]) => t === i + 1 && tell > 0.2), glow: glow.length && glow.every(Boolean), aura: typeof cu.c.aura }
  }, KEN)
  expect(r.seen >= 8 && r.ok && r.glow, r); return r
})
await t('拳法家: 全部かわすと「全部かわした！」・行列が一気に5人増え、限界の合図→渡すと行列が全員買う', async () => {
  const r = await ev(p, js => {
    eval(js.replace('SEED', 2)); const cu = TI.CUR, q0 = TI.dbg.crowd(); TI.dbg.barrage(14); TI.dbg.step(30)
    const q1 = TI.dbg.crowd(), c1 = TI.dbg.cust(), say = TI.dbg.txtLog().filter(x => x.ch === 'ono').map(x => x.text + '|' + x.sub)
    const b0 = TI.S.money.buyers; TI.dbg.give(); TI.dbg.step(60)
    return { q0, q1, teases: c1.teases, emo: c1.emo, say, bought: TI.S.money.buyers - b0, star: TI.S.money.stars.at(-1), stolen: TI.S.money.stolen }
  }, KEN)
  expect(r.q0 === 0 && r.q1 === 5 && r.teases === 1 && r.emo === 'anger' && r.say.some(x => x.startsWith('全部かわした！|行列 5人')) && r.bought === 5 && r.star === 5 && r.stolen === 0, r); return r
})
await t('拳法家: 1発でも当たれば取られる。取られてもお金は減らない', async () => {
  const r = await ev(p, js => {
    eval(js.replace('SEED', 3)); const cu = TI.CUR; TI.dbg.addCrowd(3); const net0 = TI.calcResult().net; let last = -1, w = 0
    for (let i = 0; i < 4000 && TI.CUR === cu && cu.st === 'ready'; i++) {
      if (cu.ph === 'bar') { if (cu.bI !== last) { last = cu.bI; w = 0; if (cu.bI === 3) TI.dbg.set({ spot: cu.aim[0], spotT: 1 }) } if (cu.bI !== 3 && ++w === 14 && cu.aim.includes(TI.S.spot)) TI.dbg.move(TI.dbg.dodgeDir()) }
      TI.dbg.tick(1)
    }
    TI.dbg.step(10)
    return { done: cu.done, hits: cu.aimLog.length, net0, net1: TI.calcResult().net, refund: TI.S.money.refund, stolen: TI.S.money.stolen, star: TI.S.money.stars.at(-1) }
  }, KEN)
  expect(r.done === 'stolen' && r.hits === 4 && r.net0 === r.net1 && r.refund === 0 && r.stolen === 1 && r.star === 3, r); return r
})
await t('拳法家: 反応0.25秒の人はかわせる（5回中5回）・0.47秒の人は取られる', async () => {
  const r = await ev(p, js => { const run = rt => { let ok = 0; for (let k = 0; k < 5; k++) { eval(js.replace('SEED', 10 + k)); const cu = TI.CUR; TI.dbg.barrage(rt); if (cu.st === 'ready' && cu.teases === 1) ok++ } return ok }; return { fast: run(15), slow: run(28) } }, KEN)
  expect(r.fast === 5 && r.slow <= 1, r); return r
})
await t('拳法家: 来た瞬間に劇画の画面（白黒寄りの高コントラスト・網点・集中線・BGM切替）。帰ったら元に戻る', async () => {
  await ev(p, () => { TI.dbg.start(50); TI.dbg.pause(true); TI.S.tut = -1; TI.dbg.skipTo(10) }); await p.waitForTimeout(600)
  const before = await ev(p, () => { return { gk: document.body.classList.contains('gk'), want: TI.Snd.want, filter: getComputedStyle(document.querySelector('#gl')).filter } })
  await ev(p, () => { TI.dbg.skipTo(11); let n = 0; while (TI.CUR.st !== 'ready' && n++ < 400) TI.dbg.tick(1); TI.dbg.tick(60) }); await p.waitForTimeout(500)
  const on = await ev(p, () => ({ gk: document.body.classList.contains('gk'), want: TI.Snd.want, filter: getComputedStyle(document.querySelector('#gl')).filter, fx: +getComputedStyle(document.querySelector('#gkFx')).opacity, layers: [...document.querySelectorAll('#gkFx i')].map(i => i.className).join(), gkK: +TI.S.gkK.toFixed(2), ono: TI.dbg.txtLog().map(x => x.text), played: TI.Snd.played.gkIn || 0 }))
  await ev(p, () => { TI.dbg.give(); TI.dbg.tick(60 * 4) }); await p.waitForTimeout(600)
  const off = await ev(p, () => ({ gk: document.body.classList.contains('gk'), want: TI.Snd.want, filter: getComputedStyle(document.querySelector('#gl')).filter, fx: +getComputedStyle(document.querySelector('#gkFx')).opacity, gkK: +TI.S.gkK.toFixed(2), next: TI.CUR && TI.CUR.k }))
  expect(!before.gk && !/contrast\(1\.8\)/.test(before.filter) && on.gk && on.want === 'gk' && /contrast/.test(on.filter) && /grayscale/.test(on.filter) && on.fx === 1 && on.layers === 'dots,rays,grain' && on.gkK > 0.9 && on.ono.includes('ゴゴゴ') && on.played >= 1 && !off.gk && off.want !== 'gk' && off.filter === 'none' && off.fx === 0 && off.gkK < 0.2 && off.next === 'president', { before, on, off }); return { on: on.filter, off: off.want }
})
await t('拳法家: 素材は Kenney のモデル（箱と球の人物ではない）。大統領より背が高い', async () => {
  const r = await ev(p, js => { eval(js.replace('SEED', 4)); const c = TI.CUR.c; let skinned = 0; c.root.traverse(m => { if (m.isSkinnedMesh) skinned++ }); return { name: c.name, skinned, h: c.h, pres: TI.D.KINDS.president.h, arms: c.armL && c.armR ? 2 : 0 } }, KEN)
  expect(/^male-/.test(r.name) && r.skinned >= 1 && r.h > r.pres && r.arms === 2, r); return r
})

await t('大統領は手が速い（構え・伸ばす・手を出すまでがふつうの客より短い）', async () => { const r = await ev(p, () => { const K = TI.D.KINDS; return [K.president.wind < K.normal.wind, K.president.lunge < K.normal.lunge, K.president.reach[1] < K.normal.reach[1]] }); expect(r.every(Boolean), r) })
await t('大統領: ボディガードが「すぐ渡せよ？」→ 1回で渡すと閉店（シャッター・以後の売上なし・日報のハンコも閉店）', async () => {
  const r = await ev(p, () => { TI.dbg.start(2); TI.dbg.pause(true); TI.S.tut = -1; TI.dbg.skipTo(12); let n = 0; while (TI.CUR.st !== 'ready' && n++ < 400) TI.dbg.step(1); TI.dbg.addCrowd(5); n = 0; while (!document.querySelector('#fx .sb.guard') && n++ < 240) TI.dbg.step(1); const b = [...document.querySelectorAll('#fx .sb.guard')].map(e => e.textContent).join('|'); const boss = document.querySelector('#vignette').classList.contains('boss'); TI.dbg.give(); TI.dbg.step(60 * 3); const shutter = document.querySelector('#shutter').style.height; TI.dbg.step(60 * 5); return { b, boss, closed: TI.S.closed, shutter, mode: TI.S.mode, last: TI.S.money.last, bulk: TI.S.money.bulk } })
  await p.waitForFunction(() => TI.S.mode === 'result', null, { timeout: 5000 }).catch(() => {})
  const r2 = await ev(p, () => ({ mode: TI.S.mode, stamp: TI.S.result && TI.S.result.rank.st.ja, sales: TI.S.result && TI.S.result.slip.sales.map(d => d.label + d.yen), exp: TI.S.result && TI.S.result.slip.exp.reduce((a, x) => a + x.yen, 0) }))
  expect(/すぐ渡せよ/.test(r.b) && r.boss && r.closed && r.shutter === '100%' && r.last === 0 && r.bulk === 0 && r2.mode === 'result' && r2.stamp === '閉店' && r2.sales.some(d => /営業停止0/.test(d)) && r2.exp === 0, { r, r2 }); return r2
})
const presReady = `TI.dbg.start(2); TI.dbg.pause(true); TI.S.tut = -1; TI.dbg.skipTo(12); let n = 0; while (TI.CUR.st !== 'ready' && n++ < 400) TI.dbg.step(1)`
await t('大統領: 3回以上かわしてから渡すと大口注文5,000円。ガードの脅しは回数で変わる', async () => {
  const r = await ev(p, js => { eval(js); const g = []; for (let k = 0; k < 4; k++) { TI.dbg.dodge(false); g.push([...document.querySelectorAll('#fx .sb.guard')].map(e => e.textContent).join('')) } TI.dbg.give(); TI.dbg.step(30); return { g, bulk: TI.S.money.bulk, closed: TI.S.closed, row: TI.calcResult().slip.sales.map(x => x.label + x.yen) } }, presReady)
  expect(r.bulk === 5000 && !r.closed && new Set(r.g).size >= 3 && r.row.some(x => /大口注文5000/.test(x)), r); return r
})
await t('大統領: 普通に渡した後の閉店間際、残った行列が全員買う（ラストオーダー）', async () => {
  const r = await ev(p, js => { eval(js); TI.dbg.addCrowd(8); TI.dbg.dodge(false); const q = TI.dbg.crowd(); TI.dbg.give(); TI.dbg.step(30); const b1 = TI.S.money.buyers; TI.dbg.step(60 * 6); return { q, b1, buyers: TI.S.money.buyers, last: TI.S.money.last, left: TI.dbg.crowd() } }, presReady)
  expect(r.last > 0 && r.buyers === r.b1 + r.last && r.left === 0, r); return r
})
await t('大統領: 遊びすぎると国際問題', async () => {
  const r = await ev(p, js => { eval(js); for (let k = 0; k < 8 && TI.CUR.st === 'ready'; k++) TI.dbg.dodge(false); TI.dbg.step(60 * 6); return { inc: TI.S.incident, closed: TI.S.closed, mode: TI.S.mode, refund: TI.S.money.refund, last: TI.S.money.last } }, presReady)
  await p.waitForFunction(() => TI.S.mode === 'result', null, { timeout: 5000 }).catch(() => {})
  const r2 = await ev(p, () => TI.S.result && TI.S.result.slip.exp.map(d => d.label + d.note))
  expect(r.inc && !r.closed && r.refund === 1 && r.last === 0 && r2 && r2.some(d => /国際問題/.test(d)) && r2.some(d => /返金/.test(d)), { r, r2 }); return r2
})
await t('音: BGM（通常・大統領）と効果音が呼ばれている（鳴らさず回数で）', async () => { const r = await ev(p, () => ({ calls: window.__soundCalls || 0, played: TI.Snd.played })); expect(r.calls > 0 && r.played.bell > 0 && r.played.whiff > 0 && r.played.grab > 0 && r.played.fanfare > 0 && r.played.shutter > 0, r); return Object.keys(r.played).length })
await t('日報: ハンコ・利益・Xの本文（利益・#1日だけ職場体験・公開URL）。基本給・時給の行は無い', async () => {
  await ev(p, () => { TI.dbg.reveal(); TI.dbg.step(10) })
  const r = await ev(p, () => { const sl = TI.S.result.slip; return { mode: TI.S.mode, vis: !document.querySelector('#vResult').hidden, x: TI.xPost(), btn: document.querySelector('#rBtns1').classList.contains('on'), net: TI.S.result.net, keys: Object.keys(sl), labels: [...sl.sales, ...sl.exp, ...sl.stats].map(x => x.label).join('|') } })
  expect(r.mode === 'result' && r.vis && r.btn && /x\.com\/intent\/post/.test(r.x.href) && r.x.text.includes('利益') && !r.x.text.includes('手取り') && r.x.text.includes('#1日だけ職場体験') && r.x.url === 'https://tom3games.github.io/job-turkish-ice/' && !r.keys.includes('wage') && !r.keys.includes('pay') && !/基本給|時給|給料|チップ/.test(r.labels) && /行列の最長/.test(r.labels) && /★の評価/.test(r.labels), r); return r.x.text
})
await t('日報の絵が描けている（輝度の散らばり）', async () => { const v = await variance(p, '#slip'); expect(v > 500, v); return v })
await t('ほかのバカゲー: 4本（居酒屋・交通誘導・おなら・袋詰め）', async () => { await p.click('#bMore'); const r = await ev(p, () => [...document.querySelectorAll('#moreL a')].map(a => a.href.split('/').at(-2))); await p.click('#bMoreX'); expect(r.length === 4 && ['job-izakaya', 'job-traffic', 'elevator-fart', 'bag-it-up'].every(s => r.includes(s)), r); return r })
await t('英語に切り替え: 日報・ボタン・Xの本文が英語', async () => { await p.click('#bLang'); await p.click('#langMenu [data-l="en"]'); const r = await ev(p, () => ({ again: document.querySelector('#bAgain').textContent, share: TI.xPost().text, ded: TI.S.result.slip.exp.map(d => d.label)[0] })); await p.click('#bLang'); await p.click('#langMenu [data-l="ja"]'); expect(r.again === 'Again' && /Profit/.test(r.share) && r.ded === 'Refunds', r); return r })
await t('もう一回: 状態が初期化される', async () => { await p.click('#bAgain'); const r = await ev(p, () => ({ mode: TI.S.mode, ci: TI.S.ci, m: TI.S.money, gk: document.body.classList.contains('gk'), closed: TI.S.closed, inc: TI.S.incident, line: TI.LINE.length, shut: document.querySelector('#shutter').style.height })); expect(r.mode === 'play' && r.ci === 0 && r.m.paid === 0 && r.m.buyers === 0 && r.m.stars.length === 0 && !r.gk && !r.closed && !r.inc && r.line === 3 && (r.shut === '0px' || r.shut === '0'), r); return r })
await p.addScriptTag({ path: ROOT + '/bot.js' })
const day = (o, seed) => ev(p, ([o, seed]) => { TI.dbg.start(seed); TI.dbg.pause(true); TI.S.tut = -1; TIBot.run(60 * 400, o); TI.dbg.tick(500); const r = TI.calcResult(); return { net: r.net, stamp: r.rank.st.ja.replace('\n', ''), m: TI.S.money, mode: TI.S.mode } }, [o, seed])
const D = {}
await t('自動プレイ: 上手い人（手が伸びたら0.2〜0.27秒で空いた場所へ、限界の合図で渡す）', async () => { const r = D.skill = await day({ rt: [12, 16], give: 'skill' }, 7); expect(r.stamp === '看板職人' && r.m.stolen <= 1 && r.m.broke === 0, r); return r })
await t('自動プレイ: すぐ渡す人は大統領で閉店', async () => { const r = D.quick = await day({ give: 'quick' }, 7); expect(r.stamp === '閉店' && r.m.buyers === 0 && r.m.bulk === 0 && r.m.refund === 0, r); return r })
await t('自動プレイ: 遊びすぎる人は泣かせまくってクビ', async () => { const r = D.greedy = await day({ rt: [12, 16], give: 'greedy' }, 7); expect(r.stamp === 'クビ' && r.m.broke >= 8, r); return r })
await t('自動プレイ: 十字キーを連打し続ける人は行列が育たずクビ', async () => { const r = D.spam = await day({ spam: 5 }, 7); expect(r.stamp === 'クビ' && r.m.buyers === 0, r); return r })
await t('自動プレイ: 何もしない通しは最低のハンコ（クビ）。全員に取られても利益は7,000円（アイス代14杯）', async () => { const r = D.nothing = await day({ nothing: true }, 7); expect(r.stamp === 'クビ' && r.m.teases === 0 && r.m.stolen === 13 && r.net === 7000 && r.m.refund === 0, r); return r })
await t('利益が 上手い > ふつう > 遊びすぎ・連打・何もしない・すぐ渡す で分かれる', async () => { const avg = D.avg = await day({ rt: [12, 24], give: 'random' }, 8); const o = { skill: D.skill.net, avg: avg.net, greedy: D.greedy.net, spam: D.spam.net, nothing: D.nothing.net, quick: D.quick.net }; expect(D.skill.net > avg.net && avg.net > Math.max(D.greedy.net, D.spam.net, D.nothing.net, D.quick.net) && D.skill.net - Math.max(D.greedy.net, D.nothing.net, D.spam.net) > 15000, o); return o })
for (const [name, o] of [['上手い人', { rt: [12, 16], give: 'skill' }], ['遊びすぎ', { rt: [12, 16], give: 'greedy' }], ['ふつう', { rt: [12, 24], give: 'random' }]]) {
  await t(`文字は同時に2つまで・読める時間（0.9秒＋1字0.09秒）以上・一言は12字前後まで（${name}の1日）`, async () => {
    const r = await ev(p, o => {
      TI.dbg.start(7); TI.dbg.pause(true); store: { try { localStorage.removeItem('ti.tut') } catch (e) {} } TI.S.tut = 0
      let max = 0, at = null, perCust = {}
      for (let i = 0; i < 60 * 400 && TI.S.mode === 'play'; i++) { TIBot.tick(o); TI.dbg.tick(1); const n = TI.dbg.texts(); if (n > max) { max = n; at = [...document.querySelectorAll('#fx > *')].map(e => e.textContent).concat(document.querySelector('#hint').hidden ? [] : [document.querySelector('#hint').textContent]) } const k = TI.S.ci; perCust[k] = Math.max(perCust[k] || 0, n) }
      const log = TI.dbg.txtLog(), short = log.filter(x => x.shown != null && x.shown < x.min - 0.02), long = log.filter(x => x.ch === 'sb' && [...x.text].length > 13)
      return { max, at, perCust, n: log.length, short: short.map(x => x.text + ':' + x.shown + '/' + x.min + ' p' + x.prio), long: long.map(x => x.text) }
    }, o)
    expect(r.max <= 2 && r.short.length <= Math.ceil(r.n * 0.05) && !r.long.length && r.n > 20, r); return { max: r.max, items: r.n, cutShort: r.short.length, perCust: Object.values(r.perCust).join('') }
  })
}
await t('画面をスワイプしても動かせる（上・左）', async () => { const r = await ev(p, () => { TI.dbg.start(3); TI.dbg.pause(true); TI.S.tut = -1; let n = 0; while (TI.CUR.st !== 'ready' && n++ < 300) TI.dbg.step(1); const c = document.querySelector('#gl'), sw = (x0, y0, x1, y1) => { c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x0, clientY: y0 })); window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x1, clientY: y1 })) }; sw(200, 400, 200, 330); const a = TI.S.spot; sw(200, 400, 120, 405); return [a, TI.S.spot] }); expect(r[0] === 'U' && r[1] === 'L', r); return r })
await t('キーボード: 左にある時に→で真ん中、↑で上、Spaceで渡す', async () => { await p.keyboard.press('ArrowRight'); const a = await ev(p, () => { TI.dbg.step(5); return TI.S.spot }); await p.keyboard.press('ArrowUp'); const b = await ev(p, () => { TI.dbg.step(5); return TI.S.spot }); await p.keyboard.press('Space'); const c = await ev(p, () => { TI.dbg.step(30); return TI.dbg.cust().done }); expect(a === 'C' && b === 'U' && c === 'given', [a, b, c]); return [a, b, c] })
await t('ここまでエラーなし', async () => { expect(p.errs.length === 0, p.errs.join('|')) })
await p.close()

// ---- 6サイズ × 全画面で一画面に収まる
for (const [w, h, name] of SIZES) {
  const q = await open(browser, { viewport: { width: w, height: h }, hasTouch: w < 1000, isMobile: w < 1000 })
  const views = {}
  views.title = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-title.png` })
  await q.click('#bHow'); views.how = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-how.png` }); await q.click('#bHowBack')
  if (await q.isVisible('#bMoreT')) { await q.click('#bMoreT'); views.more = await fit(q); await q.click('#bMoreX') }
  await q.click('#bStart'); await q.waitForTimeout(150)
  await q.evaluate(() => { TI.dbg.pause(true); let n = 0; while (TI.CUR.st !== 'ready' && n++ < 300) TI.dbg.step(1); TI.dbg.toLunge(); TI.dbg.step(2) })
  views.play = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-play.png` })
  await t(`チュートリアルの案内とボタンが重ならない ${name}`, async () => { const r = await q.evaluate(() => { const a = document.querySelector('#hint').getBoundingClientRect(), o = []; if (document.querySelector('#hint').hidden) return ['hidden']; for (const s of ['#dpad', '#bGive', '#corner']) { const b = document.querySelector(s).getBoundingClientRect(); if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) o.push(s) } return o }); expect(!r.length, r.join()) })
  await t(`十字キーと渡すボタンが重ならず、画面の内側 ${name}`, async () => { const r = await q.evaluate(() => { const a = document.querySelector('#dpad').getBoundingClientRect(), b = document.querySelector('#bGive').getBoundingClientRect(); return { hit: a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top, gap: Math.round(b.left - a.right), inside: a.left >= 0 && b.right <= innerWidth && a.bottom <= innerHeight && b.bottom <= innerHeight } }); expect(!r.hit && r.inside && r.gap >= 12, r); return r.gap })
  await q.evaluate(() => { TI.S.tut = -1; TI.dbg.skipTo(11); let n = 0; while (TI.CUR.st !== 'ready' && n++ < 400) TI.dbg.step(1); TI.dbg.addCrowd(5); let m = 0; while (TI.CUR.ph !== 'bar' && m++ < 600) TI.dbg.step(1); TI.dbg.step(10) })
  views.kenpo = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-kenpo.png` })
  await q.evaluate(() => { TI.S.tut = -1; TI.dbg.skipTo(12); let n = 0; while (TI.CUR.st !== 'ready' && n++ < 400) TI.dbg.step(1); TI.dbg.dodge(false); TI.dbg.toLunge(); TI.dbg.step(3) })
  views.pres = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-pres.png` })
  await q.evaluate(() => { TI.dbg.give(); TI.dbg.step(60 * 8) }); await q.waitForFunction(() => TI.S.mode === 'result', null, { timeout: 5000 }).catch(() => {}); await q.evaluate(() => { TI.dbg.reveal(); TI.dbg.step(5) })
  views.result = await fit(q); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-result.png` })
  await t(`日報が画面内に収まり小さすぎない ${name}`, async () => { const r = await q.evaluate(() => { const b = document.querySelector('#slip').getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top), bottom: Math.round(b.bottom), H: innerHeight, mode: TI.S.mode } }); expect(r.mode === 'result' && r.h >= 220 && r.top >= 0 && r.bottom <= r.H, r); return r })
  for (const [v, r] of Object.entries(views)) await t(`一画面に収まる ${name} ${w}x${h} ${v}`, async () => { expect(!r.over.length, r) })
  await t(`${name}: はみ出し・エラーなし`, async () => { const o = await overflow(q); expect(o.sw <= o.W && !o.bad.length && !q.errs.length, JSON.stringify(o) + q.errs.join('|')) })
  await q.close()
}
// ---- 韓国語（2026-12-02）
QS = '?lang=ko'
for (const [w, h, name] of [[360, 640, 'ko360'], [390, 844, 'ko390']]) {
  const q = await open(browser, { viewport: { width: w, height: h }, hasTouch: true, isMobile: true, locale: 'ko-KR' })
  const fitK = async z => { const r = await fit(z); const jt = (await z.evaluate(() => document.body.innerText)).match(/.{0,8}[ぁ-んァ-ヶ一-龠「」（）].{0,8}/g); if (jt) r.kana = jt.slice(0, 3); return r }
  const views = {}
  views.title = await fitK(q); await q.screenshot({ path: `${ROOT}/shots/ko-${name}-title.png` })
  await q.click('#bHow'); views.how = await fitK(q); await q.screenshot({ path: `${ROOT}/shots/ko-${name}-how.png` }); await q.click('#bHowBack')
  if (await q.isVisible('#bMoreT')) { await q.click('#bMoreT'); views.more = await fitK(q); await q.click('#bMoreX') }
  await q.click('#bStart'); await q.waitForTimeout(150)
  await q.evaluate(() => { TI.dbg.pause(true); let n = 0; while (TI.CUR.st !== 'ready' && n++ < 300) TI.dbg.step(1); TI.dbg.toLunge(); TI.dbg.step(2) })
  views.play = await fitK(q); await q.screenshot({ path: `${ROOT}/shots/ko-${name}-play.png` })
  await t(`韓国語 チュートリアルの案内とボタンが重ならない ${name}`, async () => { const r = await q.evaluate(() => { const a = document.querySelector('#hint').getBoundingClientRect(), o = []; if (document.querySelector('#hint').hidden) return ['hidden']; for (const s of ['#dpad', '#bGive', '#corner']) { const b = document.querySelector(s).getBoundingClientRect(); if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) o.push(s) } return o }); expect(!r.length, r.join()) })
  await t(`韓国語 十字キーと渡すボタンが重ならず、画面の内側 ${name}`, async () => { const r = await q.evaluate(() => { const a = document.querySelector('#dpad').getBoundingClientRect(), b = document.querySelector('#bGive').getBoundingClientRect(); return { hit: a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top, gap: Math.round(b.left - a.right), inside: a.left >= 0 && b.right <= innerWidth && a.bottom <= innerHeight && b.bottom <= innerHeight } }); expect(!r.hit && r.inside && r.gap >= 12, r); return r.gap })
  await q.evaluate(() => { TI.S.tut = -1; TI.dbg.skipTo(11); let n = 0; while (TI.CUR.st !== 'ready' && n++ < 400) TI.dbg.step(1); TI.dbg.addCrowd(5); let m = 0; while (TI.CUR.ph !== 'bar' && m++ < 600) TI.dbg.step(1); TI.dbg.step(10) })
  views.kenpo = await fitK(q); await q.screenshot({ path: `${ROOT}/shots/ko-${name}-kenpo.png` })
  await q.evaluate(() => { TI.S.tut = -1; TI.dbg.skipTo(12); let n = 0; while (TI.CUR.st !== 'ready' && n++ < 400) TI.dbg.step(1); TI.dbg.dodge(false); TI.dbg.toLunge(); TI.dbg.step(3) })
  views.pres = await fitK(q); await q.screenshot({ path: `${ROOT}/shots/ko-${name}-pres.png` })
  await q.evaluate(() => { TI.dbg.give(); TI.dbg.step(60 * 8) }); await q.waitForFunction(() => TI.S.mode === 'result', null, { timeout: 5000 }).catch(() => {}); await q.evaluate(() => { TI.dbg.reveal(); TI.dbg.step(5) })
  views.result = await fitK(q); await q.screenshot({ path: `${ROOT}/shots/ko-${name}-result.png` })
  await t(`韓国語 日報が画面内に収まり小さすぎない ${name}`, async () => { const r = await q.evaluate(() => { const b = document.querySelector('#slip').getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top), bottom: Math.round(b.bottom), H: innerHeight, mode: TI.S.mode } }); expect(r.mode === 'result' && r.h >= 220 && r.top >= 0 && r.bottom <= r.H, r); return r })
  for (const [v, r] of Object.entries(views)) await t(`韓国語 一画面に収まる ${name} ${w}x${h} ${v}`, async () => { expect(!r.kana && !r.over.length, r) })
  await t(`韓国語 ${name}: はみ出し・エラーなし`, async () => { const o = await overflow(q); expect(o.sw <= o.W && !o.bad.length && !q.errs.length, JSON.stringify(o) + q.errs.join('|')) })
  await q.close()
}
QS = ''
await t('韓国語: 言語ボタンで3つから選べる・外を押すと閉じる・ko-KR は韓国語・en は英語・辞書に抜けなし', async () => {
  QS = '?lang=ko'; const q = await open(browser, { locale: 'ja-JP' }); QS = ''
  const l0 = await q.evaluate(() => [document.documentElement.lang, document.querySelector('#langTxt').textContent, document.querySelector('#bStart').textContent.trim(), window.JTKO_MISS.slice(0, 5)])
  const seq = []
  for (const l of ['ja', 'en', 'ko']) { await q.click('#bLang'); const o = await q.evaluate(() => !document.querySelector('#langMenu').hidden); await q.click(`#langMenu [data-l="${l}"]`); seq.push(await q.evaluate(() => document.documentElement.lang) + (o ? '' : '-menu-not-open')) }
  await q.click('#bLang'); await q.click('#bStart'); const c = await q.evaluate(() => [document.querySelector('#langMenu').hidden, TI.S.mode === 'title'])
  await q.close()
  const a = await open(browser, { locale: 'ko-KR' }), b = await open(browser, { locale: 'en-US' })
  const r = [await a.evaluate(() => document.documentElement.lang), await b.evaluate(() => document.documentElement.lang)]; await a.close(); await b.close()
  expect(l0[0] === 'ko' && l0[1] === '한국' && l0[2] === '출근한다' && l0[3].length === 0 && seq.join() === 'ja,en,ko' && c[0] && c[1] && r.join() === 'ko,en', JSON.stringify([l0, seq, c, r]))
})
await t('韓国語: 1日を通して日報・ハンコ・Xの本文・ほかのバカゲーにかな漢字が残らない', async () => {
  QS = '?lang=ko'; const q = await open(browser, { viewport: { width: 360, height: 640 }, locale: 'ko-KR' }); QS = ''
  await q.addScriptTag({ path: ROOT + '/bot.js' })
  const r = await q.evaluate(() => { TI.dbg.start(7); TI.dbg.pause(true); TI.S.tut = -1; TIBot.run(60 * 400, { rt: [12, 16], give: 'good' }); TI.dbg.tick(500); return { mode: TI.S.mode, stamp: TI.S.result && TI.S.result.rank.st.ko, share: TI.xPost().text, slip: JSON.stringify(TI.S.result.slip).slice(0, 4000) } })
  const more = await q.evaluate(() => TI.D.others.map(g => g.ko + ' ' + g.dk).join(' '))   // 札のボタンは本人の指示で隠してあるので、データで見る
  const body = await q.evaluate(() => document.body.innerText)
  await q.screenshot({ path: ROOT + '/shots/ko-report.png' }); await q.close()
  const bad = (r.share + r.slip + more + body).match(/.{0,8}[ぁ-んァ-ヶ一-龠「」（）].{0,8}/g)
  expect(/^result/.test(r.mode) && /[가-힣]/.test(r.share) && !bad, JSON.stringify([r.mode, r.share, (bad || []).slice(0, 3)]))
})
await browser.close()
// ---- WebKit（iPhone 相当）
const wb = await webkit.launch(), wp = await open(wb, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
await t('WebKit: 2本指の touchmove を止める', async () => {
  const r = await wp.evaluate(() => { const e = new Event('touchmove', { cancelable: true, bubbles: true }); Object.defineProperty(e, 'touches', { value: [{}, {}] }); document.body.dispatchEvent(e); return e.defaultPrevented })
  expect(r, r)
})
await t('WebKit: タップで出勤→十字キーでかわす→渡す→明細まで', async () => {
  await wp.tap('#bStart'); await wp.waitForTimeout(200)
  const d = await wp.evaluate(() => { TI.dbg.pause(true); TI.S.tut = -1; let n = 0; while (TI.CUR.st !== 'ready' && n++ < 300) TI.dbg.step(1); TI.dbg.toLunge(); TI.dbg.step(1); return TI.dbg.dodgeDir() })
  await wp.tap('#d' + d)
  const r = await wp.evaluate(() => { TI.dbg.resolve(); TI.dbg.step(20); TI.dbg.give(); TI.dbg.step(30); const c = TI.dbg.cust(); TI.dbg.end(); TI.dbg.step(200); return c })
  await wp.waitForFunction(() => TI.S.mode === 'result', null, { timeout: 5000 }).catch(() => {})
  const m = await wp.evaluate(() => TI.S.mode)
  expect(r.done === 'given' && r.teases === 1 && m === 'result', { r, m, d }); return m
})
await t('WebKit 韓国語: 出勤→かわす→渡す→日報まで・かな漢字が残らない', async () => {
  QS = '?lang=ko'; const kq = await open(wb, { isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'ko-KR' }); QS = ''
  await kq.tap('#bStart'); await kq.waitForTimeout(200)
  await kq.evaluate(() => { TI.dbg.pause(true); TI.S.tut = -1; let n = 0; while (TI.CUR.st !== 'ready' && n++ < 300) TI.dbg.step(1); TI.dbg.toLunge(); TI.dbg.step(1); TI.dbg.resolve(); TI.dbg.step(20); TI.dbg.give(); TI.dbg.step(30); TI.dbg.end(); TI.dbg.step(200) })
  await kq.waitForFunction(() => TI.S.mode === 'result', null, { timeout: 5000 }).catch(() => {})
  await kq.screenshot({ path: ROOT + '/shots/ko-webkit-end.png' })
  const m = (await kq.evaluate(() => document.body.innerText)).match(/.{0,8}[ぁ-んァ-ヶ一-龠「」（）].{0,8}/g)
  expect(!m && kq.errs.length === 0, JSON.stringify([m, kq.errs.slice(0, 2)])); await kq.close()
})
await t('WebKit: エラーなし', async () => { expect(wp.errs.length === 0, wp.errs.join('|')) })
await wb.close()
server.kill()
console.log(results.join('\n'))
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
