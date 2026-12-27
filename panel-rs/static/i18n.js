/* Idiomas do painel: pt, en, es. O dicionário (window.I18N) é injetado pelo servidor antes deste código.
 * Chaves = texto em português; {0}, {1}… são substituídos pelos argumentos. */
(() => {
  const LANGS = { pt: 'Português', en: 'English', es: 'Español' };
  const LOCALES = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' };

  // 1) escolha salva pelo usuário; 2) idiomas do navegador/sistema; 3) inglês
  function detect() {
    try { const s = localStorage.getItem('pz-lang'); if (LANGS[s]) return s; } catch { /* modo privado */ }
    const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (const l of prefs) { const b = String(l).slice(0, 2).toLowerCase(); if (LANGS[b]) return b; }
    return 'en';
  }
  const LANG = detect();
  const D = (window.I18N || {})[LANG] || {};
  const fill = (s, a) => String(s).replace(/\{(\d+)\}/g, (m, i) => (a[i] !== undefined ? a[i] : m));

  /** Texto da interface. */
  function t(s, ...a) { return fill(LANG === 'pt' ? s : (D[s] ?? s), a); }

  /** Mensagem vinda do servidor (sempre em português): busca exata ou por modelo com {0}, {1}… */
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let TPL = null;
  function tS(msg) {
    if (msg == null || msg === '' || LANG === 'pt') return msg;
    msg = String(msg);
    if (D[msg] != null) return D[msg];
    if (!TPL) {
      TPL = Object.keys(D).filter(k => /\{\d+\}/.test(k)).map(k => {
        const idx = [];
        const re = new RegExp('^' + k.split(/(\{\d+\})/).map(p => {
          const m = /^\{(\d+)\}$/.exec(p);
          if (m) { idx.push(+m[1]); return '([\\s\\S]*?)'; }
          return esc(p);
        }).join('') + '$');
        return { k, re, idx };
      }).sort((a, b) => b.k.length - a.k.length); // modelos mais específicos primeiro
    }
    for (const { k, re, idx } of TPL) {
      const m = re.exec(msg);
      if (m) { const a = []; idx.forEach((n, i) => { a[n] = tS(m[i + 1]); }); return fill(D[k], a); }
    }
    if (msg.includes(', ')) { // listas (ex.: "mundo, contas")
      const parts = msg.split(', '), out = parts.map(tS);
      if (out.some((x, i) => x !== parts[i])) return out.join(', ');
    }
    return msg;
  }

  /** Traduz elementos estáticos marcados com data-i18n, data-i18n-ph (placeholder) e data-i18n-title. */
  function applyI18n(root = document) {
    root.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n); });
    root.querySelectorAll('[data-i18n-ph]').forEach(e => { e.placeholder = t(e.dataset.i18nPh); });
    root.querySelectorAll('[data-i18n-title]').forEach(e => { e.title = t(e.dataset.i18nTitle); });
    document.documentElement.lang = LOCALES[LANG];
  }

  /** Seletor de idioma: grava a escolha e recarrega a página. */
  function langPicker(cls = '') {
    const sel = document.createElement('select');
    sel.className = 'lang-picker ' + cls;
    sel.setAttribute('aria-label', 'Language / Idioma');
    for (const [k, v] of Object.entries(LANGS)) {
      const o = document.createElement('option');
      o.value = k; o.textContent = v; o.selected = k === LANG;
      sel.append(o);
    }
    sel.addEventListener('change', () => { try { localStorage.setItem('pz-lang', sel.value); } catch { /* ignora */ } location.reload(); });
    return sel;
  }

  Object.assign(window, { LANG, LOCALE: LOCALES[LANG], t, tS, applyI18n, langPicker });
  applyI18n();
  document.querySelectorAll('[data-lang-picker]').forEach(e => e.replaceWith(langPicker(e.className)));
})();
