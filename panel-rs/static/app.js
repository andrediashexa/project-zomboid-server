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
  if (r.status === 401) { location.href = '/login'; throw new Error('sessão expirada'); }
  let j = {};
  try { j = await r.json(); } catch {}
  if (r.status === 403 && j.must_change) { location.href = '/setup'; throw new Error(j.error); }
  if (!r.ok) { const e = new Error(j.error || `Erro ${r.status}`); e.status = r.status; throw e; }
  return j;
}

function toast(msg, type = 'ok', ms = 4200) {
  const t = h('div', { class: 'toast ' + type }, msg);
  $('#toasts').append(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 300); }, ms);
  return t;
}
async function run(fn, okMsg) {
  try { const r = await fn(); const m = okMsg || r?.msg; if (m) toast(m); return r; }
  catch (e) { toast(e.message, 'bad', 7000); return null; }
}

function modal({ title, body, actions, wide }) {
  return new Promise(resolve => {
    const close = v => { bg.remove(); document.removeEventListener('keydown', esc); resolve(v); };
    const esc = e => { if (e.key === 'Escape') close(null); };
    document.addEventListener('keydown', esc);
    const foot = h('div', { class: 'modal-f' }, (actions || [{ label: 'Fechar', value: null }]).map(a =>
      h('button', { class: 'btn ' + (a.cls || ''), onclick: () => close(typeof a.value === 'function' ? a.value() : a.value) }, a.label)));
    const bg = h('div', { class: 'modal-bg', onmousedown: e => { if (e.target === bg) close(null); } },
      h('div', { class: 'modal' + (wide ? ' wide' : ''), role: 'dialog' },
        h('div', { class: 'modal-h' }, title), h('div', { class: 'modal-b' }, body), foot));
    $('#modal-root').append(bg);
    setTimeout(() => (bg.querySelector('input,select,textarea') || foot.lastChild)?.focus(), 30);
  });
}
const confirmBox = (title, text, label = 'Confirmar', danger = false) =>
  modal({ title, body: text, actions: [{ label: 'Cancelar', value: false }, { label, value: true, cls: danger ? 'btn-danger' : 'btn-primary' }] });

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
  const p = modal({ title, body, actions: [{ label: 'Cancelar', value: null }, { label, cls: 'btn-primary', value: () => Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value])) }] });
  setTimeout(() => { bodyOk = $('#modal-root .modal-f .btn-primary'); }, 0);
  return p;
}

const fmtBytes = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1073741824).toFixed(2) + ' GB';
const fmtDate = s => s ? new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
function rel(s) {
  if (!s) return '—';
  const d = (Date.now() - new Date(s).getTime()) / 1000;
  const f = Math.abs(d), fut = d < 0;
  const v = f < 60 ? 'menos de 1 min' : f < 3600 ? Math.round(f / 60) + ' min' : f < 86400 ? Math.round(f / 3600) + ' h' : Math.round(f / 86400) + ' d';
  return fut ? 'em ' + v : 'há ' + v;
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
  online: ['online', 'Online'], starting: ['starting', 'Iniciando'], stopped: ['stopped', 'Parado'], offline: ['offline', 'Offline'],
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
  document.title = `${ST.name} · Painel`;
  const ss = $('#side-status');
  ss.replaceChildren(h('span', { class: 'dot ' + cls }), h('span', { class: 'txt' }, label + (ST.status.state === 'online' ? ` · ${ST.status.players.length} online` : '')));

  // ações do topo
  const ta = $('#top-actions');
  ta.replaceChildren(...serverButtons(true));

  // banners
  const b = $('#banners');
  b.replaceChildren();
  if (ST.pending) {
    b.append(h('div', { class: 'alert alert-warn' }, '⏳',
      h('span', { class: 'grow' }, h('b', {}, ST.pending.kind === 'stop' ? 'Desligamento agendado' : 'Reinício agendado'), ` · ${ST.pending.msg} · executa em `, h('b', { class: 'cd', 'data-at': ST.pending.at }, countdown(ST.pending.at))),
      h('button', { class: 'btn btn-sm', onclick: () => run(() => api('/server/cancel', { method: 'POST' })).then(pollStatus) }, 'Cancelar')));
  } else if (ST.restart_needed) {
    b.append(h('div', { class: 'alert alert-info' }, 'ℹ',
      h('span', { class: 'grow' }, 'Há configurações salvas que só passam a valer depois de reiniciar o servidor.'),
      h('button', { class: 'btn btn-sm', onclick: () => restartFlow() }, 'Reiniciar…')));
  }
  if (ST.default_pass) {
    b.append(h('div', { class: 'alert alert-bad' }, '🔓',
      h('span', { class: 'grow' }, h('b', {}, 'O painel está com a senha padrão admin / admin.'), ' Qualquer pessoa na rede pode entrar e controlar o servidor.'),
      h('button', { class: 'btn btn-sm', onclick: changePassword }, 'Alterar senha')));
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
    h('label', {}, 'Senha atual'), f.current,
    h('label', {}, 'Usuário'), f.user,
    h('label', {}, 'Nova senha (mínimo 8 caracteres)'), f.password,
    h('label', {}, 'Repita a nova senha'), f.confirm,
    h('div', { class: 'mut', style: { fontSize: '12.5px' } }, 'Outras sessões abertas do painel serão encerradas.'));
  for (;;) {
    const r = await modal({ title: 'Alterar senha do painel', body, actions: [{ label: 'Cancelar', value: null }, { label: 'Salvar', cls: 'btn-primary', value: () => Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])) }] });
    if (!r) return;
    if (r.password !== r.confirm) { toast('As senhas não conferem.', 'bad'); continue; }
    if (await run(() => api('/account/password', { method: 'POST', body: { action: 'change', ...r } }))) { pollStatus(); return; }
  }
}
setInterval(() => document.querySelectorAll('.cd[data-at]').forEach(e => e.textContent = countdown(e.dataset.at)), 1000);

function serverButtons(compact) {
  if (!ST) return [];
  const s = ST.status.state;
  const lbl = t => h('span', { class: compact ? 'lbl' : '' }, t);
  if (s === 'online') return [
    h('button', { class: 'btn btn-sm', title: 'Salvar o mundo agora', onclick: () => run(() => api('/server/save', { method: 'POST' })) }, '💾', lbl('Salvar')),
    h('button', { class: 'btn btn-sm', disabled: !!ST.pending, onclick: () => restartFlow() }, '⟳', lbl('Reiniciar')),
    h('button', { class: 'btn btn-sm btn-danger', disabled: !!ST.pending, onclick: () => stopFlow() }, '■', lbl('Parar')),
  ];
  if (s === 'starting') return [h('span', { class: 'badge badge-warn' }, h('span', { class: 'spinner' }), ' ', ST.status.phase || 'Iniciando…')];
  return [h('button', { class: 'btn btn-sm btn-primary', onclick: startServer }, '▶', lbl('Iniciar'))];
}

const DELAYS = [{ v: '0', l: 'Agora' }, { v: '1', l: 'Em 1 minuto' }, { v: '5', l: 'Em 5 minutos' }, { v: '10', l: 'Em 10 minutos' }, { v: '15', l: 'Em 15 minutos' }];
async function restartFlow() {
  const players = ST?.status.players.length || 0;
  const r = await formBox('Reiniciar servidor', [{ name: 'm', label: 'Quando', type: 'select', options: DELAYS, value: players ? '5' : '0' }], 'Reiniciar',
    players ? `${players} jogador(es) online receberão avisos no chat antes do reinício. O mundo é salvo antes de desligar.` : 'Ninguém online. O mundo é salvo antes de desligar e o servidor volta em cerca de 2 minutos.');
  if (r) run(() => api('/server/restart', { method: 'POST', body: { minutes: +r.m } })).then(pollStatus);
}
async function stopFlow() {
  const players = ST?.status.players.length || 0;
  const r = await formBox('Parar servidor', [{ name: 'm', label: 'Quando', type: 'select', options: DELAYS, value: players ? '5' : '0' }], 'Parar servidor',
    'O mundo é salvo antes de desligar. O servidor fica parado até alguém clicar em “Iniciar” (o reinício automático também não o liga).');
  if (r) run(() => api('/server/stop', { method: 'POST', body: { minutes: +r.m } })).then(pollStatus);
}
async function startServer() {
  await run(() => api('/server/start', { method: 'POST' }));
  setTimeout(pollStatus, 1500);
}

// ============================================================ roteador

const ROUTES = {
  '': ['Painel', pageDashboard],
  jogadores: ['Jogadores', pagePlayers],
  console: ['Console', pageConsole],
  servidor: ['Configurações do servidor', v => pageSettings(v, 'ini')],
  mundo: ['Regras do mundo (sandbox)', v => pageSettings(v, 'sandbox')],
  nascimento: ['Nascimento', pageSpawn],
  agendamentos: ['Agendamentos', pageSchedule],
  backups: ['Backups', pageBackups],
  arquivos: ['Arquivos de configuração', pageFiles],
};
let cleanup = null, currentHash = location.hash;

function route() {
  if (leaveGuard && leaveGuard() && location.hash !== currentHash) {
    if (!confirm('Há alterações não salvas. Sair mesmo assim?')) { history.replaceState(null, '', currentHash || '#/'); return; }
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
  v.replaceChildren(h('div', { class: 'loading' }, h('span', { class: 'spinner' }), 'Carregando…'));
  window.scrollTo(0, 0);
  Promise.resolve(fn(v)).catch(e => v.replaceChildren(h('div', { class: 'alert alert-bad' }, 'Erro ao carregar: ' + e.message)));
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
        h('div', { class: 'hero-state' }, h('span', { class: 'dot ' + cls }), h('div', {}, h('b', {}, label), h('div', { class: 'mut' }, s.state === 'online' ? `Online há ${dur(s.online_since)}` : s.phase))),
        h('span', { class: 'sp' }),
        h('div', { class: 'row' }, serverButtons(false))),
      h('div', { class: 'stats' },
        h('div', { class: 'stat' }, h('small', {}, 'Jogadores'), h('b', {}, s.state === 'online' ? `${s.players.length} / ${opt('MaxPlayers') || '?'}` : '—')),
        h('div', { class: 'stat' }, h('small', {}, 'Versão do jogo'), h('b', {}, s.version || '—')),
        h('div', { class: 'stat' }, h('small', {}, 'Próximo reinício automático'), h('b', {}, ST.next_restart ? new Date(ST.next_restart).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + ' · ' + rel(ST.next_restart) : 'Desativado')),
        h('div', { class: 'stat' }, h('small', {}, 'PvP'), h('b', {}, opt('PVP') === 'true' ? 'Ligado' : 'Desligado'))));
    playersCard.replaceChildren(
      h('div', { class: 'row' }, h('h2', { class: 'grow', style: { margin: 0 } }, 'Jogadores online'), h('a', { href: '#/jogadores', class: 'btn btn-sm btn-ghost' }, 'Gerenciar →')),
      h('div', { class: 'stack', style: { marginTop: '12px' } },
        s.players.length ? s.players.map(p => h('div', { class: 'player-chip' }, avatar(p), h('span', { class: 'grow' }, p),
          h('button', { class: 'btn btn-xs btn-ghost', onclick: () => playerMenu(p) }, 'Ações'))) :
          h('div', { class: 'empty' }, s.state === 'online' ? 'Ninguém online agora.' : 'Servidor fora do ar.')));
  };
  statusSubs.add(draw);

  const msg = h('input', { class: 'grow', placeholder: 'Ex.: Vou reiniciar o servidor às 22h', maxlength: 200 });
  const send = () => msg.value.trim() && run(() => api('/broadcast', { method: 'POST', body: { text: msg.value } }), 'Mensagem enviada.').then(r => r && (msg.value = ''));
  msg.addEventListener('keydown', e => e.key === 'Enter' && send());

  const pw = h('code', {}, '••••••');
  const connect = h('div', { class: 'card' },
    h('h2', {}, 'Como conectar'),
    h('div', { class: 'kv' },
      h('span', {}, 'Servidor'), h('code', {}, host), h('button', { class: 'btn btn-xs btn-ghost', onclick: () => copy(host) }, 'Copiar'),
      h('span', {}, 'Porta'), h('code', {}, opt('DefaultPort') || '16261'), h('button', { class: 'btn btn-xs btn-ghost', onclick: () => copy(opt('DefaultPort') || '16261') }, 'Copiar'),
      h('span', {}, 'Senha'), pw, h('div', { class: 'row nowrap' },
        h('button', { class: 'btn btn-xs btn-ghost', onclick: () => { pwShown = !pwShown; pw.textContent = pwShown ? (opt('Password') || '(sem senha)') : '••••••'; } }, 'Mostrar'),
        h('button', { class: 'btn btn-xs btn-ghost', onclick: () => copy(opt('Password')) }, 'Copiar'))),
    h('p', { class: 'mut', style: { margin: '12px 0 0', fontSize: '13px' } }, 'No jogo: Join → Add, preencha IP, porta e senha. Usuário e senha da conta são criados no primeiro acesso.'));

  const quick = h('div', { class: 'card' }, h('h2', {}, 'Atalhos'),
    h('div', { class: 'stack' },
      [['#/servidor', '⚙', 'Configurações do servidor', 'Nome, senha, PvP, safehouses, chat…'],
       ['#/mundo', '🌎', 'Regras do mundo', 'Zumbis, loot, água e luz, XP…'],
       ['#/console', '⌨', 'Console', 'Logs ao vivo e comandos de admin'],
       ['#/backups', '💾', 'Backups', 'Mundos e configurações salvas']].map(([href, ic, t, d]) =>
        h('a', { href, class: 'player-chip', style: { textDecoration: 'none', color: 'inherit' } }, h('span', { style: { fontSize: '18px' } }, ic), h('div', { class: 'grow' }, h('div', {}, t), h('small', {}, d)), '›'))));

  v.replaceChildren(h('div', { class: 'grid g2' },
    hero,
    playersCard,
    h('div', { class: 'stack' },
      h('div', { class: 'card' }, h('h2', {}, 'Mensagem para todos'), h('div', { class: 'row nowrap' }, msg, h('button', { class: 'btn btn-primary', onclick: send }, 'Enviar')),
        h('p', { class: 'mut', style: { margin: '10px 0 0', fontSize: '13px' } }, 'Aparece no chat e no topo da tela de todos os jogadores online.')),
      connect),
    quick));
  draw();
}

// ============================================================ Jogadores

const LEVELS = [['admin', 'Admin'], ['moderator', 'Moderador'], ['overseer', 'Supervisor'], ['gm', 'Game master'], ['observer', 'Observador'], ['user', 'Jogador']];
const roleBadge = r => {
  const map = { admin: 'badge-bad', moderator: 'badge-warn', overseer: 'badge-info', gm: 'badge-info', observer: '', user: '', banned: 'badge-bad' };
  const lbl = Object.fromEntries(LEVELS)[r] || (r === 'banned' ? 'Banido' : r);
  return h('span', { class: 'badge ' + (map[r] ?? '') }, lbl);
};

async function playerAction(action, user, arg = '') {
  return run(() => api('/players/action', { method: 'POST', body: { action, user, arg } }));
}
async function playerMenu(user, after) {
  const online = ST?.status.players || [];
  const a = await modal({
    title: user, body: h('div', { class: 'stack' }, h('div', {}, 'O que fazer com este jogador?')),
    actions: [
      { label: 'Fechar', value: null },
      { label: 'Teleportar…', value: 'tp' }, { label: 'Nível de acesso…', value: 'access' },
      { label: 'Expulsar…', value: 'kick', cls: 'btn-danger' }, { label: 'Banir…', value: 'ban', cls: 'btn-danger' },
    ],
  });
  if (!a) return;
  if (a === 'kick' || a === 'ban') {
    const r = await formBox(a === 'kick' ? `Expulsar ${user}` : `Banir ${user}`, [{ name: 'reason', label: 'Motivo (opcional)', placeholder: 'Aparece para o jogador' }], a === 'kick' ? 'Expulsar' : 'Banir',
      a === 'ban' ? 'O jogador não conseguirá mais entrar até ser desbanido.' : 'O jogador é desconectado, mas pode voltar.');
    if (r) await playerAction(a, user, r.reason);
  } else if (a === 'access') {
    const r = await formBox(`Nível de acesso de ${user}`, [{ name: 'lv', label: 'Nível', type: 'select', options: LEVELS.map(([v, l]) => ({ v, l })), value: 'user' }], 'Aplicar');
    if (r) await playerAction('access', user, r.lv);
  } else if (a === 'tp') {
    const others = online.filter(p => p !== user);
    if (!others.length) return toast('Não há outro jogador online para servir de destino.', 'warn');
    const r = await formBox(`Teleportar ${user}`, [{ name: 'to', label: 'Até o jogador', type: 'select', options: others }], 'Teleportar');
    if (r) await playerAction('teleport', user, r.to);
  }
  after && after();
}

async function pagePlayers(v) {
  const data = await api('/players');
  const online = new Set(ST?.status.players || data.online);
  const q = h('input', { placeholder: 'Filtrar contas…', style: { width: '220px' } });
  const tbody = h('tbody');
  const drawAccounts = () => {
    const f = q.value.toLowerCase();
    const rows = data.accounts.filter(a => a.username.toLowerCase().includes(f));
    tbody.replaceChildren(...(rows.length ? rows.map(a => h('tr', {},
      h('td', {}, h('div', { class: 'row nowrap' }, avatar(a.username), h('span', {}, a.username), online.has(a.username) && h('span', { class: 'badge badge-acc' }, '● online'))),
      h('td', {}, roleBadge(a.role)),
      h('td', { title: a.last_connection || '' }, a.last_connection ? rel(a.last_connection.replace(' ', 'T') + 'Z') : h('span', { class: 'mut2' }, 'nunca')),
      h('td', { style: { textAlign: 'right' } },
        h('div', { class: 'row nowrap', style: { justifyContent: 'flex-end' } },
          h('select', { class: 'btn-sm', title: 'Nível de acesso', onchange: async e => { await playerAction('access', a.username, e.target.value); reload(); } },
            LEVELS.map(([val, l]) => h('option', { value: val, selected: a.role === val }, l))),
          a.role === 'banned'
            ? h('button', { class: 'btn btn-sm', onclick: async () => { await playerAction('unban', a.username); reload(); } }, 'Desbanir')
            : h('button', { class: 'btn btn-sm btn-danger', onclick: async () => { const r = await formBox(`Banir ${a.username}`, [{ name: 'reason', label: 'Motivo (opcional)' }], 'Banir'); if (r) { await playerAction('ban', a.username, r.reason); reload(); } } }, 'Banir'))))) :
      [h('tr', {}, h('td', { colspan: 4, class: 'empty' }, 'Nenhuma conta encontrada.'))]));
  };
  q.addEventListener('input', drawAccounts);
  const reload = () => route();

  const onlineCard = h('div', { class: 'card' });
  const drawOnline = () => {
    const list = ST?.status.players || [];
    onlineCard.replaceChildren(h('h2', {}, `Online agora (${list.length})`),
      list.length ? h('div', { class: 'grid g3' }, list.map(p => h('div', { class: 'player-chip' }, avatar(p), h('span', { class: 'grow' }, p),
        h('button', { class: 'btn btn-xs', onclick: () => playerMenu(p) }, 'Ações')))) :
        h('div', { class: 'empty' }, ST?.status.state === 'online' ? 'Ninguém online.' : 'Servidor fora do ar.'));
  };
  statusSubs.add(drawOnline);

  const addUser = async () => {
    const r = await formBox('Criar conta', [{ name: 'u', label: 'Usuário' }, { name: 'p', label: 'Senha', type: 'password' }], 'Criar',
      'Útil se o servidor estiver fechado (opção “Aberto” desligada): só entra quem tiver conta.');
    if (r && r.u) { await playerAction('adduser', r.u, r.p); reload(); }
  };

  v.replaceChildren(h('div', { class: 'stack', style: { gap: '16px' } },
    onlineCard,
    h('div', { class: 'card' },
      h('div', { class: 'row', style: { marginBottom: '10px' } }, h('h2', { class: 'grow', style: { margin: 0 } }, `Contas (${data.accounts.length})`), q, h('button', { class: 'btn btn-sm', onclick: addUser }, '+ Criar conta')),
      h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Usuário'), h('th', {}, 'Acesso'), h('th', {}, 'Última conexão'), h('th', {}))), tbody)),
      h('p', { class: 'mut', style: { fontSize: '12.5px', margin: '10px 0 0' } }, 'Mudanças de acesso valem na hora para quem está online. Algumas ações exigem que o servidor esteja ligado.')),
    data.bans.length ? h('div', { class: 'card' }, h('h2', {}, 'Banimentos por IP / Steam'),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Usuário / Steam ID'), h('th', {}, 'IP'), h('th', {}, 'Motivo'))),
        h('tbody', {}, data.bans.map(b => h('tr', {}, h('td', {}, b.username || b.steamid || '—'), h('td', {}, b.ip || '—'), h('td', {}, b.reason || '—')))))) : null));
  drawAccounts(); drawOnline();
}

// ============================================================ Console

const COMMANDS = [
  ['players', 'Lista jogadores online'], ['save', 'Salva o mundo'], ['servermsg "texto"', 'Mensagem para todos'],
  ['help', 'Lista todos os comandos'], ['additem "usuario" "Base.Axe" 1', 'Dá um item'], ['addxp "usuario" Woodwork=100', 'Dá XP numa habilidade'],
  ['addvehicle "Base.PickUpTruck" "usuario"', 'Cria um veículo perto do jogador'], ['teleport "usuario" "destino"', 'Teleporta até outro jogador'],
  ['teleportto "usuario" x,y,z', 'Teleporta para coordenadas'], ['godmod "usuario"', 'Liga/desliga modo deus'], ['invisible "usuario"', 'Liga/desliga invisibilidade'],
  ['noclip "usuario"', 'Atravessar paredes'], ['setaccesslevel "usuario" admin', 'Define nível de acesso'], ['kickuser "usuario"', 'Expulsa'],
  ['banuser "usuario"', 'Bane'], ['unbanuser "usuario"', 'Desbane'], ['chopper', 'Evento do helicóptero'], ['gunshot', 'Som de tiro aleatório'],
  ['startrain', 'Começa a chover'], ['stoprain', 'Para a chuva'], ['startstorm', 'Começa uma tempestade'], ['stopweather', 'Para o clima'],
  ['alarm', 'Dispara alarme (precisa estar num prédio)'], ['createhorde 20 "usuario"', 'Cria uma horda perto do jogador'],
  ['reloadoptions', 'Recarrega o .ini'], ['showoptions', 'Mostra opções atuais'], ['changeoption Opcao "valor"', 'Altera uma opção do .ini'],
  ['adduser "usuario" "senha"', 'Cria conta'], ['grantadmin "usuario"', 'Dá admin'], ['removeadmin "usuario"', 'Remove admin'],
];

async function pageConsole(v) {
  const box = h('div', { class: 'console', role: 'log' });
  const filter = h('input', { placeholder: 'Filtrar…', style: { width: '200px' } });
  let level = 'all', follow = true, total = 0;
  const seg = h('div', { class: 'seg' }, [['all', 'Tudo'], ['w', 'Avisos'], ['e', 'Erros']].map(([k, l]) =>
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
  es.addEventListener('reset', () => add('— servidor reiniciado, novo log —', 'sys'));
  es.onerror = () => {};
  cleanup = () => es.close();

  const hist = JSON.parse(localStorage.getItem('pz-hist') || '[]');
  let hi = hist.length;
  const dl = h('datalist', { id: 'cmds' }, COMMANDS.map(([c, d]) => h('option', { value: c }, d)));
  const input = h('input', { list: 'cmds', placeholder: 'Comando de admin (ex.: players, help, additem "nome" "Base.Axe")', autocomplete: 'off' });
  const exec = async () => {
    const cmd = input.value.trim();
    if (!cmd) return;
    hist.push(cmd); while (hist.length > 50) hist.shift(); hi = hist.length;
    localStorage.setItem('pz-hist', JSON.stringify(hist));
    input.value = '';
    follow = true; followChk.checked = true;
    add('> ' + cmd, 'cmd');
    try { const r = await api('/console/cmd', { method: 'POST', body: { cmd } }); add(r.msg || '(sem resposta)', 'res'); }
    catch (e) { add('Erro: ' + e.message, 'res e'); }
  };
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') exec();
    else if (e.key === 'ArrowUp' && hi > 0) { input.value = hist[--hi]; e.preventDefault(); }
    else if (e.key === 'ArrowDown') { hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ''; e.preventDefault(); }
  });

  const help = h('details', { style: { marginTop: '14px' } }, h('summary', { class: 'mut', style: { cursor: 'pointer' } }, 'Comandos úteis'),
    h('div', { class: 'table-wrap', style: { marginTop: '8px' } }, h('table', {}, h('tbody', {}, COMMANDS.map(([c, d]) => h('tr', {},
      h('td', {}, h('code', {}, c)), h('td', { class: 'mut' }, d), h('td', {}, h('button', { class: 'btn btn-xs btn-ghost', onclick: () => { input.value = c; input.focus(); } }, 'Usar'))))))));

  v.replaceChildren(
    h('div', { class: 'toolbar' }, seg, filter, h('label', { class: 'chk' }, followChk, 'Acompanhar'), h('span', { class: 'sp' }),
      h('button', { class: 'btn btn-sm btn-ghost', onclick: () => { box.replaceChildren(); } }, 'Limpar tela')),
    box, h('div', { class: 'cmdline' }, input, dl, h('button', { class: 'btn btn-primary', onclick: exec }, 'Executar')), help);
  input.focus();
}

// ============================================================ Configurações (genérico .ini / sandbox)

const isNumKind = k => k === 'int' || k === 'float';
// tradução dos rótulos mais comuns das opções do jogo (o original fica no title)
const TR = {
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
};
function tr(l) {
  if (TR[l]) return TR[l];
  return l.replace(/\b(\d+) Hours?\b/g, (_, n) => n + (n === '1' ? ' hora' : ' horas')).replace(/\b(\d+) Minutes?\b/g, (_, n) => n + ' min')
    .replace(/\b(\d+) Days?\b/g, (_, n) => n + (n === '1' ? ' dia' : ' dias')).replace(/\b(\d+) Weeks?\b/g, (_, n) => n + (n === '1' ? ' semana' : ' semanas'))
    .replace(/\b(\d+) Months?\b/g, (_, n) => n + (n === '1' ? ' mês' : ' meses')).replace(/\b(\d+) Years?\b/g, (_, n) => n + (n === '1' ? ' ano' : ' anos'))
    .replace(/\b(\d+) Seconds?\b/g, (_, n) => n + ' s').replace(/\bDays\b/g, 'dias').replace(/\bMonths\b/g, 'meses').replace(/\bYears?\b/g, 'anos')
    .replace(/\bHour\b/g, 'hora').replace(/\bMinutes\b/g, 'min').replace(/\bSeconds\b/g, 's').replace(/\bInstant\b/g, 'Instantâneo').replace(/\bNever\b/g, 'Nunca');
}
function sameVal(o, a, b) {
  if (a == null || b == null) return a === b;
  if (isNumKind(o.kind) || o.kind === 'enum') { const x = parseFloat(a), y = parseFloat(b); if (!isNaN(x) && !isNaN(y)) return x === y; }
  return String(a) === String(b);
}
function fmtVal(o, v) {
  if (v == null || v === '') return '(vazio)';
  if (o.kind === 'bool') return v === 'true' ? 'Ligado' : 'Desligado';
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
  const search = h('input', { type: 'search', placeholder: `Buscar entre ${opts.length} opções (nome, descrição ou chave)…` });
  search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); drawCats(); drawContent(); search.focus(); });
  const modChk = h('input', { type: 'checkbox', onchange: e => { onlyMod = e.target.checked; drawContent(); } });

  const inCat = (o, c) => c === 'principais' ? o.featured : o.category === c;
  const cats = data.categories.filter(c => opts.some(o => inCat(o, c.id)));

  function drawCats() {
    catsEl.replaceChildren(...cats.map(c => {
      const list = opts.filter(o => inCat(o, c.id));
      const dirty = list.some(o => o.id in changes);
      return h('button', { class: c.id === cat && !query ? 'active' : '', onclick: () => { cat = c.id; sessionStorage.setItem('pz-cat-' + file, cat); query = ''; search.value = ''; drawCats(); drawContent(); window.scrollTo({ top: 0 }); } },
        h('span', { class: 'ic' }, c.icon), h('span', { class: 'nm' }, c.name), dirty ? h('span', { class: 'chg', title: 'Alterações não salvas' }) : h('span', { class: 'ct' }, list.length));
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
    if (o.locked) return h('div', { class: 'row nowrap' }, h('input', { type: 'text', value: o.secret ? '••••••••' : val, disabled: true, style: { width: '160px' } }), h('span', { title: 'Gerenciado automaticamente pelo container (docker). Alterar aqui quebraria a conexão.' }, '🔒'));
    switch (o.kind) {
      case 'bool': {
        const cb = h('input', { type: 'checkbox', checked: val === 'true', onchange: e => setVal(o, e.target.checked ? 'true' : 'false', row) });
        return h('div', { class: 'row nowrap' }, h('small', { class: 'mut' }, val === 'true' ? 'Ligado' : 'Desligado'), h('label', { class: 'switch' }, cb, h('span')));
      }
      case 'enum':
        return h('select', { onchange: e => setVal(o, e.target.value, row) }, o.options.map(e => h('option', { value: e.v, selected: e.v === String(val), title: e.l }, tr(e.l) + (o.default === e.v ? '  (padrão)' : ''))));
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
        const inp = h('input', { placeholder: items.length ? 'Adicionar…' : 'Digite e tecle Enter' });
        const commit = list => setVal(o, list.join(';'), row);
        inp.addEventListener('keydown', e => {
          if ((e.key === 'Enter' || e.key === ',' || e.key === ';') && inp.value.trim()) { e.preventDefault(); commit([...items, ...inp.value.split(/[;,]/).map(s => s.trim()).filter(Boolean)]); }
          else if (e.key === 'Backspace' && !inp.value && items.length) commit(items.slice(0, -1));
        });
        return h('div', { class: 'chips', onclick: () => inp.focus() }, items.map((it, i) => h('span', { class: 'chip' }, it, h('button', { title: 'Remover', onclick: () => commit(items.filter((_, j) => j !== i)) }, '×'))), inp);
      }
      default: {
        const inp = h('input', { type: o.secret ? 'password' : 'text', value: val, autocomplete: 'off' });
        inp.addEventListener('change', () => setVal(o, inp.value, row));
        if (!o.secret) return inp;
        return h('div', { class: 'pw' }, inp, h('button', { class: 'btn btn-sm', type: 'button', onclick: e => { inp.type = inp.type === 'password' ? 'text' : 'password'; e.target.textContent = inp.type === 'password' ? 'Mostrar' : 'Ocultar'; } }, 'Mostrar'));
      }
    }
  }

  function field(o) {
    const row = h('div', { class: 'f' + (o.id in changes ? ' changed' : ''), 'data-id': o.id });
    const title = o.label_pt || o.label;
    const badges = [];
    if (o.id in changes) badges.push(h('span', { class: 'badge badge-warn' }, 'não salvo'));
    else if (isMod(o)) badges.push(h('span', { class: 'badge badge-info', title: 'Diferente do padrão do jogo: ' + fmtVal(o, o.default) }, 'alterado'));
    if (o.locked) badges.push(h('span', { class: 'badge' }, 'automático'));
    const aux = [];
    if (o.id in changes) aux.push(h('button', { class: 'btn btn-xs btn-ghost', onclick: () => setVal(o, o.value, row) }, '↶ Desfazer'));
    if (!o.locked && o.default != null && !sameVal(o, cur(o), o.default)) aux.push(h('button', { class: 'btn btn-xs btn-ghost', title: 'Voltar ao padrão do jogo', onclick: () => setVal(o, o.default, row) }, `Padrão: ${fmtVal(o, o.default)}`));
    const range = isNumKind(o.kind) && (o.min != null || o.max != null) ? `${o.min ?? '−∞'} a ${o.max ?? '∞'}` : '';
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
      list = opts.filter(o => (o.label_pt || '').toLowerCase().includes(query) || o.label.toLowerCase().includes(query) || o.id.toLowerCase().includes(query) || o.desc.toLowerCase().includes(query));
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
      h('div', { class: 'toolbar' }, h('div', { class: 'search' }, search), h('label', { class: 'chk' }, modChk, 'Só o que difere do padrão')),
      file === 'sandbox' && h('div', { class: 'alert alert-info', style: { marginBottom: '14px' } }, 'ℹ', h('span', {}, 'As regras do mundo passam a valer após reiniciar o servidor. Algumas (quantidade de zumbis, loot) só afetam áreas ainda não exploradas.')),
      file === 'ini' && cat === 'principais' && !query && h('div', { class: 'alert alert-info', style: { marginBottom: '14px' } }, 'ℹ', h('span', {}, 'A maioria das opções do servidor pode ser aplicada na hora com “Recarregar opções”; outras exigem reiniciar.')),
      list.length ? groups.map(([c, l]) => [
        (query || groups.length > 1) && h('div', { class: 'group-title' }, h('h3', { style: { margin: 0 } }, c.icon + ' ' + c.name), h('span', { class: 'badge' }, l.length)),
        h('div', { class: 'fields' }, l.map(field)),
      ]) : h('div', { class: 'card empty' }, query ? `Nada encontrado para “${query}”.` : 'Nenhuma opção aqui difere do padrão.'));
  }

  function drawSavebar() {
    const n = Object.keys(changes).length;
    savebar.hidden = n === 0;
    savebar.replaceChildren(h('span', { class: 'dot' }), h('span', { class: 'grow' }, h('b', {}, n), ` alteraç${n === 1 ? 'ão' : 'ões'} não salva${n === 1 ? '' : 's'}`),
      h('button', { class: 'btn btn-sm btn-ghost', onclick: review }, 'Revisar'),
      h('button', { class: 'btn btn-sm btn-ghost', onclick: () => { for (const k in changes) delete changes[k]; drawSavebar(); drawCats(); drawContent(); } }, 'Descartar'),
      h('button', { class: 'btn btn-sm btn-primary', onclick: save }, 'Salvar'));
  }

  function diffTable() {
    return h('table', { class: 'diff' }, h('tbody', {}, Object.entries(changes).map(([id, val]) => {
      const o = byId[id];
      return h('tr', {}, h('td', {}, h('div', {}, o.label_pt || o.label), h('div', { class: 'f-key' }, id)), h('td', { class: 'old' }, fmtVal(o, o.value)), h('td', {}, '→'), h('td', { class: 'new' }, fmtVal(o, val)));
    })));
  }
  async function review() {
    const r = await modal({ title: 'Revisar alterações', body: diffTable(), wide: true, actions: [{ label: 'Voltar', value: false }, { label: 'Salvar', value: true, cls: 'btn-primary' }] });
    if (r) save();
  }
  async function save() {
    try {
      const r = await api('/options/' + file, { method: 'POST', body: { changes, mtime } });
      for (const [id, val] of Object.entries(changes)) byId[id].value = byId[id].kind === 'float' && !String(val).includes('.') ? val + '.0' : val;
      for (const k in changes) delete changes[k];
      mtime = r.mtime;
      drawSavebar(); drawCats(); drawContent();
      toast(r.msg + ' Backup criado automaticamente.');
      await pollStatus();
      if (ST?.status.state === 'online') applyPrompt();
    } catch (e) {
      toast(e.message, 'bad', 9000);
      if (e.status === 409 && await confirmBox('Arquivo alterado', 'O arquivo mudou desde que você abriu a página. Recarregar agora? (suas alterações não salvas serão perdidas)', 'Recarregar')) { for (const k in changes) delete changes[k]; route(); }
    }
  }
  async function applyPrompt() {
    const actions = [{ label: 'Depois', value: null }];
    if (file === 'ini') actions.push({ label: 'Recarregar opções agora', value: 'reload' });
    actions.push({ label: 'Reiniciar servidor…', value: 'restart', cls: 'btn-primary' });
    const a = await modal({ title: 'Aplicar alterações?', body: file === 'ini'
      ? 'Muitas opções do servidor valem na hora com “Recarregar opções” (sem derrubar ninguém). Outras, como portas, mods e mapas, precisam de reinício.'
      : 'As regras do mundo só passam a valer depois de reiniciar o servidor.', actions });
    if (a === 'reload') run(() => api('/server/reload', { method: 'POST' }));
    if (a === 'restart') restartFlow();
  }

  v.replaceChildren(h('div', { class: 'settings' }, catsEl, content), savebar);
  drawCats(); drawContent(); drawSavebar();
}

// ============================================================ Nascimento

const TOWN_INFO = {
  'Muldraugh, KY': 'Cidade média, muitos zumbis. Clássica.',
  'West Point, KY': 'Cidade grande e perigosa, muito loot.',
  'Rosewood, KY': 'Pequena e tranquila. Ótima para iniciantes.',
  'Riverside, KY': 'Tranquila, à beira do rio. Boa para iniciantes.',
};
async function pageSpawn(v) {
  const { regions } = await api('/spawn');
  const state = Object.fromEntries(regions.map(r => [r.name, r.enabled]));
  const orig = { ...state };
  leaveGuard = () => regions.some(r => state[r.name] !== orig[r.name]);
  const grid = h('div', { class: 'spawn' });
  const saveBtn = h('button', { class: 'btn btn-primary', onclick: save, disabled: true }, 'Salvar');
  const draw = () => {
    grid.replaceChildren(...regions.map(r => {
      const cb = h('input', { type: 'checkbox', checked: state[r.name], onchange: e => { state[r.name] = e.target.checked; draw(); } });
      return h('label', { class: state[r.name] ? 'on' : '' }, h('span', { class: 'switch' }, cb, h('span')),
        h('div', {}, h('b', {}, r.name.replace(', KY', '')), h('small', { class: 'mut' }, r.custom ? 'Ponto personalizado (arquivo spawnpoints)' : TOWN_INFO[r.name] || '')));
    }));
    saveBtn.disabled = !leaveGuard();
  };
  async function save() {
    const enabled = regions.filter(r => state[r.name]).map(r => r.name);
    const r = await run(() => api('/spawn', { method: 'POST', body: { enabled } }));
    if (r) { Object.assign(orig, state); draw(); if (ST?.status.state === 'online') { if (await confirmBox('Aplicar', 'As cidades de nascimento valem após reiniciar o servidor. Reiniciar agora?', 'Reiniciar…')) restartFlow(); } }
  }
  v.replaceChildren(h('div', { class: 'stack', style: { gap: '16px' } },
    h('div', { class: 'alert alert-info' }, 'ℹ', h('span', {}, 'Escolha em quais cidades os jogadores podem nascer. Se só uma estiver marcada, todos começam juntos nela.')),
    grid, h('div', { class: 'row' }, saveBtn, h('a', { href: '#/servidor', class: 'btn btn-ghost' }, 'Ponto fixo por coordenadas (SpawnPoint) →'))));
  draw();
}

// ============================================================ Agendamentos

async function pageSchedule(v) {
  const data = await api('/schedule');
  let times = [...data.schedule.times], warn = data.schedule.warn_minutes;
  const list = h('div', { class: 'stack' });
  const nextEl = h('b');
  const timeIn = h('input', { type: 'time', value: '05:00' });
  const warnSel = h('select', { onchange: e => warn = +e.target.value }, [0, 1, 5, 10, 15].map(m => h('option', { value: m, selected: m === warn }, m ? `${m} minuto(s) antes` : 'Sem aviso')));
  const draw = () => {
    list.replaceChildren(...(times.length ? times.map((t, i) => h('div', { class: 'player-chip' }, h('span', { style: { fontSize: '18px' } }, '🕒'), h('b', { class: 'grow' }, `Todo dia às ${t}`),
      h('button', { class: 'btn btn-xs btn-danger', onclick: () => { times.splice(i, 1); draw(); } }, 'Remover'))) : [h('div', { class: 'empty' }, 'Nenhum reinício automático configurado.')]));
  };
  const save = async () => {
    const r = await run(() => api('/schedule', { method: 'POST', body: { times, warn_minutes: warn } }));
    if (r) { nextEl.textContent = r.next ? fmtDate(r.next) : '—'; pollStatus(); }
  };
  nextEl.textContent = data.next ? fmtDate(data.next) : '—';
  v.replaceChildren(h('div', { class: 'grid g2' },
    h('div', { class: 'card' }, h('h2', {}, 'Reinício automático diário'),
      h('p', { class: 'mut', style: { marginTop: 0 } }, `Reinicia o servidor nos horários abaixo (fuso ${data.tz}). Mantém o servidor leve e aplica atualizações do jogo. Se o servidor estiver parado, nada acontece.`),
      list,
      h('div', { class: 'row', style: { marginTop: '12px' } }, timeIn, h('button', { class: 'btn', onclick: () => { if (timeIn.value && !times.includes(timeIn.value)) { times.push(timeIn.value); times.sort(); draw(); } } }, '+ Adicionar horário')),
      h('div', { class: 'row', style: { marginTop: '16px' } }, h('span', { class: 'mut' }, 'Avisar os jogadores:'), warnSel),
      h('div', { class: 'row', style: { marginTop: '18px' } }, h('button', { class: 'btn btn-primary', onclick: save }, 'Salvar agendamento'))),
    h('div', { class: 'card' }, h('h2', {}, 'Próxima execução'), h('div', { style: { fontSize: '20px' } }, nextEl),
      h('p', { class: 'mut' }, 'Os jogadores recebem avisos no chat (no tempo escolhido e de novo 1 minuto antes). O mundo é salvo antes de desligar.'))));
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
    const t = toast(label + ' Isso pode levar alguns segundos.', 'info', 60000);
    const r = await run(fn);
    t?.remove?.();
    await load();
    return r;
  };
  const parts = s => [s.world && ['🌎', 'Mundo'], s.db && ['👤', 'Contas'], s.config && ['⚙', 'Config.']].filter(Boolean)
    .map(([i, l]) => h('span', { class: 'badge' }, i + ' ' + l));

  const restore = async s => {
    const opts = [
      ['world', s.world, true, 'Mundo', 'Mapa, construções, itens, zumbis, veículos e os personagens dos jogadores (posição, inventário, habilidades).'],
      ['db', s.db, true, 'Contas', 'Usuários, senhas e níveis de acesso (admin, moderador…) e banimentos.'],
      ['config', s.config, false, 'Configuração', 'Opções do servidor e regras do mundo como estavam na época do backup.'],
    ];
    const boxes = {};
    const body = h('div', { class: 'stack' },
      h('div', {}, 'Backup de ', h('b', {}, fmtDate(s.mtime)), ` (${rel(s.mtime)}) · ${s.label}`),
      h('div', { class: 'mut', style: { fontSize: '13px' } }, 'O que restaurar:'),
      opts.map(([k, avail, def, title, desc]) => {
        const cb = h('input', { type: 'checkbox', checked: avail && def, disabled: !avail });
        boxes[k] = cb;
        return h('label', { class: 'restore-opt' + (avail ? '' : ' off') }, h('span', { class: 'switch' }, cb, h('span')),
          h('div', {}, h('b', {}, title, avail ? '' : ' (não incluído neste backup)'), h('div', { class: 'mut' }, desc)));
      }),
      h('div', { class: 'alert alert-info' }, '🛟 Antes de restaurar, o painel guarda uma cópia completa do estado atual. Se mudar de ideia, é só restaurar essa cópia.'));
    const ok = await modal({ title: 'Restaurar backup', body, actions: [{ label: 'Cancelar', value: null }, { label: 'Restaurar', cls: 'btn-primary', value: () => Object.fromEntries(Object.entries(boxes).map(([k, b]) => [k, b.checked])) }] });
    if (!ok) return;
    if (!ok.world && !ok.db && !ok.config) return toast('Nada selecionado.', 'bad');
    const r = await busyOp('Restaurando…', () => api('/world/restore', { method: 'POST', body: { id: s.id, ...ok } }));
    if (r) {
      const go = await confirmBox('Backup restaurado', h('div', { class: 'stack' }, h('div', {}, r.msg), h('div', {}, 'Iniciar o servidor agora?')), 'Iniciar servidor');
      if (go) startServer();
    }
  };
  const snapshot = () => busyOp('Copiando o mundo…', () => api('/world/snapshot', { method: 'POST', body: {} }));
  const newWorld = async () => {
    const inp = h('input', { placeholder: 'NOVO', autocomplete: 'off' });
    const ok = await modal({ title: 'Começar um mundo novo', body: h('div', { class: 'stack' },
      h('div', {}, 'O mundo atual (mapa, construções e personagens) é ', h('b', {}, 'arquivado'), ' e o servidor cria um mundo do zero na próxima vez que iniciar. As contas dos jogadores e as configurações continuam.'),
      h('div', { class: 'mut' }, 'O mundo arquivado aparece na lista abaixo e pode ser restaurado depois.'),
      h('label', {}, 'Digite NOVO para confirmar'), inp),
      actions: [{ label: 'Cancelar', value: null }, { label: 'Arquivar e começar do zero', cls: 'btn-danger', value: () => inp.value.trim().toUpperCase() === 'NOVO' }] });
    if (ok === null) return;
    if (!ok) return toast('Confirmação incorreta. Nada foi feito.', 'bad');
    const r = await busyOp('Arquivando…', () => api('/world/new', { method: 'POST', body: {} }));
    if (r && await confirmBox('Mundo arquivado', r.msg + ' Iniciar o servidor agora?', 'Iniciar servidor')) startServer();
  };
  const del = async s => {
    if (!await confirmBox('Apagar cópia', h('div', {}, 'Apagar definitivamente ', h('code', {}, s.note), ` (${fmtBytes(s.size)})? Não dá para desfazer.`), 'Apagar', true)) return;
    busyOp('Apagando…', () => api('/world/delete', { method: 'POST', body: { id: s.id } }));
  };

  const viewCfg = async name => {
    const r = await api('/backups/config/' + encodeURIComponent(name));
    const a = await modal({ title: name, wide: true, body: h('pre', {}, r.content), actions: [{ label: 'Fechar', value: null }, { label: 'Restaurar esta versão', value: 'restore', cls: 'btn-primary' }] });
    if (a === 'restore') restoreCfg(name);
  };
  const restoreCfg = async name => {
    if (!await confirmBox('Restaurar configuração', `Substituir o arquivo atual pelo backup “${name}”? A versão atual também será guardada como backup.`, 'Restaurar')) return;
    if (await run(() => api('/backups/config/' + encodeURIComponent(name) + '/restore', { method: 'POST' }))) load();
  };
  const table = (rows, cols, empty, cls = '') => rows.length ? h('div', { class: 'table-wrap' }, h('table', { class: cls }, h('thead', {}, h('tr', {}, cols.map(c => h('th', {}, c[0])))), h('tbody', {}, rows.map(r => h('tr', {}, cols.map(c => h('td', {}, c[1](r)))))))) : h('div', { class: 'empty' }, empty);

  const draw = () => {
    const idle = W.idle, cur = W.current, online = ST?.status.state === 'online' || ST?.status.state === 'starting';
    worldCard.replaceChildren(
      h('div', { class: 'row' }, h('h2', { class: 'grow', style: { margin: 0 } }, 'Mundo atual'),
        h('button', { class: 'btn btn-sm', disabled: !idle || !cur.exists, onclick: snapshot, title: 'Guarda uma cópia completa (mundo, contas e configuração) em old-worlds' }, '📸 Fazer cópia agora'),
        h('button', { class: 'btn btn-sm btn-danger', disabled: !idle || !cur.exists, onclick: newWorld }, '🌱 Começar mundo novo')),
      h('div', { class: 'stats', style: { marginTop: '12px' } },
        h('div', { class: 'stat' }, h('small', {}, 'Último salvamento'), h('b', {}, cur.exists ? rel(cur.mtime) : 'Nenhum mundo ainda')),
        h('div', { class: 'stat' }, h('small', {}, 'Tamanho'), h('b', {}, cur.exists ? fmtBytes(cur.size) : '—')),
        h('div', { class: 'stat' }, h('small', {}, 'Pasta'), h('b', { style: { fontSize: '13px' } }, h('code', {}, cur.path)))),
      W.busy ? h('div', { class: 'alert alert-info', style: { marginTop: '12px' } }, h('span', { class: 'spinner' }), W.busy) :
      idle ? h('div', { class: 'alert alert-ok', style: { marginTop: '12px' } }, '✔ Servidor parado: pode restaurar backups ou trocar o mundo.') :
        h('div', { class: 'alert alert-warn', style: { marginTop: '12px' } },
          h('span', { class: 'grow' }, online ? 'Para restaurar ou trocar o mundo, pare o servidor primeiro. Assim nada é perdido nem corrompido.' : 'Aguardando o servidor ficar totalmente parado…'),
          online && h('button', { class: 'btn btn-sm', onclick: stopFlow }, '⏹ Parar servidor')));
    const src = W.sources || [];
    listCard.replaceChildren(
      h('h2', {}, 'Backups do mundo'),
      h('p', { class: 'mut', style: { marginTop: 0 } }, 'O jogo cria um backup automático a cada inicialização (guarda os últimos 5) e ao mudar de versão. Cópias manuais, mundos arquivados e cópias de segurança ficam guardados até você apagar.'),
      table(src, [
        ['Data', s => h('div', {}, h('b', {}, fmtDate(s.mtime)), h('div', { class: 'mut', style: { fontSize: '12px' } }, rel(s.mtime)))],
        ['Tipo', s => h('div', {}, h('span', { class: 'badge ' + (s.kind === 'snapshot' ? 'badge-info' : '') }, s.label),
          s.kind === 'snapshot' ? h('div', { class: 'mut', style: { fontSize: '11.5px', marginTop: '3px' } }, h('code', {}, s.note)) : null)],
        ['Contém', s => h('div', { class: 'row', style: { gap: '4px' } }, parts(s).length ? parts(s) : h('span', { class: 'mut' }, s.note || 'vazio'))],
        ['Tamanho', s => fmtBytes(s.size)],
        ['', s => h('div', { class: 'row nowrap', style: { justifyContent: 'flex-end' } },
          h('button', { class: 'btn btn-xs btn-primary', disabled: !idle || !(s.world || s.db || s.config), title: idle ? '' : 'Pare o servidor primeiro', onclick: () => restore(s) }, 'Restaurar…'),
          s.kind === 'snapshot' ? h('button', { class: 'btn btn-xs btn-ghost', title: 'Apagar', onclick: () => del(s) }, '🗑') : null)],
      ], 'Nenhum backup ainda. O primeiro é criado quando o servidor iniciar.', 'bk'));
    cfgCard.replaceChildren(h('h2', {}, 'Histórico de configurações'),
      h('p', { class: 'mut', style: { marginTop: 0 } }, 'Toda vez que uma configuração é salva pelo painel, a versão anterior fica guardada aqui.'),
      table(C.config || [], [['Arquivo', r => h('code', {}, r.name)], ['Data', r => fmtDate(r.mtime)], ['', r => h('div', { class: 'row nowrap', style: { justifyContent: 'flex-end' } },
        h('button', { class: 'btn btn-xs', onclick: () => viewCfg(r.name) }, 'Ver'), h('button', { class: 'btn btn-xs', onclick: () => restoreCfg(r.name) }, 'Restaurar'))]], 'Nenhuma alteração feita pelo painel ainda.'));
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
  const FILES = [['ini', 'Servidor (.ini)'], ['sandbox', 'Sandbox (.lua)'], ['spawnregions', 'Regiões de nascimento'], ['spawnpoints', 'Pontos de nascimento']];
  let key = 'ini', original = '';
  const ta = h('textarea', { spellcheck: false, style: { width: '100%', height: 'calc(100vh - 290px)', minHeight: '300px' } });
  const pathEl = h('code');
  const tabs = h('div', { class: 'tabs' });
  leaveGuard = () => ta.value !== original;
  const load = async k => {
    if (leaveGuard() && !confirm('Descartar alterações neste arquivo?')) return;
    key = k;
    tabs.replaceChildren(...FILES.map(([id, l]) => h('button', { class: id === key ? 'on' : '', onclick: () => load(id) }, l)));
    const r = await api('/files/' + k);
    ta.value = original = r.content;
    pathEl.textContent = r.path;
  };
  const save = async () => {
    if (!await confirmBox('Salvar arquivo', 'A edição direta não é validada: um erro de sintaxe pode impedir o servidor de iniciar. Um backup da versão atual será criado. Continuar?', 'Salvar')) return;
    const r = await run(() => api('/files/' + key, { method: 'POST', body: { content: ta.value } }));
    if (r) original = ta.value;
  };
  ta.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save(); } });
  v.replaceChildren(
    h('div', { class: 'alert alert-warn', style: { marginBottom: '14px' } }, '⚠', h('span', {}, 'Modo avançado. Prefira as telas “Servidor” e “Regras do mundo”, que validam cada valor.')),
    tabs, h('div', { class: 'row', style: { marginBottom: '8px' } }, pathEl, h('span', { class: 'sp' }), h('small', { class: 'mut' }, 'Ctrl+S para salvar'), h('button', { class: 'btn btn-primary btn-sm', onclick: save }, 'Salvar')), ta);
  await load('ini');
}

// ============================================================ início

pollStatus().then(route);
