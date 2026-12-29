'use strict';

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const { getHudInitScript } = require('./hudScript');
const { runHuntCheck, captureDomDebugSnapshot } = require('./huntAutomation');

const GAME_URL = 'https://poke.sigmaproject.online/play';

function findChromeExecutable() {
  const candidates = [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env.LocalAppData || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

function nowTimeStr() {
  const d = new Date();
  return d.toLocaleTimeString('pt-BR', { hour12: false });
}

class AccountController {
  constructor(id, { baseDir = process.cwd(), onAllClosed } = {}) {
    this.id = id;
    this.label = `Conta ${id}`;
    this.baseDir = baseDir;
    this.profilesDir = path.join(baseDir, 'profiles');
    this.logsDir = path.join(baseDir, 'logs');
    this.profileDir = path.join(this.profilesDir, `conta-${id}`);
    this.configPath = path.join(this.profilesDir, `conta-${id}-config.json`);
    this.onAllClosed = onAllClosed;

    this.context = null;
    this.page = null;
    this.timer = null;
    this.isChecking = false;
    this.closed = false;

    this.config = this.loadConfig();
    this.state = {
      running: false,
      status: 'Pausado',
      statusType: 'paused',
      currentRoute: '-',
      remaining: '-',
      switches: 0,
      region: this.config.region,
      intervalSeconds: this.config.intervalSeconds,
      lastLog: 'Faça login se necessário e clique em Iniciar.',
      lastLogTime: nowTimeStr(),
      lastTarget: null,
    };
  }

  loadConfig() {
    const defaults = { region: 'ATUAL', intervalSeconds: 20 };
    try {
      if (fs.existsSync(this.configPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
        return {
          region: typeof parsed.region === 'string' && parsed.region ? parsed.region : 'ATUAL',
          intervalSeconds: Math.min(300, Math.max(5, Number(parsed.intervalSeconds) || 20)),
        };
      }
    } catch {
      // ignore invalid config file
    }
    return defaults;
  }

  saveConfig() {
    try {
      fs.mkdirSync(this.profilesDir, { recursive: true });
      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf8');
    } catch (err) {
      console.error(`[${this.label}] Erro ao salvar config:`, err.message);
    }
  }

  log(message) {
    const ts = nowTimeStr();
    this.state.lastLog = message;
    this.state.lastLogTime = ts;
    console.log(`[${ts}] [${this.label}] ${message}`);
  }

  async pushState() {
    if (!this.page || this.page.isClosed()) return;
    try {
      await this.page.evaluate((st) => {
        if (typeof window.__psBotRenderState === 'function') {
          window.__psBotRenderState(st);
        }
      }, {
        running: this.state.running,
        status: this.state.status,
        statusType: this.state.statusType,
        currentRoute: this.state.currentRoute,
        remaining: this.state.remaining,
        switches: this.state.switches,
        region: this.state.region,
        intervalSeconds: this.state.intervalSeconds,
        lastLog: this.state.lastLog,
        lastLogTime: this.state.lastLogTime,
      });
    } catch {
      // Page may be navigating
    }
  }

  async start() {
    fs.mkdirSync(this.profileDir, { recursive: true });
    fs.mkdirSync(this.logsDir, { recursive: true });

    const launchOptions = {
      headless: false,
      viewport: null,
      args: ['--no-first-run', '--no-default-browser-check'],
    };

    try {
      this.context = await chromium.launchPersistentContext(this.profileDir, {
        ...launchOptions,
        channel: 'chrome',
      });
    } catch (firstErr) {
      const chromePath = findChromeExecutable();
      if (!chromePath) {
        throw firstErr;
      }
      this.context = await chromium.launchPersistentContext(this.profileDir, {
        ...launchOptions,
        executablePath: chromePath,
      });
    }

    await this.context.addInitScript(getHudInitScript(this.label));

    await this.context.exposeFunction('__psBotStart', () => this.startBot());
    await this.context.exposeFunction('__psBotStop', () => this.stopBot());
    await this.context.exposeFunction('__psBotCheckNow', () => this.checkNow());
    await this.context.exposeFunction('__psBotUpdateConfig', (partial) => this.updateConfig(partial));
    await this.context.exposeFunction('__psBotDebug', () => this.runDebug());

    const pages = this.context.pages();
    this.page = pages.length > 0 ? pages[0] : await this.context.newPage();

    this.page.on('load', () => {
      this.pushState();
    });

    this.context.on('close', () => {
      this.closed = true;
      this.stopTimer();
      this.state.running = false;
      console.log(`[${this.label}] Janela fechada.`);
      if (typeof this.onAllClosed === 'function') {
        this.onAllClosed(this.id);
      }
    });

    await this.page.goto(GAME_URL, { waitUntil: 'domcontentloaded' }).catch((err) => {
      this.log(`Aviso ao abrir página: ${err.message}`);
    });

    await this.pushState();
    this.log('Janela pronta. Sessão isolada ativa.');
  }

  stopTimer() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  scheduleNextCheck() {
    this.stopTimer();
    if (!this.state.running || this.closed) return;
    const ms = Math.max(5, Number(this.config.intervalSeconds) || 20) * 1000;
    this.timer = setTimeout(() => {
      this.executeCheck();
    }, ms);
  }

  async startBot() {
    if (this.state.running) return;
    this.state.running = true;
    this.state.status = 'Aguardando captura';
    this.state.statusType = 'waiting';
    this.log(`Bot iniciado (intervalo ${this.config.intervalSeconds}s).`);
    await this.pushState();
    await this.executeCheck();
  }

  async stopBot() {
    this.state.running = false;
    this.stopTimer();
    this.state.status = 'Pausado';
    this.state.statusType = 'paused';
    this.log('Bot pausado.');
    await this.pushState();
  }

  async updateConfig(partial = {}) {
    if (typeof partial.region === 'string' && partial.region.trim()) {
      this.config.region = partial.region.trim();
      this.state.region = this.config.region;
    }
    if (partial.intervalSeconds !== undefined) {
      const clamped = Math.min(300, Math.max(5, Number(partial.intervalSeconds) || 20));
      this.config.intervalSeconds = clamped;
      this.state.intervalSeconds = clamped;
    }
    this.saveConfig();
    this.log(`Config: região=${this.config.region}, intervalo=${this.config.intervalSeconds}s.`);
    await this.pushState();
    if (this.state.running && !this.isChecking) {
      this.scheduleNextCheck();
    }
  }

  async checkNow() {
    if (this.isChecking) {
      this.log('Checagem já em andamento...');
      await this.pushState();
      return;
    }
    await this.executeCheck();
  }

  async runDebug() {
    if (!this.page || this.page.isClosed()) return;
    try {
      const { outPath } = await captureDomDebugSnapshot(this.page, `conta-${this.id}`, this.logsDir);
      const rel = path.relative(this.baseDir, outPath);
      this.log(`Debug salvo em ${rel}`);
    } catch (err) {
      this.log(`Erro no debug: ${err.message}`);
    }
    await this.pushState();
  }

  async executeCheck() {
    if (this.isChecking || this.closed || !this.page || this.page.isClosed()) {
      return;
    }
    this.isChecking = true;
    this.stopTimer();

    try {
      this.state.status = 'Checando hunts...';
      this.state.statusType = 'switching';
      await this.pushState();

      const result = await runHuntCheck(this.page, {
        region: this.config.region,
        lastTarget: this.state.lastTarget,
      });

      if (result.action === 'waiting') {
        this.state.currentRoute = result.currentRoute || this.state.currentRoute;
        this.state.remaining = result.remaining;
        this.state.status = this.state.running ? 'Aguardando captura' : 'Pausado';
        this.state.statusType = this.state.running ? 'waiting' : 'paused';
        this.log(`Ainda falta capturar: ${this.state.currentRoute} (${result.remaining} restantes).`);
      } else if (result.action === 'switched') {
        this.state.switches += 1;
        this.state.lastTarget = result.target;
        this.state.currentRoute = result.target;
        this.state.remaining = result.remaining;
        this.state.status = this.state.running ? 'Aguardando captura' : 'Hunt trocada';
        this.state.statusType = this.state.running ? 'waiting' : 'completed';
        this.log(`Nova hunt: ${result.target} (${result.remaining} não capturados).`);
      } else if (result.action === 'completed') {
        this.state.remaining = 0;
        this.state.running = false;
        this.state.status = 'Concluído';
        this.state.statusType = 'completed';
        this.log(result.message || 'Todos capturados nesta região!');
      }
    } catch (err) {
      this.state.status = 'Erro';
      this.state.statusType = 'error';
      this.log(err.message || 'Erro desconhecido ao checar hunts.');
    } finally {
      this.isChecking = false;
      await this.pushState();
      if (this.state.running && !this.closed) {
        this.scheduleNextCheck();
      }
    }
  }

  async close() {
    this.stopTimer();
    this.state.running = false;
    if (this.context && !this.closed) {
      this.closed = true;
      await this.context.close().catch(() => {});
    }
  }
}

module.exports = { AccountController, GAME_URL };
