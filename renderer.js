const defaultApps = [
  { id: 'app1', name: 'App A / Example', url: 'https://example.com' },
  { id: 'app2', name: 'App B / Wikipedia', url: 'https://www.wikipedia.org' },
  { id: 'app3', name: 'App C / MDN', url: 'https://developer.mozilla.org' },
  { id: 'app4', name: 'App D / GitHub', url: 'https://github.com' },
  { id: 'app5', name: 'App E / Electron', url: 'https://www.electronjs.org' },
  { id: 'app6', name: 'App F / StackOverflow', url: 'https://stackoverflow.com' }
];

let apps = JSON.parse(localStorage.getItem('apps') || JSON.stringify(defaultApps));
let layout = Number(localStorage.getItem('layout') || 2);
let focused = null;
let draggingId = null;
let recording = new Set();
const state = new Map(apps.map(a => [a.id, { status: 'loading', heartbeat: Date.now(), wcId: null, cpu: 0, mem: 0, failures: 0 }]));

const grid = document.getElementById('grid');
const healthBar = document.getElementById('healthBar');
const missionPanel = document.getElementById('missionPanel');

function render() {
  grid.className = `grid-${layout}`;
  grid.innerHTML = '';
  const visible = apps.slice(0, layout);
  for (const app of visible) grid.appendChild(tile(app));
  updateHealth();
}

function tile(app) {
  const t = document.createElement('section');
  t.className = 'tile' + (focused === app.id ? ' focused' : '');
  t.draggable = true;
  t.dataset.id = app.id;
  t.innerHTML = `
    <div class="tileHeader">
      <span class="title">${app.name}</span>
      <span class="status">loading</span>
      <button data-act="reload">↻</button>
      <button data-act="float">PiP</button>
      <button data-act="capture">Shot</button>
      <button data-act="record">Rec</button>
      <button data-act="crash">Crash</button>
      <button data-act="zoom">Zoom</button>
    </div>
    <webview src="${app.url}" partition="persist:${app.id}" allowpopups></webview>
    <div class="overlay"><div><h2>App recovered</h2><p>Only this tile is being restarted. Other apps keep running.</p><button data-act="reload">Reload now</button></div></div>`;

  const webview = t.querySelector('webview');
  const status = t.querySelector('.status');
  const overlay = t.querySelector('.overlay');

  function setStatus(s) {
    const st = state.get(app.id); st.status = s; st.heartbeat = Date.now();
    status.textContent = s;
    updateHealth();
  }

  webview.addEventListener('dom-ready', () => {
    setStatus('ok');
    try { state.get(app.id).wcId = webview.getWebContentsId(); } catch {}
    overlay.classList.remove('show');
  });
  webview.addEventListener('did-fail-load', () => { setStatus('load failed'); showRecover(app, overlay, webview); });
  webview.addEventListener('render-process-gone', () => { setStatus('crashed'); showRecover(app, overlay, webview); });
  webview.addEventListener('unresponsive', () => setStatus('frozen'));
  webview.addEventListener('responsive', () => setStatus('ok'));

  t.addEventListener('dragstart', () => { draggingId = app.id; t.classList.add('dragging'); });
  t.addEventListener('dragend', () => t.classList.remove('dragging'));
  t.addEventListener('dragover', (e) => e.preventDefault());
  t.addEventListener('drop', () => swapApps(draggingId, app.id));

  t.addEventListener('click', async (e) => {
    const act = e.target?.dataset?.act;
    if (!act) return;
    await doAction(act, app, webview);
  });

  return t;
}

async function doAction(act, app, webview) {
  const wcId = state.get(app.id).wcId || webview.getWebContentsId?.();
  if (act === 'reload') webview.reload();
  if (act === 'float') window.electronAPI.openFloating({ title: app.name, url: app.url });
  if (act === 'crash') window.electronAPI.crashWebContents(wcId);
  if (act === 'capture') await window.electronAPI.captureWebContents({ wcId, appName: app.name });
  if (act === 'zoom') { focused = focused === app.id ? null : app.id; render(); }
  if (act === 'record') {
    if (recording.has(app.id)) { await window.electronAPI.stopRecording(wcId); recording.delete(app.id); }
    else { await window.electronAPI.startRecording({ wcId, appName: app.name }); recording.add(app.id); }
  }
}

function showRecover(app, overlay, webview) {
  const st = state.get(app.id);
  st.failures++;
  overlay.classList.add('show');
  window.electronAPI.notify({ title: `${app.name} problem`, body: `Recovering only ${app.name}` });
  const delay = st.failures >= 3 ? 5000 : 1500;
  setTimeout(() => webview.reload(), delay);
}

function swapApps(a, b) {
  if (!a || !b || a === b) return;
  const ia = apps.findIndex(x => x.id === a), ib = apps.findIndex(x => x.id === b);
  [apps[ia], apps[ib]] = [apps[ib], apps[ia]];
  localStorage.setItem('apps', JSON.stringify(apps));
  render();
}

function updateHealth() {
  healthBar.innerHTML = '';
  for (const app of apps.slice(0, layout)) {
    const st = state.get(app.id);
    const cls = st.status === 'ok' ? 'ok' : st.status === 'loading' ? 'warn' : 'bad';
    const pill = document.createElement('div');
    pill.className = `health-pill ${cls}`;
    pill.textContent = `${app.name}: ${st.status} | CPU ${st.cpu.toFixed(1)} | RAM ${Math.round(st.mem/1024)}MB`;
    healthBar.appendChild(pill);
  }
  renderMission();
}

async function pollMetrics() {
  const metrics = await window.electronAPI.getAppMetrics();
  for (const app of apps) {
    const st = state.get(app.id);
    const m = metrics.find(x => x.pid && x.pid === st.pid) || metrics.find(x => x.type === 'Tab');
    if (m) { st.cpu = m.cpu?.percentCPUUsage || 0; st.mem = m.memory?.workingSetSize || 0; }
  }
  updateHealth();
}

function watchdog() {
  for (const [id, st] of state.entries()) {
    if (Date.now() - st.heartbeat > 20000 && st.status === 'ok') st.status = 'heartbeat lost';
  }
  updateHealth();
}

function renderMission() {
  if (missionPanel.classList.contains('hidden')) return;
  const healthy = [...state.values()].filter(s => s.status === 'ok').length;
  missionPanel.innerHTML = `<h2>Mission Control</h2><p>Apps: ${apps.length} | Healthy: ${healthy} | Failed: ${apps.length - healthy}</p>` +
    apps.map(a => { const s = state.get(a.id); return `<div class="metric"><b>${a.name}</b><span>${s.status} / failures ${s.failures}</span></div>`; }).join('') +
    `<p><button id="restartFailed">Restart Failed Apps</button></p>`;
  document.getElementById('restartFailed')?.addEventListener('click', () => document.querySelectorAll('webview').forEach(w => w.reload()));
}

document.querySelectorAll('[data-layout]').forEach(b => b.addEventListener('click', () => { layout = Number(b.dataset.layout); focused = null; localStorage.setItem('layout', layout); render(); }));
document.getElementById('opsWall').onclick = () => { layout = 6; focused = null; render(); };
document.getElementById('mission').onclick = () => { missionPanel.classList.toggle('hidden'); renderMission(); };
document.getElementById('saveLayout').onclick = () => localStorage.setItem('savedLayout', JSON.stringify({ apps, layout }));
document.getElementById('loadLayout').onclick = () => { const s = JSON.parse(localStorage.getItem('savedLayout') || 'null'); if (s) { apps = s.apps; layout = s.layout; render(); } };

const dialog = document.getElementById('commandDialog');
const input = document.getElementById('commandInput');
document.getElementById('palette').onclick = () => { dialog.showModal(); input.focus(); };
window.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); dialog.showModal(); input.focus(); } });
input.addEventListener('keydown', async e => {
  if (e.key !== 'Enter') return;
  const cmd = input.value.toLowerCase().trim(); input.value = ''; dialog.close();
  if (cmd === 'wall') { layout = 6; render(); }
  if (cmd === 'health') { missionPanel.classList.remove('hidden'); renderMission(); }
  const m = cmd.match(/(reload|focus|float|crash|capture|record|stop) app(\d)/);
  if (m) {
    const app = apps.find(a => a.id === `app${m[2]}`); const tile = document.querySelector(`[data-id="${app?.id}"]`); const w = tile?.querySelector('webview');
    if (app && w) {
      if (m[1] === 'focus') { focused = app.id; render(); return; }
      if (m[1] === 'stop') { await window.electronAPI.stopRecording(state.get(app.id).wcId); return; }
      await doAction(m[1], app, w);
    }
  }
  if (cmd === 'restart failed') document.querySelectorAll('webview').forEach(w => w.reload());
});

render();
setInterval(pollMetrics, 2500);
setInterval(watchdog, 3000);
