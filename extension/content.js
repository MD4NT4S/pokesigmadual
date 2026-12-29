(() => {
  'use strict';

  const HUD_ID = 'ps-autohunt-hud';
  const STYLE_ID = 'ps-autohunt-style';
  const CONFIG_KEY = 'ps_autohunt_config_v1';
  const HISTORY_KEY = 'ps_autohunt_history_v1';
  const SHINIES_KEY = 'ps_autohunt_shinies_v1';
  const AUTORESUME_KEY = 'ps_autohunt_autoresume';

  const STATUS_COLORS = {
    paused: '#94a3b8',
    waiting: '#22d3ee',
    switching: '#facc15',
    completed: '#4ade80',
    error: '#f87171',
  };

  const DEFAULT_CONFIG = {
    mode: 'capture',
    region: 'ATUAL',
    intervalSeconds: 20,
    autoNextRegion: true,
    autoReconnect: true,
    alertsEnabled: true,
    xpTypes: [],
    xpMaxHunts: 0,
    xpMinutes: 3,
    xpMetric: 'xp',
    autoDailyReset: false,
  };

  const POKEMON_TYPES = [
    { key: 'fogo', label: 'Fogo', color: '#fb923c', synonyms: ['fogo', 'fire'] },
    { key: 'agua', label: 'Água', color: '#38bdf8', synonyms: ['agua', 'water'] },
    { key: 'planta', label: 'Planta', color: '#4ade80', synonyms: ['planta', 'grama', 'grass'] },
    { key: 'eletrico', label: 'Elétrico', color: '#facc15', synonyms: ['eletrico', 'electric'] },
    { key: 'gelo', label: 'Gelo', color: '#67e8f9', synonyms: ['gelo', 'ice'] },
    { key: 'lutador', label: 'Lutador', color: '#f87171', synonyms: ['lutador', 'fighting'] },
    { key: 'veneno', label: 'Veneno', color: '#c084fc', synonyms: ['veneno', 'venenoso', 'poison'] },
    { key: 'terra', label: 'Terra', color: '#d97706', synonyms: ['terra', 'terrestre', 'ground'] },
    { key: 'voador', label: 'Voador', color: '#93c5fd', synonyms: ['voador', 'flying'] },
    { key: 'psiquico', label: 'Psíquico', color: '#f472b6', synonyms: ['psiquico', 'psychic'] },
    { key: 'inseto', label: 'Inseto', color: '#a3e635', synonyms: ['inseto', 'bug'] },
    { key: 'pedra', label: 'Pedra', color: '#a8a29e', synonyms: ['pedra', 'rocha', 'rock'] },
    { key: 'fantasma', label: 'Fantasma', color: '#818cf8', synonyms: ['fantasma', 'ghost'] },
    { key: 'dragao', label: 'Dragão', color: '#60a5fa', synonyms: ['dragao', 'dragon'] },
    { key: 'sombrio', label: 'Sombrio', color: '#64748b', synonyms: ['sombrio', 'noturno', 'trevas', 'dark'] },
    { key: 'aco', label: 'Aço', color: '#cbd5e1', synonyms: ['aco', 'metalico', 'metal', 'steel'] },
    { key: 'fada', label: 'Fada', color: '#f9a8d4', synonyms: ['fada', 'fairy'] },
    { key: 'normal', label: 'Normal', color: '#e2e8f0', synonyms: ['normal'] },
  ];

  const PROGRESSION_REGIONS = ['paldea', 'galar', 'alola', 'kalos', 'unova', 'sinnoh', 'hoenn', 'johto', 'kanto'];

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function isVisible(el) {
    if (!el) return false;
    const hud = document.getElementById(HUD_ID);
    if (hud && hud.contains(el)) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function nowTimeStr() {
    return new Date().toLocaleTimeString('pt-BR', { hour12: false });
  }

  function sendToApp(msg) {
    try {
      if (window.ipc && typeof window.ipc.postMessage === 'function') {
        window.ipc.postMessage(msg);
      }
    } catch {
      // Running in normal Chrome extension mode
    }
  }

  function pushDesktopNotify(title, body) {
    if (!config.alertsEnabled) return;
    const clean = (s) => String(s || '').replace(/[\r\n|]+/g, ' ').trim();
    sendToApp(`notify:${clean(title)}|${clean(body)}`);
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveHistoryEntry(entry) {
    if (!entry || !entry.name) return;
    try {
      const list = loadHistory();
      const key = normalizeText(entry.name);
      const filtered = list.filter((item) => normalizeText(item.name) !== key);
      filtered.unshift({
        name: entry.name,
        region: entry.region || '-',
        level: Number(entry.level) || 0,
        xpPerHour: Math.round(Number(entry.xpPerHour) || 0),
        goldPerHour: Math.round(Number(entry.goldPerHour) || 0),
        updatedAt: Date.now(),
      });
      localStorage.setItem(HISTORY_KEY, JSON.stringify(filtered.slice(0, 40)));
    } catch {
      // ignore storage errors
    }
  }

  function clearHistory() {
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      // ignore storage errors
    }
  }

  function loadShinies() {
    try {
      const raw = localStorage.getItem(SHINIES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function recordShiny({ route = '', message = '' } = {}) {
    const cleanRoute = route || (readCurrentRoute()?.species || '-');
    const cleanMsg = String(message || '').replace(/[\r\n|]+/g, ' ').trim();
    const entry = {
      route: cleanRoute,
      message: cleanMsg,
      time: new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
      timestamp: Date.now(),
    };
    try {
      const list = loadShinies();
      list.unshift(entry);
      localStorage.setItem(SHINIES_KEY, JSON.stringify(list.slice(0, 60)));
    } catch {
      // ignore storage errors
    }
    sendToApp(`shiny:${JSON.stringify({ route: entry.route, message: entry.message, time: entry.time })}`);
    return entry;
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      if (!raw) return { ...DEFAULT_CONFIG, xpTypes: [] };
      const parsed = JSON.parse(raw);
      return {
        mode: parsed.mode === 'xp' ? 'xp' : 'capture',
        region: typeof parsed.region === 'string' && parsed.region ? parsed.region : 'ATUAL',
        intervalSeconds: Math.min(300, Math.max(5, Number(parsed.intervalSeconds) || 20)),
        autoNextRegion: parsed.autoNextRegion !== undefined ? Boolean(parsed.autoNextRegion) : true,
        autoReconnect: parsed.autoReconnect !== undefined ? Boolean(parsed.autoReconnect) : true,
        alertsEnabled: parsed.alertsEnabled !== undefined ? Boolean(parsed.alertsEnabled) : true,
        xpTypes: Array.isArray(parsed.xpTypes) ? parsed.xpTypes.filter((t) => typeof t === 'string') : [],
        xpMaxHunts:
          parsed.xpMaxHunts !== undefined && Number.isFinite(Number(parsed.xpMaxHunts))
            ? Math.min(50, Math.max(0, Number(parsed.xpMaxHunts)))
            : 0,
        xpMinutes: Math.min(30, Math.max(1, Number(parsed.xpMinutes) || 3)),
        xpMetric: parsed.xpMetric === 'gold' ? 'gold' : 'xp',
        autoDailyReset: Boolean(parsed.autoDailyReset),
      };
    } catch {
      return { ...DEFAULT_CONFIG, xpTypes: [] };
    }
  }

  function parsePtNumber(str) {
    const s = String(str || '').trim();
    if (!s || s === '-' || s === '—' || /medindo/i.test(s)) return null;
    const km = s.match(/(-?\d+(?:[.,]\d+)?)\s*([km])\b/i);
    if (km) {
      const base = parseFloat(km[1].replace(',', '.'));
      if (!Number.isFinite(base)) return null;
      return Math.round(base * (km[2].toLowerCase() === 'm' ? 1_000_000 : 1_000));
    }
    const digitsMatch = s.match(/-?\d{1,3}(?:\.\d{3})+(?:,\d+)?|-?\d+(?:,\d+)?/);
    if (!digitsMatch) return null;
    const normalized = digitsMatch[0].replace(/\./g, '').replace(',', '.');
    const val = parseFloat(normalized);
    return Number.isFinite(val) ? val : null;
  }

  function parseDurationSeconds(str) {
    const m = String(str || '').match(/(\d+):(\d{2})(?::(\d{2}))?/);
    if (!m) return null;
    if (m[3] !== undefined) {
      return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    }
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function formatXpPerHour(val) {
    if (!Number.isFinite(val) || val === null) return '-';
    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M/h`;
    if (val >= 1_000) return `${(val / 1_000).toFixed(1)}k/h`;
    return `${Math.round(val)}/h`;
  }

  function formatGoldPerHour(val) {
    if (!Number.isFinite(val) || val === null) return '-';
    const sign = val < 0 ? '-' : '';
    const abs = Math.abs(val);
    if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M$/h`;
    if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(1)}k$/h`;
    return `${sign}${Math.round(abs)}$/h`;
  }

  function formatMetric(val, metric) {
    return metric === 'gold' ? formatGoldPerHour(val) : formatXpPerHour(val);
  }

  function parseDailyResetMs(rawText) {
    const norm = normalizeText(rawText);
    const m = norm.match(/termina\s+em\s+(?:(\d+)\s*h)?\s*(?:(\d+)\s*min?)?/);
    if (!m || (!m[1] && !m[2])) return null;
    const hours = Number(m[1] || 0);
    const mins = Number(m[2] || 0);
    const totalMs = (hours * 60 + mins) * 60 * 1000;
    return totalMs > 0 ? totalMs : null;
  }

  function formatCountdown(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function readPlayerLevel() {
    // 1. Inside Hunts objective banner: "NÍVEL DO TREINADOR ... 286 / 200"
    for (const el of document.querySelectorAll('div, span, p')) {
      if (!isVisible(el)) continue;
      const txt = normalizeText(el.innerText || '');
      if (txt.includes('nivel do treinador') && txt.length < 80) {
        const m = txt.match(/(\d{1,4})\s*\/\s*\d{1,4}/);
        if (m) return Number(m[1]);
      }
    }

    // 2. Player card badge: "NV 286" (outside modal cards)
    let best = null;
    for (const el of document.querySelectorAll('div, span, p, strong')) {
      if (!isVisible(el)) continue;
      const txt = (el.innerText || el.textContent || '').trim();
      if (txt.length > 16) continue;
      const m = txt.match(/^NV\s*(\d{1,4})$/i);
      if (!m) continue;
      const rect = el.getBoundingClientRect();
      // Ignore small level labels inside Pokémon hunt cards or team cards
      const parentTxt = normalizeText(el.parentElement?.parentElement?.innerText || '');
      if (parentTxt.includes('sigma project')) continue;
      if (rect.top < 260 && rect.left < 420) {
        const lv = Number(m[1]);
        if (best === null || lv > best) best = lv;
      }
    }
    return best;
  }

  function isElementLocked(el) {
    if (!el) return true;
    if (el.disabled === true) return true;
    if (el.getAttribute('aria-disabled') === 'true') return true;
    const style = window.getComputedStyle(el);
    if (style.cursor === 'not-allowed') return true;
    const cls = String(el.className || '');
    if (/\b(locked|bloquead\w*|disabled)\b/i.test(cls)) return true;
    const txt = el.innerText || el.textContent || '';
    if (txt.includes('🔒')) return true;
    const svgs = el.querySelectorAll('svg');
    for (const svg of svgs) {
      const svgCls = String(svg.getAttribute('class') || '') + ' ' + String(svg.getAttribute('data-lucide') || '') + ' ' + String(svg.getAttribute('data-icon') || '');
      if (/lock/i.test(svgCls)) return true;
      const titleEl = svg.querySelector('title');
      if (titleEl && /lock|bloquead/i.test(titleEl.textContent || '')) return true;
      // Padlock icon heuristic: SVG with a rect body and a path shackle
      if (svg.querySelector('rect') && svg.querySelector('path') && !svg.querySelector('circle')) {
        return true;
      }
    }
    return false;
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
    } catch {
      // ignore storage errors
    }
  }

  function readCurrentRoute() {
    const candidates = Array.from(document.querySelectorAll('div, span, p, h1, h2, h3, h4, label, button'));
    let best = null;

    for (const el of candidates) {
      if (!isVisible(el)) continue;
      const text = (el.innerText || el.textContent || '').trim();
      if (!text || text.length > 100) continue;
      const match = text.match(/ROTA\s*[-–—·•:|/]\s*([^\n\r]+)/i);
      if (!match) continue;
      const species = match[1].trim();
      if (!species) continue;
      if (!best || text.length < best.raw.length) {
        best = {
          raw: text,
          species,
          normalized: normalizeText(species),
        };
      }
    }

    return best;
  }

  function isHuntsModalOpen() {
    const elements = Array.from(document.querySelectorAll('div, span, p, h1, h2, h3, label, button'));
    for (const el of elements) {
      if (!isVisible(el)) continue;
      const txt = normalizeText(el.innerText || el.textContent || '');
      if (txt.length > 120) continue;
      if (txt.includes('para onde vamos?') || txt.includes('so nao capturados')) {
        return true;
      }
    }
    return false;
  }

  async function openHuntsModal() {
    if (isHuntsModalOpen()) return true;

    const elements = Array.from(document.querySelectorAll('button, a, [role="button"], div, span'));
    let attrMatch = null;
    let exactMatch = null;
    let shortcutMatch = null;
    let partialMatch = null;

    for (const el of elements) {
      if (!isVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top > 160 || rect.height > 120 || rect.width > 240) continue;

      const isInteractive =
        el.tagName === 'BUTTON' ||
        el.tagName === 'A' ||
        el.getAttribute('role') === 'button' ||
        window.getComputedStyle(el).cursor === 'pointer';

      // 1. aria-label, title, or data-tooltip containing "hunts"
      const aria = normalizeText(el.getAttribute('aria-label') || '');
      const title = normalizeText(el.getAttribute('title') || '');
      const tooltip = normalizeText(el.getAttribute('data-tooltip') || '');
      if (aria.includes('hunts') || title.includes('hunts') || tooltip.includes('hunts')) {
        if (!attrMatch || isInteractive) {
          attrMatch = el;
          if (isInteractive) break;
        }
      }

      const txt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt || txt.length > 24) continue;

      // 2. Wide layout text ("HUNTS" or "H HUNTS")
      if (/^h?\s*hunts$/i.test(txt)) {
        if (!exactMatch || isInteractive) {
          exactMatch = el;
        }
      } else if (/^h$/i.test(txt) && rect.top < 140 && rect.width <= 100 && rect.height <= 100 && isInteractive) {
        // 3. Compact split 50/50 icon-only button showing shortcut badge "H"
        const btnParent = el.closest('button, a, [role="button"]') || el;
        if (!shortcutMatch || btnParent.tagName === 'BUTTON') {
          shortcutMatch = btnParent;
        }
      } else if (/hunts/i.test(txt)) {
        // 4. Partial match containing "hunts"
        if (!partialMatch || isInteractive) {
          partialMatch = el;
        }
      }
    }

    const target = attrMatch || exactMatch || shortcutMatch || partialMatch;
    if (target) {
      target.click();
      const deadline = Date.now() + 4000;
      while (Date.now() < deadline) {
        if (isHuntsModalOpen()) return true;
        await sleep(150);
      }
    }

    // Fallback: press shortcut key 'h' if not typing inside a text field
    const active = document.activeElement;
    const isTyping =
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.tagName === 'SELECT' ||
        active.isContentEditable);

    if (!isTyping) {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'h', code: 'KeyH', keyCode: 72, which: 72, bubbles: true, cancelable: true })
      );
      const deadline = Date.now() + 2000;
      while (Date.now() < deadline) {
        if (isHuntsModalOpen()) return true;
        await sleep(150);
      }
    }

    return false;
  }

  async function closeHuntsModal() {
    if (!isHuntsModalOpen()) return true;

    let headerEl = null;
    for (const el of document.querySelectorAll('div, span, h1, h2, h3, p, header')) {
      if (!isVisible(el)) continue;
      const txt = normalizeText(el.innerText || el.textContent || '');
      if (txt.includes('para onde vamos?') && txt.length < 80) {
        if (!headerEl || txt.length < (headerEl.innerText || '').length) {
          headerEl = el;
        }
      }
    }

    let clicked = false;
    if (headerEl) {
      let container = headerEl;
      for (let i = 0; i < 4 && container && container !== document.body; i++) {
        const headerRect = container.getBoundingClientRect();
        if (headerRect.width > 260) {
          const btns = Array.from(container.querySelectorAll('button, [role="button"], a')).filter((b) => {
            if (!isVisible(b)) return false;
            const r = b.getBoundingClientRect();
            const txt = (b.innerText || b.textContent || '').trim();
            const aria = normalizeText(b.getAttribute('aria-label') || '');
            const title = normalizeText(b.getAttribute('title') || '');
            const isCloseText =
              /^[x×✕✖]$/i.test(txt) ||
              aria.includes('fechar') ||
              aria.includes('close') ||
              title.includes('fechar') ||
              title.includes('close');
            const isTopRightSmall =
              r.right >= headerRect.right - 90 &&
              r.top <= headerRect.top + 80 &&
              r.width <= 64 &&
              r.height <= 64;
            return isCloseText || (isTopRightSmall && txt.length <= 2);
          });

          if (btns.length > 0) {
            btns.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
            btns[0].click();
            clicked = true;
            break;
          }
        }
        container = container.parentElement;
      }
    }

    if (!clicked) {
      const modalRoot = findModalRoot();
      if (modalRoot && modalRoot !== document.body) {
        const modalRect = modalRoot.getBoundingClientRect();
        const btns = Array.from(modalRoot.querySelectorAll('button, [role="button"], a')).filter((b) => {
          if (!isVisible(b)) return false;
          const r = b.getBoundingClientRect();
          return (
            r.right >= modalRect.right - 90 &&
            r.top <= modalRect.top + 80 &&
            r.width <= 64 &&
            r.height <= 64
          );
        });
        if (btns.length > 0) {
          btns.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
          btns[0].click();
          clicked = true;
        }
      }
    }

    if (!clicked) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
    }

    const deadline = Date.now() + 2000;
    while (Date.now() < deadline) {
      if (!isHuntsModalOpen()) return true;
      await sleep(100);
    }
    return false;
  }

  function findModalRoot() {
    let modalRoot = document.body;
    for (const el of document.querySelectorAll('div, section, main')) {
      if (!isVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 400 || rect.height < 260) continue;
      const txt = normalizeText(el.innerText || '');
      if (txt.includes('para onde vamos?') || txt.includes('so nao capturados')) {
        modalRoot = el;
      }
    }
    return modalRoot;
  }

  function readToggleState(el) {
    if (!el) return null;
    if (el.tagName === 'INPUT' && el.type === 'checkbox') {
      return Boolean(el.checked);
    }
    const aria = el.getAttribute('aria-checked');
    if (aria === 'true') return true;
    if (aria === 'false') return false;
    const dataState = normalizeText(el.getAttribute('data-state') || '');
    if (dataState === 'checked' || dataState === 'on' || dataState === 'active') return true;
    if (dataState === 'unchecked' || dataState === 'off' || dataState === 'inactive') return false;
    return null;
  }

  function inspectFilterAndModal() {
    let labelEl = null;
    for (const el of document.querySelectorAll('label, span, div, p, button')) {
      if (!isVisible(el)) continue;
      const txt = normalizeText(el.innerText || el.textContent || '');
      if (txt === 'so nao capturados' || (txt.includes('so nao capturados') && txt.length < 40)) {
        if (
          !labelEl ||
          el.children.length < labelEl.children.length ||
          (el.innerText || '').length < (labelEl.innerText || '').length
        ) {
          labelEl = el;
        }
      }
    }

    let modalRoot = document.body;
    if (labelEl) {
      let cur = labelEl;
      for (let i = 0; i < 8 && cur && cur !== document.body; i++) {
        const rect = cur.getBoundingClientRect();
        if (rect.width >= 400 && rect.height >= 260) {
          modalRoot = cur;
        }
        const txt = normalizeText(cur.innerText || '');
        if (txt.includes('para onde vamos?') && rect.width >= 400 && rect.height >= 260) {
          modalRoot = cur;
          break;
        }
        cur = cur.parentElement;
      }
    }

    let capturedBadgeCount = 0;
    for (const el of modalRoot.querySelectorAll('div, span, p, label')) {
      if (!isVisible(el)) continue;
      const txt = normalizeText(el.innerText || el.textContent || '');
      if (txt === 'capturado' || txt === '✓ capturado' || txt === '✔ capturado') {
        const hasChildSame = Array.from(el.children).some((c) => {
          const ct = normalizeText(c.innerText || c.textContent || '');
          return ct === 'capturado' || ct === '✓ capturado' || ct === '✔ capturado';
        });
        if (!hasChildSame) capturedBadgeCount++;
      }
    }

    let routesCounter = null;
    for (const el of modalRoot.querySelectorAll('div, span, p')) {
      if (!isVisible(el)) continue;
      const txt = normalizeText(el.innerText || el.textContent || '');
      if (txt.length > 50) continue;
      const m = txt.match(/(\d[\d.]*)\s*de\s*(\d[\d.]*)\s*rotas/);
      if (m) {
        const shown = Number(m[1].replace(/\./g, ''));
        const total = Number(m[2].replace(/\./g, ''));
        routesCounter = { shown, total, raw: (el.innerText || '').trim() };
        break;
      }
    }

    let toggleEl = null;
    let explicitState = null;
    const toggleCandidates = [];
    const pushCandidate = (el) => {
      if (!el || toggleCandidates.includes(el)) return;
      const hud = document.getElementById(HUD_ID);
      if (hud && hud.contains(el)) return;
      toggleCandidates.push(el);
    };

    if (labelEl) {
      const container = labelEl.closest('label') || labelEl.parentElement || labelEl;
      const searchScopes = [labelEl, labelEl.parentElement, container, labelEl.parentElement?.parentElement].filter(Boolean);
      for (const scope of searchScopes) {
        const input = scope.querySelector('input[type="checkbox"], [role="switch"]');
        if (input) {
          if (!toggleEl) {
            toggleEl = input;
            explicitState = readToggleState(input);
          }
          pushCandidate(input);
          break;
        }
      }

      if (labelEl.previousElementSibling && isVisible(labelEl.previousElementSibling)) {
        if (!toggleEl) {
          toggleEl = labelEl.previousElementSibling;
          explicitState = readToggleState(toggleEl);
        }
        pushCandidate(labelEl.previousElementSibling);
      }

      if (labelEl.parentElement) {
        const btns = labelEl.parentElement.querySelectorAll('button, [role="switch"]');
        for (const btn of btns) {
          if (isVisible(btn)) {
            if (!toggleEl) {
              toggleEl = btn;
              explicitState = readToggleState(btn);
            }
            pushCandidate(btn);
          }
        }
      }

      const closestLabel = labelEl.closest('label');
      if (closestLabel && isVisible(closestLabel)) {
        pushCandidate(closestLabel);
      }
      if (!toggleEl) {
        toggleEl = labelEl;
        explicitState = readToggleState(labelEl);
      }
      pushCandidate(labelEl);
    }

    return {
      foundLabel: Boolean(labelEl),
      foundToggle: Boolean(toggleEl),
      toggleEl,
      toggleCandidates,
      toggleTag: toggleEl ? toggleEl.tagName : null,
      explicitState,
      capturedBadgeCount,
      routesCounter,
      labelEl,
    };
  }

  function hasVisibleCard() {
    const modalRoot = findModalRoot();
    for (const el of modalRoot.querySelectorAll('div, span, p')) {
      if (!isVisible(el)) continue;
      if (normalizeText(el.innerText || el.textContent || '') === 'sigma project') {
        return true;
      }
    }
    return false;
  }

  async function waitForHuntsContentReady(timeoutMs = 10000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const info = inspectFilterAndModal();
      if (info.foundToggle && (info.routesCounter !== null || hasVisibleCard())) {
        return true;
      }
      await sleep(250);
    }
    return false;
  }

  async function ensureUncapturedFilterOn() {
    const before = inspectFilterAndModal();
    if (!before.foundToggle || !before.toggleEl) {
      return { ok: false, reason: 'toggle_not_found' };
    }

    const clearlyOn =
      before.explicitState === true ||
      (before.explicitState === null &&
        before.capturedBadgeCount === 0 &&
        before.routesCounter &&
        before.routesCounter.shown < before.routesCounter.total);

    if (clearlyOn && before.capturedBadgeCount === 0) {
      return { ok: true, toggled: false };
    }

    const shouldClick =
      before.explicitState === false ||
      before.capturedBadgeCount > 0 ||
      (before.explicitState === null &&
        (!before.routesCounter || before.routesCounter.shown >= before.routesCounter.total));

    if (!shouldClick) {
      return { ok: true, toggled: false };
    }

    const candidates = before.toggleCandidates.length > 0 ? before.toggleCandidates : [before.toggleEl];
    const beforeShown = before.routesCounter ? before.routesCounter.shown : null;

    for (const candidate of candidates) {
      candidate.click();

      // Poll up to 3000ms for the filter to update the DOM
      const deadline = Date.now() + 3000;
      let lastAfter = null;
      while (Date.now() < deadline) {
        await sleep(200);
        const after = inspectFilterAndModal();
        lastAfter = after;

        // Rollback if clicking accidentally turned the filter OFF or increased captured badges
        if (
          after.explicitState === false ||
          (after.capturedBadgeCount > before.capturedBadgeCount && before.explicitState !== false)
        ) {
          candidate.click();
          await sleep(400);
          return { ok: true, toggled: true, restored: true };
        }

        const reducedShown =
          beforeShown !== null && after.routesCounter && after.routesCounter.shown < beforeShown;
        if (after.explicitState === true || after.capturedBadgeCount === 0 || reducedShown) {
          return { ok: true, toggled: true, restored: false };
        }
      }

      if (lastAfter && lastAfter.capturedBadgeCount === 0) {
        return { ok: true, toggled: true, restored: false };
      }
    }

    return { ok: true, toggled: true, restored: false };
  }

  async function selectRegion(region) {
    if (!region || normalizeText(region) === 'atual') {
      return { selected: false, region: 'ATUAL' };
    }

    const regionNorm = normalizeText(region);
    const candidates = Array.from(document.querySelectorAll('button, [role="tab"], a, div, span'));
    let best = null;

    for (const el of candidates) {
      if (!isVisible(el)) continue;
      const rawTxt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!rawTxt || rawTxt.length > 40) continue;
      const txt = normalizeText(rawTxt);
      if (txt === regionNorm || new RegExp(`^${regionNorm}(\\s+\\d+)?$`).test(txt)) {
        const isInteractive = el.tagName === 'BUTTON' || el.getAttribute('role') === 'tab' || el.tagName === 'A';
        if (!best || (isInteractive && best.tagName !== 'BUTTON')) {
          best = el;
          if (isInteractive) break;
        }
      }
    }

    if (!best) return { selected: false, region, reason: 'tab_not_found' };
    best.click();
    await sleep(400);
    return { selected: true, region };
  }

  function readCardTextExcludingButtons(card) {
    const parts = [];
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest('button, [role="button"]')) return NodeFilter.FILTER_REJECT;
        const txt = (node.nodeValue || '').trim();
        if (!txt) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    while (walker.nextNode()) {
      parts.push(walker.currentNode.nodeValue.trim());
    }
    return parts.join('\n');
  }

  function extractSpeciesName(card) {
    const filterLines = (raw) => {
      const out = [];
      for (const part of String(raw || '').split(/[\r\n]+/)) {
        const line = part.trim();
        if (!line) continue;
        const nl = normalizeText(line);
        if (/^(loot|ver\s*loot|drops?)$/.test(nl)) break;
        if (nl === 'sigma project') continue;
        if (nl.includes('capturado')) continue;
        if (/ca[cç]ar\s*aqui/i.test(nl)) continue;
        if (/^nv\.?\s*\d+$/i.test(nl)) continue;
        if (/^#?\d+$/.test(nl)) continue;
        if (/^[x×]\s*\d+$/i.test(nl)) continue;
        if (/^\+?\d+%(\s*xp)?$/i.test(nl)) continue;
        if (/^(detalhes|info|bonus|xp|bloqueado|boss)$/.test(nl)) continue;
        if (/\b(abundante|comum|incomum|raro|epico|lendario|mitico|shiny|especial|sazonal|evento)\b/i.test(nl)) continue;
        if (/^(kanto|johto|hoenn|sinnoh|unova|kalos|alola|galar|paldea|sazonais)\b/i.test(nl)) continue;
        if (!/[a-z]{2,}/.test(nl)) continue;
        out.push(line);
      }
      return out;
    };

    let lines = filterLines(readCardTextExcludingButtons(card));
    if (lines.length === 0) {
      lines = filterLines(card.innerText || card.textContent || '');
    }

    return lines.length > 0 ? lines[0] : '';
  }

  function extractCardLevel(card) {
    const rawText = card.innerText || card.textContent || '';
    const m = rawText.match(/\bNV\.?\s*(\d{1,4})\b/i);
    return m ? Number(m[1]) : 0;
  }

  function collectModalCardElements() {
    const modalRoot = findModalRoot();

    const countSigma = (el) => {
      const m = (el.innerText || '').match(/SIGMA\s+PROJECT/gi);
      return m ? m.length : 0;
    };

    const cardSet = new Set();
    const sigmaNodes = Array.from(modalRoot.querySelectorAll('div, span, p')).filter((el) => {
      if (!isVisible(el)) return false;
      return normalizeText(el.innerText || el.textContent || '') === 'sigma project';
    });

    for (const node of sigmaNodes) {
      let cur = node;
      let card = null;
      for (let i = 0; i < 6 && cur && cur !== modalRoot; i++) {
        const parent = cur.parentElement;
        const rect = cur.getBoundingClientRect();
        if (countSigma(cur) === 1 && rect.width >= 80 && rect.height >= 100 && rect.width <= 320 && rect.height <= 420) {
          card = cur;
        }
        if (parent && countSigma(parent) > 1) break;
        cur = parent;
      }
      if (card) cardSet.add(card);
    }

    if (cardSet.size === 0) {
      const allCards = Array.from(modalRoot.querySelectorAll('[class*="card" i], button, div')).filter((el) => {
        if (!isVisible(el)) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width < 80 || rect.width > 300 || rect.height < 100 || rect.height > 400) return false;
        const txt = normalizeText(el.innerText || '');
        if (!/\bnv\s*\d+/.test(txt)) return false;
        return txt.length > 4 && txt.length < 120;
      });
      for (const el of allCards) cardSet.add(el);
    }

    const cards = Array.from(cardSet);
    return cards.filter((c) => !cards.some((other) => other !== c && other.contains(c) && countSigma(other) <= 1));
  }

  function getUncapturedCards() {
    const cards = collectModalCardElements();
    const results = [];
    for (const card of cards) {
      const normAll = normalizeText(card.innerText || card.textContent || '');
      if (normAll.includes('capturado')) continue;
      const name = extractSpeciesName(card);
      if (!name) continue;
      results.push({ el: card, name, normalized: normalizeText(name) });
    }
    return results;
  }

  function getAllCardsWithLevel() {
    const cards = collectModalCardElements();
    const results = [];
    for (const card of cards) {
      const name = extractSpeciesName(card);
      if (!name) continue;
      const level = extractCardLevel(card);
      const normTxt = normalizeText(card.innerText || card.textContent || '');
      // Locked cards show a padlock icon/badge like "🔒 NÍVEL 420" (whereas unlocked cards only have "Nv 400")
      const locked =
        isElementLocked(card) ||
        /\bnivel\s*\d+\b/.test(normTxt) ||
        normTxt.includes('bloqueado');
      results.push({
        el: card,
        name,
        normalized: normalizeText(name),
        level,
        locked: Boolean(locked),
      });
    }
    return results;
  }

  async function ensureUncapturedFilterOff() {
    const before = inspectFilterAndModal();
    if (!before.foundToggle || !before.toggleEl) {
      return { ok: false, reason: 'toggle_not_found' };
    }

    if (before.explicitState === false) {
      return { ok: true, toggled: false };
    }
    if (
      before.explicitState === null &&
      before.routesCounter &&
      before.routesCounter.shown >= before.routesCounter.total
    ) {
      return { ok: true, toggled: false };
    }

    const candidates = before.toggleCandidates.length > 0 ? before.toggleCandidates : [before.toggleEl];
    const beforeShown = before.routesCounter ? before.routesCounter.shown : null;

    for (const candidate of candidates) {
      candidate.click();
      const deadline = Date.now() + 2500;
      while (Date.now() < deadline) {
        await sleep(200);
        const after = inspectFilterAndModal();
        const increasedShown =
          beforeShown !== null && after.routesCounter && after.routesCounter.shown > beforeShown;
        if (after.explicitState === false || after.capturedBadgeCount > before.capturedBadgeCount || increasedShown) {
          return { ok: true, toggled: true };
        }
      }
    }

    return { ok: true, toggled: true };
  }

  async function selectLastUnlockedRegion() {
    const modalRoot = findModalRoot();
    const candidates = Array.from(modalRoot.querySelectorAll('button, [role="tab"], a'));

    for (const regionKey of PROGRESSION_REGIONS) {
      let matchEl = null;
      for (const el of candidates) {
        if (!isVisible(el)) continue;
        const txt = normalizeText((el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim());
        if (!txt || txt.length > 40) continue;
        if (txt === regionKey || new RegExp(`^${regionKey}(\\s+\\d+)?$`).test(txt)) {
          matchEl = el;
          break;
        }
      }
      if (!matchEl) continue;
      if (isElementLocked(matchEl)) continue;
      matchEl.click();
      await sleep(450);
      return {
        name: regionKey.charAt(0).toUpperCase() + regionKey.slice(1),
        key: regionKey,
        clicked: true,
      };
    }

    return { name: 'Atual', key: null, clicked: false };
  }

  async function clickClearFilters() {
    const modalRoot = findModalRoot();
    for (const el of modalRoot.querySelectorAll('button, [role="button"], a')) {
      if (!isVisible(el)) continue;
      const txt = normalizeText((el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim());
      if (/^limpar\s*filtros?(\s+\d+)?$/.test(txt)) {
        if (!el.disabled) {
          el.click();
          await sleep(350);
          return true;
        }
        return false;
      }
    }
    return false;
  }

  function dispatchLeaveEvents(el) {
    const common = { bubbles: true, cancelable: true, view: window };
    if (typeof PointerEvent === 'function') {
      el.dispatchEvent(new PointerEvent('pointerleave', { ...common, bubbles: false }));
      el.dispatchEvent(new PointerEvent('pointerout', common));
    }
    el.dispatchEvent(new MouseEvent('mouseleave', { ...common, bubbles: false }));
    el.dispatchEvent(new MouseEvent('mouseout', common));
  }

  function parseDailyTypesFromText(rawText) {
    const norm = normalizeText(rawText);
    const idx = norm.indexOf('tipos do dia');
    const slice = idx >= 0 ? norm.slice(idx) : norm;
    // Focus on clause before "·" or "+20%" so words like "treinador" or "pokemon" aren't confused
    const head = slice.split(/[·•+]/)[0] || slice;
    const found = [];
    for (const t of POKEMON_TYPES) {
      for (const syn of t.synonyms) {
        if (new RegExp(`\\b${syn}\\b`).test(head)) {
          if (!found.includes(t.key)) found.push(t.key);
          break;
        }
      }
    }
    return found;
  }

  function findVisibleDailyBonusText() {
    for (const el of document.querySelectorAll('div, span, p, [role="tooltip"]')) {
      if (!isVisible(el)) continue;
      const txt = el.innerText || el.textContent || '';
      if (txt.length > 260) continue;
      if (normalizeText(txt).includes('tipos do dia')) {
        return txt;
      }
    }
    return null;
  }

  async function getUnlockedRegionsInOrder() {
    const modalRoot = findModalRoot();
    const candidates = Array.from(modalRoot.querySelectorAll('button, [role="tab"], a'));
    const forward = [...PROGRESSION_REGIONS].reverse();
    const unlocked = [];

    for (const regionKey of forward) {
      let matchEl = null;
      for (const el of candidates) {
        if (!isVisible(el)) continue;
        const txt = normalizeText((el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim());
        if (!txt || txt.length > 40) continue;
        if (txt === regionKey || new RegExp(`^${regionKey}(\\s+\\d+)?$`).test(txt)) {
          matchEl = el;
          break;
        }
      }
      if (!matchEl) continue;
      if (isElementLocked(matchEl)) continue;
      unlocked.push(regionKey);
    }
    return unlocked;
  }

  async function detectDailyBonusInfo() {
    const visibleTxt = findVisibleDailyBonusText();
    if (visibleTxt) {
      const types = parseDailyTypesFromText(visibleTxt);
      if (types.length > 0) return { types, resetMs: parseDailyResetMs(visibleTxt), rawText: visibleTxt };
    }

    for (const el of document.querySelectorAll('[title], [aria-label], [data-tooltip]')) {
      const combined = `${el.getAttribute('title') || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('data-tooltip') || ''}`;
      if (normalizeText(combined).includes('tipos do dia')) {
        const types = parseDailyTypesFromText(combined);
        if (types.length > 0) return { types, resetMs: parseDailyResetMs(combined), rawText: combined };
      }
    }

    const icons = Array.from(document.querySelectorAll('button, [role="button"], div, span, img')).filter((el) => {
      if (!isVisible(el)) return false;
      const r = el.getBoundingClientRect();
      if (r.top < 70 || r.top > 360 || r.left < 180 || r.left > 950) return false;
      if (r.width < 24 || r.width > 76 || r.height < 24 || r.height > 76) return false;
      return true;
    });

    const seen = new Set();
    const candidates = icons.filter((el) => {
      const p = el.parentElement;
      if (p && icons.includes(p)) return false;
      if (seen.has(el)) return false;
      seen.add(el);
      return true;
    });

    for (const icon of candidates.slice(0, 20)) {
      dispatchHoverEvents(icon);
      await sleep(140);
      const txt = findVisibleDailyBonusText();
      dispatchLeaveEvents(icon);
      if (txt) {
        const types = parseDailyTypesFromText(txt);
        if (types.length > 0) return { types, resetMs: parseDailyResetMs(txt), rawText: txt };
      }
    }

    return { types: [], resetMs: null, rawText: null };
  }

  async function detectDailyBonusTypes() {
    const info = await detectDailyBonusInfo();
    return info.types;
  }

  function findTypeChipElement(typeKey) {
    const meta = POKEMON_TYPES.find((t) => t.key === typeKey);
    const synonyms = meta ? meta.synonyms : [normalizeText(typeKey)];
    const modalRoot = findModalRoot();
    const buttons = Array.from(modalRoot.querySelectorAll('button, [role="button"], label, span'));
    for (const el of buttons) {
      if (!isVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 200 || rect.height > 60) continue;
      const txt = normalizeText((el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim());
      if (!txt || txt.length > 32) continue;
      if (synonyms.some((syn) => new RegExp(`^${syn}(\\s+\\d+|\\s*\\+20%)?$`).test(txt))) {
        return el.closest('button, [role="button"]') || el;
      }
    }
    return null;
  }

  async function setMaxLevelFilter(maxLevel) {
    const lv = Number(maxLevel);
    if (!Number.isFinite(lv) || lv <= 0) return false;
    const modalRoot = findModalRoot();

    // Locate the "NÍVEL" label row inside the filter drawer
    let levelLabel = null;
    for (const el of modalRoot.querySelectorAll('div, span, label, p')) {
      if (!isVisible(el)) continue;
      const txt = normalizeText((el.innerText || el.textContent || '').trim());
      if (txt === 'nivel') {
        levelLabel = el;
        break;
      }
    }

    let inputs = [];
    if (levelLabel) {
      let row = levelLabel.parentElement;
      for (let i = 0; i < 3 && row && row !== modalRoot; i++) {
        const found = Array.from(row.querySelectorAll('input')).filter((inp) => isVisible(inp));
        if (found.length >= 2) {
          inputs = found;
          break;
        }
        row = row.parentElement;
      }
    }

    if (inputs.length < 2) {
      // Fallback: two numeric inputs inside the modal filter area
      const numeric = Array.from(modalRoot.querySelectorAll('input[type="number"], input[inputmode="numeric"]')).filter(
        (inp) => isVisible(inp)
      );
      if (numeric.length >= 2) {
        inputs = numeric.slice(0, 2);
      }
    }

    if (inputs.length < 2) return false;
    setNativeInputValue(inputs[1], String(Math.floor(lv)));
    await sleep(350);
    return true;
  }

  async function ensureFiltersPanelOpen() {
    // Check if type chips are already visible
    if (findTypeChipElement('fogo') || findTypeChipElement('agua') || findTypeChipElement('normal')) {
      return true;
    }

    const modalRoot = findModalRoot();
    for (const el of modalRoot.querySelectorAll('button, [role="button"]')) {
      if (!isVisible(el)) continue;
      const txt = normalizeText(el.innerText || el.textContent || '');
      if (txt.includes('mostrar filtros')) {
        el.click();
        await sleep(350);
        return true;
      }
    }
    return false;
  }

  async function clickTypeFilter(typeKey) {
    const chip = findTypeChipElement(typeKey);
    if (!chip) return false;
    chip.click();
    await sleep(450);
    return true;
  }

  function setNativeInputValue(input, value) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    if (setter) {
      setter.call(input, value);
    } else {
      input.value = value;
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async function enterHuntByName(speciesName, regionKey = null) {
    const opened = await openHuntsModal();
    if (!opened) return false;
    await waitForHuntsContentReady(10000);
    await clickClearFilters();
    await ensureUncapturedFilterOff();
    if (regionKey) {
      await selectRegion(regionKey);
    }

    const modalRoot = findModalRoot();
    const searchInput = Array.from(modalRoot.querySelectorAll('input[type="text"], input[type="search"], input:not([type])')).find(
      (inp) => isVisible(inp) && /buscar|rota|especie|item/i.test(normalizeText(inp.getAttribute('placeholder') || ''))
    );

    if (searchInput) {
      setNativeInputValue(searchInput, speciesName);
      await sleep(450);
    }

    const targetNorm = normalizeText(speciesName);
    const cards = getAllCardsWithLevel();
    const card =
      cards.find((c) => c.normalized === targetNorm) ||
      cards.find((c) => c.normalized.includes(targetNorm) || targetNorm.includes(c.normalized));

    if (!card) {
      await closeHuntsModal();
      return false;
    }

    const clicked = await enterHuntOnCard(card.el);
    if (searchInput) {
      setNativeInputValue(searchInput, '');
    }
    if (isHuntsModalOpen()) {
      await closeHuntsModal();
    }
    return clicked;
  }

  // --- Análise (N) Modal Helpers ---
  function isAnalysisModalOpen() {
    for (const el of document.querySelectorAll('div, span, h1, h2, h3, p')) {
      if (!isVisible(el)) continue;
      const txt = normalizeText(el.innerText || el.textContent || '');
      if (txt.length > 100) continue;
      if (txt.includes('quanto esta hunt rende')) return true;
    }
    return false;
  }

  function findAnalysisModalRoot() {
    let best = null;
    for (const el of document.querySelectorAll('div, section, main')) {
      if (!isVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 260 || rect.height < 260) continue;
      const txt = normalizeText(el.innerText || '');
      if (txt.includes('quanto esta hunt rende')) {
        best = el;
      }
    }
    return best || document.body;
  }

  async function openAnalysisModal() {
    if (isAnalysisModalOpen()) return true;

    const elements = Array.from(document.querySelectorAll('button, a, [role="button"], div, span'));
    let attrMatch = null;
    let exactMatch = null;
    let shortcutMatch = null;

    for (const el of elements) {
      if (!isVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top > 160 || rect.height > 120 || rect.width > 240) continue;
      const isInteractive =
        el.tagName === 'BUTTON' ||
        el.tagName === 'A' ||
        el.getAttribute('role') === 'button' ||
        window.getComputedStyle(el).cursor === 'pointer';

      const aria = normalizeText(el.getAttribute('aria-label') || '');
      const title = normalizeText(el.getAttribute('title') || '');
      const tooltip = normalizeText(el.getAttribute('data-tooltip') || '');
      if (aria.includes('analise') || title.includes('analise') || tooltip.includes('analise')) {
        if (!attrMatch || isInteractive) {
          attrMatch = el;
          if (isInteractive) break;
        }
      }

      const txt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt || txt.length > 24) continue;
      const norm = normalizeText(txt);
      if (/^n?\s*analise$/.test(norm)) {
        if (!exactMatch || isInteractive) exactMatch = el;
      } else if (/^n$/i.test(txt) && rect.top < 140 && rect.width <= 100 && rect.height <= 100 && isInteractive) {
        const btnParent = el.closest('button, a, [role="button"]') || el;
        if (!shortcutMatch || btnParent.tagName === 'BUTTON') shortcutMatch = btnParent;
      }
    }

    const target = attrMatch || exactMatch || shortcutMatch;
    if (target) {
      target.click();
      const deadline = Date.now() + 4000;
      while (Date.now() < deadline) {
        if (isAnalysisModalOpen()) return true;
        await sleep(150);
      }
    }

    const active = document.activeElement;
    const isTyping =
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.tagName === 'SELECT' ||
        active.isContentEditable);
    if (!isTyping) {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', keyCode: 78, which: 78, bubbles: true, cancelable: true })
      );
      const deadline = Date.now() + 2500;
      while (Date.now() < deadline) {
        if (isAnalysisModalOpen()) return true;
        await sleep(150);
      }
    }

    return false;
  }

  async function closeAnalysisModal() {
    if (!isAnalysisModalOpen()) return true;
    const modalRoot = findAnalysisModalRoot();
    const modalRect = modalRoot.getBoundingClientRect();

    const btns = Array.from(modalRoot.querySelectorAll('button, [role="button"], a')).filter((b) => {
      if (!isVisible(b)) return false;
      const r = b.getBoundingClientRect();
      const txt = (b.innerText || b.textContent || '').trim();
      const aria = normalizeText(b.getAttribute('aria-label') || '');
      const title = normalizeText(b.getAttribute('title') || '');
      const isClose = /^[x×✕✖]$/i.test(txt) || aria.includes('fechar') || aria.includes('close') || title.includes('fechar') || title.includes('close');
      const isTopRight = r.right >= modalRect.right - 90 && r.top <= modalRect.top + 80 && r.width <= 64 && r.height <= 64;
      return isClose || isTopRight;
    });

    if (btns.length > 0) {
      btns.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
      btns[0].click();
    } else {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
    }

    const deadline = Date.now() + 2000;
    while (Date.now() < deadline) {
      if (!isAnalysisModalOpen()) return true;
      await sleep(100);
    }
    return false;
  }

  async function resetAnalysisSession() {
    const modalRoot = findAnalysisModalRoot();
    // Look for reset button (↻) near timer row ("0:41")
    for (const el of modalRoot.querySelectorAll('button, [role="button"]')) {
      if (!isVisible(el)) continue;
      const txt = (el.innerText || el.textContent || '').trim();
      const aria = normalizeText(el.getAttribute('aria-label') || '');
      const title = normalizeText(el.getAttribute('title') || '');
      if (/^[↻↺⟳]$/.test(txt) || /reset|reiniciar|zerar/.test(aria) || /reset|reiniciar|zerar/.test(title)) {
        el.click();
        await sleep(300);
        return true;
      }
    }

    // Fallback: button immediately next to timer text "\d+:\d+"
    for (const el of modalRoot.querySelectorAll('div, span')) {
      if (!isVisible(el)) continue;
      const txt = (el.innerText || '').trim();
      if (/^\d+:\d{2}(:\d{2})?$/.test(txt)) {
        const parent = el.parentElement;
        if (parent) {
          const btn = parent.querySelector('button');
          if (btn && isVisible(btn)) {
            btn.click();
            await sleep(300);
            return true;
          }
        }
      }
    }
    return false;
  }

  function readTileValueByLabel(modalRoot, labelRegex) {
    const candidates = Array.from(modalRoot.querySelectorAll('div, span, p, label'));
    for (const el of candidates) {
      if (!isVisible(el)) continue;
      const txt = normalizeText((el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim());
      if (!txt || txt.length > 20) continue;
      if (!labelRegex.test(txt)) continue;
      const prev = el.previousElementSibling;
      if (prev && isVisible(prev)) {
        const val = parsePtNumber(prev.innerText || prev.textContent || '');
        if (val !== null) return val;
      }
      const next = el.nextElementSibling;
      if (next && isVisible(next)) {
        const val = parsePtNumber(next.innerText || next.textContent || '');
        if (val !== null) return val;
      }
      if (el.parentElement) {
        for (const child of el.parentElement.children) {
          if (child === el || !isVisible(child)) continue;
          const val = parsePtNumber(child.innerText || child.textContent || '');
          if (val !== null) return val;
        }
      }
    }
    return null;
  }

  function readAnalysisStats() {
    if (!isAnalysisModalOpen()) return null;
    const modalRoot = findAnalysisModalRoot();

    const rawXpPerHour = readTileValueByLabel(modalRoot, /^xp\s*\/\s*h$/);
    const totalXp = readTileValueByLabel(modalRoot, /^xp$/);
    const rawLootPerHour = readTileValueByLabel(modalRoot, /^loot\s*\/\s*h$/);
    const balance = readTileValueByLabel(modalRoot, /^balanco$/);
    const shinyKills = readTileValueByLabel(modalRoot, /shiny\s*abatidos/);
    const shinyCaptures = readTileValueByLabel(modalRoot, /shiny\s*capturados/);

    let elapsedSeconds = null;
    for (const el of modalRoot.querySelectorAll('div, span, p')) {
      if (!isVisible(el)) continue;
      const txt = (el.innerText || '').trim();
      if (/^\d+:\d{2}(:\d{2})?$/.test(txt)) {
        elapsedSeconds = parseDurationSeconds(txt);
        break;
      }
    }

    let xpPerHour = rawXpPerHour;
    if ((xpPerHour === null || xpPerHour === 0) && totalXp !== null && totalXp > 0 && elapsedSeconds && elapsedSeconds > 0) {
      xpPerHour = Math.round((totalXp / elapsedSeconds) * 3600);
    }

    const balancePerHour =
      balance !== null && elapsedSeconds && elapsedSeconds > 0
        ? Math.round((balance / elapsedSeconds) * 3600)
        : null;

    const goldPerHour =
      balancePerHour !== null
        ? balancePerHour
        : rawLootPerHour !== null
        ? rawLootPerHour
        : 0;

    return {
      xpPerHour: xpPerHour ?? 0,
      rawXpPerHour,
      totalXp,
      lootPerHour: rawLootPerHour,
      balance,
      balancePerHour,
      goldPerHour,
      shinyKills: shinyKills ?? 0,
      shinyCaptures: shinyCaptures ?? 0,
      elapsedSeconds,
    };
  }

  function isValidTrainerCandidate(raw) {
    if (!raw || /[\r\n]/.test(raw)) return false;
    const txt = raw.trim();
    if (txt.length < 2 || txt.length > 24) return false;
    if (/^\d[\d.,]*$/.test(txt) || /^\d[\d.,]*\s/.test(txt)) return false;
    if (!/[a-zA-Z]/.test(txt)) return false;
    if (/[/%]/.test(txt)) return false;
    const nl = normalizeText(txt);
    if (
      nl === 'nv' ||
      nl.includes('nv ') ||
      nl.includes('dolar') ||
      nl.includes('ticket') ||
      nl.includes('votar') ||
      nl.includes('vip') ||
      nl.includes('agora') ||
      nl.includes('amanha') ||
      nl.includes('ganhe') ||
      nl.includes('volte')
    ) {
      return false;
    }
    return true;
  }

  function readTrainerName() {
    // 1. Locate the player card level badge ("NV 403") in top-left corner
    const nvBadges = [];
    for (const el of document.querySelectorAll('div, span, strong, b, p')) {
      if (!isVisible(el)) continue;
      if (el.closest('#ps-autohunt-hud')) continue;
      const txt = (el.innerText || el.textContent || '').trim();
      if (!/^NV\s*\d{1,4}$/i.test(txt)) continue;
      const parentTxt = normalizeText(el.parentElement?.parentElement?.innerText || '');
      if (parentTxt.includes('sigma project')) continue;
      const r = el.getBoundingClientRect();
      if (r.top < 280 && r.left < 420) {
        nvBadges.push({ el, rect: r });
      }
    }

    for (const { el: nvEl, rect: nr } of nvBadges) {
      // Check immediate next sibling first
      const sib = nvEl.nextElementSibling;
      if (sib && isVisible(sib)) {
        const sibRaw = sib.innerText || sib.textContent || '';
        if (isValidTrainerCandidate(sibRaw)) return sibRaw.trim();
      }

      // Fallback: closest visible leaf element on the same horizontal line to the right
      let best = null;
      let bestDx = Infinity;
      for (const cand of document.querySelectorAll('div, span, strong, b, p, h1, h2, h3')) {
        if (cand === nvEl || cand.children.length > 0) continue;
        if (!isVisible(cand) || cand.closest('#ps-autohunt-hud')) continue;
        const er = cand.getBoundingClientRect();
        if (Math.abs(er.top - nr.top) > 30) continue;
        if (er.left < nr.right - 8 || er.left > nr.right + 260) continue;
        const raw = cand.innerText || cand.textContent || '';
        if (!isValidTrainerCandidate(raw)) continue;
        const dx = er.left - nr.right;
        if (dx < bestDx) {
          bestDx = dx;
          best = raw.trim();
        }
      }
      if (best) return best;
    }

    return null;
  }

  function checkVoteReady() {
    for (const el of document.querySelectorAll('div, section')) {
      if (!isVisible(el)) continue;
      const txt = normalizeText(el.innerText || '');
      if (txt.length > 100) continue;
      if (txt.includes('votar') && /\bagora\b/.test(txt)) {
        return true;
      }
    }
    return false;
  }

  function checkTasksReady() {
    for (const el of document.querySelectorAll('button, a, div, section')) {
      if (!isVisible(el)) continue;
      const txt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt.length > 60) continue;
      const nl = normalizeText(txt);
      if (!nl.includes('tarefas')) continue;
      // Match numeric badge on TAREFAS widget (ignoring "semana 45/100")
      const cleaned = nl.replace(/semana\s*\d+\s*\/\s*\d+/g, '').replace(/\d+\s*\/\s*\d+/g, '');
      if (/\b([1-9]\d?)\b/.test(cleaned)) {
        return true;
      }
    }
    return false;
  }

  const seenShinyMsgs = new Set();
  function checkShinyAlert() {
    const trainer = normalizeText(readTrainerName() || '');
    for (const el of document.querySelectorAll('div, span, p, li')) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      // Chat / toast area (bottom-left or top-center)
      if (r.top < window.innerHeight * 0.55 && r.top > 220) continue;
      const txt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt.length < 8 || txt.length > 180) continue;
      const nl = normalizeText(txt);
      if (!nl.includes('shiny')) continue;
      if (!/(captur|encontr|aparec|nasceu|derrot|abateu)/.test(nl)) continue;
      if (trainer && !nl.includes(trainer) && !nl.includes('voce')) continue;
      if (seenShinyMsgs.has(nl)) continue;
      seenShinyMsgs.add(nl);
      if (seenShinyMsgs.size > 100) seenShinyMsgs.clear();
      return txt;
    }
    return null;
  }

  function checkDisconnectHealth() {
    const bodyText = normalizeText((document.body?.innerText || '').slice(0, 2000));
    if (!bodyText || bodyText.length < 10) return { ok: false, reason: 'Página vazia' };
    if (/(desconectad|conexao perdida|sessao expirada|502 bad gateway|504 gateway)/.test(bodyText)) {
      return { ok: false, reason: 'Desconexão detectada' };
    }
    return { ok: true, reason: null };
  }

  async function runXpBenchmark({
    selectedTypes = [],
    maxHunts = 0,
    measureSeconds = 180,
    metric = 'xp',
    onProgress = () => {},
    shouldStop = () => false,
  } = {}) {
    const playerLevel = readPlayerLevel();
    const scoreOf = (r) => (metric === 'gold' ? (r.goldPerHour || 0) : (r.xpPerHour || 0));

    onProgress({ status: 'Buscando hunts...', detail: 'Abrindo aba HUNTS...' });
    const opened = await openHuntsModal();
    if (!opened) {
      throw new Error('Não consegui abrir a aba HUNTS.');
    }

    const ready = await waitForHuntsContentReady(10000);
    if (!ready) {
      await closeHuntsModal();
      throw new Error('A aba HUNTS demorou demais para carregar.');
    }

    const detectedLevel = playerLevel || readPlayerLevel();
    await clickClearFilters();
    await ensureUncapturedFilterOff();

    const regionInfo = await selectLastUnlockedRegion();
    const candidateMap = new Map();

    const collectIntoMap = () => {
      const cards = getAllCardsWithLevel();
      for (const c of cards) {
        if (c.locked) continue;
        const prev = candidateMap.get(c.normalized);
        if (!prev || c.level > prev.level) {
          candidateMap.set(c.normalized, {
            name: c.name,
            normalized: c.normalized,
            level: c.level,
          });
        }
      }
    };

    await ensureFiltersPanelOpen();

    if (selectedTypes.length > 0) {
      onProgress({
        status: 'Filtrando tipos...',
        detail: `Aplicando ${selectedTypes.join(' + ')} em ${regionInfo.name}...`,
      });
      for (const typeKey of selectedTypes) {
        if (shouldStop()) {
          await closeHuntsModal();
          return { aborted: true, ranking: [], winner: null, region: regionInfo.name, playerLevel: detectedLevel };
        }
        await clickTypeFilter(typeKey);
      }
      await sleep(350);
      collectIntoMap();
    } else {
      collectIntoMap();
    }

    await closeHuntsModal();

    const sortedAll = Array.from(candidateMap.values()).sort((a, b) => b.level - a.level);
    const maxLimit = Number.isFinite(Number(maxHunts)) ? Number(maxHunts) : 0;
    let candidates = [];

    if (sortedAll.length > 0) {
      if (maxLimit <= 0) {
        const topLevel = sortedAll[0].level;
        candidates = sortedAll.filter((c) => c.level === topLevel);
        if (candidates.length === 1 && sortedAll.length > 1) {
          const secondLevel = sortedAll[1].level;
          candidates = sortedAll.filter((c) => c.level >= secondLevel);
        }
      } else {
        const topSlice = sortedAll.slice(0, maxLimit);
        const cutoffLevel = topSlice[topSlice.length - 1].level;
        candidates = cutoffLevel === sortedAll[0].level
          ? sortedAll.filter((c) => c.level === cutoffLevel)
          : topSlice;
      }
    }

    if (candidates.length === 0) {
      throw new Error(`Nenhuma hunt desbloqueada encontrada em ${regionInfo.name}.`);
    }

    const ranking = [];

    for (let i = 0; i < candidates.length; i++) {
      if (shouldStop()) {
        return { aborted: true, ranking, winner: null, region: regionInfo.name, playerLevel: detectedLevel };
      }

      const cand = candidates[i];
      onProgress({
        status: `Testando ${i + 1}/${candidates.length}`,
        route: cand.name,
        detail: `Entrando em ${cand.name} (Nv ${cand.level || '?'})...`,
        ranking,
      });

      const entered = await enterHuntByName(cand.name, regionInfo.key);
      if (!entered) {
        ranking.push({ name: cand.name, level: cand.level, xpPerHour: 0, goldPerHour: 0, totalXp: 0, elapsedSeconds: 0, skipped: true });
        continue;
      }

      const analysisOpened = await openAnalysisModal();
      if (analysisOpened) {
        await resetAnalysisSession();
        await closeAnalysisModal();
      }

      const waitEnd = Date.now() + Math.max(0.05, measureSeconds) * 1000;
      while (Date.now() < waitEnd) {
        if (shouldStop()) {
          return { aborted: true, ranking, winner: null, region: regionInfo.name, playerLevel: detectedLevel };
        }
        const remSec = (waitEnd - Date.now()) / 1000;
        onProgress({
          status: `Testando ${i + 1}/${candidates.length}`,
          route: cand.name,
          detail: `${cand.name} (Nv ${cand.level || '?'}) — ${formatCountdown(remSec)}`,
          ranking,
        });
        await sleep(Math.min(1000, Math.max(50, waitEnd - Date.now())));
      }

      let stats = { xpPerHour: 0, goldPerHour: 0, totalXp: 0, elapsedSeconds: 0, shinyKills: 0, shinyCaptures: 0 };
      const openForRead = await openAnalysisModal();
      if (openForRead) {
        stats = readAnalysisStats() || stats;
        await closeAnalysisModal();
      }

      if (stats.shinyCaptures > 0 || stats.shinyKills > 0) {
        const msg = `${cand.name}: ${stats.shinyCaptures} capturado(s) / ${stats.shinyKills} abatido(s).`;
        recordShiny({ route: cand.name, message: msg });
        pushDesktopNotify('Shiny detectado!', msg);
      }

      const entry = {
        name: cand.name,
        region: regionInfo.name,
        level: cand.level,
        xpPerHour: stats.xpPerHour || 0,
        goldPerHour: stats.goldPerHour || 0,
        totalXp: stats.totalXp || 0,
        elapsedSeconds: stats.elapsedSeconds || 0,
      };
      ranking.push(entry);
      saveHistoryEntry(entry);

      ranking.sort((a, b) => scoreOf(b) - scoreOf(a));
      onProgress({
        status: `Testando ${i + 1}/${candidates.length}`,
        route: cand.name,
        detail: `${cand.name}: ${formatMetric(scoreOf(entry), metric)}`,
        ranking,
      });
    }

    ranking.sort((a, b) => scoreOf(b) - scoreOf(a));
    const measured = ranking.filter((r) => !r.skipped);
    if (measured.length === 0) {
      const sample = candidates.slice(0, 3).map((c) => c.name).join(', ');
      throw new Error(`Não consegui entrar nas hunts encontradas (ex: ${sample}).`);
    }
    const winner = measured[0];

    if (winner && winner.name) {
      const current = readCurrentRoute();
      if (!current || current.normalized !== normalizeText(winner.name)) {
        onProgress({
          status: 'Voltando à melhor...',
          route: winner.name,
          detail: `Indo para ${winner.name} (${formatMetric(scoreOf(winner), metric)})`,
          ranking: measured,
        });
        await enterHuntByName(winner.name, regionInfo.key);
      }
      pushDesktopNotify(
        metric === 'gold' ? 'Melhor Lucro encontrado!' : 'Melhor XP encontrado!',
        `${winner.name} (${formatMetric(scoreOf(winner), metric)})`
      );
    }

    return {
      aborted: false,
      winner,
      ranking: measured,
      metric,
      region: regionInfo.name,
      playerLevel: detectedLevel,
    };
  }

  function dispatchHoverEvents(el) {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const common = { bubbles: true, cancelable: true, clientX: cx, clientY: cy, view: window };

    if (typeof PointerEvent === 'function') {
      el.dispatchEvent(new PointerEvent('pointerover', common));
      el.dispatchEvent(new PointerEvent('pointerenter', { ...common, bubbles: false }));
    }
    el.dispatchEvent(new MouseEvent('mouseover', common));
    el.dispatchEvent(new MouseEvent('mouseenter', { ...common, bubbles: false }));
    el.dispatchEvent(new MouseEvent('mousemove', common));
  }

  function findHuntButton(scope, { allowHidden = false } = {}) {
    const candidates = Array.from(scope.querySelectorAll('button, a, [role="button"], div, span'));
    const hud = document.getElementById(HUD_ID);
    // Walk from innermost/last to prefer exact button element over wrapper
    for (let i = candidates.length - 1; i >= 0; i--) {
      const el = candidates[i];
      if (hud && hud.contains(el)) continue;
      if (!allowHidden && !isVisible(el)) continue;
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!/ca[çc]ar\s*aqui/i.test(txt)) continue;
      if (txt.length > 30) continue;
      return el;
    }
    return null;
  }

  async function enterHuntOnCard(cardEl) {
    if (!cardEl) return false;

    try {
      cardEl.scrollIntoView({ block: 'center', inline: 'center' });
    } catch {
      // ignore
    }

    dispatchHoverEvents(cardEl);
    await sleep(250);

    // 1. Inside cardEl (allowHidden=true so CSS :hover buttons can still be clicked directly)
    let btn = findHuntButton(cardEl, { allowHidden: true });

    // 2. Fallback: visible button anywhere inside Hunts modal (e.g. portals/tooltips)
    if (!btn) {
      const modalRoot = findModalRoot();
      btn = findHuntButton(modalRoot, { allowHidden: false });
    }

    if (!btn) return false;

    btn.click();
    await sleep(500);
    return true;
  }

  async function runHuntCheck(config = {}) {
    const currentRoute = readCurrentRoute();

    const opened = await openHuntsModal();
    if (!opened) {
      throw new Error('Não consegui abrir a aba HUNTS. Verifique se o jogo está carregado.');
    }

    const ready = await waitForHuntsContentReady(10000);
    if (!ready) {
      await closeHuntsModal();
      throw new Error('A aba HUNTS abriu, mas o filtro/cartas demoraram demais para carregar.');
    }

    const filterRes = await ensureUncapturedFilterOn();
    if (!filterRes.ok) {
      await closeHuntsModal();
      throw new Error('Não encontrei o filtro "Só não capturados" na tela de HUNTS.');
    }

    await selectRegion(config.region || 'ATUAL');
    const uncapturedCards = getUncapturedCards();

    if (uncapturedCards.length === 0) {
      await closeHuntsModal();
      return {
        action: 'completed',
        currentRoute: currentRoute?.species || null,
        remaining: 0,
        message: 'Nenhum Pokémon não capturado encontrado nesta região.',
      };
    }

    const activeNorm = currentRoute?.normalized || normalizeText(config.lastTarget || '');
    const stillUncaptured = activeNorm
      ? uncapturedCards.some(
          (c) =>
            c.normalized === activeNorm ||
            (activeNorm.length >= 3 && (c.normalized.includes(activeNorm) || activeNorm.includes(c.normalized)))
        )
      : false;

    if (stillUncaptured) {
      await closeHuntsModal();
      return {
        action: 'waiting',
        currentRoute: currentRoute?.species || config.lastTarget || null,
        remaining: uncapturedCards.length,
      };
    }

    for (const card of uncapturedCards) {
      const clicked = await enterHuntOnCard(card.el);
      if (clicked) {
        if (isHuntsModalOpen()) {
          await closeHuntsModal();
        }
        return {
          action: 'switched',
          target: card.name,
          previousRoute: currentRoute?.species || null,
          remaining: uncapturedCards.length,
        };
      }
    }

    await closeHuntsModal();
    throw new Error('Encontrei cartas não capturadas, mas não consegui clicar em "Caçar aqui".');
  }

  function describeEl(el) {
    if (!el) return null;
    return {
      tag: el.tagName,
      text: (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120),
      role: el.getAttribute('role'),
      type: el.getAttribute('type'),
      ariaChecked: el.getAttribute('aria-checked'),
      dataState: el.getAttribute('data-state'),
      className: String(el.className || '').slice(0, 120),
    };
  }

  function captureDebugSnapshot() {
    const info = inspectFilterAndModal();
    const regionNames = ['sazonais', 'kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'paldea'];
    const regionTabs = [];
    for (const el of document.querySelectorAll('button, [role="tab"], a')) {
      if (!isVisible(el)) continue;
      const txt = normalizeText(el.innerText || '');
      if (regionNames.some((r) => txt.startsWith(r))) {
        regionTabs.push((el.innerText || '').replace(/\s+/g, ' ').trim());
      }
    }

    const cardSnippets = [];
    for (const el of document.querySelectorAll('div, span, p')) {
      if (cardSnippets.length >= 5) break;
      if (!isVisible(el)) continue;
      if (normalizeText(el.innerText || '') === 'sigma project') {
        const card = el.parentElement?.parentElement || el.parentElement;
        if (card) {
          cardSnippets.push((card.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 160));
        }
      }
    }

    const extractedCards = getAllCardsWithLevel(readPlayerLevel())
      .slice(0, 5)
      .map((c) => ({ name: c.name, level: c.level, locked: c.locked }));

    return {
      timestamp: new Date().toISOString(),
      url: window.location.href,
      detectedRoute: readCurrentRoute(),
      playerLevel: readPlayerLevel(),
      modalOpen: isHuntsModalOpen(),
      analysisOpen: isAnalysisModalOpen(),
      analysisStats: readAnalysisStats(),
      filterInfo: {
        foundLabel: info.foundLabel,
        foundToggle: info.foundToggle,
        toggleTag: info.toggleTag,
        explicitState: info.explicitState,
        capturedBadgeCount: info.capturedBadgeCount,
        routesCounter: info.routesCounter,
      },
      filterElement: describeEl(info.labelEl),
      filterParent: describeEl(info.labelEl?.parentElement),
      filterPrevSibling: describeEl(info.labelEl?.previousElementSibling),
      regionTabs: Array.from(new Set(regionTabs)),
      extractedCards,
      cardSnippets,
    };
  }

  // Expose API for automated smoke tests
  window.__psAutoHuntApi = {
    readCurrentRoute,
    readPlayerLevel,
    readTrainerName,
    isHuntsModalOpen,
    openHuntsModal,
    closeHuntsModal,
    ensureUncapturedFilterOn,
    ensureUncapturedFilterOff,
    selectRegion,
    selectLastUnlockedRegion,
    getUncapturedCards,
    getAllCardsWithLevel,
    enterHuntOnCard,
    enterHuntByName,
    isAnalysisModalOpen,
    openAnalysisModal,
    closeAnalysisModal,
    resetAnalysisSession,
    readAnalysisStats,
    detectDailyBonusTypes,
    detectDailyBonusInfo,
    parseDailyResetMs,
    getUnlockedRegionsInOrder,
    setMaxLevelFilter,
    loadHistory,
    clearHistory,
    loadShinies,
    recordShiny,
    checkVoteReady,
    checkTasksReady,
    checkShinyAlert,
    checkDisconnectHealth,
    runHuntCheck,
    runXpBenchmark,
    captureDebugSnapshot,
  };

  // --- Controller & Floating HUD ---
  const config = loadConfig();
  const state = {
    running: false,
    xpRunning: false,
    status: 'Pausado',
    statusType: 'paused',
    currentRoute: '-',
    remaining: '-',
    switches: 0,
    lastTarget: null,
    xpRanking: [],
    lastLog: 'Pronto. Escolha o modo e clique em Iniciar.',
    lastLogTime: nowTimeStr(),
  };

  let timer = null;
  let dailyResetTimer = null;
  let isChecking = false;
  let xpStopRequested = false;
  let collapsed = false;
  let showHistory = false;
  let lastVoteReady = false;
  let lastTasksReady = false;
  let hudHidden = false;
  let badHealthStreak = 0;

  window.__psSetHudHidden = (hidden) => {
    hudHidden = Boolean(hidden);
    const root = document.getElementById(HUD_ID);
    if (root) {
      root.style.display = hudHidden ? 'none' : '';
    }
  };

  function clearDailyResetTimer() {
    if (dailyResetTimer) {
      clearTimeout(dailyResetTimer);
      dailyResetTimer = null;
    }
  }

  function scheduleDailyReset(resetMs) {
    clearDailyResetTimer();
    if (!config.autoDailyReset || !Number.isFinite(resetMs) || resetMs <= 0) return;
    // Run 90s after reset to let the server rotate the bonus
    const waitMs = Math.min(resetMs + 90_000, 24 * 60 * 60 * 1000);
    const runAt = Date.now() + waitMs;
    const tick = async () => {
      if (!config.autoDailyReset) return;
      const rem = runAt - Date.now();
      if (rem > 60_000) {
        dailyResetTimer = setTimeout(tick, Math.min(rem, 30 * 60 * 1000));
        return;
      }
      if (rem > 0) {
        dailyResetTimer = setTimeout(tick, rem);
        return;
      }
      setLog('Virada do bônus +20%! Detectando e testando...');
      renderHud();
      const info = await detectDailyBonusInfo();
      if (info.types.length > 0) {
        config.xpTypes = info.types;
        saveConfig(config);
      }
      startXpBenchmark();
    };
    dailyResetTimer = setTimeout(tick, Math.min(waitMs, 30 * 60 * 1000));
  }

  function pushStatusToTopbar() {
    const active = Boolean(state.running || state.xpRunning);
    const trainer = readTrainerName() || '';
    const curRouteObj = readCurrentRoute();
    const activeRoute = state.currentRoute && state.currentRoute !== '-' ? state.currentRoute : (curRouteObj?.species || '');
    let badge = '';
    let xpPerHour = 0;
    let goldPerHour = 0;

    if (state.xpRanking && state.xpRanking.length > 0) {
      const top = state.xpRanking[0];
      xpPerHour = Math.round(Number(top.xpPerHour) || 0);
      goldPerHour = Math.round(Number(top.goldPerHour) || 0);
    } else if (activeRoute) {
      const normRoute = normalizeText(activeRoute);
      const saved = loadHistory().find((h) => normalizeText(h.name) === normRoute);
      if (saved) {
        xpPerHour = Math.round(Number(saved.xpPerHour) || 0);
        goldPerHour = Math.round(Number(saved.goldPerHour) || 0);
      }
    }

    if (state.xpRunning) {
      badge = state.status;
    } else if (state.running) {
      badge = activeRoute || 'Capturando';
    } else if (state.xpRanking && state.xpRanking.length > 0) {
      const top = state.xpRanking[0];
      badge = `${top.name} · ${formatMetric(config.xpMetric === 'gold' ? top.goldPerHour : top.xpPerHour, config.xpMetric)}`;
    } else if (activeRoute) {
      badge = activeRoute;
    }

    sendToApp(`status:${JSON.stringify({ trainer, route: activeRoute, badge, active, xpPerHour, goldPerHour })}`);
  }

  function setLog(msg) {
    state.lastLog = msg;
    state.lastLogTime = nowTimeStr();
  }

  function stopTimer() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function scheduleNext() {
    stopTimer();
    if (!state.running) return;
    const ms = Math.max(5, Number(config.intervalSeconds) || 20) * 1000;
    timer = setTimeout(executeCheck, ms);
  }

  async function executeCheck() {
    if (isChecking) return;
    isChecking = true;
    stopTimer();

    try {
      state.status = 'Checando hunts...';
      state.statusType = 'switching';
      renderHud();

      const result = await runHuntCheck({
        region: config.region,
        lastTarget: state.lastTarget,
      });

      if (result.action === 'waiting') {
        state.currentRoute = result.currentRoute || state.currentRoute;
        state.remaining = result.remaining;
        state.status = state.running ? 'Aguardando captura' : 'Pausado';
        state.statusType = state.running ? 'waiting' : 'paused';
        setLog(`Falta capturar: ${state.currentRoute} (${result.remaining} restantes).`);
      } else if (result.action === 'switched') {
        state.switches += 1;
        state.lastTarget = result.target;
        state.currentRoute = result.target;
        state.remaining = result.remaining;
        state.status = state.running ? 'Aguardando captura' : 'Hunt trocada';
        state.statusType = state.running ? 'waiting' : 'completed';
        setLog(`Nova hunt: ${result.target} (${result.remaining} não capturados).`);
      } else if (result.action === 'completed') {
        const doneRegion = config.region;
        if (config.autoNextRegion && state.running) {
          const opened = await openHuntsModal();
          let nextRegionKey = null;
          if (opened) {
            const unlocked = await getUnlockedRegionsInOrder();
            await closeHuntsModal();
            const curNorm = normalizeText(doneRegion);
            const idx = unlocked.indexOf(curNorm);
            if (idx >= 0 && idx + 1 < unlocked.length) {
              nextRegionKey = unlocked[idx + 1];
            } else if (curNorm === 'atual' && unlocked.length > 0) {
              nextRegionKey = unlocked[0];
            }
          }
          if (nextRegionKey) {
            const nextLabel = nextRegionKey.charAt(0).toUpperCase() + nextRegionKey.slice(1);
            config.region = nextLabel;
            saveConfig(config);
            setLog(`${doneRegion} concluída! Avançando para ${nextLabel}...`);
            pushDesktopNotify('Região concluída!', `Avançando automaticamente para ${nextLabel}.`);
            isChecking = false;
            renderHud();
            scheduleNext();
            return;
          }
        }
        state.remaining = 0;
        state.running = false;
        state.status = 'Concluído';
        state.statusType = 'completed';
        setLog(result.message || 'Todos capturados nesta região!');
        pushDesktopNotify('Captura concluída!', `Todos os Pokémon de ${doneRegion} foram capturados!`);
      }
    } catch (err) {
      state.status = 'Erro';
      state.statusType = 'error';
      setLog(err?.message || 'Erro desconhecido ao checar hunts.');
    } finally {
      isChecking = false;
      renderHud();
      if (state.running) scheduleNext();
    }
  }

  async function handleDebug() {
    const snap = captureDebugSnapshot();
    const json = JSON.stringify(snap, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      setLog('Debug copiado para a área de transferência!');
    } catch {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'debug-poke-sigma.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setLog('Debug baixado como debug-poke-sigma.json');
    }
    renderHud();
  }

  function stopCaptureMode() {
    state.running = false;
    stopTimer();
  }

  function stopXpMode() {
    xpStopRequested = true;
    state.xpRunning = false;
  }

  async function startXpBenchmark() {
    if (state.xpRunning) return;
    stopCaptureMode();
    xpStopRequested = false;
    state.xpRunning = true;
    state.xpRanking = [];
    const metric = config.xpMetric === 'gold' ? 'gold' : 'xp';
    state.status = metric === 'gold' ? 'Iniciando Lucro...' : 'Iniciando XP...';
    state.statusType = 'switching';
    setLog(metric === 'gold' ? 'Iniciando busca de melhor Lucro/h...' : 'Iniciando busca da melhor hunt de XP...');
    renderHud();

    try {
      const result = await runXpBenchmark({
        selectedTypes: config.xpTypes,
        maxHunts: config.xpMaxHunts,
        measureSeconds: (Number(config.xpMinutes) || 3) * 60,
        metric,
        shouldStop: () => xpStopRequested,
        onProgress: ({ status, route, detail, ranking }) => {
          state.status = status || state.status;
          state.statusType = 'waiting';
          if (route) state.currentRoute = route;
          if (Array.isArray(ranking)) state.xpRanking = ranking;
          if (detail) setLog(detail);
          renderHud();
        },
      });

      if (result.aborted) {
        state.status = 'Pausado';
        state.statusType = 'paused';
        setLog('Teste cancelado.');
      } else if (result.winner) {
        state.xpRanking = result.ranking;
        state.currentRoute = result.winner.name;
        state.status = metric === 'gold' ? 'Melhor Lucro!' : 'Melhor XP!';
        state.statusType = 'completed';
        const val = metric === 'gold' ? result.winner.goldPerHour : result.winner.xpPerHour;
        setLog(`Melhor hunt: ${result.winner.name} (${formatMetric(val, metric)})!`);
        if (config.autoDailyReset) {
          const info = await detectDailyBonusInfo();
          if (info.resetMs) scheduleDailyReset(info.resetMs);
        }
      } else {
        state.status = 'Erro';
        state.statusType = 'error';
        setLog('Não encontrei hunts válidas.');
      }
    } catch (err) {
      state.status = 'Erro';
      state.statusType = 'error';
      setLog(err?.message || 'Erro ao testar hunts.');
    } finally {
      state.xpRunning = false;
      renderHud();
    }
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      @keyframes ps-pulse {
        0%, 100% { transform: scale(1); opacity: 1; }
        50% { transform: scale(1.28); opacity: 0.72; }
      }
      #${HUD_ID} {
        position: fixed;
        bottom: 14px;
        left: 14px;
        width: 274px;
        background: linear-gradient(165deg, rgba(11, 20, 38, 0.96) 0%, rgba(7, 13, 26, 0.97) 100%);
        border: 1px solid rgba(34, 211, 238, 0.42);
        border-radius: 13px;
        box-shadow:
          0 16px 38px rgba(0, 0, 0, 0.62),
          0 0 0 1px rgba(56, 189, 248, 0.1) inset,
          0 1px 0 rgba(165, 243, 252, 0.18) inset;
        color: #e2e8f0;
        font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
        font-size: 12px;
        z-index: 2147483647;
        user-select: none;
        backdrop-filter: blur(12px);
        overflow: hidden;
      }
      #${HUD_ID} * { box-sizing: border-box; }
      #${HUD_ID} ::-webkit-scrollbar { width: 5px; height: 5px; }
      #${HUD_ID} ::-webkit-scrollbar-track { background: rgba(15, 23, 42, 0.45); border-radius: 99px; }
      #${HUD_ID} ::-webkit-scrollbar-thumb { background: rgba(34, 211, 238, 0.35); border-radius: 99px; }
      #${HUD_ID} ::-webkit-scrollbar-thumb:hover { background: rgba(34, 211, 238, 0.6); }
      #${HUD_ID} .ps-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 10px;
        background: linear-gradient(90deg, rgba(14, 116, 144, 0.35) 0%, rgba(15, 23, 42, 0.92) 70%);
        border-bottom: 1px solid rgba(34, 211, 238, 0.22);
        cursor: move;
        font-weight: 700;
        color: #cffafe;
        font-size: 12px;
        letter-spacing: 0.2px;
      }
      #${HUD_ID} .ps-brand {
        display: flex;
        align-items: center;
        gap: 7px;
      }
      #${HUD_ID} .ps-ver {
        font-size: 9px;
        font-weight: 700;
        color: #67e8f9;
        background: rgba(14, 116, 144, 0.35);
        border: 1px solid rgba(34, 211, 238, 0.4);
        border-radius: 999px;
        padding: 1px 5px;
      }
      #${HUD_ID}.collapsed .ps-header {
        border-bottom: none;
      }
      #${HUD_ID} .ps-min-btn {
        background: rgba(30, 41, 59, 0.75);
        border: 1px solid rgba(148, 163, 184, 0.28);
        color: #cbd5e1;
        border-radius: 6px;
        width: 22px;
        height: 22px;
        line-height: 18px;
        text-align: center;
        cursor: pointer;
        padding: 0;
        transition: all 0.14s ease;
      }
      #${HUD_ID} .ps-min-btn:hover {
        background: rgba(51, 65, 85, 0.9);
        border-color: rgba(34, 211, 238, 0.55);
        color: #fff;
      }
      #${HUD_ID} .ps-body {
        padding: 9px 10px 10px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      #${HUD_ID}.collapsed .ps-body { display: none; }
      #${HUD_ID} .ps-status-row {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 600;
        font-size: 11.5px;
        padding: 4px 8px;
        background: rgba(15, 23, 42, 0.7);
        border: 1px solid rgba(148, 163, 184, 0.12);
        border-radius: 7px;
      }
      #${HUD_ID} .ps-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #94a3b8;
        flex-shrink: 0;
        box-shadow: 0 0 8px currentColor;
      }
      #${HUD_ID} .ps-dot.active {
        animation: ps-pulse 1.5s ease-in-out infinite;
      }
      #${HUD_ID} .ps-info-grid {
        display: grid;
        grid-template-columns: 1.35fr 0.85fr 0.6fr;
        gap: 5px;
      }
      #${HUD_ID} .ps-info-item {
        background: rgba(15, 23, 42, 0.78);
        border: 1px solid rgba(56, 189, 248, 0.14);
        border-radius: 7px;
        padding: 5px 7px;
        font-size: 11px;
      }
      #${HUD_ID} .ps-info-item span {
        display: block;
        color: #64748b;
        font-size: 9px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.4px;
      }
      #${HUD_ID} .ps-info-item strong {
        display: block;
        color: #f8fafc;
        margin-top: 1px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #${HUD_ID} .ps-controls-row {
        display: grid;
        grid-template-columns: 1fr 72px;
        gap: 6px;
      }
      #${HUD_ID} label.ps-field {
        display: flex;
        flex-direction: column;
        gap: 3px;
        font-size: 10px;
        font-weight: 600;
        color: #94a3b8;
      }
      #${HUD_ID} select,
      #${HUD_ID} input[type="number"] {
        background: rgba(9, 14, 27, 0.95);
        border: 1px solid rgba(56, 189, 248, 0.28);
        border-radius: 7px;
        color: #f1f5f9;
        padding: 5px 7px;
        font-size: 11px;
        outline: none;
        transition: border-color 0.14s ease, box-shadow 0.14s ease;
      }
      #${HUD_ID} select:focus,
      #${HUD_ID} input[type="number"]:focus {
        border-color: #22d3ee;
        box-shadow: 0 0 0 2px rgba(34, 211, 238, 0.18);
      }
      #${HUD_ID} .ps-btns {
        display: grid;
        grid-template-columns: 1.15fr 1fr 0.7fr;
        gap: 5px;
      }
      #${HUD_ID} .ps-btn {
        border: 1px solid rgba(34, 211, 238, 0.55);
        border-radius: 7px;
        padding: 6px 5px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        color: #f8fafc;
        background: linear-gradient(135deg, #0891b2 0%, #0284c7 100%);
        box-shadow: 0 2px 10px rgba(8, 145, 178, 0.28);
        transition: all 0.14s ease;
      }
      #${HUD_ID} .ps-btn:hover {
        filter: brightness(1.12);
        transform: translateY(-1px);
      }
      #${HUD_ID} .ps-btn:active {
        transform: translateY(0);
      }
      #${HUD_ID} .ps-btn.stop {
        background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%);
        border-color: rgba(248, 113, 113, 0.65);
        box-shadow: 0 2px 10px rgba(185, 28, 28, 0.3);
      }
      #${HUD_ID} .ps-btn.secondary {
        background: rgba(30, 41, 59, 0.9);
        border-color: rgba(148, 163, 184, 0.26);
        box-shadow: none;
        font-weight: 600;
        color: #e2e8f0;
      }
      #${HUD_ID} .ps-btn.secondary:hover {
        background: rgba(51, 65, 85, 0.95);
        border-color: rgba(56, 189, 248, 0.45);
      }
      #${HUD_ID} .ps-log {
        font-size: 10px;
        color: #cbd5e1;
        background: rgba(6, 11, 22, 0.85);
        border: 1px solid rgba(148, 163, 184, 0.12);
        border-radius: 7px;
        padding: 5px 7px;
        min-height: 26px;
        line-height: 1.35;
        word-break: break-word;
      }
      #${HUD_ID} .ps-mode-tabs {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 3px;
        padding: 3px;
        background: rgba(6, 11, 22, 0.85);
        border: 1px solid rgba(148, 163, 184, 0.16);
        border-radius: 8px;
      }
      #${HUD_ID} .ps-mode-btn {
        background: transparent;
        border: 1px solid transparent;
        border-radius: 6px;
        padding: 4px 6px;
        color: #94a3b8;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      #${HUD_ID} .ps-mode-btn:hover { color: #e2e8f0; }
      #${HUD_ID} .ps-mode-btn.active {
        background: linear-gradient(135deg, rgba(8, 145, 178, 0.45) 0%, rgba(37, 99, 235, 0.35) 100%);
        border-color: rgba(34, 211, 238, 0.55);
        color: #f8fafc;
        box-shadow: 0 0 12px rgba(34, 211, 238, 0.15);
      }
      #${HUD_ID} .ps-panel.hidden { display: none; }
      #${HUD_ID} .ps-types-grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 4px;
        max-height: 128px;
        overflow-y: auto;
        padding-right: 2px;
      }
      #${HUD_ID} .ps-type-chip {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        background: rgba(15, 23, 42, 0.88);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 6px;
        color: #cbd5e1;
        font-size: 10px;
        font-weight: 600;
        padding: 4px 3px;
        text-align: center;
        cursor: pointer;
        transition: all 0.12s ease;
      }
      #${HUD_ID} .ps-type-chip:hover {
        border-color: rgba(148, 163, 184, 0.45);
        background: rgba(30, 41, 59, 0.9);
      }
      #${HUD_ID} .ps-type-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        flex-shrink: 0;
        background: var(--tc, #22d3ee);
      }
      #${HUD_ID} .ps-type-chip.selected {
        background: linear-gradient(135deg, rgba(14, 116, 144, 0.72) 0%, rgba(2, 132, 199, 0.52) 100%);
        border-color: var(--tc, #22d3ee);
        color: #ffffff;
        font-weight: 700;
        box-shadow: 0 0 8px rgba(34, 211, 238, 0.22);
      }
      #${HUD_ID} .ps-xp-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
      }
      #${HUD_ID} .ps-xp-btns {
        display: grid;
        grid-template-columns: 1.5fr 0.7fr;
        gap: 5px;
      }
      #${HUD_ID} .ps-xp-ranking {
        display: flex;
        flex-direction: column;
        gap: 3px;
        max-height: 108px;
        overflow-y: auto;
        font-size: 10.5px;
        background: rgba(6, 11, 22, 0.85);
        border: 1px solid rgba(56, 189, 248, 0.16);
        border-radius: 7px;
        padding: 5px 7px;
      }
      #${HUD_ID} .ps-xp-ranking.empty { display: none; }
      #${HUD_ID} .ps-rank-item {
        display: flex;
        justify-content: space-between;
        gap: 6px;
        color: #cbd5e1;
        padding: 2px 4px;
        border-radius: 4px;
      }
      #${HUD_ID} .ps-rank-item.winner {
        color: #4ade80;
        background: rgba(34, 197, 94, 0.12);
        border: 1px solid rgba(74, 222, 128, 0.28);
        font-weight: 700;
      }
      #${HUD_ID} .ps-check-row {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 10px;
        color: #94a3b8;
        cursor: pointer;
      }
      #${HUD_ID} .ps-check-row input {
        accent-color: #22d3ee;
        margin: 0;
        cursor: pointer;
      }
      #${HUD_ID} .ps-metric-tabs {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 4px;
      }
      #${HUD_ID} .ps-metric-btn {
        background: rgba(15, 23, 42, 0.88);
        border: 1px solid rgba(148, 163, 184, 0.2);
        border-radius: 6px;
        color: #94a3b8;
        font-size: 10px;
        font-weight: 700;
        padding: 4px 4px;
        cursor: pointer;
      }
      #${HUD_ID} .ps-metric-btn.active {
        background: rgba(14, 116, 144, 0.5);
        border-color: #22d3ee;
        color: #f8fafc;
      }
      #${HUD_ID} .ps-history-box {
        background: rgba(6, 11, 22, 0.9);
        border: 1px solid rgba(56, 189, 248, 0.2);
        border-radius: 7px;
        padding: 5px 6px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      #${HUD_ID} .ps-history-box.hidden { display: none; }
      #${HUD_ID} .ps-history-list {
        max-height: 90px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 2px;
        font-size: 9.5px;
      }
      #${HUD_ID} .ps-hdr-actions {
        display: flex;
        align-items: center;
        gap: 4px;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function makeDraggable(root, handle) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let startLeft = 0;
    let startTop = 0;

    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      const rect = root.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      startLeft = rect.left;
      startTop = rect.top;
      root.style.bottom = 'auto';
      root.style.right = 'auto';
      root.style.left = startLeft + 'px';
      root.style.top = startTop + 'px';
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const maxLeft = Math.max(0, window.innerWidth - root.offsetWidth);
      const maxTop = Math.max(0, window.innerHeight - root.offsetHeight);
      root.style.left = Math.min(maxLeft, Math.max(0, startLeft + (e.clientX - startX))) + 'px';
      root.style.top = Math.min(maxTop, Math.max(0, startTop + (e.clientY - startY))) + 'px';
    });

    window.addEventListener('mouseup', () => {
      dragging = false;
    });
  }

  function mountHud() {
    if (!document.body) return null;
    ensureStyles();
    let root = document.getElementById(HUD_ID);
    if (root) return root;

    const typeChipsHtml = POKEMON_TYPES.map(
      (t) => `<button type="button" class="ps-type-chip" data-type-key="${t.key}" style="--tc:${t.color}"><span class="ps-type-dot"></span><span>${t.label}</span></button>`
    ).join('');

    const pokeLogoSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="flex-shrink:0"><circle cx="12" cy="12" r="10" fill="#0b1220" stroke="#22d3ee" stroke-width="2"/><path d="M2 12h20" stroke="#22d3ee" stroke-width="2"/><path d="M3.2 8.2A9.5 9.5 0 0 1 20.8 8.2" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="3.6" fill="#0b1220" stroke="#22d3ee" stroke-width="2"/><circle cx="12" cy="12" r="1.5" fill="#e0f2fe"/></svg>`;

    root = document.createElement('div');
    root.id = HUD_ID;
    root.innerHTML = `
      <div class="ps-header">
        <span class="ps-brand">${pokeLogoSvg}<span>Poke Sigma Auto-Hunt</span><span class="ps-ver">v1.3.1</span></span>
        <div class="ps-hdr-actions">
          <button type="button" class="ps-min-btn ps-bell-btn" title="Alertas sonoros / Windows">🔔</button>
          <button type="button" class="ps-min-btn ps-collapse-btn" title="Minimizar">—</button>
        </div>
      </div>
      <div class="ps-body">
        <div class="ps-mode-tabs">
          <button type="button" class="ps-mode-btn" data-mode="capture">Capturar</button>
          <button type="button" class="ps-mode-btn" data-mode="xp">XP / Gold</button>
        </div>
        <div class="ps-status-row">
          <span class="ps-dot"></span>
          <span class="ps-status-text">Pausado</span>
        </div>
        <div class="ps-info-grid">
          <div class="ps-info-item">
            <span>Rota</span>
            <strong class="ps-route">-</strong>
          </div>
          <div class="ps-info-item">
            <span>Restantes</span>
            <strong class="ps-remaining">-</strong>
          </div>
          <div class="ps-info-item">
            <span>Trocas</span>
            <strong class="ps-switches">0</strong>
          </div>
        </div>

        <div class="ps-panel" data-panel="capture" style="display:flex;flex-direction:column;gap:7px;">
          <div class="ps-controls-row">
            <label class="ps-field">
              Região
              <select class="ps-region">
                <option value="ATUAL">Região Atual</option>
                <option value="Kanto">Kanto</option>
                <option value="Johto">Johto</option>
                <option value="Hoenn">Hoenn</option>
                <option value="Sinnoh">Sinnoh</option>
                <option value="Unova">Unova</option>
                <option value="Kalos">Kalos</option>
                <option value="Alola">Alola</option>
                <option value="Galar">Galar</option>
                <option value="Paldea">Paldea</option>
                <option value="Sazonais">Sazonais</option>
              </select>
            </label>
            <label class="ps-field">
              Intervalo (s)
              <input type="number" class="ps-interval" min="5" max="300" value="20" />
            </label>
          </div>
          <label class="ps-check-row">
            <input type="checkbox" class="ps-auto-next" />
            <span>Avançar região ao zerar</span>
          </label>
          <label class="ps-check-row">
            <input type="checkbox" class="ps-auto-reconnect" />
            <span>Auto-reconectar se cair</span>
          </label>
          <div class="ps-btns">
            <button type="button" class="ps-btn ps-toggle">Iniciar</button>
            <button type="button" class="ps-btn secondary ps-check">Checar agora</button>
            <button type="button" class="ps-btn secondary ps-debug">Debug</button>
          </div>
        </div>

        <div class="ps-panel hidden" data-panel="xp" style="display:flex;flex-direction:column;gap:6px;">
          <div class="ps-metric-tabs">
            <button type="button" class="ps-metric-btn" data-metric="xp">XP / H</button>
            <button type="button" class="ps-metric-btn" data-metric="gold">Lucro / H</button>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
            <span style="font-size:10px;color:#94a3b8;">Tipos bônus +20%:</span>
            <button type="button" class="ps-btn secondary ps-detect-bonus" style="padding:2px 6px;font-size:10px;">Detectar +20%</button>
          </div>
          <div class="ps-types-grid">${typeChipsHtml}</div>
          <div class="ps-xp-row">
            <label class="ps-field">
              Máx hunts (0=todas)
              <input type="number" class="ps-xp-max" min="0" max="50" value="0" />
            </label>
            <label class="ps-field">
              Min / hunt
              <input type="number" class="ps-xp-min" min="1" max="30" value="3" />
            </label>
          </div>
          <label class="ps-check-row">
            <input type="checkbox" class="ps-auto-daily" />
            <span>Re-rodar na virada do +20%</span>
          </label>
          <div class="ps-btns" style="grid-template-columns:1.2fr 0.85fr 0.65fr;">
            <button type="button" class="ps-btn ps-xp-toggle">Iniciar</button>
            <button type="button" class="ps-btn secondary ps-history-btn">Histórico</button>
            <button type="button" class="ps-btn secondary ps-xp-debug">Debug</button>
          </div>
          <div class="ps-xp-ranking empty"></div>
          <div class="ps-history-box hidden">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:10px;font-weight:700;color:#67e8f9;">Histórico salvo</span>
              <button type="button" class="ps-btn secondary ps-history-clear" style="padding:1px 5px;font-size:9px;">Limpar</button>
            </div>
            <div class="ps-history-list"></div>
          </div>
        </div>

        <div class="ps-log"></div>
      </div>
    `;

    document.body.appendChild(root);

    const header = root.querySelector('.ps-header');
    const bellBtn = root.querySelector('.ps-bell-btn');
    const minBtn = root.querySelector('.ps-collapse-btn');
    const toggleBtn = root.querySelector('.ps-toggle');
    const checkBtn = root.querySelector('.ps-check');
    const debugBtn = root.querySelector('.ps-debug');
    const regionSelect = root.querySelector('.ps-region');
    const intervalInput = root.querySelector('.ps-interval');
    const autoNextCheck = root.querySelector('.ps-auto-next');
    const autoReconnectCheck = root.querySelector('.ps-auto-reconnect');
    const autoDailyCheck = root.querySelector('.ps-auto-daily');
    const xpToggleBtn = root.querySelector('.ps-xp-toggle');
    const xpDebugBtn = root.querySelector('.ps-xp-debug');
    const historyBtn = root.querySelector('.ps-history-btn');
    const historyClearBtn = root.querySelector('.ps-history-clear');
    const detectBonusBtn = root.querySelector('.ps-detect-bonus');
    const xpMaxInput = root.querySelector('.ps-xp-max');
    const xpMinInput = root.querySelector('.ps-xp-min');

    makeDraggable(root, header);

    bellBtn.addEventListener('click', () => {
      config.alertsEnabled = !config.alertsEnabled;
      saveConfig(config);
      setLog(config.alertsEnabled ? 'Alertas ativados.' : 'Alertas silenciados.');
      renderHud();
    });

    minBtn.addEventListener('click', () => {
      collapsed = !collapsed;
      root.classList.toggle('collapsed', collapsed);
      minBtn.textContent = collapsed ? '+' : '—';
    });

    root.querySelectorAll('.ps-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        config.mode = btn.getAttribute('data-mode') === 'xp' ? 'xp' : 'capture';
        saveConfig(config);
        renderHud();
      });
    });

    root.querySelectorAll('.ps-metric-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        config.xpMetric = btn.getAttribute('data-metric') === 'gold' ? 'gold' : 'xp';
        saveConfig(config);
        renderHud();
      });
    });

    root.querySelectorAll('.ps-type-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const key = chip.getAttribute('data-type-key');
        const idx = config.xpTypes.indexOf(key);
        if (idx >= 0) config.xpTypes.splice(idx, 1);
        else config.xpTypes.push(key);
        saveConfig(config);
        renderHud();
      });
    });

    toggleBtn.addEventListener('click', () => {
      if (state.running) {
        stopCaptureMode();
        state.status = 'Pausado';
        state.statusType = 'paused';
        setLog('Bot pausado.');
        renderHud();
      } else {
        stopXpMode();
        state.running = true;
        state.status = 'Aguardando captura';
        state.statusType = 'waiting';
        setLog(`Bot iniciado (${config.intervalSeconds}s).`);
        renderHud();
        executeCheck();
      }
    });

    checkBtn.addEventListener('click', () => {
      if (isChecking) {
        setLog('Checagem já em andamento...');
        renderHud();
        return;
      }
      executeCheck();
    });

    debugBtn.addEventListener('click', () => handleDebug());
    xpDebugBtn.addEventListener('click', () => handleDebug());

    historyBtn.addEventListener('click', () => {
      showHistory = !showHistory;
      renderHud();
    });
    historyClearBtn.addEventListener('click', () => {
      clearHistory();
      setLog('Histórico limpo.');
      renderHud();
    });

    detectBonusBtn.addEventListener('click', async () => {
      setLog('Procurando ícone "Tipos do Dia"...');
      renderHud();
      const info = await detectDailyBonusInfo();
      if (info.types.length > 0) {
        config.xpTypes = info.types;
        saveConfig(config);
        const labels = info.types.map((k) => POKEMON_TYPES.find((t) => t.key === k)?.label || k).join(', ');
        if (info.resetMs && config.autoDailyReset) {
          scheduleDailyReset(info.resetMs);
          setLog(`Detectado +20%: ${labels} (agendada virada).`);
        } else {
          setLog(`Detectado +20%: ${labels}`);
        }
      } else {
        setLog('Não achei o tooltip. Selecione os tipos manualmente.');
      }
      renderHud();
    });

    xpToggleBtn.addEventListener('click', () => {
      if (state.xpRunning) {
        stopXpMode();
        setLog('Parando teste...');
        renderHud();
      } else {
        startXpBenchmark();
      }
    });

    const onConfigChange = () => {
      config.region = regionSelect.value;
      config.intervalSeconds = Math.min(300, Math.max(5, Number(intervalInput.value) || 20));
      config.autoNextRegion = Boolean(autoNextCheck.checked);
      config.autoReconnect = Boolean(autoReconnectCheck.checked);
      config.autoDailyReset = Boolean(autoDailyCheck.checked);
      const parsedMax = Number(xpMaxInput.value);
      config.xpMaxHunts = Number.isFinite(parsedMax) ? Math.min(50, Math.max(0, parsedMax)) : 0;
      config.xpMinutes = Math.min(30, Math.max(1, Number(xpMinInput.value) || 3));
      intervalInput.value = String(config.intervalSeconds);
      xpMaxInput.value = String(config.xpMaxHunts);
      xpMinInput.value = String(config.xpMinutes);
      saveConfig(config);
      if (!config.autoDailyReset) clearDailyResetTimer();
      renderHud();
      if (state.running && !isChecking) scheduleNext();
    };

    regionSelect.addEventListener('change', onConfigChange);
    intervalInput.addEventListener('change', onConfigChange);
    autoNextCheck.addEventListener('change', onConfigChange);
    autoReconnectCheck.addEventListener('change', onConfigChange);
    autoDailyCheck.addEventListener('change', onConfigChange);
    xpMaxInput.addEventListener('change', onConfigChange);
    xpMinInput.addEventListener('change', onConfigChange);

    renderHud();
    if (hudHidden) root.style.display = 'none';
    return root;
  }

  function renderHud() {
    const root = document.getElementById(HUD_ID) || mountHud();
    if (!root) return;

    const dot = root.querySelector('.ps-dot');
    const statusText = root.querySelector('.ps-status-text');
    const routeEl = root.querySelector('.ps-route');
    const remainingEl = root.querySelector('.ps-remaining');
    const switchesEl = root.querySelector('.ps-switches');
    const toggleBtn = root.querySelector('.ps-toggle');
    const xpToggleBtn = root.querySelector('.ps-xp-toggle');
    const regionSelect = root.querySelector('.ps-region');
    const intervalInput = root.querySelector('.ps-interval');
    const xpMaxInput = root.querySelector('.ps-xp-max');
    const xpMinInput = root.querySelector('.ps-xp-min');
    const bellBtn = root.querySelector('.ps-bell-btn');
    const autoNextCheck = root.querySelector('.ps-auto-next');
    const autoReconnectCheck = root.querySelector('.ps-auto-reconnect');
    const autoDailyCheck = root.querySelector('.ps-auto-daily');
    const rankingEl = root.querySelector('.ps-xp-ranking');
    const historyBox = root.querySelector('.ps-history-box');
    const historyList = root.querySelector('.ps-history-list');
    const logEl = root.querySelector('.ps-log');

    bellBtn.textContent = config.alertsEnabled ? '🔔' : '🔕';
    autoNextCheck.checked = Boolean(config.autoNextRegion);
    autoReconnectCheck.checked = Boolean(config.autoReconnect);
    autoDailyCheck.checked = Boolean(config.autoDailyReset);

    root.querySelectorAll('.ps-mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-mode') === config.mode);
    });
    root.querySelectorAll('.ps-metric-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-metric') === config.xpMetric);
    });
    root.querySelectorAll('.ps-panel').forEach((panel) => {
      const isActive = panel.getAttribute('data-panel') === config.mode;
      panel.classList.toggle('hidden', !isActive);
      panel.style.display = isActive ? 'flex' : 'none';
    });
    root.querySelectorAll('.ps-type-chip').forEach((chip) => {
      chip.classList.toggle('selected', config.xpTypes.includes(chip.getAttribute('data-type-key')));
    });

    const dotColor = STATUS_COLORS[state.statusType] || STATUS_COLORS.paused;
    dot.style.background = dotColor;
    dot.style.color = dotColor;
    dot.classList.toggle('active', state.statusType === 'waiting' || state.statusType === 'switching');
    statusText.textContent = state.status;
    routeEl.textContent = state.currentRoute || '-';
    routeEl.title = state.currentRoute || '';
    remainingEl.textContent = String(state.remaining ?? '-');
    switchesEl.textContent = String(state.switches || 0);

    if (state.running) {
      toggleBtn.textContent = 'Pausar';
      toggleBtn.classList.add('stop');
    } else {
      toggleBtn.textContent = 'Iniciar';
      toggleBtn.classList.remove('stop');
    }

    if (state.xpRunning) {
      xpToggleBtn.textContent = 'Parar';
      xpToggleBtn.classList.add('stop');
    } else {
      xpToggleBtn.textContent = config.xpMetric === 'gold' ? 'Iniciar Gold' : 'Iniciar XP';
      xpToggleBtn.classList.remove('stop');
    }

    if (document.activeElement !== regionSelect) regionSelect.value = config.region;
    if (document.activeElement !== intervalInput) intervalInput.value = String(config.intervalSeconds);
    if (document.activeElement !== xpMaxInput) xpMaxInput.value = String(config.xpMaxHunts);
    if (document.activeElement !== xpMinInput) xpMinInput.value = String(config.xpMinutes);

    if (Array.isArray(state.xpRanking) && state.xpRanking.length > 0) {
      rankingEl.classList.remove('empty');
      rankingEl.innerHTML = state.xpRanking
        .slice(0, 10)
        .map(
          (r, i) =>
            `<div class="ps-rank-item ${i === 0 ? 'winner' : ''}"><span>${i + 1}. ${r.name}</span><span>${formatMetric(config.xpMetric === 'gold' ? r.goldPerHour : r.xpPerHour, config.xpMetric)}</span></div>`
        )
        .join('');
    } else {
      rankingEl.classList.add('empty');
      rankingEl.innerHTML = '';
    }

    if (showHistory) {
      historyBox.classList.remove('hidden');
      const hist = loadHistory();
      if (hist.length === 0) {
        historyList.innerHTML = '<span style="color:#64748b;">Nenhuma hunt medida ainda.</span>';
      } else {
        historyList.innerHTML = hist
          .slice(0, 15)
          .map(
            (h) =>
              `<div class="ps-rank-item"><span>${h.name} (Nv ${h.level || '?'})</span><span>${formatXpPerHour(h.xpPerHour)} · ${formatGoldPerHour(h.goldPerHour)}</span></div>`
          )
          .join('');
      }
    } else {
      historyBox.classList.add('hidden');
    }

    const prefix = state.lastLogTime ? `[${state.lastLogTime}] ` : '';
    logEl.textContent = prefix + (state.lastLog || '');
    pushStatusToTopbar();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountHud, { once: true });
  } else {
    mountHud();
  }

  setInterval(() => {
    if (document.body && !document.getElementById(HUD_ID)) {
      mountHud();
    }
    pushStatusToTopbar();

    // Background Vote-Ready, Tasks-Ready & Shiny alerts
    if (config.alertsEnabled) {
      const voteNow = checkVoteReady();
      if (voteNow && !lastVoteReady) {
        pushDesktopNotify('Voto disponível!', 'Seu voto diário (VOTAR AGORA) está pronto.');
      }
      lastVoteReady = voteNow;

      const tasksNow = checkTasksReady();
      if (tasksNow && !lastTasksReady) {
        pushDesktopNotify('Tarefa pronta!', 'Há recompensa disponível para resgatar em TAREFAS.');
      }
      lastTasksReady = tasksNow;

      const shinyMsg = checkShinyAlert();
      if (shinyMsg) {
        recordShiny({ message: shinyMsg });
        pushDesktopNotify('Shiny detectado!', shinyMsg);
      }
    }

    // Auto-reconnect watchdog when a mode is running
    if (config.autoReconnect && (state.running || state.xpRunning)) {
      const health = checkDisconnectHealth();
      if (!health.ok) {
        badHealthStreak++;
        if (badHealthStreak >= 2) {
          try {
            sessionStorage.setItem(AUTORESUME_KEY, state.running ? 'capture' : 'xp');
          } catch {}
          location.reload();
        }
      } else {
        badHealthStreak = 0;
      }
    }
  }, 5000);

  // Global quick shortcuts forwarded to the Rust shell
  window.addEventListener('keydown', (e) => {
    const active = document.activeElement;
    const isTyping =
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.tagName === 'SELECT' ||
        active.isContentEditable);
    if (isTyping || !e.ctrlKey || e.altKey) return;

    if (!e.shiftKey && e.key === '0') {
      e.preventDefault();
      sendToApp('shortcut:layout:split');
    } else if (!e.shiftKey && e.key === '1') {
      e.preventDefault();
      sendToApp('shortcut:layout:left');
    } else if (!e.shiftKey && e.key === '2') {
      e.preventDefault();
      sendToApp('shortcut:layout:right');
    } else if (e.shiftKey && e.key.toLowerCase() === 'm') {
      e.preventDefault();
      sendToApp('shortcut:mute:all');
    } else if (e.shiftKey && e.key.toLowerCase() === 'h') {
      e.preventDefault();
      sendToApp('shortcut:hud:toggle');
    }
  });

  // Resume Capture mode automatically after watchdog reconnect
  try {
    const resume = sessionStorage.getItem(AUTORESUME_KEY);
    if (resume) {
      sessionStorage.removeItem(AUTORESUME_KEY);
      if (resume === 'capture') {
        setTimeout(() => {
          if (!state.running && !state.xpRunning) {
            state.running = true;
            state.status = 'Retomado';
            state.statusType = 'waiting';
            setLog('Reconectado — retomando modo Capturar.');
            renderHud();
            executeCheck();
          }
        }, 4500);
      }
    }
  } catch {}
})();
