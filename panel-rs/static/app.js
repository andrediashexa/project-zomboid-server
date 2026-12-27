'use strict';
/* Painel Project Zomboid — frontend sem dependências */

// ============================================================ utilidades

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v; // usado só com conteúdo estático nosso
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
const $ = (s, r = document) => r.querySelector(s);

// ============================================================ ícones (traço fino, desenhados para o painel)
const IC = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9v12h5v-6h4v6h5V9"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="m7 9 3 3-3 3"/><path d="M13 15h4"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="1"/><rect x="3" y="13" width="18" height="7" rx="1"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  puzzle: '<path d="M4 8h4V6.5a2 2 0 0 1 4 0V8h4v4h1.5a2 2 0 0 1 0 4H16v4H4v-4h1.5a2 2 0 0 0 0-4H4z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v12h14V8"/><path d="M10 12h4"/>',
  file: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/><path d="M9 13h6M9 17h6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9"/><path d="m17 6 3 3"/>',
  logout: '<path d="M9 4H5v16h4"/><path d="m15 8 4 4-4 4"/><path d="M19 12H9"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3"/><rect x="8" y="13" width="8" height="5"/>',
  restart: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4h-4"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="m6 7 1 14h10l1-14"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  crosshair: '<circle cx="12" cy="12" r="8"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0"/><path d="M5.5 12.5a10 10 0 0 1 13 0"/><path d="M9 16a5 5 0 0 1 6 0"/><path d="M12 19.5h.01"/>',
  shield: '<path d="m12 3 8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  dots: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
  skull: '<path d="M12 3a8 8 0 0 0-8 8c0 3 1.5 5 3.5 6v3h9v-3c2-1 3.5-3 3.5-6a8 8 0 0 0-8-8z"/><circle cx="9" cy="11" r="1.5"/><circle cx="15" cy="11" r="1.5"/><path d="M10.5 20v-2M13.5 20v-2"/>',
  backpack: '<path d="M6 9a6 6 0 0 1 12 0v12H6z"/><path d="M9 4.5V3h6v1.5"/><path d="M6 14h12"/>',
  leaf: '<path d="M5 19C5 10 11 5 20 5c0 9-5 15-14 15"/><path d="m5 19 7-7"/>',
  heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>',
  car: '<path d="M3 16v-4l2-5h14l2 5v4"/><path d="M3 16h18"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/>',
  paw: '<path d="M12 13c-3 0-5.5 3-5.5 5.5 0 1.5 1 2 2.5 2h6c1.5 0 2.5-.5 2.5-2C17.5 16 15 13 12 13z"/><circle cx="6" cy="10" r="1.8"/><circle cx="10" cy="6" r="1.8"/><circle cx="14" cy="6" r="1.8"/><circle cx="18" cy="10" r="1.8"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
};
function icon(n, size = 18) {
  const s = document.createElement('span');
  s.className = 'ico';
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${IC[n] || IC.dots}</svg>`;
  return s;
}
// ícone de cada categoria das telas Servidor / Regras do mundo (os ids vêm do backend)
const CAT_IC = {
  principais: 'star', geral: 'sliders', jogadores: 'user', pvp: 'crosshair', safehouse: 'home', chat: 'chat',
  mundo: 'globe', mods: 'puzzle', saves: 'save', rede: 'wifi', anticheat: 'shield', outros: 'dots',
  populacao: 'users', zumbis: 'skull', tempo: 'clock', loot: 'backpack', natureza: 'leaf', personagem: 'heart',
  combate: 'crosshair', veiculos: 'car', animais: 'paw', mapa: 'map', xp: 'trend',
};
document.addEventListener('DOMContentLoaded', () => {
  for (const el of document.querySelectorAll('[data-ic]')) el.prepend(icon(el.dataset.ic));
});
// replaceChildren aceitando listas aninhadas e ignorando null/false (usado em todo o app)
{
  const rc = Element.prototype.replaceChildren;
  Element.prototype.replaceChildren = function (...k) { return rc.apply(this, k.flat(Infinity).filter(c => c != null && c !== false)); };
}

async function api(path, { method = 'GET', body } = {}) {
  const opt = { method, headers: {} };
  if (method !== 'GET') {
    opt.headers['x-pz'] = '1';
    opt.headers['content-type'] = 'application/json';
    opt.body = JSON.stringify(body ?? {});
  }
  const r = await fetch('/api' + path, opt);
  if (r.status === 401) { location.href = '/login'; throw new Error(t('sessão expirada')); }
  let j = {};
  try { j = await r.json(); } catch {}
  if (r.status === 403 && j.must_change) { location.href = '/setup'; throw new Error(tS(j.error)); }
  if (!r.ok) { const e = new Error(tS(j.error) || t('Erro {0}', r.status)); e.status = r.status; throw e; }
  return j;
}

function toast(msg, type = 'ok', ms = 4200) {
  const el = h('div', { class: 'toast ' + type }, msg);
  $('#toasts').append(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 300); }, ms);
  return el;
}
async function run(fn, okMsg) {
  try { const r = await fn(); const m = okMsg || tS(r?.msg); if (m) toast(m); return r; }
  catch (e) { toast(tS(e.message), 'bad', 7000); return null; }
}

function modal({ title, body, actions, wide }) {
  return new Promise(resolve => {
    const close = v => { bg.remove(); document.removeEventListener('keydown', esc); resolve(v); };
    const esc = e => { if (e.key === 'Escape') close(null); };
    document.addEventListener('keydown', esc);
    const foot = h('div', { class: 'modal-f' }, (actions || [{ label: t('Fechar'), value: null }]).map(a =>
      h('button', { class: 'btn ' + (a.cls || ''), onclick: () => close(typeof a.value === 'function' ? a.value() : a.value) }, a.label)));
    const bg = h('div', { class: 'modal-bg', onmousedown: e => { if (e.target === bg) close(null); } },
      h('div', { class: 'modal' + (wide ? ' wide' : ''), role: 'dialog' },
        h('div', { class: 'modal-h' }, title), h('div', { class: 'modal-b' }, body), foot));
    $('#modal-root').append(bg);
    setTimeout(() => (bg.querySelector('input,select,textarea') || foot.lastChild)?.focus(), 30);
  });
}
const confirmBox = (title, text, label = t('Confirmar'), danger = false) =>
  modal({ title, body: text, actions: [{ label: t('Cancelar'), value: false }, { label, value: true, cls: danger ? 'btn-danger' : 'btn-primary' }] });

/** Formulário em modal. fields: [{name,label,type,options,value,placeholder}] */
function formBox(title, fields, label = 'OK', intro) {
  const inputs = {};
  const body = h('div', { class: 'stack' }, intro && h('div', {}, intro), fields.map(f => {
    let el;
    if (f.type === 'select') el = h('select', {}, f.options.map(o => h('option', { value: o.v ?? o, selected: (o.v ?? o) === f.value }, o.l ?? o)));
    else el = h('input', { type: f.type || 'text', value: f.value || '', placeholder: f.placeholder || '' });
    inputs[f.name] = el;
    el.addEventListener('keydown', e => { if (e.key === 'Enter') bodyOk?.click(); });
    return [h('label', {}, f.label), el];
  }));
  let bodyOk;
  const p = modal({ title, body, actions: [{ label: t('Cancelar'), value: null }, { label, cls: 'btn-primary', value: () => Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value])) }] });
  setTimeout(() => { bodyOk = $('#modal-root .modal-f .btn-primary'); }, 0);
  return p;
}

const fmtBytes = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB';
const fmtDate = s => s ? new Date(s).toLocaleString(LOCALE, { dateStyle: 'short', timeStyle: 'short' }) : '—';
function rel(s) {
  if (!s) return '—';
  const d = (Date.now() - new Date(s).getTime()) / 1000;
  const f = Math.abs(d), fut = d < 0;
  const v = f < 60 ? t('menos de 1 min') : f < 3600 ? Math.round(f / 60) + ' min' : f < 86400 ? Math.round(f / 3600) + ' h' : Math.round(f / 86400) + ' d';
  return fut ? t('em {0}', v) : t('há {0}', v);
}
function dur(s) {
  if (!s) return '—';
  let f = Math.max(0, (Date.now() - new Date(s).getTime()) / 1000);
  const d = Math.floor(f / 86400), hh = Math.floor(f % 86400 / 3600), m = Math.floor(f % 3600 / 60);
  return d ? `${d}d ${hh}h` : hh ? `${hh}h ${m}min` : `${m} min`;
}
function countdown(s) {
  const f = Math.max(0, Math.round((new Date(s).getTime() - Date.now()) / 1000));
  return `${Math.floor(f / 60)}:${String(f % 60).padStart(2, '0')}`;
}
const avatarColor = n => `hsl(${[...n].reduce((a, c) => a + c.charCodeAt(0), 0) * 37 % 360} 55% 62%)`;
const avatar = n => h('span', { class: 'avatar', style: { background: avatarColor(n) } }, (n[0] || '?').toUpperCase());
function copy(text) { navigator.clipboard?.writeText(text).then(() => toast('Copiado!')); }

// ============================================================ estado global e status

let ST = null;           // último /api/status
let leaveGuard = null;   // função que retorna true se há alterações não salvas
const statusSubs = new Set();

const STATE = {
  online: ['online', 'Online'], starting: ['starting', t('Iniciando')], stopped: ['stopped', t('Parado')], offline: ['offline', 'Offline'],
  error: ['offline', t('Falha ao iniciar')],
};

async function pollStatus() {
  try {
    ST = await api('/status');
    renderChrome();
    statusSubs.forEach(f => f(ST));
  } catch {}
}
setInterval(pollStatus, 3000);
setInterval(() => statusSubs.forEach(f => f(ST)), 1000); // contagens regressivas

function renderChrome() {
  if (!ST) return;
  const [cls, label] = STATE[ST.status.state] || STATE.offline;
  $('#srv-name').textContent = ST.name;
  $('#panel-ver').textContent = ST.version ? 'v' + ST.version : '';
  document.title = `${ST.name} · ${t('Painel')}`;
  const ss = $('#side-status');
  ss.replaceChildren(h('span', { class: 'dot ' + cls }), h('span', { class: 'txt' }, label + (ST.status.state === 'online' ? ' · ' + t('{0} online', ST.status.players.length) : '')));

  // ações do topo
  const ta = $('#top-actions');
  ta.replaceChildren(...serverButtons(true));

  // banners
  const b = $('#banners');
  b.replaceChildren();
  if (ST.pending) {
    b.append(h('div', { class: 'alert alert-warn' },
      h('span', { class: 'grow' }, h('b', {}, ST.pending.kind === 'stop' ? t('Desligamento agendado') : t('Reinício agendado')), ` · ${tS(ST.pending.msg)} · ${t('executa em')} `, h('b', { class: 'cd', 'data-at': ST.pending.at }, countdown(ST.pending.at))),
      h('button', { class: 'btn btn-sm', onclick: () => run(() => api('/server/cancel', { method: 'POST' })).then(pollStatus) }, t('Cancelar'))));
  } else if (ST.restart_needed) {
    b.append(h('div', { class: 'alert alert-info' },
      h('span', { class: 'grow' }, t('Há configurações salvas que só passam a valer depois de reiniciar o servidor.')),
      h('button', { class: 'btn btn-sm', onclick: () => restartFlow() }, t('Reiniciar…'))));
  }
  if (ST.status.state === 'error') {
    b.append(h('div', { class: 'alert alert-bad' },
      h('span', { class: 'grow' }, h('b', {}, t('O servidor não conseguiu carregar o mundo.')), ' ', tS(ST.status.phase),
        ST.status.crash && h('div', { class: 'mono', style: { marginTop: '6px', opacity: .8, overflowWrap: 'anywhere' } }, ST.status.crash)),
      h('a', { class: 'btn btn-sm', href: '#/mods' }, t('Abrir Mods'))));
  }
  if (ST.default_pass) {
    b.append(h('div', { class: 'alert alert-bad' },
      h('span', { class: 'grow' }, h('b', {}, t('O painel está com a senha padrão admin / admin.')), t(' Qualquer pessoa na rede pode entrar e controlar o servidor.')),
      h('button', { class: 'btn btn-sm', onclick: changePassword }, t('Alterar senha'))));
  }
}

async function changePassword() {
  const me = await api('/account/me');
  const f = {
    current: h('input', { type: 'password', autocomplete: 'current-password' }),
    user: h('input', { value: me.user, autocomplete: 'username', maxlength: 32 }),
    password: h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, maxlength: 128 }),
    confirm: h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, maxlength: 128 }),
  };
  const body = h('div', { class: 'stack' },
    h('label', {}, t('Senha atual')), f.current,
    h('label', {}, t('Usuário')), f.user,
    h('label', {}, t('Nova senha (mínimo 8 caracteres)')), f.password,
    h('label', {}, t('Repita a nova senha')), f.confirm,
    h('div', { class: 'mut', style: { fontSize: '12.5px' } }, t('Outras sessões abertas do painel serão encerradas.')));
  for (;;) {
    const r = await modal({ title: t('Alterar senha do painel'), body, actions: [{ label: t('Cancelar'), value: null }, { label: t('Salvar'), cls: 'btn-primary', value: () => Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])) }] });
    if (!r) return;
    if (r.password !== r.confirm) { toast('As senhas não conferem.', 'bad'); continue; }
    if (await run(() => api('/account/password', { method: 'POST', body: { action: 'change', ...r } }))) { pollStatus(); return; }
  }
}
setInterval(() => document.querySelectorAll('.cd[data-at]').forEach(e => e.textContent = countdown(e.dataset.at)), 1000);

function serverButtons(compact) {
  if (!ST) return [];
  const s = ST.status.state;
  const lbl = x => h('span', { class: compact ? 'lbl' : '' }, x);
  if (s === 'online') return [
    h('button', { class: 'btn btn-sm', title: t('Salvar o mundo agora'), onclick: () => run(() => api('/server/save', { method: 'POST' })) }, icon('save', 16), lbl(t('Salvar'))),
    h('button', { class: 'btn btn-sm', disabled: !!ST.pending, onclick: () => restartFlow() }, icon('restart', 16), lbl(t('Reiniciar'))),
    h('button', { class: 'btn btn-sm btn-danger', disabled: !!ST.pending, onclick: () => stopFlow() }, icon('stop', 16), lbl(t('Parar'))),
  ];
  if (s === 'starting') return [h('span', { class: 'badge badge-warn' }, h('span', { class: 'spinner' }), ' ', tS(ST.status.phase) || t('Iniciando…'))];
  return [h('button', { class: 'btn btn-sm btn-primary', onclick: startServer }, icon('play', 16), lbl(t('Iniciar')))];
}

const DELAYS = [{ v: '0', l: t('Agora') }, { v: '1', l: t('Em 1 minuto') }, { v: '5', l: t('Em 5 minutos') }, { v: '10', l: t('Em 10 minutos') }, { v: '15', l: t('Em 15 minutos') }];
async function restartFlow() {
  const players = ST?.status.players.length || 0;
  const r = await formBox(t('Reiniciar servidor'), [{ name: 'm', label: t('Quando'), type: 'select', options: DELAYS, value: players ? '5' : '0' }], t('Reiniciar'),
    players ? t('{0} jogador(es) online receberão avisos no chat antes do reinício. O mundo é salvo antes de desligar.', players) : t('Ninguém online. O mundo é salvo antes de desligar e o servidor volta em cerca de 2 minutos.'));
  if (r) run(() => api('/server/restart', { method: 'POST', body: { minutes: +r.m } })).then(pollStatus);
}
async function stopFlow() {
  const players = ST?.status.players.length || 0;
  const r = await formBox(t('Parar servidor'), [{ name: 'm', label: t('Quando'), type: 'select', options: DELAYS, value: players ? '5' : '0' }], t('Parar servidor'),
    t('O mundo é salvo antes de desligar. O servidor fica parado até alguém clicar em “Iniciar” (o reinício automático também não o liga).'));
  if (r) run(() => api('/server/stop', { method: 'POST', body: { minutes: +r.m } })).then(pollStatus);
}
async function startServer() {
  await run(() => api('/server/start', { method: 'POST' }));
  setTimeout(pollStatus, 1500);
}

// ============================================================ roteador

const ROUTES = {
  '': [t('Painel'), pageDashboard],
  jogadores: [t('Jogadores'), pagePlayers],
  console: ['Console', pageConsole],
  servidor: [t('Configurações do servidor'), v => pageSettings(v, 'ini')],
  mundo: [t('Regras do mundo (sandbox)'), v => pageSettings(v, 'sandbox')],
  nascimento: [t('Nascimento'), pageSpawn],
  mods: [t('Mods da Oficina da Steam'), pageMods],
  agendamentos: [t('Agendamentos'), pageSchedule],
  backups: ['Backups', pageBackups],
  arquivos: [t('Arquivos de configuração'), pageFiles],
};
let cleanup = null, currentHash = location.hash;

function route() {
  if (leaveGuard && leaveGuard() && location.hash !== currentHash) {
    if (!confirm(t('Há alterações não salvas. Sair mesmo assim?'))) { history.replaceState(null, '', currentHash || '#/'); return; }
  }
  currentHash = location.hash;
  leaveGuard = null;
  if (cleanup) { cleanup(); cleanup = null; }
  statusSubs.clear();
  $('#modal-root').replaceChildren();
  const key = (location.hash.replace(/^#\/?/, '').split('/')[0]) || '';
  const [title, fn] = ROUTES[key] || ROUTES[''];
  $('#page-title').textContent = title;
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.r === key));
  $('#sidebar').classList.remove('open');
  const v = $('#view');
  v.replaceChildren(h('div', { class: 'loading' }, h('span', { class: 'spinner' }), t('Carregando…')));
  window.scrollTo(0, 0);
  Promise.resolve(fn(v)).catch(e => v.replaceChildren(h('div', { class: 'alert alert-bad' }, t('Erro ao carregar: ') + e.message)));
}
window.addEventListener('hashchange', route);
window.addEventListener('beforeunload', e => { if (leaveGuard && leaveGuard()) { e.preventDefault(); e.returnValue = ''; } });
$('#menu-btn').onclick = () => $('#sidebar').classList.toggle('open');
$('#chpass').onclick = e => { e.preventDefault(); changePassword(); };

// ============================================================ Painel

async function pageDashboard(v) {
  const ini = await api('/options/ini').catch(() => null);
  const opt = k => ini?.options.find(o => o.id === k)?.value ?? '';
  const host = location.hostname;
  let pwShown = false;

  const hero = h('div', { class: 'card span2' });
  const playersCard = h('div', { class: 'card' });
  const draw = () => {
    if (!ST) return;
    const s = ST.status, [cls, label] = STATE[s.state] || STATE.offline;
    hero.replaceChildren(
      h('div', { class: 'hero' },
        h('div', { class: 'hero-state' }, h('span', { class: 'dot ' + cls }), h('div', {}, h('b', {}, label), h('div', { class: 'mut' }, s.state === 'online' ? t('Online há {0}', dur(s.online_since)) : tS(s.phase)))),
        h('span', { class: 'sp' }),
        h('div', { class: 'row' }, serverButtons(false))),
      h('div', { class: 'stats' },
        h('div', { class: 'stat' }, h('small', {}, t('Jogadores')), h('b', {}, s.state === 'online' ? `${s.players.length} / ${opt('MaxPlayers') || '?'}` : '—')),
        h('div', { class: 'stat' }, h('small', {}, t('Versão do jogo')), h('b', {}, s.version || '—')),
        h('div', { class: 'stat' }, h('small', {}, t('Próximo reinício automático')), h('b', {}, ST.next_restart ? new Date(ST.next_restart).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }) + ' · ' + rel(ST.next_restart) : t('Desativado'))),
        h('div', { class: 'stat' }, h('small', {}, 'PvP'), h('b', {}, opt('PVP') === 'true' ? t('Ligado') : t('Desligado')))));
    playersCard.replaceChildren(
      h('div', { class: 'row' }, h('h2', { class: 'grow', style: { margin: 0 } }, t('Jogadores online')), h('a', { href: '#/jogadores', class: 'btn btn-sm btn-ghost' }, t('Gerenciar →'))),
      h('div', { class: 'stack', style: { marginTop: '12px' } },
        s.players.length ? s.players.map(p => h('div', { class: 'player-chip' }, avatar(p), h('span', { class: 'grow' }, p),
          h('button', { class: 'btn btn-xs btn-ghost', onclick: () => playerMenu(p) }, t('Ações')))) :
          h('div', { class: 'empty' }, s.state === 'online' ? t('Ninguém online agora.') : t('Servidor fora do ar.'))));
  };
  statusSubs.add(draw);

  const msg = h('input', { class: 'grow', placeholder: t('Ex.: Vou reiniciar o servidor às 22h'), maxlength: 200 });
  const send = () => msg.value.trim() && run(() => api('/broadcast', { method: 'POST', body: { text: msg.value } }), t('Mensagem enviada.')).then(r => r && (msg.value = ''));
  msg.addEventListener('keydown', e => e.key === 'Enter' && send());

  const pw = h('code', {}, '••••••');
  const connect = h('div', { class: 'card' },
    h('h2', {}, t('Como conectar')),
    h('div', { class: 'kv' },
      h('span', {}, t('Servidor')), h('code', {}, host), h('button', { class: 'btn btn-xs btn-ghost', onclick: () => copy(host) }, t('Copiar')),
      h('span', {}, t('Porta')), h('code', {}, opt('DefaultPort') || '16261'), h('button', { class: 'btn btn-xs btn-ghost', onclick: () => copy(opt('DefaultPort') || '16261') }, t('Copiar')),
      h('span', {}, t('Senha')), pw, h('div', { class: 'row nowrap' },
        h('button', { class: 'btn btn-xs btn-ghost', onclick: () => { pwShown = !pwShown; pw.textContent = pwShown ? (opt('Password') || '(sem senha)') : '••••••'; } }, t('Mostrar')),
        h('button', { class: 'btn btn-xs btn-ghost', onclick: () => copy(opt('Password')) }, t('Copiar')))),
    h('p', { class: 'mut', style: { margin: '12px 0 0', fontSize: '13px' } }, t('No jogo: Join → Add, preencha IP, porta e senha. Usuário e senha da conta são criados no primeiro acesso.')));

  const quick = h('div', { class: 'card' }, h('h2', {}, t('Atalhos')),
    h('div', { class: 'stack' },
      [['#/servidor', 'server', t('Configurações do servidor'), t('Nome, senha, PvP, safehouses, chat…')],
       ['#/mundo', 'globe', t('Regras do mundo'), t('Zumbis, loot, água e luz, XP…')],
       ['#/mods', 'puzzle', t('Mods da Oficina da Steam'), t('Cole o link, o ID ou uma coleção do Workshop')],
       ['#/console', 'terminal', 'Console', t('Logs ao vivo e comandos de admin')],
       ['#/backups', 'archive', 'Backups', t('Mundos e configurações salvas')]].map(([href, ic, ti, d]) =>
        h('a', { href, class: 'shortcut' }, icon(ic, 20), h('div', {}, h('b', {}, ti), h('small', {}, d))))));

  v.replaceChildren(h('div', { class: 'grid g2' },
    hero,
    playersCard,
    h('div', { class: 'stack' },
      h('div', { class: 'card' }, h('h2', {}, t('Mensagem para todos')), h('div', { class: 'row nowrap' }, msg, h('button', { class: 'btn btn-primary', onclick: send }, t('Enviar'))),
        h('p', { class: 'mut', style: { margin: '10px 0 0', fontSize: '13px' } }, t('Aparece no chat e no topo da tela de todos os jogadores online.'))),
      connect),
    quick));
  draw();
}

// ============================================================ Jogadores

const LEVELS = [['admin', 'Admin'], ['moderator', t('Moderador')], ['overseer', t('Supervisor')], ['gm', 'Game master'], ['observer', t('Observador')], ['user', t('Jogador')]];
const roleBadge = r => {
  const map = { admin: 'badge-bad', moderator: 'badge-warn', overseer: 'badge-info', gm: 'badge-info', observer: '', user: '', banned: 'badge-bad' };
  const lbl = Object.fromEntries(LEVELS)[r] || (r === 'banned' ? t('Banido') : r);
  return h('span', { class: 'badge ' + (map[r] ?? '') }, lbl);
};

async function playerAction(action, user, arg = '') {
  return run(() => api('/players/action', { method: 'POST', body: { action, user, arg } }));
}
async function playerMenu(user, after) {
  const online = ST?.status.players || [];
  const a = await modal({
    title: user, body: h('div', { class: 'stack' }, h('div', {}, t('O que fazer com este jogador?'))),
    actions: [
      { label: t('Fechar'), value: null },
      { label: t('Teleportar…'), value: 'tp' }, { label: t('Nível de acesso…'), value: 'access' },
      { label: t('Expulsar…'), value: 'kick', cls: 'btn-danger' }, { label: t('Banir…'), value: 'ban', cls: 'btn-danger' },
    ],
  });
  if (!a) return;
  if (a === 'kick' || a === 'ban') {
    const r = await formBox(a === 'kick' ? t('Expulsar {0}', user) : t('Banir {0}', user), [{ name: 'reason', label: t('Motivo (opcional)'), placeholder: t('Aparece para o jogador') }], a === 'kick' ? t('Expulsar') : t('Banir'),
      a === 'ban' ? t('O jogador não conseguirá mais entrar até ser desbanido.') : t('O jogador é desconectado, mas pode voltar.'));
    if (r) await playerAction(a, user, r.reason);
  } else if (a === 'access') {
    const r = await formBox(t('Nível de acesso de {0}', user), [{ name: 'lv', label: t('Nível'), type: 'select', options: LEVELS.map(([v, l]) => ({ v, l })), value: 'user' }], t('Aplicar'));
    if (r) await playerAction('access', user, r.lv);
  } else if (a === 'tp') {
    const others = online.filter(p => p !== user);
    if (!others.length) return toast('Não há outro jogador online para servir de destino.', 'warn');
    const r = await formBox(t('Teleportar {0}', user), [{ name: 'to', label: t('Até o jogador'), type: 'select', options: others }], t('Teleportar'));
    if (r) await playerAction('teleport', user, r.to);
  }
  after && after();
}

async function pagePlayers(v) {
  const data = await api('/players');
  const online = new Set(ST?.status.players || data.online);
  const q = h('input', { placeholder: t('Filtrar contas…'), style: { width: '220px' } });
  const tbody = h('tbody');
  const drawAccounts = () => {
    const f = q.value.toLowerCase();
    const rows = data.accounts.filter(a => a.username.toLowerCase().includes(f));
    tbody.replaceChildren(...(rows.length ? rows.map(a => h('tr', {},
      h('td', {}, h('div', { class: 'row nowrap' }, avatar(a.username), h('span', {}, a.username), online.has(a.username) && h('span', { class: 'badge badge-acc' }, t('● online')))),
      h('td', {}, roleBadge(a.role)),
      h('td', { title: a.last_connection || '' }, a.last_connection ? rel(a.last_connection.replace(' ', 'T') + 'Z') : h('span', { class: 'mut2' }, t('nunca'))),
      h('td', { style: { textAlign: 'right' } },
        h('div', { class: 'row nowrap', style: { justifyContent: 'flex-end' } },
          h('select', { class: 'btn-sm', title: t('Nível de acesso'), onchange: async e => { await playerAction('access', a.username, e.target.value); reload(); } },
            LEVELS.map(([val, l]) => h('option', { value: val, selected: a.role === val }, l))),
          a.role === 'banned'
            ? h('button', { class: 'btn btn-sm', onclick: async () => { await playerAction('unban', a.username); reload(); } }, t('Desbanir'))
            : h('button', { class: 'btn btn-sm btn-danger', onclick: async () => { const r = await formBox(t('Banir {0}', a.username), [{ name: 'reason', label: t('Motivo (opcional)') }], t('Banir')); if (r) { await playerAction('ban', a.username, r.reason); reload(); } } }, t('Banir')))))) :
      [h('tr', {}, h('td', { colspan: 4, class: 'empty' }, t('Nenhuma conta encontrada.')))]));
  };
  q.addEventListener('input', drawAccounts);
  const reload = () => route();

  const onlineCard = h('div', { class: 'card' });
  const drawOnline = () => {
    const list = ST?.status.players || [];
    onlineCard.replaceChildren(h('h2', {}, t('Online agora ({0})', list.length)),
      list.length ? h('div', { class: 'grid g3' }, list.map(p => h('div', { class: 'player-chip' }, avatar(p), h('span', { class: 'grow' }, p),
        h('button', { class: 'btn btn-xs', onclick: () => playerMenu(p) }, t('Ações'))))) :
        h('div', { class: 'empty' }, ST?.status.state === 'online' ? t('Ninguém online.') : t('Servidor fora do ar.')));
  };
  statusSubs.add(drawOnline);

  const addUser = async () => {
    const r = await formBox(t('Criar conta'), [{ name: 'u', label: t('Usuário') }, { name: 'p', label: t('Senha'), type: 'password' }], t('Criar'),
      t('Útil se o servidor estiver fechado (opção “Aberto” desligada): só entra quem tiver conta.'));
    if (r && r.u) { await playerAction('adduser', r.u, r.p); reload(); }
  };

  v.replaceChildren(h('div', { class: 'stack', style: { gap: '16px' } },
    onlineCard,
    h('div', { class: 'card' },
      h('div', { class: 'row', style: { marginBottom: '10px' } }, h('h2', { class: 'grow', style: { margin: 0 } }, t('Contas ({0})', data.accounts.length)), q, h('button', { class: 'btn btn-sm', onclick: addUser }, t('+ Criar conta'))),
      h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, t('Usuário')), h('th', {}, t('Acesso')), h('th', {}, t('Última conexão')), h('th', {}))), tbody)),
      h('p', { class: 'mut', style: { fontSize: '12.5px', margin: '10px 0 0' } }, t('Mudanças de acesso valem na hora para quem está online. Algumas ações exigem que o servidor esteja ligado.'))),
    data.bans.length ? h('div', { class: 'card' }, h('h2', {}, t('Banimentos por IP / Steam')),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, t('Usuário / Steam ID')), h('th', {}, 'IP'), h('th', {}, t('Motivo')))),
        h('tbody', {}, data.bans.map(b => h('tr', {}, h('td', {}, b.username || b.steamid || '—'), h('td', {}, b.ip || '—'), h('td', {}, b.reason || '—')))))) : null));
  drawAccounts(); drawOnline();
}

// ============================================================ Console

const COMMANDS = [
  ['players', t('Lista jogadores online')], ['save', t('Salva o mundo')], [t('servermsg "texto"'), t('Mensagem para todos')],
  ['help', t('Lista todos os comandos')], [t('additem "usuario" "Base.Axe" 1'), t('Dá um item')], [t('addxp "usuario" Woodwork=100'), t('Dá XP numa habilidade')],
  [t('addvehicle "Base.PickUpTruck" "usuario"'), t('Cria um veículo perto do jogador')], [t('teleport "usuario" "destino"'), t('Teleporta até outro jogador')],
  [t('teleportto "usuario" x,y,z'), t('Teleporta para coordenadas')], [t('godmod "usuario"'), t('Liga/desliga modo deus')], [t('invisible "usuario"'), t('Liga/desliga invisibilidade')],
  [t('noclip "usuario"'), t('Atravessar paredes')], [t('setaccesslevel "usuario" admin'), t('Define nível de acesso')], [t('kickuser "usuario"'), t('Expulsa')],
  [t('banuser "usuario"'), t('Bane')], [t('unbanuser "usuario"'), t('Desbane')], ['chopper', t('Evento do helicóptero')], ['gunshot', t('Som de tiro aleatório')],
  ['startrain', t('Começa a chover')], ['stoprain', t('Para a chuva')], ['startstorm', t('Começa uma tempestade')], ['stopweather', t('Para o clima')],
  ['alarm', t('Dispara alarme (precisa estar num prédio)')], [t('createhorde 20 "usuario"'), t('Cria uma horda perto do jogador')],
  ['reloadoptions', t('Recarrega o .ini')], ['showoptions', t('Mostra opções atuais')], [t('changeoption Opcao "valor"'), t('Altera uma opção do .ini')],
  [t('adduser "usuario" "senha"'), t('Cria conta')], [t('grantadmin "usuario"'), t('Dá admin')], [t('removeadmin "usuario"'), t('Remove admin')],
];

async function pageConsole(v) {
  const box = h('div', { class: 'console', role: 'log' });
  const filter = h('input', { placeholder: t('Filtrar…'), style: { width: '200px' } });
  let level = 'all', follow = true, total = 0;
  const seg = h('div', { class: 'seg' }, [['all', t('Tudo')], ['w', t('Avisos')], ['e', t('Erros')]].map(([k, l]) =>
    h('button', { class: k === level ? 'on' : '', onclick: e => { level = k; seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.target)); applyFilter(); } }, l)));
  const followChk = h('input', { type: 'checkbox', checked: true, onchange: e => { follow = e.target.checked; if (follow) box.scrollTop = box.scrollHeight; } });

  const cls = l => /\bERROR\b|Exception|SEVERE/.test(l) ? 'e' : /\bWARN\b/.test(l) ? 'w' : '';
  const visible = el => {
    const f = filter.value.toLowerCase();
    if (f && !el.textContent.toLowerCase().includes(f)) return false;
    if (level === 'e') return el.classList.contains('e') || el.classList.contains('cmd') || el.classList.contains('res');
    if (level === 'w') return el.classList.contains('e') || el.classList.contains('w') || el.classList.contains('cmd') || el.classList.contains('res');
    return true;
  };
  const applyFilter = () => { for (const el of box.children) el.hidden = !visible(el); if (follow) box.scrollTop = box.scrollHeight; };
  filter.addEventListener('input', applyFilter);
  const add = (text, c) => {
    const frag = document.createDocumentFragment();
    for (const l of text.split('\n')) {
      if (!l) continue;
      const el = h('div', { class: c ?? cls(l) }, l);
      el.hidden = !visible(el);
      frag.append(el);
      total++;
    }
    box.append(frag);
    while (box.children.length > 4000) box.firstChild.remove();
    if (follow) box.scrollTop = box.scrollHeight;
  };
  box.addEventListener('scroll', () => {
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    if (follow !== atBottom) { follow = atBottom; followChk.checked = atBottom; }
  });

  const es = new EventSource('/api/console/stream');
  es.addEventListener('init', e => { box.replaceChildren(); add(e.data); });
  es.addEventListener('lines', e => add(e.data));
  es.addEventListener('reset', () => add(t('— servidor reiniciado, novo log —'), 'sys'));
  es.onerror = () => {};
  cleanup = () => es.close();

  const hist = JSON.parse(localStorage.getItem('pz-hist') || '[]');
  let hi = hist.length;
  const dl = h('datalist', { id: 'cmds' }, COMMANDS.map(([c, d]) => h('option', { value: c }, d)));
  const input = h('input', { list: 'cmds', placeholder: t('Comando de admin (ex.: players, help, additem "nome" "Base.Axe")'), autocomplete: 'off' });
  const exec = async () => {
    const cmd = input.value.trim();
    if (!cmd) return;
    hist.push(cmd); while (hist.length > 50) hist.shift(); hi = hist.length;
    localStorage.setItem('pz-hist', JSON.stringify(hist));
    input.value = '';
    follow = true; followChk.checked = true;
    add('> ' + cmd, 'cmd');
    try { const r = await api('/console/cmd', { method: 'POST', body: { cmd } }); add(r.msg || '(sem resposta)', 'res'); }
    catch (e) { add(t('Erro: ') + e.message, 'res e'); }
  };
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') exec();
    else if (e.key === 'ArrowUp' && hi > 0) { input.value = hist[--hi]; e.preventDefault(); }
    else if (e.key === 'ArrowDown') { hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ''; e.preventDefault(); }
  });

  const help = h('details', { style: { marginTop: '14px' } }, h('summary', { class: 'mut', style: { cursor: 'pointer' } }, t('Comandos úteis')),
    h('div', { class: 'table-wrap', style: { marginTop: '8px' } }, h('table', {}, h('tbody', {}, COMMANDS.map(([c, d]) => h('tr', {},
      h('td', {}, h('code', {}, c)), h('td', { class: 'mut' }, d), h('td', {}, h('button', { class: 'btn btn-xs btn-ghost', onclick: () => { input.value = c; input.focus(); } }, t('Usar')))))))));

  v.replaceChildren(
    h('div', { class: 'toolbar' }, seg, filter, h('label', { class: 'chk' }, followChk, t('Acompanhar')), h('span', { class: 'sp' }),
      h('button', { class: 'btn btn-sm btn-ghost', onclick: () => { box.replaceChildren(); } }, t('Limpar tela'))),
    box, h('div', { class: 'cmdline' }, input, dl, h('button', { class: 'btn btn-primary', onclick: exec }, t('Executar'))), help);
  input.focus();
}

// ============================================================ Configurações (genérico .ini / sandbox)

const isNumKind = k => k === 'int' || k === 'float';
// tradução dos rótulos mais comuns das opções do jogo (o original fica no title)
// rótulos das opções do jogo (vêm em inglês dos arquivos do jogo; o original fica no title)
const TR = { pt: {
  'None': 'Nenhum', 'Very Low': 'Muito baixo', 'Low': 'Baixo', 'Normal': 'Normal', 'High': 'Alto', 'Very High': 'Muito alto', 'Insane': 'Insano',
  'Extremely Rare': 'Extremamente raro', 'Rare': 'Raro', 'Common': 'Comum', 'Abundant': 'Abundante', 'Very Rare': 'Muito raro',
  'Very Slow': 'Muito lento', 'Slow': 'Lento', 'Fast': 'Rápido', 'Very Fast': 'Muito rápido', 'Random': 'Aleatório', 'Default': 'Padrão',
  'Never': 'Nunca', 'Extremely Rarely': 'Raríssimo', 'Rarely': 'Raramente', 'Sometimes': 'Às vezes', 'Often': 'Frequentemente', 'Very Often': 'Muito frequente', 'Always': 'Sempre',
  'Instant': 'Instantâneo', 'Disabled': 'Desativado', 'Enabled': 'Ativado', 'Real-time': 'Tempo real', 'Once': 'Uma vez',
  'Sprinters': 'Corredores', 'Fast Shamblers': 'Andam rápido', 'Shamblers': 'Lentos (cambaleiam)',
  'Superhuman': 'Sobre-humana', 'Weak': 'Fraca', 'Tough': 'Resistentes', 'Fragile': 'Frágeis',
  'Blood and Saliva': 'Sangue e saliva (arranhões infectam)', 'Saliva Only': 'Só saliva (só mordida infecta)', "Everyone's Infected": 'Todos já infectados', 'Everyone': 'Todos',
  'Hidden': 'Oculto', 'Friends': 'Amigos', 'Friends and nearby players': 'Amigos e jogadores próximos',
  'Urban Focused': 'Concentrados nas cidades', 'Uniform': 'Uniforme', 'Navigate and Use Doors': 'Navegam e abrem portas', 'Navigate': 'Navegam', 'Basic Navigation': 'Navegação básica',
  'Long': 'Longa', 'Short': 'Curta', 'Very Long': 'Muito longa', 'Very Short': 'Muito curta', 'Eagle Eyed': 'Visão de águia', 'Poor': 'Ruim', 'Pinpoint': 'Precisa',
  'Very Dark': 'Muito escura', 'Dark': 'Escura', 'Bright': 'Clara', 'Very Cold': 'Muito frio', 'Cold': 'Frio', 'Hot': 'Quente', 'Very Hot': 'Muito quente',
  'Very Dry': 'Muito seco', 'Dry': 'Seco', 'Rainy': 'Chuvoso', 'Very Rainy': 'Muito chuvoso', 'No Fog': 'Sem neblina', 'Endless Fog': 'Neblina eterna',
  'Medium': 'Médio', 'Ban': 'Banir', 'Kick': 'Expulsar', 'Mute': 'Silenciar', 'ban': 'banir', 'kick': 'expulsar', 'mute': 'silenciar',
  'January': 'Janeiro', 'February': 'Fevereiro', 'March': 'Março', 'April': 'Abril', 'May': 'Maio', 'June': 'Junho', 'July': 'Julho', 'August': 'Agosto',
  'September': 'Setembro', 'October': 'Outubro', 'November': 'Novembro', 'December': 'Dezembro',
}, es: {
  'None': 'Ninguno', 'Very Low': 'Muy bajo', 'Low': 'Bajo', 'Normal': 'Normal', 'High': 'Alto', 'Very High': 'Muy alto', 'Insane': 'Extremo',
  'Extremely Rare': 'Extremadamente raro', 'Rare': 'Raro', 'Common': 'Común', 'Abundant': 'Abundante', 'Very Rare': 'Muy raro',
  'Very Slow': 'Muy lento', 'Slow': 'Lento', 'Fast': 'Rápido', 'Very Fast': 'Muy rápido', 'Random': 'Aleatorio', 'Default': 'Por defecto',
  'Never': 'Nunca', 'Extremely Rarely': 'Rarísimo', 'Rarely': 'Raramente', 'Sometimes': 'A veces', 'Often': 'A menudo', 'Very Often': 'Muy a menudo', 'Always': 'Siempre',
  'Instant': 'Instantáneo', 'Disabled': 'Desactivado', 'Enabled': 'Activado', 'Real-time': 'Tiempo real', 'Once': 'Una vez',
  'Sprinters': 'Corredores', 'Fast Shamblers': 'Caminan rápido', 'Shamblers': 'Lentos (tambaleantes)',
  'Superhuman': 'Sobrehumana', 'Weak': 'Débil', 'Tough': 'Resistentes', 'Fragile': 'Frágiles',
  'Blood and Saliva': 'Sangre y saliva (los arañazos infectan)', 'Saliva Only': 'Solo saliva (solo la mordida infecta)', "Everyone's Infected": 'Todos ya infectados', 'Everyone': 'Todos',
  'Hidden': 'Oculto', 'Friends': 'Amigos', 'Friends and nearby players': 'Amigos y jugadores cercanos',
  'Urban Focused': 'Concentrados en ciudades', 'Uniform': 'Uniforme', 'Navigate and Use Doors': 'Navegan y abren puertas', 'Navigate': 'Navegan', 'Basic Navigation': 'Navegación básica',
  'Long': 'Larga', 'Short': 'Corta', 'Very Long': 'Muy larga', 'Very Short': 'Muy corta', 'Eagle Eyed': 'Vista de águila', 'Poor': 'Mala', 'Pinpoint': 'Precisa',
  'Very Dark': 'Muy oscura', 'Dark': 'Oscura', 'Bright': 'Clara', 'Very Cold': 'Muy frío', 'Cold': 'Frío', 'Hot': 'Caluroso', 'Very Hot': 'Muy caluroso',
  'Very Dry': 'Muy seco', 'Dry': 'Seco', 'Rainy': 'Lluvioso', 'Very Rainy': 'Muy lluvioso', 'No Fog': 'Sin niebla', 'Endless Fog': 'Niebla eterna',
  'Medium': 'Medio', 'Ban': 'Banear', 'Kick': 'Expulsar', 'Mute': 'Silenciar', 'ban': 'banear', 'kick': 'expulsar', 'mute': 'silenciar',
  'January': 'Enero', 'February': 'Febrero', 'March': 'Marzo', 'April': 'Abril', 'May': 'Mayo', 'June': 'Junio', 'July': 'Julio', 'August': 'Agosto',
  'September': 'Septiembre', 'October': 'Octubre', 'November': 'Noviembre', 'December': 'Diciembre',
} };
const UNITS = {
  pt: { hour: ['hora', 'horas'], minute: ['min', 'min'], day: ['dia', 'dias'], week: ['semana', 'semanas'], month: ['mês', 'meses'], year: ['ano', 'anos'], second: ['s', 's'] },
  es: { hour: ['hora', 'horas'], minute: ['min', 'min'], day: ['día', 'días'], week: ['semana', 'semanas'], month: ['mes', 'meses'], year: ['año', 'años'], second: ['s', 's'] },
};
function tr(l) {
  const map = TR[LANG], u = UNITS[LANG];
  if (!map) return l; // inglês: rótulo original do jogo
  if (map[l]) return map[l];
  let r = l;
  for (const [k, re] of [['hour', 'Hours?'], ['minute', 'Minutes?'], ['day', 'Days?'], ['week', 'Weeks?'], ['month', 'Months?'], ['year', 'Years?'], ['second', 'Seconds?']])
    r = r.replace(new RegExp('\\b(\\d+) ' + re + '\\b', 'g'), (_, n) => n + ' ' + u[k][n === '1' ? 0 : 1]);
  return r.replace(/\bDays\b/g, u.day[1]).replace(/\bMonths\b/g, u.month[1]).replace(/\bYears?\b/g, u.year[1])
    .replace(/\bHour\b/g, u.hour[0]).replace(/\bMinutes\b/g, 'min').replace(/\bSeconds\b/g, 's')
    .replace(/\bInstant\b/g, map.Instant).replace(/\bNever\b/g, map.Never);
}
// nome da opção no idioma do usuário (pt: tradução do painel; en: nome do jogo; es: tradução ou nome do jogo)
function oname(o) {
  if (LANG === 'pt') return o.label_pt || o.label;
  if (LANG === 'es' && o.label_pt) { const x = t(o.label_pt); if (x !== o.label_pt) return x; }
  return o.label;
}
function sameVal(o, a, b) {
  if (a == null || b == null) return a === b;
  if (isNumKind(o.kind) || o.kind === 'enum') { const x = parseFloat(a), y = parseFloat(b); if (!isNaN(x) && !isNaN(y)) return x === y; }
  return String(a) === String(b);
}
function fmtVal(o, v) {
  if (v == null || v === '') return '(vazio)';
  if (o.kind === 'bool') return v === 'true' ? t('Ligado') : t('Desligado');
  if (o.kind === 'enum') { const l = o.options.find(e => e.v === String(v))?.l; return l ? tr(l) : v; }
  if (o.secret) return '••••••';
  return String(v);
}

async function pageSettings(v, file) {
  const data = await api('/options/' + file);
  const opts = data.options;
  let mtime = data.mtime;
  const byId = Object.fromEntries(opts.map(o => [o.id, o]));
  const changes = {};
  let cat = sessionStorage.getItem('pz-cat-' + file) || 'principais', query = '', onlyMod = false;
  leaveGuard = () => Object.keys(changes).length > 0;

  const cur = o => (o.id in changes ? changes[o.id] : o.value);
  const isMod = o => o.default != null && !sameVal(o, cur(o), o.default);

  const catsEl = h('nav', { class: 'cats' });
  const content = h('div');
  const savebar = h('div', { class: 'savebar', hidden: true });
  const search = h('input', { type: 'search', placeholder: t('Buscar entre {0} opções (nome, descrição ou chave)…', opts.length) });
  search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); drawCats(); drawContent(); search.focus(); });
  const modChk = h('input', { type: 'checkbox', onchange: e => { onlyMod = e.target.checked; drawContent(); } });

  const inCat = (o, c) => c === 'principais' ? o.featured : o.category === c;
  const cats = data.categories.filter(c => opts.some(o => inCat(o, c.id)));

  function drawCats() {
    catsEl.replaceChildren(...cats.map(c => {
      const list = opts.filter(o => inCat(o, c.id));
      const dirty = list.some(o => o.id in changes);
      return h('button', { class: c.id === cat && !query ? 'active' : '', onclick: () => { cat = c.id; sessionStorage.setItem('pz-cat-' + file, cat); query = ''; search.value = ''; drawCats(); drawContent(); window.scrollTo({ top: 0 }); } },
        icon(CAT_IC[c.id] || 'dots', 17), h('span', { class: 'nm' }, t(c.name)), dirty ? h('span', { class: 'chg', title: t('Alterações não salvas') }) : h('span', { class: 'ct' }, list.length));
    }));
  }

  function setVal(o, val, row) {
    if (sameVal(o, val, o.value) && String(val) === String(o.value)) delete changes[o.id];
    else changes[o.id] = String(val);
    row.replaceWith(field(o));
    drawSavebar(); drawCats();
  }

  function control(o, row) {
    const val = cur(o);
    if (o.locked) return h('div', { class: 'row nowrap' }, h('input', { type: 'text', value: o.secret ? '••••••••' : val, disabled: true, style: { width: '160px' } }), h('span', { title: t('Gerenciado automaticamente pelo container (docker). Alterar aqui quebraria a conexão.'), class: 'badge' }, t('automático')));
    switch (o.kind) {
      case 'bool': {
        const cb = h('input', { type: 'checkbox', checked: val === 'true', onchange: e => setVal(o, e.target.checked ? 'true' : 'false', row) });
        return h('div', { class: 'row nowrap' }, h('small', { class: 'mut' }, val === 'true' ? t('Ligado') : t('Desligado')), h('label', { class: 'switch' }, cb, h('span')));
      }
      case 'enum':
        return h('select', { onchange: e => setVal(o, e.target.value, row) }, o.options.map(e => h('option', { value: e.v, selected: e.v === String(val), title: e.l }, tr(e.l) + (o.default === e.v ? t('  (padrão)') : ''))));
      case 'int': case 'float': {
        const step = o.kind === 'int' ? 1 : (o.max != null && o.min != null && o.max - o.min <= 2 ? 0.01 : 0.1);
        const num = h('input', { type: 'number', value: val, step, min: o.min ?? '', max: o.max ?? '' });
        num.addEventListener('change', () => { if (num.value !== '') setVal(o, num.value, row); });
        const finiteRange = o.min != null && o.max != null && o.max - o.min <= 1000 && o.max < 100000;
        if (!finiteRange) return num;
        const rng = h('input', { type: 'range', min: o.min, max: o.max, step, value: val });
        rng.addEventListener('input', () => { num.value = rng.value; });
        rng.addEventListener('change', () => setVal(o, rng.value, row));
        return h('div', { class: 'row nowrap', style: { width: '100%' } }, rng, num);
      }
      case 'list': {
        const items = String(val).split(';').map(s => s.trim()).filter(Boolean);
        const inp = h('input', { placeholder: items.length ? t('Adicionar…') : t('Digite e tecle Enter') });
        const commit = list => setVal(o, list.join(';'), row);
        inp.addEventListener('keydown', e => {
          if ((e.key === 'Enter' || e.key === ',' || e.key === ';') && inp.value.trim()) { e.preventDefault(); commit([...items, ...inp.value.split(/[;,]/).map(s => s.trim()).filter(Boolean)]); }
          else if (e.key === 'Backspace' && !inp.value && items.length) commit(items.slice(0, -1));
        });
        return h('div', { class: 'chips', onclick: () => inp.focus() }, items.map((it, i) => h('span', { class: 'chip' }, it, h('button', { title: t('Remover'), onclick: () => commit(items.filter((_, j) => j !== i)) }, '×'))), inp);
      }
      default: {
        const inp = h('input', { type: o.secret ? 'password' : 'text', value: val, autocomplete: 'off' });
        inp.addEventListener('change', () => setVal(o, inp.value, row));
        if (!o.secret) return inp;
        return h('div', { class: 'pw' }, inp, h('button', { class: 'btn btn-sm', type: 'button', onclick: e => { inp.type = inp.type === 'password' ? 'text' : 'password'; e.target.textContent = inp.type === 'password' ? t('Mostrar') : t('Ocultar'); } }, t('Mostrar')));
      }
    }
  }

  function field(o) {
    const row = h('div', { class: 'f' + (o.id in changes ? ' changed' : ''), 'data-id': o.id });
    const title = oname(o);
    const badges = [];
    if (o.id in changes) badges.push(h('span', { class: 'badge badge-warn' }, t('não salvo')));
    else if (isMod(o)) badges.push(h('span', { class: 'badge badge-info', title: t('Diferente do padrão do jogo: ') + fmtVal(o, o.default) }, 'alterado'));
    if (o.locked) badges.push(h('span', { class: 'badge' }, t('automático')));
    const aux = [];
    if (o.id in changes) aux.push(h('button', { class: 'btn btn-xs btn-ghost', onclick: () => setVal(o, o.value, row) }, t('Desfazer')));
    if (!o.locked && o.default != null && !sameVal(o, cur(o), o.default)) aux.push(h('button', { class: 'btn btn-xs btn-ghost', title: t('Voltar ao padrão do jogo'), onclick: () => setVal(o, o.default, row) }, t('Padrão: {0}', fmtVal(o, o.default))));
    const range = isNumKind(o.kind) && (o.min != null || o.max != null) ? t('{0} a {1}', o.min ?? '−∞', o.max ?? '∞') : '';
    row.append(
      h('div', {},
        h('div', { class: 'f-name' }, h('b', {}, title), badges),
        h('div', { class: 'f-key' }, o.id, range && ` · ${range}`),
        o.desc && h('div', { class: 'f-desc' }, o.desc)),
      h('div', {}, h('div', { class: 'f-ctl' }, control(o, row)), h('div', { class: 'f-aux' }, aux)));
    return row;
  }

  function drawContent() {
    let list, groups;
    if (query) {
      list = opts.filter(o => oname(o).toLowerCase().includes(query) || (o.label_pt || '').toLowerCase().includes(query) || o.label.toLowerCase().includes(query) || o.id.toLowerCase().includes(query) || o.desc.toLowerCase().includes(query));
    } else list = opts.filter(o => inCat(o, cat));
    if (onlyMod) list = list.filter(o => isMod(o) || o.id in changes);
    if (query) {
      groups = cats.filter(c => c.id !== 'principais').map(c => [c, list.filter(o => o.category === c.id)]).filter(([, l]) => l.length);
    } else {
      const c = cats.find(c => c.id === cat) || cats[0];
      // agrupa por seção do sandbox quando houver (ex.: ZombieLore) para dar contexto
      groups = [[c, list]];
    }
    content.replaceChildren(
      h('div', { class: 'toolbar' }, h('div', { class: 'search' }, search), h('label', { class: 'chk' }, modChk, t('Só o que difere do padrão'))),
      file === 'sandbox' && h('div', { class: 'alert alert-info', style: { marginBottom: '14px' } }, h('span', {}, t('As regras do mundo passam a valer após reiniciar o servidor. Algumas (quantidade de zumbis, loot) só afetam áreas ainda não exploradas.'))),
      file === 'ini' && cat === 'principais' && !query && h('div', { class: 'alert alert-info', style: { marginBottom: '14px' } }, h('span', {}, t('A maioria das opções do servidor pode ser aplicada na hora com “Recarregar opções”; outras exigem reiniciar.'))),
      list.length ? groups.map(([c, l]) => [
        (query || groups.length > 1) && h('div', { class: 'group-title' }, h('h3', { class: 'row', style: { margin: 0, gap: '8px' } }, icon(CAT_IC[c.id] || 'dots', 18), t(c.name)), h('span', { class: 'badge' }, l.length)),
        h('div', { class: 'fields' }, l.map(field)),
      ]) : h('div', { class: 'card empty' }, query ? t('Nada encontrado para “{0}”.', query) : t('Nenhuma opção aqui difere do padrão.')));
  }

  function drawSavebar() {
    const n = Object.keys(changes).length;
    savebar.hidden = n === 0;
    savebar.replaceChildren(h('span', { class: 'dot' }), h('span', { class: 'grow' }, h('b', {}, n), ' ' + (n === 1 ? t('alteração não salva') : t('alterações não salvas'))),
      h('button', { class: 'btn btn-sm btn-ghost', onclick: review }, t('Revisar')),
      h('button', { class: 'btn btn-sm btn-ghost', onclick: () => { for (const k in changes) delete changes[k]; drawSavebar(); drawCats(); drawContent(); } }, t('Descartar')),
      h('button', { class: 'btn btn-sm btn-primary', onclick: save }, t('Salvar')));
  }

  function diffTable() {
    return h('table', { class: 'diff' }, h('tbody', {}, Object.entries(changes).map(([id, val]) => {
      const o = byId[id];
      return h('tr', {}, h('td', {}, h('div', {}, oname(o)), h('div', { class: 'f-key' }, id)), h('td', { class: 'old' }, fmtVal(o, o.value)), h('td', {}, '→'), h('td', { class: 'new' }, fmtVal(o, val)));
    })));
  }
  async function review() {
    const r = await modal({ title: t('Revisar alterações'), body: diffTable(), wide: true, actions: [{ label: t('Voltar'), value: false }, { label: t('Salvar'), value: true, cls: 'btn-primary' }] });
    if (r) save();
  }
  async function save() {
    try {
      const r = await api('/options/' + file, { method: 'POST', body: { changes, mtime } });
      for (const [id, val] of Object.entries(changes)) byId[id].value = byId[id].kind === 'float' && !String(val).includes('.') ? val + '.0' : val;
      for (const k in changes) delete changes[k];
      mtime = r.mtime;
      drawSavebar(); drawCats(); drawContent();
      toast(r.msg + t(' Backup criado automaticamente.'));
      await pollStatus();
      if (ST?.status.state === 'online') applyPrompt();
    } catch (e) {
      toast(e.message, 'bad', 9000);
      if (e.status === 409 && await confirmBox(t('Arquivo alterado'), t('O arquivo mudou desde que você abriu a página. Recarregar agora? (suas alterações não salvas serão perdidas)'), t('Recarregar'))) { for (const k in changes) delete changes[k]; route(); }
    }
  }
  async function applyPrompt() {
    const actions = [{ label: t('Depois'), value: null }];
    if (file === 'ini') actions.push({ label: t('Recarregar opções agora'), value: 'reload' });
    actions.push({ label: t('Reiniciar servidor…'), value: 'restart', cls: 'btn-primary' });
    const a = await modal({ title: t('Aplicar alterações?'), body: file === 'ini'
      ? t('Muitas opções do servidor valem na hora com “Recarregar opções” (sem derrubar ninguém). Outras, como portas, mods e mapas, precisam de reinício.')
      : t('As regras do mundo só passam a valer depois de reiniciar o servidor.'), actions });
    if (a === 'reload') run(() => api('/server/reload', { method: 'POST' }));
    if (a === 'restart') restartFlow();
  }

  v.replaceChildren(h('div', { class: 'settings' }, catsEl, content), savebar);
  drawCats(); drawContent(); drawSavebar();
}

// ============================================================ Nascimento

const TOWN_INFO = {
  'Muldraugh, KY': t('Cidade média, muitos zumbis. Clássica.'),
  'West Point, KY': t('Cidade grande e perigosa, muito loot.'),
  'Rosewood, KY': t('Pequena e tranquila. Ótima para iniciantes.'),
  'Riverside, KY': t('Tranquila, à beira do rio. Boa para iniciantes.'),
};
async function pageSpawn(v) {
  const { regions } = await api('/spawn');
  const state = Object.fromEntries(regions.map(r => [r.name, r.enabled]));
  const orig = { ...state };
  leaveGuard = () => regions.some(r => state[r.name] !== orig[r.name]);
  const grid = h('div', { class: 'spawn' });
  const saveBtn = h('button', { class: 'btn btn-primary', onclick: save, disabled: true }, t('Salvar'));
  const draw = () => {
    grid.replaceChildren(...regions.map(r => {
      const cb = h('input', { type: 'checkbox', checked: state[r.name], onchange: e => { state[r.name] = e.target.checked; draw(); } });
      return h('label', { class: state[r.name] ? 'on' : '' }, h('span', { class: 'switch' }, cb, h('span')),
        h('div', {}, h('b', {}, r.name.replace(', KY', '')), h('small', { class: 'mut' }, r.custom ? t('Ponto personalizado (arquivo spawnpoints)') : TOWN_INFO[r.name] || '')));
    }));
    saveBtn.disabled = !leaveGuard();
  };
  async function save() {
    const enabled = regions.filter(r => state[r.name]).map(r => r.name);
    const r = await run(() => api('/spawn', { method: 'POST', body: { enabled } }));
    if (r) { Object.assign(orig, state); draw(); if (ST?.status.state === 'online') { if (await confirmBox(t('Aplicar'), t('As cidades de nascimento valem após reiniciar o servidor. Reiniciar agora?'), t('Reiniciar…'))) restartFlow(); } }
  }
  v.replaceChildren(h('div', { class: 'stack', style: { gap: '16px' } },
    h('div', { class: 'alert alert-info' }, h('span', {}, t('Escolha em quais cidades os jogadores podem nascer. Se só uma estiver marcada, todos começam juntos nela.'))),
    grid, h('div', { class: 'row' }, saveBtn, h('a', { href: '#/servidor', class: 'btn btn-ghost' }, t('Ponto fixo por coordenadas (SpawnPoint) →')))));
  draw();
}

// ============================================================ Mods (Oficina da Steam)

async function pageMods(v) {
  const data = await api('/mods');
  let mtime = data.mtime;
  // modelo editável: itens do Workshop, Mod IDs ativados e ordem de carregamento
  let items = data.items.map(it => ({ id: it.id, meta: it.meta, local: it.local, status: it.status, mod_ids: it.mod_ids, maps: it.maps,
    on: new Set(it.enabled_mods), onMaps: new Set(it.enabled_maps), isNew: false }));
  let order = [...data.mods];
  const snap = () => JSON.stringify([items.map(i => [i.id, [...i.on].sort(), [...i.onMaps].sort()]), order]);
  let saved = snap();
  const dirty = () => snap() !== saved;
  leaveGuard = dirty;

  const owner = id => items.find(i => i.on.has(id));
  const wsUrl = id => 'https://steamcommunity.com/sharedfiles/filedetails/?id=' + encodeURIComponent(id);
  const STATUS = {
    ok: ['badge-acc', t('Instalado')],
    pending: ['badge-warn', t('Será baixado ao reiniciar o servidor')],
    update: ['badge-info', t('Atualização disponível: reinicie para baixar')],
    missing_id: ['badge-bad', t('Mod ID não encontrado nos arquivos baixados')],
    no_mods: ['badge-warn', t('Nenhum Mod ID ativado')],
    new: ['badge-info', t('Novo (salve e reinicie)')],
  };

  const setMod = (it, id, on) => {
    if (on) { it.on.add(id); if (!order.includes(id)) order.push(id); }
    else { it.on.delete(id); if (!owner(id)) order = order.filter(x => x !== id); }
    draw();
  };
  const setMap = (it, m, on) => { on ? it.onMaps.add(m) : it.onMaps.delete(m); draw(); };
  const remove = async it => {
    if (!await confirmBox(t('Remover mod'), t('Remover “{0}” do servidor? Os Mod IDs e mapas dele serão desativados.', it.meta?.title || it.id), t('Remover'), true)) return;
    items = items.filter(x => x !== it);
    order = order.filter(id => owner(id) || !it.mod_ids.includes(id));
    draw();
  };
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= order.length) return; [order[i], order[j]] = [order[j], order[i]]; draw(); };

  // ---- adicionar: link / ID / coleção (ou nome, se a busca estiver configurada)
  const input = h('input', { class: 'grow', placeholder: data.search ? t('Link, ID ou coleção do Workshop, ou nome do mod') : t('Cole o link, o ID ou uma coleção do Workshop') });
  const go = h('button', { class: 'btn btn-primary' }, t('Adicionar'));
  const find = async () => {
    const q = input.value.trim();
    if (!q) return input.focus();
    go.disabled = true;
    try {
      const byId = /\d{6,}/.test(q);
      if (!byId && !data.search) { toast(t('Cole o link do mod (a busca por nome exige STEAM_API_KEY).'), 'warn', 6000); return; }
      const r = await api(byId ? '/mods/lookup' : '/mods/search?q=' + encodeURIComponent(q), byId ? { method: 'POST', body: { input: q } } : undefined);
      if (!r.items.length) { toast(t('Nada encontrado.'), 'warn'); return; }
      await pick(r.items, !byId);
    } catch (e) { toast(tS(e.message), 'bad', 7000); }
    finally { go.disabled = false; }
  };
  go.onclick = find;
  input.addEventListener('keydown', e => e.key === 'Enter' && find());

  const thumb = (url, size = 56) => url ? h('img', { class: 'mod-thumb', src: url, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', style: { width: size + 'px', height: size + 'px' } }) : h('div', { class: 'mod-thumb', style: { width: size + 'px', height: size + 'px' } }, 'M');
  const compat = m => m?.b42 ? h('span', { class: 'badge badge-acc', title: t('O autor marcou o mod como compatível com o Build 42') }, 'B42')
    : m ? h('span', { class: 'badge badge-warn', title: t('O autor não marcou compatibilidade com o Build 42. Pode não funcionar.') }, t('B42 não indicado')) : null;

  async function pick(found, fromSearch) {
    const rows = found.map(it => {
      const exists = items.some(x => x.id === it.id);
      const ok = !it.error && !exists;
      const sel = h('input', { type: 'checkbox', checked: ok && !fromSearch, disabled: !ok });
      const boxes = it.mod_ids.map(id => ({ id, cb: h('input', { type: 'checkbox', checked: true }) }));
      const manual = h('input', { placeholder: t('Mod ID (opcional)'), style: { maxWidth: '220px' } });
      const mapBoxes = it.maps.map(m => ({ m, cb: h('input', { type: 'checkbox', checked: true }) }));
      const el = h('div', { class: 'mod-pick' + (ok ? '' : ' off') },
        h('label', { class: 'row nowrap', style: { alignItems: 'flex-start', gap: '12px' } }, sel, thumb(it.preview, 64),
          h('div', { class: 'grow' },
            h('div', { class: 'row', style: { gap: '6px' } }, h('b', {}, it.title || it.id), compat(it), exists && h('span', { class: 'badge' }, t('Já adicionado'))),
            h('div', { class: 'mut', style: { fontSize: '12.5px' } }, `#${it.id}`, it.size ? ' · ' + fmtBytes(it.size) : '', it.time_updated ? ' · ' + t('atualizado {0}', rel(new Date(it.time_updated * 1000).toISOString())) : '',
              ' · ', h('a', { href: wsUrl(it.id), target: '_blank', rel: 'noopener' }, t('ver na Steam'))),
            it.error && h('div', { class: 'f-err' }, tS(it.error)))),
        ok && h('div', { class: 'mod-pick-opts' },
          boxes.length ? [h('small', { class: 'mut' }, t('Mod IDs encontrados na descrição:')), h('div', { class: 'row' }, boxes.map(b => h('label', { class: 'chk' }, b.cb, h('code', {}, b.id))))]
            : [h('small', { class: 'mut' }, t('A descrição não informa o Mod ID. Deixe em branco: depois do download o painel mostra os Mod IDs encontrados para você ativar.')), manual],
          mapBoxes.length ? [h('small', { class: 'mut' }, t('Mapas:')), h('div', { class: 'row' }, mapBoxes.map(b => h('label', { class: 'chk' }, b.cb, b.m)))] : null));
      return { it, ok, sel, boxes, manual, mapBoxes, el };
    });
    const nOk = rows.filter(r => r.ok).length;
    const r = await modal({ title: found.length > 1 ? t('{0} itens encontrados', found.length) : t('Adicionar mod'), wide: true,
      body: h('div', { class: 'stack' },
        found.length > 1 && h('div', { class: 'mut' }, t('Marque os itens que quer adicionar.')),
        h('div', { class: 'stack', style: { gap: '10px' } }, rows.map(r => r.el)),
        h('div', { class: 'alert alert-info' }, h('span', {}, t('Mods valem a partir do próximo reinício: o servidor baixa os arquivos da Steam ao iniciar.')))),
      actions: [{ label: t('Cancelar'), value: null }, nOk ? { label: t('Adicionar selecionados'), cls: 'btn-primary', value: true } : null].filter(Boolean) });
    if (!r) return;
    let added = 0;
    for (const row of rows) {
      if (!row.ok || !row.sel.checked) continue;
      const ids = row.boxes.filter(b => b.cb.checked).map(b => b.id);
      row.manual.value.split(/[;,\s]+/).map(x => x.replace(/^\\/, '').trim()).filter(Boolean).forEach(x => ids.includes(x) || ids.push(x));
      const it = { id: row.it.id, meta: row.it, local: null, status: 'new', mod_ids: [...new Set([...row.it.mod_ids, ...ids])], maps: row.it.maps,
        on: new Set(), onMaps: new Set(row.mapBoxes.filter(b => b.cb.checked).map(b => b.m)), isNew: true };
      items.push(it);
      ids.forEach(id => setMod(it, id, true));
      added++;
    }
    input.value = '';
    if (added) toast(t('{0} mod(s) adicionado(s). Salve para aplicar.', added));
    draw();
  }

  // ---- desenho
  const addCard = h('div', { class: 'card' });
  const listCard = h('div', { class: 'card' });
  const orderCard = h('div', { class: 'card' });
  const savebar = h('div', { class: 'savebar', hidden: true });

  const save = async () => {
    const body = { mtime, order, items: items.map(i => ({ id: i.id, maps: [...i.onMaps], meta: i.meta || null })) };
    const r = await run(() => api('/mods', { method: 'POST', body }));
    if (!r) return;
    saved = snap(); mtime = r.mtime;
    items.forEach(i => { if (i.isNew) { i.isNew = false; } });
    draw();
    if (ST?.status.state === 'online') {
      if (await confirmBox(t('Reiniciar agora?'), t('Os mods só são baixados e ativados quando o servidor reinicia.'), t('Reiniciar…'))) restartFlow();
    }
  };

  function draw() {
    addCard.replaceChildren(
      h('h2', {}, t('Adicionar mods')),
      h('div', { class: 'row nowrap' }, input, go),
      h('p', { class: 'mut', style: { margin: '10px 0 0', fontSize: '13px' } },
        t('Encontre o mod na Oficina da Steam, copie o link da página (ou de uma coleção) e cole aqui.'), ' ',
        h('a', { href: 'https://steamcommunity.com/app/108600/workshop/', target: '_blank', rel: 'noopener' }, t('Abrir a Oficina do Project Zomboid ↗'))));

    listCard.replaceChildren(
      h('h2', {}, t('Mods no servidor ({0})', items.length)),
      items.length ? h('div', { class: 'stack', style: { gap: '10px' } }, items.map(it => {
        const m = it.meta, st = STATUS[it.isNew ? 'new' : it.status] || STATUS.ok;
        const localIds = new Set((it.local?.mods || []).map(x => x.id));
        return h('div', { class: 'mod-row' },
          thumb(m?.preview),
          h('div', { class: 'grow', style: { minWidth: 0 } },
            h('div', { class: 'row', style: { gap: '6px' } }, h('b', {}, m?.title || it.id), compat(m), h('span', { class: 'badge ' + st[0] }, st[1])),
            h('div', { class: 'mut', style: { fontSize: '12.5px' } }, `#${it.id}`, m?.size ? ' · ' + fmtBytes(m.size) : '', ' · ', h('a', { href: wsUrl(it.id), target: '_blank', rel: 'noopener' }, t('ver na Steam'))),
            h('div', { class: 'mod-ids' },
              it.mod_ids.length ? it.mod_ids.map(id => h('label', { class: 'chk' + (it.local && !localIds.has(id) ? ' warn' : ''), title: it.local && !localIds.has(id) ? t('Não existe nos arquivos baixados deste mod') : '' },
                h('input', { type: 'checkbox', checked: it.on.has(id), onchange: e => setMod(it, id, e.target.checked) }), h('code', {}, id)))
                : h('span', { class: 'mut', style: { fontSize: '12.5px' } }, t('Mod IDs aparecem aqui depois do download (reinicie o servidor).')),
              it.maps.map(mp => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: it.onMaps.has(mp), onchange: e => setMap(it, mp, e.target.checked) }), icon('map', 14), mp)))),
          h('button', { class: 'btn btn-sm btn-ghost', onclick: () => remove(it), title: t('Remover'), 'aria-label': t('Remover') }, icon('trash', 16)));
      })) : h('div', { class: 'empty' }, t('Nenhum mod ainda. Cole o link de um mod acima para começar.')));

    orderCard.hidden = order.length < 2 && order.every(id => owner(id));
    orderCard.replaceChildren(
      h('h2', {}, t('Ordem de carregamento')),
      h('p', { class: 'mut', style: { marginTop: 0, fontSize: '13px' } }, t('Mods de base (frameworks, bibliotecas) devem vir antes dos que dependem deles.')),
      h('div', { class: 'stack', style: { gap: '4px' } }, order.map((id, i) => {
        const it = owner(id);
        return h('div', { class: 'order-row' }, h('span', { class: 'mut2' }, String(i + 1).padStart(2, '0')), h('code', { class: 'grow' }, id),
          h('span', { class: 'mut', style: { fontSize: '12px' } }, it ? (it.meta?.title || it.id) : t('sem item do Workshop')),
          h('button', { class: 'btn btn-xs btn-ghost', disabled: i === 0, onclick: () => move(i, -1), title: t('Subir') }, '↑'),
          h('button', { class: 'btn btn-xs btn-ghost', disabled: i === order.length - 1, onclick: () => move(i, 1), title: t('Descer') }, '↓'),
          !it && h('button', { class: 'btn btn-xs btn-ghost', onclick: () => { order.splice(i, 1); draw(); }, title: t('Remover') }, '✕'));
      })));

    const d = dirty();
    savebar.hidden = !d;
    savebar.replaceChildren(h('span', { class: 'dot' }), h('span', { class: 'grow' }, t('Alterações não salvas')),
      h('button', { class: 'btn btn-ghost', onclick: () => route() }, t('Descartar')),
      h('button', { class: 'btn btn-primary', onclick: save }, t('Salvar')));
  }

  draw();
  v.replaceChildren(h('div', { class: 'stack', style: { gap: '16px', paddingBottom: '70px' } }, addCard, listCard, orderCard), savebar);
}

// ============================================================ Agendamentos

async function pageSchedule(v) {
  const data = await api('/schedule');
  let times = [...data.schedule.times], warn = data.schedule.warn_minutes;
  const list = h('div', { class: 'stack' });
  const nextEl = h('b');
  const timeIn = h('input', { type: 'time', value: '05:00' });
  const warnSel = h('select', { onchange: e => warn = +e.target.value }, [0, 1, 5, 10, 15].map(m => h('option', { value: m, selected: m === warn }, m ? t('{0} minuto(s) antes', m) : t('Sem aviso'))));
  const draw = () => {
    list.replaceChildren(...(times.length ? times.map((tm, i) => h('div', { class: 'player-chip' }, icon('clock'), h('b', { class: 'grow' }, t('Todo dia às {0}', tm)),
      h('button', { class: 'btn btn-xs btn-danger', onclick: () => { times.splice(i, 1); draw(); } }, t('Remover')))) : [h('div', { class: 'empty' }, t('Nenhum reinício automático configurado.'))]));
  };
  const save = async () => {
    const r = await run(() => api('/schedule', { method: 'POST', body: { times, warn_minutes: warn } }));
    if (r) { nextEl.textContent = r.next ? fmtDate(r.next) : '—'; pollStatus(); }
  };
  nextEl.textContent = data.next ? fmtDate(data.next) : '—';
  v.replaceChildren(h('div', { class: 'grid g2' },
    h('div', { class: 'card' }, h('h2', {}, t('Reinício automático diário')),
      h('p', { class: 'mut', style: { marginTop: 0 } }, t('Reinicia o servidor nos horários abaixo (fuso {0}). Mantém o servidor leve e aplica atualizações do jogo. Se o servidor estiver parado, nada acontece.', data.tz)),
      list,
      h('div', { class: 'row', style: { marginTop: '12px' } }, timeIn, h('button', { class: 'btn', onclick: () => { if (timeIn.value && !times.includes(timeIn.value)) { times.push(timeIn.value); times.sort(); draw(); } } }, t('+ Adicionar horário'))),
      h('div', { class: 'row', style: { marginTop: '16px' } }, h('span', { class: 'mut' }, t('Avisar os jogadores:')), warnSel),
      h('div', { class: 'row', style: { marginTop: '18px' } }, h('button', { class: 'btn btn-primary', onclick: save }, t('Salvar agendamento')))),
    h('div', { class: 'card' }, h('h2', {}, t('Próxima execução')), h('div', { style: { fontSize: '20px' } }, nextEl),
      h('p', { class: 'mut' }, t('Os jogadores recebem avisos no chat (no tempo escolhido e de novo 1 minuto antes). O mundo é salvo antes de desligar.')))));
  draw();
}

// ============================================================ Backups

async function pageBackups(v) {
  let W = null, C = null;
  const worldCard = h('div', { class: 'card' });
  const listCard = h('div', { class: 'card' });
  const cfgCard = h('div', { class: 'card' });

  const load = async () => {
    [W, C] = await Promise.all([api('/world'), api('/backups')]);
    draw();
  };
  const busyOp = async (label, fn) => {
    worldCard.querySelectorAll('button').forEach(b => b.disabled = true);
    listCard.querySelectorAll('button').forEach(b => b.disabled = true);
    const tt = toast(label + ' ' + t('Isso pode levar alguns segundos.'), 'info', 60000);
    const r = await run(fn);
    tt?.remove?.();
    await load();
    return r;
  };
  const parts = s => [s.world && t('Mundo'), s.db && t('Contas'), s.config && 'Config.'].filter(Boolean)
    .map(l => h('span', { class: 'badge' }, l));

  const restore = async s => {
    const opts = [
      ['world', s.world, true, t('Mundo'), t('Mapa, construções, itens, zumbis, veículos e os personagens dos jogadores (posição, inventário, habilidades).')],
      ['db', s.db, true, t('Contas'), t('Usuários, senhas e níveis de acesso (admin, moderador…) e banimentos.')],
      ['config', s.config, false, t('Configuração'), t('Opções do servidor e regras do mundo como estavam na época do backup.')],
    ];
    const boxes = {};
    const body = h('div', { class: 'stack' },
      h('div', {}, t('Backup de '), h('b', {}, fmtDate(s.mtime)), ` (${rel(s.mtime)}) · ${tS(s.label)}`),
      h('div', { class: 'mut', style: { fontSize: '13px' } }, t('O que restaurar:')),
      opts.map(([k, avail, def, title, desc]) => {
        const cb = h('input', { type: 'checkbox', checked: avail && def, disabled: !avail });
        boxes[k] = cb;
        return h('label', { class: 'restore-opt' + (avail ? '' : ' off') }, h('span', { class: 'switch' }, cb, h('span')),
          h('div', {}, h('b', {}, title, avail ? '' : t(' (não incluído neste backup)')), h('div', { class: 'mut' }, desc)));
      }),
      h('div', { class: 'alert alert-info' }, t('Antes de restaurar, o painel guarda uma cópia completa do estado atual. Se mudar de ideia, é só restaurar essa cópia.')));
    const ok = await modal({ title: t('Restaurar backup'), body, actions: [{ label: t('Cancelar'), value: null }, { label: t('Restaurar'), cls: 'btn-primary', value: () => Object.fromEntries(Object.entries(boxes).map(([k, b]) => [k, b.checked])) }] });
    if (!ok) return;
    if (!ok.world && !ok.db && !ok.config) return toast('Nada selecionado.', 'bad');
    const r = await busyOp(t('Restaurando…'), () => api('/world/restore', { method: 'POST', body: { id: s.id, ...ok } }));
    if (r) {
      const go = await confirmBox(t('Backup restaurado'), h('div', { class: 'stack' }, h('div', {}, r.msg), h('div', {}, t('Iniciar o servidor agora?'))), t('Iniciar servidor'));
      if (go) startServer();
    }
  };
  const snapshot = () => busyOp(t('Copiando o mundo…'), () => api('/world/snapshot', { method: 'POST', body: {} }));
  const newWorld = async () => {
    const inp = h('input', { placeholder: t('NOVO'), autocomplete: 'off' });
    const ok = await modal({ title: t('Começar um mundo novo'), body: h('div', { class: 'stack' },
      h('div', {}, t('O mundo atual (mapa, construções e personagens) é '), h('b', {}, 'arquivado'), t(' e o servidor cria um mundo do zero na próxima vez que iniciar. As contas dos jogadores e as configurações continuam.')),
      h('div', { class: 'mut' }, t('O mundo arquivado aparece na lista abaixo e pode ser restaurado depois.')),
      h('label', {}, t('Digite NOVO para confirmar')), inp),
      actions: [{ label: t('Cancelar'), value: null }, { label: t('Arquivar e começar do zero'), cls: 'btn-danger', value: () => inp.value.trim().toUpperCase() === t('NOVO') }] });
    if (ok === null) return;
    if (!ok) return toast('Confirmação incorreta. Nada foi feito.', 'bad');
    const r = await busyOp(t('Arquivando…'), () => api('/world/new', { method: 'POST', body: {} }));
    if (r && await confirmBox(t('Mundo arquivado'), r.msg + t(' Iniciar o servidor agora?'), t('Iniciar servidor'))) startServer();
  };
  const del = async s => {
    if (!await confirmBox(t('Apagar cópia'), h('div', {}, t('Apagar definitivamente '), h('code', {}, s.note), ' (' + fmtBytes(s.size) + ')? ' + t('Não dá para desfazer.')), t('Apagar'), true)) return;
    busyOp(t('Apagando…'), () => api('/world/delete', { method: 'POST', body: { id: s.id } }));
  };

  const viewCfg = async name => {
    const r = await api('/backups/config/' + encodeURIComponent(name));
    const a = await modal({ title: name, wide: true, body: h('pre', {}, r.content), actions: [{ label: t('Fechar'), value: null }, { label: t('Restaurar esta versão'), value: 'restore', cls: 'btn-primary' }] });
    if (a === 'restore') restoreCfg(name);
  };
  const restoreCfg = async name => {
    if (!await confirmBox(t('Restaurar configuração'), t('Substituir o arquivo atual pelo backup “{0}”? A versão atual também será guardada como backup.', name), t('Restaurar'))) return;
    if (await run(() => api('/backups/config/' + encodeURIComponent(name) + '/restore', { method: 'POST' }))) load();
  };
  const table = (rows, cols, empty, cls = '') => rows.length ? h('div', { class: 'table-wrap' }, h('table', { class: cls }, h('thead', {}, h('tr', {}, cols.map(c => h('th', {}, c[0])))), h('tbody', {}, rows.map(r => h('tr', {}, cols.map(c => h('td', {}, c[1](r)))))))) : h('div', { class: 'empty' }, empty);

  const draw = () => {
    const idle = W.idle, cur = W.current, online = ST?.status.state === 'online' || ST?.status.state === 'starting';
    worldCard.replaceChildren(
      h('div', { class: 'row' }, h('h2', { class: 'grow', style: { margin: 0 } }, t('Mundo atual')),
        h('button', { class: 'btn btn-sm', disabled: !idle || !cur.exists, onclick: snapshot, title: t('Guarda uma cópia completa (mundo, contas e configuração) em old-worlds') }, t('Fazer cópia agora')),
        h('button', { class: 'btn btn-sm btn-danger', disabled: !idle || !cur.exists, onclick: newWorld }, t('Começar mundo novo'))),
      h('div', { class: 'stats', style: { marginTop: '12px' } },
        h('div', { class: 'stat' }, h('small', {}, t('Último salvamento')), h('b', {}, cur.exists ? rel(cur.mtime) : t('Nenhum mundo ainda'))),
        h('div', { class: 'stat' }, h('small', {}, t('Tamanho')), h('b', {}, cur.exists ? fmtBytes(cur.size) : '—')),
        h('div', { class: 'stat' }, h('small', {}, t('Pasta')), h('b', { style: { fontSize: '13px' } }, h('code', {}, cur.path)))),
      W.busy ? h('div', { class: 'alert alert-info', style: { marginTop: '12px' } }, h('span', { class: 'spinner' }), tS(W.busy)) :
      idle ? h('div', { class: 'alert alert-ok', style: { marginTop: '12px' } }, t('Servidor parado: pode restaurar backups ou trocar o mundo.')) :
        h('div', { class: 'alert alert-warn', style: { marginTop: '12px' } },
          h('span', { class: 'grow' }, online ? t('Para restaurar ou trocar o mundo, pare o servidor primeiro. Assim nada é perdido nem corrompido.') : t('Aguardando o servidor ficar totalmente parado…')),
          online && h('button', { class: 'btn btn-sm', onclick: stopFlow }, t('⏹ Parar servidor'))));
    const src = W.sources || [];
    listCard.replaceChildren(
      h('h2', {}, t('Backups do mundo')),
      h('p', { class: 'mut', style: { marginTop: 0 } }, t('O jogo cria um backup automático a cada inicialização (guarda os últimos 5) e ao mudar de versão. Cópias manuais, mundos arquivados e cópias de segurança ficam guardados até você apagar.')),
      table(src, [
        [t('Data'), s => h('div', {}, h('b', {}, fmtDate(s.mtime)), h('div', { class: 'mut', style: { fontSize: '12px' } }, rel(s.mtime)))],
        [t('Tipo'), s => h('div', {}, h('span', { class: 'badge ' + (s.kind === 'snapshot' ? 'badge-info' : '') }, tS(s.label)),
          s.kind === 'snapshot' ? h('div', { class: 'mut', style: { fontSize: '11.5px', marginTop: '3px' } }, h('code', {}, s.note)) : null)],
        [t('Contém'), s => h('div', { class: 'row', style: { gap: '4px' } }, parts(s).length ? parts(s) : h('span', { class: 'mut' }, s.note || 'vazio'))],
        [t('Tamanho'), s => fmtBytes(s.size)],
        ['', s => h('div', { class: 'row nowrap', style: { justifyContent: 'flex-end' } },
          h('button', { class: 'btn btn-xs btn-primary', disabled: !idle || !(s.world || s.db || s.config), title: idle ? '' : t('Pare o servidor primeiro'), onclick: () => restore(s) }, t('Restaurar…')),
          s.kind === 'snapshot' ? h('button', { class: 'btn btn-xs btn-ghost', onclick: () => del(s), title: t('Apagar'), 'aria-label': t('Apagar') }, icon('trash', 16)) : null)],
      ], t('Nenhum backup ainda. O primeiro é criado quando o servidor iniciar.'), 'bk'));
    cfgCard.replaceChildren(h('h2', {}, t('Histórico de configurações')),
      h('p', { class: 'mut', style: { marginTop: 0 } }, t('Toda vez que uma configuração é salva pelo painel, a versão anterior fica guardada aqui.')),
      table(C.config || [], [[t('Arquivo'), r => h('code', {}, r.name)], [t('Data'), r => fmtDate(r.mtime)], ['', r => h('div', { class: 'row nowrap', style: { justifyContent: 'flex-end' } },
        h('button', { class: 'btn btn-xs', onclick: () => viewCfg(r.name) }, t('Ver')), h('button', { class: 'btn btn-xs', onclick: () => restoreCfg(r.name) }, t('Restaurar')))]], t('Nenhuma alteração feita pelo painel ainda.')));
  };

  await load();
  // acompanha o estado do servidor: libera os botões quando ele termina de parar
  let checking = false, prev = ST?.status.state;
  statusSubs.add(async st => {
    if (!st || checking) return;
    const cur = st.status.state, changed = cur !== prev;
    prev = cur;
    if (!changed && !(cur === 'stopped' && !W.idle)) return;
    checking = true;
    try { const w = await api('/world'); if (w.idle !== W.idle || w.busy !== W.busy || changed) { W = w; draw(); } } catch {}
    checking = false;
  });
  v.replaceChildren(h('div', { class: 'stack', style: { gap: '16px' } }, worldCard, listCard, cfgCard));
}

// ============================================================ Arquivos

async function pageFiles(v) {
  const FILES = [['ini', t('Servidor (.ini)')], ['sandbox', t('Sandbox (.lua)')], ['spawnregions', t('Regiões de nascimento')], ['spawnpoints', t('Pontos de nascimento')]];
  let key = 'ini', original = '';
  const ta = h('textarea', { spellcheck: false, style: { width: '100%', height: 'calc(100vh - 290px)', minHeight: '300px' } });
  const pathEl = h('code');
  const tabs = h('div', { class: 'tabs' });
  leaveGuard = () => ta.value !== original;
  const load = async k => {
    if (leaveGuard() && !confirm(t('Descartar alterações neste arquivo?'))) return;
    key = k;
    tabs.replaceChildren(...FILES.map(([id, l]) => h('button', { class: id === key ? 'on' : '', onclick: () => load(id) }, l)));
    const r = await api('/files/' + k);
    ta.value = original = r.content;
    pathEl.textContent = r.path;
  };
  const save = async () => {
    if (!await confirmBox(t('Salvar arquivo'), t('A edição direta não é validada: um erro de sintaxe pode impedir o servidor de iniciar. Um backup da versão atual será criado. Continuar?'), t('Salvar'))) return;
    const r = await run(() => api('/files/' + key, { method: 'POST', body: { content: ta.value } }));
    if (r) original = ta.value;
  };
  ta.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); } });
  v.replaceChildren(
    h('div', { class: 'alert alert-warn', style: { marginBottom: '14px' } }, h('span', {}, t('Modo avançado. Prefira as telas “Servidor” e “Regras do mundo”, que validam cada valor.'))),
    tabs, h('div', { class: 'row', style: { marginBottom: '8px' } }, pathEl, h('span', { class: 'sp' }), h('small', { class: 'mut' }, t('Ctrl+S para salvar')), h('button', { class: 'btn btn-primary btn-sm', onclick: save }, t('Salvar'))), ta);
  await load('ini');
}

// ============================================================ início

pollStatus().then(route);
