// report.js — 「1日だけ職場体験」トルコアイス屋の結果画像「今日の屋台の売上日報」。依存なし（Canvas 2D だけ）。
// payslip.js（給料明細）の紙・帯・ハンコの型を流用。基本給・時給は出さない。1080x1350（X にそのまま貼れる 4:5）。
//   drawReport(canvasOrNull, { lang, no, job, date, sales:[{label,note,yen}], exp:[{label,note,yen}], stats:[{label,value}], boss, comment, stamp, stampK, photo, footer }, theme)
export const REPORT_W = 1080, REPORT_H = 1350
const L = {
  ja: { series: '1日だけ職場体験', title: '今日の屋台の売上日報', name: '担当：体験バイト', sales: '売上', exp: '経費', profit: '今日の利益', totalSales: '売上', totalExp: '経費', boss: 'ひとこと', none: '経費なし' },
  ko: { series: '하루만 직업 체험', title: '오늘의 포장마차 매출 일보', name: '담당: 체험 알바', sales: '매출', exp: '경비', profit: '오늘의 이익', totalSales: '매출', totalExp: '경비', boss: '한마디', none: '경비 없음' },
  en: { series: 'ONE-DAY JOB EXPERIENCE', title: 'DAILY SALES REPORT', name: 'Staff: one-day temp', sales: 'SALES', exp: 'EXPENSES', profit: 'PROFIT TODAY', totalSales: 'Sales', totalExp: 'Expenses', boss: 'says', none: 'No expenses' },
}
const num = n => Math.round(Math.abs(n)).toLocaleString('en-US')
const yen = n => `${n < 0 ? '−' : ''}¥${num(n)}`
const FJ = '"Zen Maru Gothic","Gothic A1","Hiragino Maru Gothic ProN","Hiragino Sans","Apple SD Gothic Neo","Yu Gothic",sans-serif'
const FD = '"Dela Gothic One","Zen Maru Gothic","Gothic A1","Hiragino Sans","Apple SD Gothic Neo",sans-serif'
const MONO = '"Dela Gothic One","Zen Maru Gothic",sans-serif'
function rr(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath() }
function fitText(x, s, maxW, size, font, weight = '900') { let f = size; do { x.font = `${weight} ${f}px ${font}`; if (x.measureText(s).width <= maxW) break; f -= 2 } while (f > 12); return f }
function wrap(x, s, maxW) { const out = []; let line = ''; for (const ch of s.replace(/([\s、。！？!?,.])/g, '$1\u0000').replace(/([^\x00-\x7f가-힣㄰-㆏])/gu, '\u0000$1').replace(/\u0000+/g, '\u0000').replace(/^\u0000|\u0000$/g, '').split('\u0000')) { if (x.measureText(line + ch).width > maxW && line) { out.push(line.trim()); line = ch } else line += ch } if (line.trim()) out.push(line.trim()); return out }

export function totals(d) {
  const sales = (d.sales || []).reduce((a, r) => a + r.yen, 0)
  const exp = (d.exp || []).reduce((a, r) => a + r.yen, 0)
  return { sales, exp, net: sales - exp }
}

export function drawReport(canvas, d, th) {
  const c = canvas || document.createElement('canvas'); c.width = REPORT_W; c.height = REPORT_H
  const x = c.getContext('2d'), T = L[d.lang] || L.ja, W = REPORT_W, H = REPORT_H, tt = totals(d)
  const ink = '#1d1a16', paper = '#fbf6ea', line = 'rgba(29,26,22,.22)'
  // 机（背景）
  x.fillStyle = th.bg; x.fillRect(0, 0, W, H)
  x.fillStyle = 'rgba(255,255,255,.04)'; for (let i = 0; i < 14; i++) x.fillRect(0, i * 100 + 30, W, 3)
  // 紙
  const P = { x: 54, y: 58, w: W - 108, h: H - 116 }
  x.save(); x.translate(W / 2, H / 2); x.rotate(-0.012); x.translate(-W / 2, -H / 2)
  x.fillStyle = 'rgba(0,0,0,.35)'; rr(x, P.x + 8, P.y + 14, P.w, P.h, 10); x.fill()
  x.fillStyle = paper; rr(x, P.x, P.y, P.w, P.h, 10); x.fill()
  // 帯
  x.fillStyle = th.main; x.fillRect(P.x, P.y, P.w, 150)
  x.fillStyle = th.accent; x.fillRect(P.x, P.y + 150, P.w, 8)
  x.textBaseline = 'middle'; x.textAlign = 'left'
  x.font = `900 26px ${FJ}`; const sw = x.measureText(T.series).width + 32
  x.fillStyle = 'rgba(255,255,255,.16)'; rr(x, P.x + 36, P.y + 26, sw, 42, 21); x.fill()
  x.fillStyle = '#fff'; x.fillText(T.series, P.x + 52, P.y + 48)
  x.textAlign = 'right'; x.font = `900 26px ${FJ}`; x.fillStyle = 'rgba(255,255,255,.85)'; x.fillText(`#${d.no}  ${d.job}`, P.x + P.w - 36, P.y + 48)
  x.textAlign = 'left'; x.fillStyle = '#fff'; fitText(x, T.title, P.w - 72, 60, d.lang === 'ja' ? FJ : FD); x.fillText(T.title, P.x + 36, P.y + 108)
  // 担当と日付
  let y = P.y + 205
  x.fillStyle = ink; x.font = `900 32px ${FJ}`; x.fillText(T.name, P.x + 36, y)
  x.textAlign = 'right'; x.font = `700 26px ${FJ}`; x.fillStyle = 'rgba(29,26,22,.7)'; x.fillText(d.date || '', P.x + P.w - 36, y)
  x.strokeStyle = ink; x.lineWidth = 3; x.beginPath(); x.moveTo(P.x + 36, y + 30); x.lineTo(P.x + P.w * 0.55, y + 30); x.stroke()
  const ph = { x: P.x + P.w - 36 - 300, y: y + 52, w: 300, h: 300 }
  y += 70
  const colL = P.x + 36, colR = d.photo ? ph.x - 30 : P.x + P.w - 36
  const head = (label, col) => { x.fillStyle = col; x.fillRect(colL, y - 22, 10, 44); x.textAlign = 'left'; x.font = `900 32px ${FJ}`; x.fillStyle = ink; x.fillText(label, colL + 22, y); y += 50 }
  const row = (label, note, v, neg) => {
    x.textAlign = 'left'; x.fillStyle = ink; fitText(x, label, (colR - colL) * 0.5, 30, FJ); x.fillText(label, colL + 22, y)
    if (note) { const lw = x.measureText(label).width; x.font = `700 22px ${FJ}`; x.fillStyle = 'rgba(29,26,22,.6)'; const room = colR - colL - lw - 230; if (room > 40) { fitText(x, note, room, 22, FJ, '700'); x.fillText(note, colL + 34 + lw, y + 2) } }
    x.textAlign = 'right'; x.font = `32px ${MONO}`; x.fillStyle = neg ? '#c62828' : ink; x.fillText((neg ? '−' : '') + '¥' + num(v), colR, y)
    x.strokeStyle = line; x.lineWidth = 2; x.setLineDash([6, 6]); x.beginPath(); x.moveTo(colL + 22, y + 26); x.lineTo(colR, y + 26); x.stroke(); x.setLineDash([])
    y += 48
  }
  head(T.sales, th.main)
  for (const r of (d.sales || []).slice(0, 3)) row(r.label, r.note, r.yen)
  y += 10
  head(T.exp, '#c62828')
  const exp = (d.exp || []).filter(r => r.yen > 0)
  if (!exp.length) { x.textAlign = 'left'; x.font = `700 28px ${FJ}`; x.fillStyle = 'rgba(29,26,22,.6)'; x.fillText(T.none, colL + 22, y); y += 48 }
  for (const r of exp.slice(0, 5)) row(r.label, r.note, r.yen, true)
  if (d.photo) {
    x.save(); x.translate(ph.x + ph.w / 2, ph.y + ph.h / 2); x.rotate(0.035)
    x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 14; x.shadowOffsetY = 6; x.fillRect(-ph.w / 2 - 12, -ph.h / 2 - 12, ph.w + 24, ph.h + 24); x.shadowColor = 'transparent'
    try { x.drawImage(d.photo, -ph.w / 2, -ph.h / 2, ph.w, ph.h) } catch (e) {}
    x.fillStyle = 'rgba(233,180,76,.75)'; x.fillRect(-60, -ph.h / 2 - 26, 120, 34)
    x.restore()
  }
  // 数字の帯（行列の最長・★の評価・取られた回数）
  const sy = P.y + 790, sh = 84, n = (d.stats || []).length || 1, gap = 14, cw = (P.w - 72 - gap * (n - 1)) / n
  ;(d.stats || []).forEach((st, i) => {
    const sx = P.x + 36 + i * (cw + gap)
    x.fillStyle = '#fff'; x.strokeStyle = ink; x.lineWidth = 3; rr(x, sx, sy, cw, sh, 12); x.fill(); x.stroke()
    x.textAlign = 'center'; x.fillStyle = 'rgba(29,26,22,.65)'; x.font = `700 21px ${FJ}`; x.fillText(st.label, sx + cw / 2, sy + 24)
    x.fillStyle = ink; fitText(x, st.value, cw - 20, 40, FJ); x.fillText(st.value, sx + cw / 2, sy + 58)
  })
  // 利益
  const ny = P.y + 892
  x.fillStyle = th.dark; rr(x, P.x + 36, ny, P.w - 72, 130, 14); x.fill()
  x.textAlign = 'left'; x.fillStyle = th.accent; x.font = `900 30px ${FJ}`; x.fillText(T.profit, P.x + 66, ny + 38)
  x.font = `700 22px ${FJ}`; x.fillStyle = 'rgba(255,255,255,.7)'; x.fillText(`${T.totalSales} ¥${num(tt.sales)}  /  ${T.totalExp} −¥${num(tt.exp)}`, P.x + 66, ny + 100)
  x.textAlign = 'right'; x.fillStyle = tt.net < 0 ? '#ff6b6b' : '#fff'; fitText(x, yen(tt.net), P.w * 0.55, 88, MONO, '400'); x.fillText(yen(tt.net), P.x + P.w - 66, ny + 58)
  // 店主のひとこと
  const by = P.y + 1048
  x.textAlign = 'left'; x.fillStyle = th.main; x.font = `900 26px ${FJ}`; x.fillText(`${d.boss} ${T.boss}`, P.x + 36, by)
  x.fillStyle = '#fff'; x.strokeStyle = ink; x.lineWidth = 3; rr(x, P.x + 36, by + 20, P.w - 72 - 200, 100, 16); x.fill(); x.stroke()
  x.fillStyle = ink; x.font = `900 28px ${FJ}`; const ls = wrap(x, d.comment || '', P.w - 72 - 240).slice(0, 2)
  ls.forEach((s, i) => x.fillText(s, P.x + 58, by + 20 + 50 + (i - (ls.length - 1) / 2) * 38))
  x.textAlign = 'left'; x.font = `700 22px ${FJ}`; x.fillStyle = 'rgba(29,26,22,.5)'; x.fillText(d.footer || '', P.x + 36, P.y + P.h - 26)
  // ハンコ
  const k = d.stampK ?? 1
  if (k > 0 && d.stamp) {
    const sx = P.x + P.w - 130, sy2 = by + 82, sc = 1 + (1 - k) * 1.6
    x.save(); x.translate(sx, sy2); x.rotate(-0.22); x.scale(sc, sc); x.globalAlpha = Math.min(1, k * 1.4)
    x.strokeStyle = '#d32f2f'; x.lineWidth = 9; x.beginPath(); x.arc(0, 0, 88, 0, Math.PI * 2); x.stroke()
    x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 75, 0, Math.PI * 2); x.stroke()
    x.fillStyle = '#d32f2f'; x.textAlign = 'center'; const st = String(d.stamp).split('\n')
    const fs = st.length > 1 ? 38 : 44
    st.forEach((s, i) => { fitText(x, s, 124, fs, FJ); x.fillText(s, 0, (i - (st.length - 1) / 2) * (fs + 6)) })
    x.restore()
  }
  x.restore()
  return c
}
