// 試玩拆解用的範例小遊戲（畫在 canvas 上，玩法和學生要做的 Scratch 遊戲一樣）
const W = 480, H = 360;
const img = src => { const i = new Image(); i.src = src; return i; };
const A = {bug: img('/img/items/bug.webp'), hit: img('/img/items/bug-hit.webp'), apple: img('/img/items/apple.webp'), basket: img('/img/items/basket.webp'),
  ship: img('/img/items/ship.webp'), star: img('/img/items/star.webp'), maze: img('/img/items/maze1.webp'), room: img('/img/items/back-room.webp'), sky: img('/img/items/back-sky.webp')};
const draw = (c, im, x, y, h) => { if (!im.complete || !im.naturalWidth) return; const w = h * im.naturalWidth / im.naturalHeight; c.drawImage(im, x - w / 2, y - h / 2, w, h); };
function hud(c, text) { c.fillStyle = 'rgba(43,34,71,.75)'; c.beginPath(); c.roundRect(8, 8, 8 + c.measureText(text).width + 16, 30, 15); c.fill(); c.fillStyle = '#fff'; c.font = 'bold 16px sans-serif'; c.fillText(text, 20, 29); }
function banner(c, t, sub) { c.fillStyle = 'rgba(43,34,71,.7)'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = 'bold 34px sans-serif'; c.fillText(t, W / 2, H / 2 - 6); c.font = '18px sans-serif'; c.fillText(sub, W / 2, H / 2 + 28); c.textAlign = 'left'; }

export function demo(canvas, game, onEnd) {
  const c = canvas.getContext('2d'); canvas.width = W; canvas.height = H;
  const keys = {}; let raf = 0, stopped = false;
  const kd = e => { if (e.key.startsWith('Arrow')) { keys[e.key] = true; e.preventDefault(); } };
  const ku = e => { keys[e.key] = false; };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
  const pos = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  const end = (t, sub) => { stopped = true; cancelAnimationFrame(raf); banner(c, t, sub); onEnd && onEnd(); };
  let st;
  if (game === 'bug') {
    st = {x: 240, y: 180, score: 0, t0: performance.now(), hitT: 0, dur: 20};
    canvas.onpointerdown = e => { if (stopped) return; const [mx, my] = pos(e); if (Math.hypot(mx - st.x, my - st.y) < 40) { st.score++; st.hitT = performance.now(); setTimeout(() => { st.x = 50 + Math.random() * 380; st.y = 60 + Math.random() * 260; }, 150); } };
    const loop = now => {
      const left = Math.max(0, st.dur - Math.floor((now - st.t0) / 1000));
      c.drawImage(A.room, 0, 0, W, H); draw(c, now - st.hitT < 150 ? A.hit : A.bug, st.x, st.y, 80);
      hud(c, `分數 ${st.score}　時間 ${left}`);
      if (left <= 0) return end('時間到！', `你抓到 ${st.score} 隻 Bug 怪`);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  } else if (game === 'fruit') {
    st = {bx: 240, fx: 100 + Math.random() * 280, fy: 20, score: 0, life: 3, v: 3};
    canvas.onpointermove = e => { if (e.buttons || e.pointerType !== 'mouse') st.bx = pos(e)[0]; };
    const loop = () => {
      if (keys.ArrowLeft) st.bx -= 7; if (keys.ArrowRight) st.bx += 7; st.bx = Math.max(40, Math.min(440, st.bx));
      st.fy += st.v;
      if (st.fy > 300 && st.fy < 340 && Math.abs(st.fx - st.bx) < 50) { st.score++; st.v += 0.2; st.fy = 10; st.fx = 30 + Math.random() * 420; }
      if (st.fy > 370) { st.life--; st.fy = 10; st.fx = 30 + Math.random() * 420; }
      c.drawImage(A.sky, 0, 0, W, H); draw(c, A.apple, st.fx, st.fy, 44); draw(c, A.basket, st.bx, 318, 56);
      hud(c, `分數 ${st.score}　生命 ${'♥'.repeat(st.life)}`);
      if (st.life <= 0) return end('遊戲結束', `你接到 ${st.score} 顆水果`);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  } else if (game === 'maze') {
    // 牆的位置和學生的迷宮1背景一樣（舞台座標，原點左上）
    const walls = [[0, 0, 480, 12], [0, 348, 480, 12], [0, 0, 12, 360], [468, 0, 12, 360], [90, 60, 15, 240], [170, 0, 15, 230], [250, 110, 15, 250], [330, 0, 15, 250], [410, 90, 15, 210]];
    st = {x: 45, y: 320, hits: 0, gx: 450, gy: 40};
    const hit = (x, y) => walls.some(([wx, wy, ww, wh]) => x + 10 > wx && x - 10 < wx + ww && y + 10 > wy && y - 10 < wy + wh);
    const loop = () => {
      const sp = 2.5; let nx = st.x + (keys.ArrowRight ? sp : 0) - (keys.ArrowLeft ? sp : 0), ny = st.y + (keys.ArrowDown ? sp : 0) - (keys.ArrowUp ? sp : 0);
      if (hit(nx, ny)) { st.hits++; nx = 45; ny = 320; }
      st.x = nx; st.y = ny;
      c.drawImage(A.maze, 0, 0, W, H); draw(c, A.star, st.gx, st.gy, 34); draw(c, A.ship, st.x, st.y, 30);
      hud(c, `撞牆次數 ${st.hits}`);
      if (Math.hypot(st.x - st.gx, st.y - st.gy) < 24) return end('過關！', `撞牆 ${st.hits} 次。真正的遊戲會換到下一關`);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }
  return () => { stopped = true; cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); canvas.onpointerdown = canvas.onpointermove = null; };
}
