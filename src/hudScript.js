'use strict';

function getHudInitScript(accountLabel) {
  const safeLabel = JSON.stringify(String(accountLabel || 'Conta'));
  return `
(() => {
  const HUD_ID = 'ps-autohunt-hud';
  const LABEL = ${safeLabel};

  const DEFAULT_STATE = {
    running: false,
    status: 'Pausado',
    statusType: 'paused',
    currentRoute: '-',
    remaining: '-',
    switches: 0,
    region: 'ATUAL',
    intervalSeconds: 20,
    lastLog: 'Pronto para iniciar.',
    lastLogTime: '',
  };

  let state = Object.assign({}, DEFAULT_STATE);
  let collapsed = false;

  const STATUS_COLORS = {
    paused: '#94a3b8',
    waiting: '#22d3ee',
    switching: '#facc15',
    completed: '#4ade80',
    error: '#f87171',
  };

  function ensureStyles() {
    if (document.getElementById('ps-autohunt-style')) return;
    const style = document.createElement('style');
    style.id = 'ps-autohunt-style';
    style.textContent = \`
      #\${HUD_ID} {
        position: fixed;
        bottom: 16px;
        left: 16px;
        width: 270px;
        background: rgba(11, 18, 32, 0.94);
        border: 1px solid rgba(34, 211, 238, 0.55);
        border-radius: 10px;
        box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55);
        color: #e2e8f0;
        font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
        font-size: 12px;
        z-index: 2147483647;
        user-select: none;
        backdrop-filter: blur(6px);
      }
      #\${HUD_ID} * {
        box-sizing: border-box;
      }
      #\${HUD_ID} .ps-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 10px;
        background: rgba(15, 23, 42, 0.95);
        border-bottom: 1px solid rgba(34, 211, 238, 0.25);
        border-radius: 10px 10px 0 0;
        cursor: move;
        font-weight: 700;
        color: #67e8f9;
        letter-spacing: 0.2px;
      }
      #\${HUD_ID}.collapsed .ps-header {
        border-bottom: none;
        border-radius: 10px;
      }
      #\${HUD_ID} .ps-min-btn {
        background: transparent;
        border: 1px solid rgba(148, 163, 184, 0.35);
        color: #cbd5e1;
        border-radius: 4px;
        width: 22px;
        height: 20px;
        line-height: 16px;
        text-align: center;
        cursor: pointer;
        padding: 0;
      }
      #\${HUD_ID} .ps-body {
        padding: 9px 10px;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      #\${HUD_ID}.collapsed .ps-body {
        display: none;
      }
      #\${HUD_ID} .ps-status-row {
        display: flex;
        align-items: center;
        gap: 7px;
        font-weight: 600;
      }
      #\${HUD_ID} .ps-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #94a3b8;
        flex-shrink: 0;
      }
      #\${HUD_ID} .ps-info-grid {
        display: grid;
        grid-template-columns: 1fr 1fr 1fr;
        gap: 5px;
        background: rgba(30, 41, 59, 0.65);
        border: 1px solid rgba(148, 163, 184, 0.15);
        border-radius: 6px;
        padding: 5px 6px;
        font-size: 11px;
      }
      #\${HUD_ID} .ps-info-item span {
        display: block;
        color: #94a3b8;
        font-size: 10px;
      }
      #\${HUD_ID} .ps-info-item strong {
        display: block;
        color: #f8fafc;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #\${HUD_ID} .ps-controls-row {
        display: grid;
        grid-template-columns: 1fr 68px;
        gap: 6px;
      }
      #\${HUD_ID} label.ps-field {
        display: flex;
        flex-direction: column;
        gap: 2px;
        font-size: 10px;
        color: #94a3b8;
      }
      #\${HUD_ID} select,
      #\${HUD_ID} input[type="number"] {
        background: #0f172a;
        border: 1px solid rgba(56, 189, 248, 0.35);
        border-radius: 5px;
        color: #f1f5f9;
        padding: 4px 5px;
        font-size: 11px;
        outline: none;
      }
      #\${HUD_ID} .ps-btns {
        display: grid;
        grid-template-columns: 1.2fr 1fr 0.7fr;
        gap: 5px;
      }
      #\${HUD_ID} .ps-btn {
        border: 1px solid rgba(34, 211, 238, 0.45);
        border-radius: 6px;
        padding: 6px 4px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        color: #f8fafc;
        background: #0e7490;
      }
      #\${HUD_ID} .ps-btn:hover {
        filter: brightness(1.12);
      }
      #\${HUD_ID} .ps-btn.stop {
        background: #b91c1c;
        border-color: rgba(248, 113, 113, 0.6);
      }
      #\${HUD_ID} .ps-btn.secondary {
        background: #1e293b;
        border-color: rgba(148, 163, 184, 0.35);
      }
      #\${HUD_ID} .ps-log {
        font-size: 10px;
        color: #cbd5e1;
        background: rgba(15, 23, 42, 0.8);
        border-radius: 5px;
        padding: 4px 6px;
        min-height: 24px;
        line-height: 1.3;
        word-break: break-word;
      }
    \`;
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
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const maxLeft = Math.max(0, window.innerWidth - root.offsetWidth);
      const maxTop = Math.max(0, window.innerHeight - root.offsetHeight);
      root.style.left = Math.min(maxLeft, Math.max(0, startLeft + dx)) + 'px';
      root.style.top = Math.min(maxTop, Math.max(0, startTop + dy)) + 'px';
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

    root = document.createElement('div');
    root.id = HUD_ID;
    root.innerHTML = \`
      <div class="ps-header">
        <span>Poke Sigma Bot — \${LABEL}</span>
        <button type="button" class="ps-min-btn" title="Minimizar">—</button>
      </div>
      <div class="ps-body">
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
        <div class="ps-btns">
          <button type="button" class="ps-btn ps-toggle">Iniciar</button>
          <button type="button" class="ps-btn secondary ps-check">Checar agora</button>
          <button type="button" class="ps-btn secondary ps-debug">Debug</button>
        </div>
        <div class="ps-log"></div>
      </div>
    \`;

    document.body.appendChild(root);

    const header = root.querySelector('.ps-header');
    const minBtn = root.querySelector('.ps-min-btn');
    const toggleBtn = root.querySelector('.ps-toggle');
    const checkBtn = root.querySelector('.ps-check');
    const debugBtn = root.querySelector('.ps-debug');
    const regionSelect = root.querySelector('.ps-region');
    const intervalInput = root.querySelector('.ps-interval');

    makeDraggable(root, header);

    minBtn.addEventListener('click', () => {
      collapsed = !collapsed;
      root.classList.toggle('collapsed', collapsed);
      minBtn.textContent = collapsed ? '+' : '—';
    });

    toggleBtn.addEventListener('click', () => {
      if (state.running) {
        if (typeof window.__psBotStop === 'function') window.__psBotStop();
      } else {
        if (typeof window.__psBotStart === 'function') window.__psBotStart();
      }
    });

    checkBtn.addEventListener('click', () => {
      if (typeof window.__psBotCheckNow === 'function') window.__psBotCheckNow();
    });

    debugBtn.addEventListener('click', () => {
      if (typeof window.__psBotDebug === 'function') window.__psBotDebug();
    });

    const emitConfig = () => {
      const interval = Math.min(300, Math.max(5, Number(intervalInput.value) || 20));
      intervalInput.value = String(interval);
      if (typeof window.__psBotUpdateConfig === 'function') {
        window.__psBotUpdateConfig({
          region: regionSelect.value,
          intervalSeconds: interval,
        });
      }
    };

    regionSelect.addEventListener('change', emitConfig);
    intervalInput.addEventListener('change', emitConfig);

    renderState(state);
    return root;
  }

  function renderState(next) {
    if (next && typeof next === 'object') {
      state = Object.assign({}, state, next);
    }
    const root = document.getElementById(HUD_ID) || mountHud();
    if (!root) return;

    const dot = root.querySelector('.ps-dot');
    const statusText = root.querySelector('.ps-status-text');
    const routeEl = root.querySelector('.ps-route');
    const remainingEl = root.querySelector('.ps-remaining');
    const switchesEl = root.querySelector('.ps-switches');
    const toggleBtn = root.querySelector('.ps-toggle');
    const regionSelect = root.querySelector('.ps-region');
    const intervalInput = root.querySelector('.ps-interval');
    const logEl = root.querySelector('.ps-log');

    dot.style.background = STATUS_COLORS[state.statusType] || STATUS_COLORS.paused;
    statusText.textContent = state.status || 'Pausado';
    routeEl.textContent = state.currentRoute || '-';
    routeEl.title = state.currentRoute || '';
    remainingEl.textContent = state.remaining !== undefined && state.remaining !== null ? String(state.remaining) : '-';
    switchesEl.textContent = String(state.switches || 0);

    if (state.running) {
      toggleBtn.textContent = 'Pausar';
      toggleBtn.classList.add('stop');
    } else {
      toggleBtn.textContent = 'Iniciar';
      toggleBtn.classList.remove('stop');
    }

    if (document.activeElement !== regionSelect && state.region) {
      regionSelect.value = state.region;
    }
    if (document.activeElement !== intervalInput && state.intervalSeconds) {
      intervalInput.value = String(state.intervalSeconds);
    }

    const prefix = state.lastLogTime ? '[' + state.lastLogTime + '] ' : '';
    logEl.textContent = prefix + (state.lastLog || '');
  }

  window.__psBotRenderState = renderState;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountHud, { once: true });
  } else {
    mountHud();
  }

  // Re-mount cleanly if SPA replaces document.body
  setInterval(() => {
    if (document.body && !document.getElementById(HUD_ID)) {
      mountHud();
    }
  }, 2000);
})();
`;
}

module.exports = { getHudInitScript };
