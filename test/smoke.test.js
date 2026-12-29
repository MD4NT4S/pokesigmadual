'use strict';

const assert = require('assert');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright-core');

const MOCK_HTML = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Mock Poke Sigma</title>
<style>
  body { margin: 0; font-family: sans-serif; background: #111827; color: #f8fafc; }
  .topbar { height: 56px; display: flex; align-items: center; gap: 12px; padding: 0 20px; background: #0f172a; }
  .topbar button { padding: 8px 16px; cursor: pointer; }
  .route-pill { position: fixed; top: 70px; right: 20px; background: #1e293b; padding: 6px 12px; border-radius: 999px; }
  .modal-backdrop { display: none; position: fixed; inset: 40px; background: #0b1220; border: 1px solid #22d3ee; padding: 16px; z-index: 100; }
  .modal-backdrop.open { display: block; }
  .modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
  .filter-bar { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
  .switch-wrap { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
  .tabs { display: flex; gap: 8px; margin-bottom: 12px; }
  .cards { display: flex; gap: 12px; flex-wrap: wrap; }
  .card { position: relative; width: 140px; height: 180px; border: 1px solid #475569; border-radius: 8px; padding: 8px; background: #1e293b; display: flex; flex-direction: column; justify-content: space-between; }
  .card .badge { background: #16a34a; color: #fff; font-size: 11px; padding: 2px 6px; border-radius: 4px; align-self: flex-end; }
  .card .hunt-btn { display: none; position: absolute; left: 10px; right: 10px; bottom: 44px; padding: 6px; background: #06b6d4; color: #000; border: none; border-radius: 4px; cursor: pointer; font-weight: 700; }
  .card:hover .hunt-btn { display: block; }
</style>
</head>
<body>
  <div class="topbar">
    <button id="btn-catalog">CATALOGO</button>
    <button id="btn-hunts">HUNTS</button>
  </div>
  <div class="route-pill" id="route-pill">ROTA - SANDSHREW</div>

  <div class="modal-backdrop" id="hunts-modal">
    <div class="modal-header">
      <h2>PARA ONDE VAMOS?</h2>
      <button id="close-modal" aria-label="Fechar">X</button>
    </div>
    <div class="filter-bar">
      <label class="switch-wrap">
        <input type="checkbox" id="filter-uncaptured" />
        <span>Só não capturados</span>
      </label>
      <span id="routes-counter">5 de 5 rotas</span>
    </div>
    <div class="tabs">
      <button data-region="Kanto">KANTO 141</button>
      <button data-region="Johto">JOHTO 90</button>
    </div>
    <div class="cards" id="cards"></div>
  </div>

  <script>
    window.__mockPokemon = [
      { id: '001', name: 'BELLSPROUT', captured: true, region: 'Kanto', dynamicHover: false },
      { id: '002', name: 'CATERPIE', captured: true, region: 'Kanto', dynamicHover: false },
      { id: '027', name: 'SANDSHREW', captured: false, region: 'Kanto', dynamicHover: false },
      { id: '025', name: 'PIKACHU', captured: false, region: 'Kanto', dynamicHover: false },
      { id: '004', name: 'CHARMANDER', captured: false, region: 'Kanto', dynamicHover: true }
    ];
    window.__activeRegion = 'Kanto';

    const modal = document.getElementById('hunts-modal');
    const checkbox = document.getElementById('filter-uncaptured');
    const counter = document.getElementById('routes-counter');
    const cardsEl = document.getElementById('cards');
    const routePill = document.getElementById('route-pill');

    function renderCards() {
      const onlyUncap = checkbox.checked;
      const all = window.__mockPokemon.filter(p => p.region === window.__activeRegion);
      const list = onlyUncap ? all.filter(p => !p.captured) : all;
      counter.textContent = list.length + ' de ' + all.length + ' rotas';
      cardsEl.innerHTML = '';

      for (const p of list) {
        const card = document.createElement('div');
        card.className = 'card';
        const top = document.createElement('div');
        top.innerHTML = '<div>SIGMA PROJECT</div>' + (p.captured ? '<span class="badge">✓ CAPTURADO</span>' : '');
        const bottom = document.createElement('div');
        bottom.innerHTML = '<div>NV 10</div><div>' + p.id + '</div><div>' + p.name + '</div>';

        const attachHuntBtn = () => {
          if (card.querySelector('.hunt-btn')) return;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'hunt-btn';
          btn.textContent = 'Caçar aqui';
          if (p.dynamicHover) {
            btn.style.display = 'block';
          }
          btn.addEventListener('click', () => {
            routePill.textContent = 'ROTA - ' + p.name;
            modal.classList.remove('open');
          });
          card.insertBefore(btn, bottom);
        };

        card.appendChild(top);
        card.appendChild(bottom);
        if (!p.dynamicHover) {
          // CSS :hover-only hidden button
          attachHuntBtn();
        } else {
          // Dynamically created only when JS mouseenter fires
          card.addEventListener('mouseenter', attachHuntBtn);
        }
        cardsEl.appendChild(card);
      }
    }

    document.getElementById('btn-hunts').addEventListener('click', () => {
      modal.classList.add('open');
      renderCards();
    });
    document.getElementById('close-modal').addEventListener('click', () => {
      modal.classList.remove('open');
    });
    checkbox.addEventListener('change', renderCards);
    document.querySelectorAll('.tabs button').forEach(btn => {
      btn.addEventListener('click', () => {
        window.__activeRegion = btn.getAttribute('data-region');
        renderCards();
      });
    });

    window.__markCaptured = (name) => {
      const p = window.__mockPokemon.find(x => x.name === name);
      if (p) p.captured = true;
      renderCards();
    };
  </script>
</body>
</html>
`;

async function runTests() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(MOCK_HTML);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/play`;

  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.addScriptTag({ path: path.join(process.cwd(), 'extension', 'content.js') });
    await page.waitForSelector('#ps-autohunt-hud', { state: 'visible', timeout: 3000 });

    // 1. Verify HUD rendered
    const hudVisible = await page.locator('#ps-autohunt-hud').isVisible();
    assert.strictEqual(hudVisible, true, 'HUD should be visible on the page');

    // 2. Check 1: SANDSHREW is still uncaptured -> waiting, filter ON, modal closed
    const res1 = await page.evaluate(() => window.__psAutoHuntApi.runHuntCheck({ region: 'Kanto' }));
    assert.strictEqual(res1.action, 'waiting', 'Should wait while SANDSHREW is still uncaptured');
    assert.strictEqual(res1.remaining, 3, 'Should see 3 uncaptured Pokemon');
    assert.strictEqual(await page.evaluate(() => window.__psAutoHuntApi.isHuntsModalOpen()), false, 'Modal should be closed');
    assert.strictEqual(await page.locator('#filter-uncaptured').isChecked(), true, 'Filter should be ON');

    // 3. Simulate SANDSHREW captured -> Check 2: filter stays ON, clicks CSS-hidden "Caçar aqui" on PIKACHU
    await page.evaluate(() => window.__markCaptured('SANDSHREW'));
    await page.locator('#btn-hunts').click();
    const filterRes = await page.evaluate(() => window.__psAutoHuntApi.ensureUncapturedFilterOn());
    assert.strictEqual(filterRes.ok, true, 'ensureUncapturedFilterOn should succeed');
    assert.strictEqual(await page.locator('#filter-uncaptured').isChecked(), true, 'Filter must stay ON');

    // Capture debug snapshot while modal is open
    const snap = await page.evaluate(() => window.__psAutoHuntApi.captureDebugSnapshot());
    assert.strictEqual(snap.modalOpen, true, 'Snapshot should report modalOpen=true');
    assert.ok(snap.regionTabs.some((t) => /kanto/i.test(t)), 'Snapshot should list Kanto tab');
    assert.ok(snap.filterInfo.foundToggle, 'Snapshot should report foundToggle=true');

    const res2 = await page.evaluate(() => window.__psAutoHuntApi.runHuntCheck({ region: 'Kanto' }));
    assert.strictEqual(res2.action, 'switched', 'Should switch hunt to PIKACHU');
    assert.strictEqual(res2.target, 'PIKACHU', 'Target should be PIKACHU');
    assert.strictEqual((await page.locator('#route-pill').textContent()).trim(), 'ROTA - PIKACHU');

    // 4. Simulate PIKACHU captured -> Check 3: switches to CHARMANDER (dynamic JS mouseenter button)
    await page.evaluate(() => window.__markCaptured('PIKACHU'));
    const res3 = await page.evaluate(() => window.__psAutoHuntApi.runHuntCheck({ region: 'Kanto' }));
    assert.strictEqual(res3.action, 'switched', 'Should switch hunt to CHARMANDER');
    assert.strictEqual(res3.target, 'CHARMANDER', 'Target should be CHARMANDER');
    assert.strictEqual((await page.locator('#route-pill').textContent()).trim(), 'ROTA - CHARMANDER');

    // 5. Simulate CHARMANDER captured -> Check 4: completed
    await page.evaluate(() => window.__markCaptured('CHARMANDER'));
    const res4 = await page.evaluate(() => window.__psAutoHuntApi.runHuntCheck({ region: 'Kanto' }));
    assert.strictEqual(res4.action, 'completed', 'Should report completed when no uncaptured remain');

    // 6. Compact split-screen topbar: icon-only button showing just shortcut badge "H"
    await page.evaluate(() => {
      const btn = document.getElementById('btn-hunts');
      btn.textContent = 'H';
      btn.removeAttribute('aria-label');
      btn.removeAttribute('title');
    });
    const compactOpened = await page.evaluate(() => window.__psAutoHuntApi.openHuntsModal());
    assert.strictEqual(compactOpened, true, 'openHuntsModal should find compact icon-only "H" button');

    // 7. Delayed modal content + rarity subtitle ("KANTO - RARO") should still extract real species name
    await page.evaluate(() => {
      const modal = document.getElementById('hunts-modal');
      modal.classList.remove('open');
      const filterBar = modal.querySelector('.filter-bar');
      filterBar.style.display = 'none';
      const oldBtn = document.getElementById('btn-hunts');
      const clone = oldBtn.cloneNode(true);
      oldBtn.replaceWith(clone);
      clone.addEventListener('click', () => {
        modal.classList.add('open');
        setTimeout(() => {
          filterBar.style.display = 'flex';
          const cardsEl = document.getElementById('cards');
          cardsEl.innerHTML =
            '<div class="card"><div><div>SIGMA PROJECT</div></div><button type="button" class="hunt-btn">Caçar aqui</button><div><div>NV 20</div><div>094</div><div>GENGAR</div><div>KANTO - RARO</div></div></div>';
          cardsEl.querySelector('.hunt-btn').addEventListener('click', () => {
            document.getElementById('route-pill').textContent = 'ROTA - GENGAR';
            modal.classList.remove('open');
          });
          document.getElementById('routes-counter').textContent = '1 de 5 rotas';
        }, 600);
      });
    });
    const res5 = await page.evaluate(() => window.__psAutoHuntApi.runHuntCheck({ region: 'ATUAL' }));
    assert.strictEqual(res5.action, 'switched', 'Should wait for delayed filter and switch hunt');
    assert.strictEqual(res5.target, 'GENGAR', 'Should ignore "KANTO - RARO" subtitle and pick GENGAR');

    // 8. Middle-dot route pill ("ROTA · VENONAT") and "KANTO · ABUNDANTE" card subtitle
    await page.evaluate(() => {
      document.getElementById('route-pill').textContent = 'ROTA · VENONAT';
      const modal = document.getElementById('hunts-modal');
      modal.classList.remove('open');
      const cardsEl = document.getElementById('cards');
      const oldBtn = document.getElementById('btn-hunts');
      const clone = oldBtn.cloneNode(true);
      oldBtn.replaceWith(clone);
      clone.addEventListener('click', () => {
        modal.classList.add('open');
        cardsEl.innerHTML =
          '<div class="card"><div><div>SIGMA PROJECT</div></div><button type="button" class="hunt-btn">Caçar aqui</button><div><div>NV 25</div><div>#048</div><div>MEOWTH</div><div>KANTO · ABUNDANTE</div></div></div>';
        cardsEl.querySelector('.hunt-btn').addEventListener('click', () => {
          document.getElementById('route-pill').textContent = 'ROTA · MEOWTH';
          modal.classList.remove('open');
        });
      });
    });
    const parsedRoute = await page.evaluate(() => window.__psAutoHuntApi.readCurrentRoute());
    assert.strictEqual(parsedRoute.species, 'VENONAT', 'Should parse middle-dot route pill ROTA · VENONAT');
    const res6 = await page.evaluate(() => window.__psAutoHuntApi.runHuntCheck({ region: 'ATUAL', lastTarget: 'KANTO · ABUNDANTE' }));
    assert.strictEqual(res6.action, 'switched', 'Should switch because VENONAT is no longer in uncaptured list');
    assert.strictEqual(res6.target, 'MEOWTH', 'Should ignore "KANTO · ABUNDANTE" and extract MEOWTH');

    // 9. End-to-end "Melhor XP" benchmark test (player NV 286, locked JOHTO, unlocked KANTO, skips NV 350)
    await page.evaluate(() => {
      // Add player level badge
      const lv = document.createElement('div');
      lv.style.cssText = 'position:fixed;top:90px;left:20px;';
      lv.textContent = 'NV 286';
      document.body.appendChild(lv);

      // Add daily bonus buff icon revealing "Tipos do Dia" tooltip on hover
      const buffIcon = document.createElement('button');
      buffIcon.id = 'daily-buff';
      buffIcon.style.cssText = 'position:fixed;top:110px;left:360px;width:40px;height:40px;border-radius:50%;';
      buffIcon.textContent = '🎉';
      document.body.appendChild(buffIcon);
      const buffTooltip = document.createElement('div');
      buffTooltip.style.cssText = 'display:none;position:fixed;top:155px;left:340px;background:#111;padding:6px;';
      buffTooltip.textContent = 'Tipos do Dia: tipo Normal ou Voador · +20% XP do treinador e do Pokémon · termina em 17h 27min';
      document.body.appendChild(buffTooltip);
      buffIcon.addEventListener('mouseenter', () => { buffTooltip.style.display = 'block'; });
      buffIcon.addEventListener('mouseleave', () => { buffTooltip.style.display = 'none'; });

      // Add compact Análise ("N") button in top bar
      const btnN = document.createElement('button');
      btnN.id = 'btn-analise';
      btnN.textContent = 'N';
      document.querySelector('.topbar').appendChild(btnN);

      // Add Análise modal
      const aModal = document.createElement('div');
      aModal.id = 'analise-modal';
      aModal.style.cssText = 'display:none;position:fixed;inset:60px;background:#0b1220;border:1px solid #22d3ee;padding:16px;z-index:200;';
      aModal.innerHTML =
        '<div style="display:flex;justify-content:space-between;"><h2>QUANTO ESTA HUNT RENDE</h2><button id="close-analise">X</button></div>' +
        '<div><span id="analise-timer">0:41</span> <button id="reset-analise" aria-label="Resetar">↻</button></div>' +
        '<div style="display:flex;gap:16px;margin-top:12px;">' +
        '<div><strong id="analise-xph">-</strong><span>XP / H</span></div>' +
        '<div><strong id="analise-xp">0</strong><span>XP</span></div>' +
        '</div>';
      document.body.appendChild(aModal);

      const xpBySpecies = { CHARIZARD: '380.000', GENGAR: '520.000', DRAGONITE: '999.000' };
      const updateAnalysis = () => {
        const routeTxt = document.getElementById('route-pill').textContent;
        const species = (routeTxt.split('·')[1] || '').trim().toUpperCase();
        document.getElementById('analise-xph').textContent = xpBySpecies[species] || '0';
        document.getElementById('analise-xp').textContent = '10.000';
      };

      btnN.addEventListener('click', () => {
        updateAnalysis();
        aModal.style.display = 'block';
      });
      document.getElementById('close-analise').addEventListener('click', () => {
        aModal.style.display = 'none';
      });
      document.getElementById('reset-analise').addEventListener('click', () => {
        document.getElementById('analise-timer').textContent = '0:00';
      });

      // Replace Hunts modal with full XP test layout
      const modal = document.getElementById('hunts-modal');
      modal.classList.remove('open');
      modal.innerHTML =
        '<div class="modal-header"><h2>PARA ONDE VAMOS?</h2><button id="close-modal" aria-label="Fechar">X</button></div>' +
        '<div class="filter-bar">' +
        '<input type="text" id="hunt-search" placeholder="buscar rota, espécie ou item..." />' +
        '<label class="switch-wrap"><input type="checkbox" id="filter-uncaptured" /><span>Só não capturados</span></label>' +
        '<button id="btn-show-filters">Mostrar filtros</button>' +
        '<button id="btn-clear-filters">limpar filtros 2</button>' +
        '<span id="routes-counter">3 de 3 rotas</span>' +
        '</div>' +
        '<div id="filters-drawer" style="display:none;flex-direction:column;gap:6px;margin-bottom:8px;">' +
        '<div style="display:flex;align-items:center;gap:6px;"><span>NÍVEL</span><input id="lvl-min" type="number" value="1" /><span>a</span><input id="lvl-max" type="number" value="1750" /></div>' +
        '<div style="display:flex;gap:6px;">' +
        '<button data-type="normal">NORMAL 156</button><button data-type="fogo">FOGO 104</button><button data-type="voador">VOADOR 132</button><button data-type="fantasma">FANTASMA 85</button>' +
        '</div>' +
        '</div>' +
        '<div class="tabs">' +
        '<button data-region="Kanto">KANTO 141</button>' +
        '<button data-region="Johto" disabled>JOHTO 90</button>' +
        '</div>' +
        '<div class="cards" id="cards"></div>';

      const xpCatalog = [
        { name: 'CHARIZARD', level: 250, type: 'fogo', captured: true, locked: false },
        { name: 'GENGAR', level: 250, type: 'fantasma', captured: true, locked: false },
        { name: 'DRAGONITE', level: 350, type: 'fogo', captured: false, locked: true },
      ];
      const activeTypes = new Set();
      const searchEl = document.getElementById('hunt-search');
      const uncapEl = document.getElementById('filter-uncaptured');
      const lvlMaxEl = document.getElementById('lvl-max');
      const clearBtn = document.getElementById('btn-clear-filters');
      const cardsEl = document.getElementById('cards');

      const updateClearLabel = () => {
        clearBtn.textContent = activeTypes.size > 0 ? 'limpar filtros ' + activeTypes.size : 'limpar filtros';
      };

      const renderXpCards = () => {
        const q = searchEl.value.trim().toUpperCase();
        const onlyUncap = uncapEl.checked;
        const maxLv = Number(lvlMaxEl.value) || 9999;
        const list = xpCatalog.filter((p) => {
          if (onlyUncap && p.captured) return false;
          if (activeTypes.size > 0 && !activeTypes.has(p.type)) return false;
          if (p.level > maxLv) return false;
          if (q && !p.name.includes(q)) return false;
          return true;
        });
        updateClearLabel();
        document.getElementById('routes-counter').textContent = list.length + ' de ' + xpCatalog.length + ' rotas';
        cardsEl.innerHTML = '';
        for (const p of list) {
          const card = document.createElement('div');
          card.className = 'card';
          card.innerHTML =
            '<div><div>SIGMA PROJECT</div>' +
            (p.captured ? '<span class="badge">✓ CAPTURADO</span>' : '') +
            (p.locked ? '<span class="lock-badge">🔒 NÍVEL ' + p.level + '</span>' : '') +
            '</div>' +
            '<button type="button" class="hunt-btn">Caçar aqui</button>' +
            '<div><div>NV ' + p.level + '</div><div>' + p.name + '</div><div>KANTO · RARO</div><span>LOOT</span><span>×1</span><span>Poção</span><button type="button">Ver Loot</button></div>';
          card.querySelector('.hunt-btn').addEventListener('click', () => {
            document.getElementById('route-pill').textContent = 'ROTA · ' + p.name;
            modal.classList.remove('open');
          });
          cardsEl.appendChild(card);
        }
      };

      const oldHunts = document.getElementById('btn-hunts');
      const newHunts = oldHunts.cloneNode(true);
      oldHunts.replaceWith(newHunts);
      newHunts.addEventListener('click', () => {
        modal.classList.add('open');
        renderXpCards();
      });
      document.getElementById('close-modal').addEventListener('click', () => modal.classList.remove('open'));
      document.getElementById('btn-show-filters').addEventListener('click', () => {
        document.getElementById('filters-drawer').style.display = 'flex';
      });
      document.getElementById('btn-clear-filters').addEventListener('click', () => {
        activeTypes.clear();
        searchEl.value = '';
        renderXpCards();
      });
      modal.querySelectorAll('[data-type]').forEach((b) => {
        b.addEventListener('click', () => {
          const t = b.getAttribute('data-type');
          if (activeTypes.has(t)) activeTypes.delete(t);
          else activeTypes.add(t);
          renderXpCards();
        });
      });
      searchEl.addEventListener('input', renderXpCards);
      lvlMaxEl.addEventListener('input', renderXpCards);
      uncapEl.addEventListener('change', renderXpCards);
      // Start with uncaptured filter ON to ensure XP mode turns it OFF
      uncapEl.checked = true;
    });

    // 9a. Daily +20% bonus auto-detection via hover tooltip
    const detectedTypes = await page.evaluate(() => window.__psAutoHuntApi.detectDailyBonusTypes());
    assert.deepStrictEqual([...detectedTypes].sort(), ['normal', 'voador'], 'Should detect Normal and Voador from Tipos do Dia tooltip');

    // 9b. Full XP benchmark with multi-select OR chips, "limpar filtros 2", NÍVEL max filter, and maxHunts=0 (all top-level)
    const xpRes = await page.evaluate(() =>
      window.__psAutoHuntApi.runXpBenchmark({
        selectedTypes: ['fogo', 'fantasma'],
        maxHunts: 0,
        measureSeconds: 0.15,
      })
    );
    assert.strictEqual(await page.locator('#lvl-max').inputValue(), '1750', 'Should leave NÍVEL max input untouched at 1750');
    assert.strictEqual(xpRes.aborted, false, 'XP benchmark should complete');
    assert.strictEqual(xpRes.region, 'Kanto', 'Should select Kanto as last unlocked region (skipping disabled Johto)');
    assert.strictEqual(xpRes.ranking.length, 2, 'Should test CHARIZARD and GENGAR while skipping NV 350 DRAGONITE');
    assert.strictEqual(xpRes.winner.name, 'GENGAR', 'GENGAR (520k/h) should beat CHARIZARD (380k/h)');
    assert.strictEqual(xpRes.winner.xpPerHour, 520000, 'Should read 520.000 XP/h accurately');
    assert.strictEqual((await page.locator('#route-pill').textContent()).trim(), 'ROTA · GENGAR', 'Should switch to winning hunt GENGAR');

    // 10. v1.2 features: daily reset parsing, Gold/h metric + history, Vote ready, Shiny alert, Disconnect health, Unlocked regions
    const resetMs = await page.evaluate(() =>
      window.__psAutoHuntApi.parseDailyResetMs('Tipos do Dia: tipo Normal ou Voador · +20% XP · termina em 17h 27min')
    );
    assert.strictEqual(resetMs, (17 * 60 + 27) * 60 * 1000, 'Should parse daily reset duration accurately');

    const hist = await page.evaluate(() => window.__psAutoHuntApi.loadHistory());
    assert.ok(hist.length >= 2, 'Should save measured hunts into history');
    assert.ok(hist.some((h) => h.name === 'GENGAR' && h.xpPerHour === 520000), 'History should include GENGAR XP/h');

    // Test Gold/h ranking (CHARIZARD has higher LOOT/H = 900.000 than GENGAR = 400.000)
    await page.evaluate(() => {
      const aModal = document.getElementById('analise-modal');
      const row = document.createElement('div');
      row.innerHTML = '<strong id="analise-looth">0</strong><span>LOOT / H</span>';
      aModal.appendChild(row);
      const goldBySpecies = { CHARIZARD: '900.000', GENGAR: '400.000' };
      const btnN = document.getElementById('btn-analise');
      btnN.addEventListener('click', () => {
        const species = (document.getElementById('route-pill').textContent.split('·')[1] || '').trim().toUpperCase();
        document.getElementById('analise-looth').textContent = goldBySpecies[species] || '0';
      });
    });

    const goldRes = await page.evaluate(() =>
      window.__psAutoHuntApi.runXpBenchmark({
        selectedTypes: ['fogo', 'fantasma'],
        metric: 'gold',
        maxHunts: 0,
        measureSeconds: 0.15,
      })
    );
    assert.strictEqual(goldRes.winner.name, 'CHARIZARD', 'CHARIZARD (900k$/h) should win Gold/h benchmark');
    assert.strictEqual(goldRes.winner.goldPerHour, 900000, 'Should parse LOOT / H accurately');

    // Unlocked regions in forward order (unlock Johto too)
    await page.evaluate(() => {
      const modal = document.getElementById('hunts-modal');
      modal.classList.add('open');
      modal.querySelector('[data-region="Johto"]').disabled = false;
    });
    const unlockedOrder = await page.evaluate(() => window.__psAutoHuntApi.getUnlockedRegionsInOrder());
    assert.deepStrictEqual(unlockedOrder, ['kanto', 'johto'], 'Should list unlocked regions in progression order');
    await page.evaluate(() => document.getElementById('hunts-modal').classList.remove('open'));

    // Vote ready detection
    assert.strictEqual(await page.evaluate(() => window.__psAutoHuntApi.checkVoteReady()), false, 'Vote should not be ready yet');
    await page.evaluate(() => {
      const v = document.createElement('div');
      v.textContent = 'VOTAR AGORA';
      document.body.appendChild(v);
    });
    assert.strictEqual(await page.evaluate(() => window.__psAutoHuntApi.checkVoteReady()), true, 'Should detect VOTAR AGORA');

    // Shiny alert detection (deduplicated)
    await page.evaluate(() => {
      const c = document.createElement('div');
      c.style.cssText = 'position:fixed;bottom:10px;left:300px;';
      c.textContent = 'Você capturou um Shiny Pidgey!';
      document.body.appendChild(c);
    });
    const shiny1 = await page.evaluate(() => window.__psAutoHuntApi.checkShinyAlert());
    const shiny2 = await page.evaluate(() => window.__psAutoHuntApi.checkShinyAlert());
    assert.ok(shiny1 && /Shiny Pidgey/i.test(shiny1), 'Should detect Shiny chat line');
    assert.strictEqual(shiny2, null, 'Should not fire duplicate alert for same Shiny line');

    // Disconnect health detection
    assert.strictEqual((await page.evaluate(() => window.__psAutoHuntApi.checkDisconnectHealth())).ok, true, 'Health should be OK');
    await page.evaluate(() => {
      const d = document.createElement('div');
      d.textContent = 'Conexão perdida com o servidor';
      document.body.appendChild(d);
    });
    assert.strictEqual((await page.evaluate(() => window.__psAutoHuntApi.checkDisconnectHealth())).ok, false, 'Should detect disconnect banner');

    // 11. v1.3.0 features: TAREFAS ready alert, Shiny log, Clean Mode HUD toggle
    assert.strictEqual(await page.evaluate(() => window.__psAutoHuntApi.checkTasksReady()), false, 'Tasks should not be ready yet');
    await page.evaluate(() => {
      const t = document.createElement('div');
      t.textContent = '1 TAREFAS semana 45/100';
      document.body.appendChild(t);
    });
    assert.strictEqual(await page.evaluate(() => window.__psAutoHuntApi.checkTasksReady()), true, 'Should detect TAREFAS ready badge');

    await page.evaluate(() => window.__psAutoHuntApi.recordShiny({ route: 'VENONAT', message: 'Shiny Venonat capturado!' }));
    const shinies = await page.evaluate(() => window.__psAutoHuntApi.loadShinies());
    assert.ok(shinies.length >= 1 && shinies[0].route === 'VENONAT', 'Should persist Shiny log entry');

    await page.evaluate(() => window.__psSetHudHidden(true));
    assert.strictEqual(await page.locator('#ps-autohunt-hud').isVisible(), false, 'Clean mode should hide HUD');
    await page.evaluate(() => window.__psSetHudHidden(false));
    assert.strictEqual(await page.locator('#ps-autohunt-hud').isVisible(), true, 'Clean mode off should restore HUD');

    // 12. v1.3.1 fix: readTrainerName picks nick beside NV badge, ignores currency text
    await page.evaluate(() => {
      const card = document.createElement('div');
      card.style.cssText = 'position:fixed;top:16px;left:16px;width:280px;padding:8px;z-index:10;';
      const topRow = document.createElement('div');
      topRow.style.cssText = 'display:flex;align-items:center;gap:8px;';
      const nv = document.createElement('span');
      nv.textContent = 'NV 403';
      const nick = document.createElement('span');
      nick.textContent = 'D4NTAS';
      topRow.appendChild(nv);
      topRow.appendChild(nick);
      const money = document.createElement('div');
      money.style.marginTop = '40px';
      money.innerText = '1.080.218\ndólares';
      card.appendChild(topRow);
      card.appendChild(money);
      document.body.appendChild(card);
    });
    const trainerName = await page.evaluate(() => window.__psAutoHuntApi.readTrainerName());
    assert.strictEqual(trainerName, 'D4NTAS', `Expected trainer name D4NTAS, got ${JSON.stringify(trainerName)}`);

    console.log('ALL SMOKE TESTS PASSED');
  } finally {
    await browser.close();
    server.close();
  }
}

runTests().catch((err) => {
  console.error('SMOKE TEST FAILED:', err);
  process.exit(1);
});
