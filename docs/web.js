// Processing のスケッチをブラウザで動かすための補助コード

// Java にあって JavaScript にない関数
Math.signum = Math.sign;

// processing.sound の SoundFile の代わり
class SoundFile {
  constructor(parent, name) { this.audio = new Audio('data/' + name); }
  play() { this.audio.loop = false; this.start(); }
  loop() { this.audio.loop = true; this.start(); }
  start() { this.audio.currentTime = 0; this.audio.play().catch(() => {}); }
  stop() { this.audio.pause(); this.audio.currentTime = 0; }
  isPlaying() { return !this.audio.paused && !this.audio.ended; }
}
window.SoundFile = SoundFile;

const startButton = document.getElementById('start');
let game = null;

async function loadText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ' を読み込めません (' + res.status + ')');
  return res.text();
}

function loadPicture(name) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve([name, img]);
    img.onerror = () => reject(new Error('data/' + name + ' を読み込めません'));
    img.src = 'data/' + name;
  });
}

async function prepare() {
  const [sources, pictures] = await Promise.all([
    Promise.all(PDE_FILES.map(f => loadText('sketch/' + f))),
    Promise.all(IMAGE_FILES.map(loadPicture)),
  ]);
  // Processing.js が理解できない import 文と @Override を取り除く
  const code = sources.join('\n').replace(/^\s*import .*;.*$/gm, '').replace(/@Override\b/g, '');
  const sketch = Processing.compile(code);
  for (const [name, img] of pictures) sketch.imageCache.add(name, img);
  return sketch;
}

// キー入力。e.code を使うので日本語入力がオンでも動く
const KEYS = {
  ArrowLeft: [null, 37], ArrowUp: [null, 38], ArrowRight: [null, 39], ArrowDown: [null, 40],
  Space: [' ', 32], KeyA: ['a', 65], KeyP: ['p', 80],
};
const held = new Set();

function press(code) {
  if (!game || held.has(code)) return;
  held.add(code);
  send(code, 'keyPressed');
}
function release(code) {
  if (!game || !held.delete(code)) return;
  send(code, 'keyReleased');
}
function send(code, handler) {
  const [ch, keyCode] = KEYS[code];
  game.key = ch === null ? 0xffff : ch.charCodeAt(0);   // 文字コードで渡すと key == 'a' が成り立つ
  game.keyCode = keyCode;
  game[handler]();
}

for (const type of ['keydown', 'keyup', 'keypress']) {
  window.addEventListener(type, e => {
    if (!game || e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopImmediatePropagation();   // Processing.js 側と二重に反応しないように
    if (!KEYS[e.code]) return;
    e.preventDefault();             // 矢印・スペースでページが動かないように
    if (type === 'keydown') press(e.code);
    if (type === 'keyup') release(e.code);
  }, true);
}
window.addEventListener('blur', () => [...held].forEach(release));

for (const b of document.querySelectorAll('#pad button')) {
  b.addEventListener('pointerdown', e => { e.preventDefault(); press(b.dataset.code); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => release(b.dataset.code));
  b.addEventListener('contextmenu', e => e.preventDefault());
}

// 画面を拡大縮小して表示しているので、クリック位置を 700x370 の座標に直してから渡す
const canvas = document.getElementById('game');
for (const type of ['mousedown', 'mouseup', 'mousemove', 'click', 'touchstart', 'touchmove', 'touchend']) {
  canvas.addEventListener(type, e => e.stopImmediatePropagation(), true);
}
canvas.addEventListener('pointerdown', e => {
  if (!game) return;
  const r = canvas.getBoundingClientRect();
  game.mouseX = (e.clientX - r.left) * 700 / r.width;
  game.mouseY = (e.clientY - r.top) * 370 / r.height;
  game.mousePressed();
});

prepare().then(sketch => {
  startButton.textContent = '▶ クリックしてはじめる';
  startButton.disabled = false;
  startButton.onclick = () => {     // クリック後に始めるとブラウザがBGMの再生を許可する
    startButton.hidden = true;
    game = new Processing(canvas, sketch);
    game.println = () => {};
  };
}).catch(err => {
  console.error(err);
  startButton.textContent = '読み込みに失敗しました: ' + err.message;
});
