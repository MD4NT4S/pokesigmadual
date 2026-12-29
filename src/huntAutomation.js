'use strict';

const fs = require('fs');
const path = require('path');

function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

async function readCurrentRoute(page) {
  return page.evaluate(() => {
    const hud = document.getElementById('ps-autohunt-hud');
    const isVisible = (el) => {
      if (!el || (hud && hud.contains(el))) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const normalize = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    const candidates = Array.from(document.querySelectorAll('div, span, p, h1, h2, h3, h4, label, button'));
    let best = null;

    for (const el of candidates) {
      if (!isVisible(el)) continue;
      const text = (el.innerText || el.textContent || '').trim();
      if (!text || text.length > 100) continue;
      const match = text.match(/ROTA\s*[-–—]\s*([^\n\r]+)/i);
      if (!match) continue;
      const species = match[1].trim();
      if (!species) continue;
      if (!best || text.length < best.raw.length) {
        best = {
          raw: text,
          species,
          normalized: normalize(species),
        };
      }
    }

    return best;
  });
}

async function isHuntsModalOpen(page) {
  return page.evaluate(() => {
    const hud = document.getElementById('ps-autohunt-hud');
    const isVisible = (el) => {
      if (!el || (hud && hud.contains(el))) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const normalize = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    const elements = Array.from(document.querySelectorAll('div, span, p, h1, h2, h3, label, button'));
    for (const el of elements) {
      if (!isVisible(el)) continue;
      const txt = normalize(el.innerText || el.textContent || '');
      if (txt.length > 120) continue;
      if (txt.includes('para onde vamos?') || txt.includes('so nao capturados')) {
        return true;
      }
    }
    return false;
  });
}

async function openHuntsModal(page) {
  if (await isHuntsModalOpen(page)) {
    return true;
  }

  const found = await page.evaluate(() => {
    document.querySelectorAll('[data-ps-open-hunts]').forEach((el) => el.removeAttribute('data-ps-open-hunts'));
    const hud = document.getElementById('ps-autohunt-hud');
    const isVisible = (el) => {
      if (!el || (hud && hud.contains(el))) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const selectors = 'button, a, [role="button"], div, span';
    const elements = Array.from(document.querySelectorAll(selectors));
    let exactMatch = null;
    let partialMatch = null;

    for (const el of elements) {
      if (!isVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top > 140 || rect.height > 120 || rect.width > 240) continue;
      const txt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt || txt.length > 24) continue;

      if (/^h?\s*hunts$/i.test(txt)) {
        const isInteractive = el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute('role') === 'button';
        if (!exactMatch || isInteractive) {
          exactMatch = el;
          if (isInteractive) break;
        }
      } else if (/hunts/i.test(txt)) {
        const isInteractive = el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute('role') === 'button';
        if (!partialMatch || isInteractive) {
          partialMatch = el;
        }
      }
    }

    const target = exactMatch || partialMatch;
    if (!target) return false;
    target.setAttribute('data-ps-open-hunts', '1');
    return true;
  });

  if (!found) {
    return false;
  }

  await page.locator('[data-ps-open-hunts="1"]').first().click({ timeout: 3000 });

  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    if (await isHuntsModalOpen(page)) {
      return true;
    }
    await page.waitForTimeout(150);
  }
  return false;
}

async function closeHuntsModal(page) {
  if (!(await isHuntsModalOpen(page))) {
    return true;
  }

  const marked = await page.evaluate(() => {
    document.querySelectorAll('[data-ps-close-hunts]').forEach((el) => el.removeAttribute('data-ps-close-hunts'));
    const hud = document.getElementById('ps-autohunt-hud');
    const isVisible = (el) => {
      if (!el || (hud && hud.contains(el))) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const normalize = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    // Locate header containing "PARA ONDE VAMOS?"
    let headerEl = null;
    for (const el of document.querySelectorAll('div, span, h1, h2, h3, p, header')) {
      if (!isVisible(el)) continue;
      const txt = normalize(el.innerText || el.textContent || '');
      if (txt.includes('para onde vamos?') && txt.length < 80) {
        if (!headerEl || txt.length < (headerEl.innerText || '').length) {
          headerEl = el;
        }
      }
    }

    if (headerEl) {
      let container = headerEl;
      for (let i = 0; i < 4 && container && container !== document.body; i++) {
        const headerRect = container.getBoundingClientRect();
        if (headerRect.width > 300) {
          const btns = Array.from(container.querySelectorAll('button, [role="button"], a')).filter((b) => {
            if (!isVisible(b)) return false;
            const r = b.getBoundingClientRect();
            const txt = (b.innerText || b.textContent || '').trim();
            const aria = normalize(b.getAttribute('aria-label') || '');
            const title = normalize(b.getAttribute('title') || '');
            const isCloseText = /^[x×✕✖]$/i.test(txt) || aria.includes('fechar') || aria.includes('close') || title.includes('fechar') || title.includes('close');
            const isTopRightSmall = r.right >= headerRect.right - 90 && r.top <= headerRect.top + 80 && r.width <= 64 && r.height <= 64;
            return isCloseText || (isTopRightSmall && txt.length <= 2);
          });

          if (btns.length > 0) {
            // Prefer rightmost button inside header
            btns.sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right);
            btns[0].setAttribute('data-ps-close-hunts', '1');
            return true;
          }
        }
        container = container.parentElement;
      }
    }

    return false;
  });

  if (marked) {
    await page.locator('[data-ps-close-hunts="1"]').first().click({ timeout: 2500 }).catch(() => {});
  } else {
    await page.keyboard.press('Escape').catch(() => {});
  }

  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    if (!(await isHuntsModalOpen(page))) {
      return true;
    }
    await page.waitForTimeout(100);
  }
  return false;
}

async function inspectFilterAndModal(page) {
  return page.evaluate(() => {
    document.querySelectorAll('[data-ps-filter-toggle]').forEach((el) => el.removeAttribute('data-ps-filter-toggle'));
    const hud = document.getElementById('ps-autohunt-hud');
    const isVisible = (el) => {
      if (!el || (hud && hud.contains(el))) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const normalize = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    // Find label matching "Só não capturados"
    let labelEl = null;
    for (const el of document.querySelectorAll('label, span, div, p, button')) {
      if (!isVisible(el)) continue;
      const txt = normalize(el.innerText || el.textContent || '');
      if (txt === 'so nao capturados' || (txt.includes('so nao capturados') && txt.length < 40)) {
        if (!labelEl || el.children.length < labelEl.children.length || (el.innerText || '').length < (labelEl.innerText || '').length) {
          labelEl = el;
        }
      }
    }

    // Find modal root
    let modalRoot = document.body;
    if (labelEl) {
      let cur = labelEl;
      for (let i = 0; i < 8 && cur && cur !== document.body; i++) {
        const rect = cur.getBoundingClientRect();
        if (rect.width >= 500 && rect.height >= 300) {
          modalRoot = cur;
        }
        const txt = normalize(cur.innerText || '');
        if (txt.includes('para onde vamos?') && rect.width >= 500 && rect.height >= 300) {
          modalRoot = cur;
          break;
        }
        cur = cur.parentElement;
      }
    }

    // Count visible "CAPTURADO" badges in modal
    let capturedBadgeCount = 0;
    for (const el of modalRoot.querySelectorAll('div, span, p, label')) {
      if (!isVisible(el)) continue;
      const txt = normalize(el.innerText || el.textContent || '');
      if (txt === 'capturado' || txt === '✓ capturado' || txt === '✔ capturado') {
        // Avoid double counting nested wrappers that have the same text
        const hasChildSame = Array.from(el.children).some((c) => {
          const ct = normalize(c.innerText || c.textContent || '');
          return ct === 'capturado' || ct === '✓ capturado' || ct === '✔ capturado';
        });
        if (!hasChildSame) {
          capturedBadgeCount++;
        }
      }
    }

    // Check "X de Y rotas" counter
    let routesCounter = null;
    for (const el of modalRoot.querySelectorAll('div, span, p')) {
      if (!isVisible(el)) continue;
      const txt = normalize(el.innerText || el.textContent || '');
      if (txt.length > 50) continue;
      const m = txt.match(/(\d[\d.]*)\s*de\s*(\d[\d.]*)\s*rotas/);
      if (m) {
        const shown = Number(m[1].replace(/\./g, ''));
        const total = Number(m[2].replace(/\./g, ''));
        routesCounter = { shown, total, raw: (el.innerText || '').trim() };
        break;
      }
    }

    // Locate toggle control near labelEl
    let toggleEl = null;
    let explicitState = null;

    const readState = (el) => {
      if (!el) return null;
      if (el.tagName === 'INPUT' && el.type === 'checkbox') {
        return Boolean(el.checked);
      }
      const aria = el.getAttribute('aria-checked');
      if (aria === 'true') return true;
      if (aria === 'false') return false;
      const dataState = normalize(el.getAttribute('data-state') || '');
      if (dataState === 'checked' || dataState === 'on' || dataState === 'active') return true;
      if (dataState === 'unchecked' || dataState === 'off' || dataState === 'inactive') return false;
      return null;
    };

    if (labelEl) {
      const container = labelEl.closest('label') || labelEl.parentElement || labelEl;
      // 1. Direct checkbox/switch inside container or label's parent
      const searchScopes = [labelEl, labelEl.parentElement, container, labelEl.parentElement?.parentElement].filter(Boolean);
      for (const scope of searchScopes) {
        const input = scope.querySelector('input[type="checkbox"], [role="switch"]');
        if (input) {
          toggleEl = input;
          explicitState = readState(input);
          break;
        }
      }

      // 2. Sibling immediately before labelEl (common switch layout: [switch] "Só não capturados")
      if (!toggleEl && labelEl.previousElementSibling && isVisible(labelEl.previousElementSibling)) {
        toggleEl = labelEl.previousElementSibling;
        explicitState = readState(toggleEl);
      }

      // 3. Button inside parent
      if (!toggleEl && labelEl.parentElement) {
        const btn = labelEl.parentElement.querySelector('button, [role="switch"]');
        if (btn && isVisible(btn)) {
          toggleEl = btn;
          explicitState = readState(btn);
        }
      }

      // 4. Fallback to label itself
      if (!toggleEl) {
        toggleEl = labelEl;
        explicitState = readState(labelEl);
      }
    }

    if (toggleEl) {
      toggleEl.setAttribute('data-ps-filter-toggle', '1');
    }

    return {
      foundLabel: Boolean(labelEl),
      foundToggle: Boolean(toggleEl),
      toggleTag: toggleEl ? toggleEl.tagName : null,
      explicitState,
      capturedBadgeCount,
      routesCounter,
    };
  });
}

async function ensureUncapturedFilterOn(page) {
  const before = await inspectFilterAndModal(page);
  if (!before.foundToggle) {
    return { ok: false, reason: 'toggle_not_found', before };
  }

  const clearlyOn =
    before.explicitState === true ||
    (before.explicitState === null &&
      before.capturedBadgeCount === 0 &&
      before.routesCounter &&
      before.routesCounter.shown < before.routesCounter.total);

  if (clearlyOn && before.capturedBadgeCount === 0) {
    return { ok: true, toggled: false, state: before };
  }

  const shouldClick =
    before.explicitState === false ||
    before.capturedBadgeCount > 0 ||
    (before.explicitState === null &&
      (!before.routesCounter || before.routesCounter.shown >= before.routesCounter.total));

  if (!shouldClick) {
    return { ok: true, toggled: false, state: before };
  }

  await page.locator('[data-ps-filter-toggle="1"]').first().click({ timeout: 3000, force: true });
  await page.waitForTimeout(400);

  const after = await inspectFilterAndModal(page);

  // If clicking INCREASED captured badges (or flipped explicitState to false), it was already ON -> restore ON
  if (
    after.explicitState === false ||
    (after.capturedBadgeCount > before.capturedBadgeCount && before.explicitState !== false)
  ) {
    await page.locator('[data-ps-filter-toggle="1"]').first().click({ timeout: 3000, force: true });
    await page.waitForTimeout(400);
    const restored = await inspectFilterAndModal(page);
    return { ok: true, toggled: true, restored: true, state: restored };
  }

  return { ok: true, toggled: true, restored: false, state: after };
}

async function selectRegion(page, region) {
  if (!region || normalizeText(region) === 'atual') {
    return { selected: false, region: 'ATUAL' };
  }

  const targetNorm = normalizeText(region);

  const marked = await page.evaluate((regionNorm) => {
    document.querySelectorAll('[data-ps-region-tab]').forEach((el) => el.removeAttribute('data-ps-region-tab'));
    const hud = document.getElementById('ps-autohunt-hud');
    const isVisible = (el) => {
      if (!el || (hud && hud.contains(el))) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const normalize = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    const candidates = Array.from(document.querySelectorAll('button, [role="tab"], a, div, span'));
    let best = null;

    for (const el of candidates) {
      if (!isVisible(el)) continue;
      const rawTxt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (!rawTxt || rawTxt.length > 40) continue;
      const txt = normalize(rawTxt);
      if (txt === regionNorm || new RegExp(`^${regionNorm}(\\s+\\d+)?$`).test(txt)) {
        const isInteractive = el.tagName === 'BUTTON' || el.getAttribute('role') === 'tab' || el.tagName === 'A';
        if (!best || (isInteractive && best.tagName !== 'BUTTON')) {
          best = el;
          if (isInteractive) break;
        }
      }
    }

    if (!best) return false;
    best.setAttribute('data-ps-region-tab', '1');
    return true;
  }, targetNorm);

  if (!marked) {
    return { selected: false, region, reason: 'tab_not_found' };
  }

  await page.locator('[data-ps-region-tab="1"]').first().click({ timeout: 3000 });
  await page.waitForTimeout(400);
  return { selected: true, region };
}

async function getUncapturedCards(page) {
  return page.evaluate(() => {
    document.querySelectorAll('[data-ps-card-idx]').forEach((el) => el.removeAttribute('data-ps-card-idx'));
    const hud = document.getElementById('ps-autohunt-hud');
    const isVisible = (el) => {
      if (!el || (hud && hud.contains(el))) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const normalize = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    // Find modal root
    let modalRoot = document.body;
    for (const el of document.querySelectorAll('div, section, main')) {
      if (!isVisible(el)) continue;
      const txt = normalize(el.innerText || '');
      const rect = el.getBoundingClientRect();
      if ((txt.includes('para onde vamos?') || txt.includes('so nao capturados')) && rect.width >= 500 && rect.height >= 300) {
        modalRoot = el;
        // keep going for tighter container
      }
    }

    const countSigma = (el) => {
      const m = (el.innerText || '').match(/SIGMA\s+PROJECT/gi);
      return m ? m.length : 0;
    };

    // Primary strategy: elements containing "SIGMA PROJECT" walked up to card container
    const cardSet = new Set();
    const sigmaNodes = Array.from(modalRoot.querySelectorAll('div, span, p')).filter((el) => {
      if (!isVisible(el)) return false;
      const txt = normalize(el.innerText || el.textContent || '');
      return txt === 'sigma project';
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
        if (parent && countSigma(parent) > 1) {
          break;
        }
        cur = parent;
      }
      if (card) cardSet.add(card);
    }

    // Fallback strategy: clickable cards under level groups "NV \d+"
    if (cardSet.size === 0) {
      const allCards = Array.from(modalRoot.querySelectorAll('[class*="card" i], button, div')).filter((el) => {
        if (!isVisible(el)) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width < 80 || rect.width > 300 || rect.height < 100 || rect.height > 400) return false;
        const txt = normalize(el.innerText || '');
        if (!/\bnv\s*\d+/.test(txt)) return false;
        return txt.length > 4 && txt.length < 120;
      });
      for (const el of allCards) cardSet.add(el);
    }

    // Deduplicate nested card candidates (keep outermost distinct card containing only 1 card)
    let cards = Array.from(cardSet);
    cards = cards.filter((c) => !cards.some((other) => other !== c && other.contains(c) && countSigma(other) <= 1));

    const results = [];
    let idx = 0;
    for (const card of cards) {
      const rawText = card.innerText || card.textContent || '';
      const normAll = normalize(rawText);
      if (normAll.includes('capturado')) {
        continue;
      }

      // Extract species name
      const lines = rawText
        .split(/[\r\n]+/)
        .map((l) => l.trim())
        .filter(Boolean)
        .filter((l) => {
          const nl = normalize(l);
          if (nl === 'sigma project') return false;
          if (nl.includes('capturado')) return false;
          if (/ca[cç]ar\s*aqui/i.test(nl)) return false;
          if (/^nv\s*\d+$/i.test(nl)) return false;
          if (/^\d+$/.test(nl)) return false;
          return true;
        });

      const name = lines.length > 0 ? lines[lines.length - 1] : '';
      if (!name) continue;

      card.setAttribute('data-ps-card-idx', String(idx));
      results.push({
        index: idx,
        name,
        normalized: normalize(name),
      });
      idx++;
    }

    return results;
  });
}

async function enterHuntOnCard(page, cardIndex) {
  const cardLocator = page.locator(`[data-ps-card-idx="${cardIndex}"]`).first();
  if ((await cardLocator.count()) === 0) {
    return false;
  }

  try {
    await cardLocator.scrollIntoViewIfNeeded({ timeout: 2000 });
    await cardLocator.hover({ timeout: 2000 });
  } catch {
    return false;
  }

  const deadline = Date.now() + 900;
  while (Date.now() < deadline) {
    // 1. Scoped inside the card
    const scopedBtn = cardLocator.locator('button, a, [role="button"], div, span').filter({
      hasText: /ca[çc]ar\s*aqui/i,
    });
    const scopedCount = await scopedBtn.count();
    for (let i = scopedCount - 1; i >= 0; i--) {
      const candidate = scopedBtn.nth(i);
      if (await candidate.isVisible().catch(() => false)) {
        await candidate.click({ timeout: 2000 });
        await page.waitForTimeout(600);
        return true;
      }
    }

    // 2. Fallback anywhere visible in the page (outside HUD)
    const fallbackFound = await page.evaluate(() => {
      document.querySelectorAll('[data-ps-hunt-btn]').forEach((el) => el.removeAttribute('data-ps-hunt-btn'));
      const hud = document.getElementById('ps-autohunt-hud');
      const isVisible = (el) => {
        if (!el || (hud && hud.contains(el))) return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
          return false;
        }
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      };
      const items = Array.from(document.querySelectorAll('button, [role="button"], a'));
      for (const el of items) {
        if (!isVisible(el)) continue;
        const txt = (el.innerText || el.textContent || '').trim();
        if (/ca[çc]ar\s*aqui/i.test(txt)) {
          el.setAttribute('data-ps-hunt-btn', '1');
          return true;
        }
      }
      return false;
    });

    if (fallbackFound) {
      await page.locator('[data-ps-hunt-btn="1"]').first().click({ timeout: 2000 });
      await page.waitForTimeout(600);
      return true;
    }

    await page.waitForTimeout(100);
  }

  return false;
}

async function runHuntCheck(page, config = {}) {
  const currentRoute = await readCurrentRoute(page);

  const opened = await openHuntsModal(page);
  if (!opened) {
    throw new Error('Não consegui abrir a aba HUNTS. Verifique se o jogo está carregado.');
  }

  const filterRes = await ensureUncapturedFilterOn(page);
  if (!filterRes.ok) {
    await closeHuntsModal(page);
    throw new Error('Não encontrei o filtro "Só não capturados" na tela de HUNTS.');
  }

  await selectRegion(page, config.region || 'ATUAL');
  const uncapturedCards = await getUncapturedCards(page);

  if (uncapturedCards.length === 0) {
    await closeHuntsModal(page);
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
    await closeHuntsModal(page);
    return {
      action: 'waiting',
      currentRoute: currentRoute?.species || config.lastTarget || null,
      remaining: uncapturedCards.length,
    };
  }

  for (const card of uncapturedCards) {
    const clicked = await enterHuntOnCard(page, card.index);
    if (clicked) {
      if (await isHuntsModalOpen(page)) {
        await closeHuntsModal(page);
      }
      return {
        action: 'switched',
        target: card.name,
        previousRoute: currentRoute?.species || null,
        remaining: uncapturedCards.length,
      };
    }
  }

  await closeHuntsModal(page);
  throw new Error('Encontrei cartas não capturadas, mas não consegui clicar em "Caçar aqui".');
}

async function captureDomDebugSnapshot(page, accountId, logsDir = path.join(process.cwd(), 'logs')) {
  fs.mkdirSync(logsDir, { recursive: true });
  const currentRoute = await readCurrentRoute(page);
  const modalOpen = await isHuntsModalOpen(page);
  const filterInfo = await inspectFilterAndModal(page);

  const details = await page.evaluate(() => {
    const hud = document.getElementById('ps-autohunt-hud');
    const isVisible = (el) => {
      if (!el || (hud && hud.contains(el))) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const normalize = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

    const describeEl = (el) => {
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
    };

    let filterNode = null;
    for (const el of document.querySelectorAll('label, span, div, p, button')) {
      if (!isVisible(el)) continue;
      const txt = normalize(el.innerText || '');
      if (txt.includes('so nao capturados') && txt.length < 40) {
        filterNode = el;
        break;
      }
    }

    const regionNames = ['sazonais', 'kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'paldea'];
    const regionTabs = [];
    for (const el of document.querySelectorAll('button, [role="tab"], a')) {
      if (!isVisible(el)) continue;
      const txt = normalize(el.innerText || '');
      if (regionNames.some((r) => txt.startsWith(r))) {
        regionTabs.push((el.innerText || '').replace(/\s+/g, ' ').trim());
      }
    }

    const cardSnippets = [];
    for (const el of document.querySelectorAll('div, span, p')) {
      if (cardSnippets.length >= 5) break;
      if (!isVisible(el)) continue;
      if (normalize(el.innerText || '') === 'sigma project') {
        const card = el.parentElement?.parentElement || el.parentElement;
        if (card) {
          cardSnippets.push((card.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 160));
        }
      }
    }

    return {
      url: window.location.href,
      filterElement: describeEl(filterNode),
      filterParent: describeEl(filterNode?.parentElement),
      filterPrevSibling: describeEl(filterNode?.previousElementSibling),
      filterNextSibling: describeEl(filterNode?.nextElementSibling),
      regionTabs: Array.from(new Set(regionTabs)),
      cardSnippets,
    };
  });

  const snapshot = {
    timestamp: new Date().toISOString(),
    accountId,
    url: details.url,
    detectedRoute: currentRoute,
    modalOpen,
    filterInfo,
    ...details,
  };

  const outPath = path.join(logsDir, `debug-${accountId}.json`);
  fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2), 'utf8');
  return { outPath, snapshot };
}

module.exports = {
  normalizeText,
  readCurrentRoute,
  isHuntsModalOpen,
  openHuntsModal,
  closeHuntsModal,
  ensureUncapturedFilterOn,
  selectRegion,
  getUncapturedCards,
  enterHuntOnCard,
  runHuntCheck,
  captureDomDebugSnapshot,
};
