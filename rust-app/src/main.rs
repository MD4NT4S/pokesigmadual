#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::HashSet;
use std::env;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use tao::{
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy},
    window::{Icon, WindowBuilder},
};
use tray_icon::{Icon as TrayIconImage, MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8;
use windows_core::Interface;
use wry::{
    dpi::{PhysicalPosition, PhysicalSize},
    MemoryUsageLevel, Rect, WebContext, WebView, WebViewBuilder, WebViewExtWindows,
};

const APP_VERSION: &str = "1.3.1";
const GAME_URL: &str = "https://poke.sigmaproject.online/play";
const UPDATE_CHECK_URL: &str = "https://api.github.com/repos/MD4NT4S/pokesigmadual/releases/latest";
const FALLBACK_CONTENT_JS: &str = include_str!("../../extension/content.js");
const ICON_64_RGBA: &[u8] = include_bytes!("../assets/icon-64.rgba");
const TOP_BAR_LOGICAL_HEIGHT: f64 = 46.0;
const DIVIDER_LOGICAL_WIDTH: f64 = 2.0;
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const TOPBAR_HTML: &str = r##"<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%; overflow: hidden;
    background: transparent;
    font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
    color: #e2e8f0;
    user-select: none;
  }
  .shell {
    width: 100%; height: 100%;
    display: flex; flex-direction: column;
    background: #060b14;
  }
  .topbar {
    height: 46px; flex-shrink: 0; width: 100%;
    background: linear-gradient(180deg, #0e1a30 0%, #091224 100%);
    border-bottom: 1px solid rgba(34, 211, 238, 0.32);
    box-shadow: 0 2px 14px rgba(0, 0, 0, 0.45);
    display: flex; align-items: center; justify-content: space-between;
    padding: 0 9px; gap: 5px;
  }
  .group { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .brand {
    display: flex; align-items: center; gap: 6px;
    margin-right: 2px; padding-right: 7px;
    border-right: 1px solid rgba(148, 163, 184, 0.18);
    flex-shrink: 0;
  }
  .brand-title {
    font-size: 11px; font-weight: 800; letter-spacing: 0.5px;
    background: linear-gradient(90deg, #67e8f9, #60a5fa);
    -webkit-background-clip: text; background-clip: text;
    color: transparent;
  }
  .ver {
    font-size: 9px; font-weight: 700; color: #67e8f9;
    background: rgba(14, 116, 144, 0.3);
    border: 1px solid rgba(34, 211, 238, 0.38);
    border-radius: 999px; padding: 1px 5px;
  }
  .acc-pill {
    display: flex; align-items: center; gap: 5px;
    font-size: 11px; font-weight: 700;
    padding: 3px 8px; border-radius: 7px;
    border: 1px solid rgba(34, 211, 238, 0.35);
    background: rgba(14, 116, 144, 0.18);
    color: #cffafe; flex-shrink: 0;
    cursor: pointer; max-width: 118px;
  }
  .acc-pill span.acc-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .acc-pill.c2 {
    border-color: rgba(167, 139, 250, 0.42);
    background: rgba(109, 40, 217, 0.2);
    color: #ede9fe;
  }
  .acc-dot {
    width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0;
    background: #22d3ee; box-shadow: 0 0 8px #22d3ee;
  }
  .acc-pill.c2 .acc-dot { background: #a78bfa; box-shadow: 0 0 8px #a78bfa; }
  .live-badge {
    font-size: 10px; font-weight: 600; color: #94a3b8;
    background: rgba(15, 23, 42, 0.8);
    border: 1px solid rgba(148, 163, 184, 0.2);
    border-radius: 6px; padding: 3px 6px;
    max-width: 116px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    display: none;
  }
  .live-badge.show { display: inline-block; }
  .live-badge.active { color: #67e8f9; border-color: rgba(34, 211, 238, 0.45); }
  .cluster {
    display: flex; align-items: center; gap: 1px;
    background: rgba(15, 23, 42, 0.78);
    border: 1px solid rgba(148, 163, 184, 0.2);
    border-radius: 7px; padding: 2px; flex-shrink: 0;
  }
  .ratio-wrap {
    display: flex; align-items: center; gap: 3px;
    padding: 0 5px; height: 28px;
    background: rgba(15, 23, 42, 0.78);
    border: 1px solid rgba(148, 163, 184, 0.2);
    border-radius: 7px;
  }
  .ratio-wrap.hidden { display: none; }
  .ratio-wrap input[type="range"] { width: 48px; height: 4px; accent-color: #22d3ee; cursor: pointer; }
  .ratio-label { font-size: 9.5px; color: #94a3b8; font-variant-numeric: tabular-nums; min-width: 32px; text-align: center; }
  button {
    background: transparent; color: #cbd5e1;
    border: 1px solid transparent; border-radius: 5px;
    height: 24px; padding: 0 6px;
    font-size: 11px; font-weight: 600;
    cursor: pointer; transition: all 0.13s ease;
    display: inline-flex; align-items: center; justify-content: center; gap: 3px;
    flex-shrink: 0;
  }
  button:hover { background: rgba(51, 65, 85, 0.85); color: #f8fafc; }
  button.icon { padding: 0 5px; min-width: 23px; font-size: 11.5px; }
  button.active {
    background: linear-gradient(135deg, #0891b2 0%, #2563eb 100%);
    border-color: rgba(103, 232, 249, 0.55);
    color: #ffffff;
    box-shadow: 0 0 12px rgba(34, 211, 238, 0.24);
  }
  button.muted {
    background: rgba(185, 28, 28, 0.35);
    border-color: rgba(248, 113, 113, 0.55);
    color: #fecaca;
  }
  button.summary-pill {
    background: rgba(15, 23, 42, 0.86);
    border: 1px solid rgba(250, 204, 21, 0.35);
    color: #fef08a;
    height: 28px; padding: 0 8px; border-radius: 7px;
    font-size: 10.5px; font-weight: 700;
  }
  button.summary-pill:hover { border-color: #facc15; background: rgba(113, 63, 18, 0.3); }
  button.feedback-btn {
    background: rgba(14, 116, 144, 0.22);
    border: 1px solid rgba(34, 211, 238, 0.38);
    color: #a5f3fc;
    height: 28px; padding: 0 8px; border-radius: 7px;
  }
  button.feedback-btn:hover { background: rgba(14, 116, 144, 0.42); border-color: #22d3ee; color: #fff; }
  button.update-pill {
    display: none;
    background: rgba(22, 163, 74, 0.28);
    border: 1px solid rgba(74, 222, 128, 0.65);
    color: #86efac;
    height: 28px; padding: 0 9px; border-radius: 7px;
    font-weight: 700;
  }
  button.update-pill.show { display: inline-flex; }
  button.update-pill:disabled { opacity: 0.7; cursor: wait; }
  .zoom-val { min-width: 35px; font-variant-numeric: tabular-nums; font-size: 10.5px; }

  .modal-backdrop {
    display: none; flex: 1; width: 100%;
    align-items: center; justify-content: center;
    background: radial-gradient(circle at 50% 30%, rgba(14, 116, 144, 0.22), rgba(6, 11, 20, 0.96) 65%);
    padding: 20px;
  }
  .modal-backdrop.open { display: flex; }
  .modal-card {
    width: 100%; max-width: 480px;
    background: linear-gradient(165deg, #0e1a30 0%, #091121 100%);
    border: 1px solid rgba(34, 211, 238, 0.45);
    border-radius: 16px;
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(56, 189, 248, 0.1) inset;
    padding: 20px 22px;
    display: flex; flex-direction: column; gap: 13px;
    user-select: text;
  }
  .modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  .modal-title { font-size: 16px; font-weight: 800; color: #f8fafc; }
  .modal-sub { font-size: 12px; color: #94a3b8; margin-top: 2px; }
  .modal-close {
    background: rgba(30, 41, 59, 0.9); border: 1px solid rgba(148, 163, 184, 0.25);
    color: #cbd5e1; width: 28px; height: 28px; border-radius: 7px; padding: 0; font-size: 14px;
  }
  .cat-row { display: flex; gap: 6px; }
  .cat-pill {
    flex: 1; height: 30px; border-radius: 8px;
    background: rgba(15, 23, 42, 0.85);
    border: 1px solid rgba(148, 163, 184, 0.22);
    color: #cbd5e1; font-size: 12px; font-weight: 600;
  }
  .cat-pill.active { background: rgba(14, 116, 144, 0.45); border-color: #22d3ee; color: #fff; }
  .field { display: flex; flex-direction: column; gap: 5px; font-size: 11px; font-weight: 600; color: #94a3b8; }
  .field input, .field textarea {
    width: 100%; background: rgba(6, 11, 22, 0.92);
    border: 1px solid rgba(56, 189, 248, 0.28);
    border-radius: 8px; color: #f8fafc;
    padding: 9px 11px; font-size: 12.5px; font-family: inherit;
    outline: none; resize: vertical;
  }
  .field input:focus, .field textarea:focus { border-color: #22d3ee; box-shadow: 0 0 0 2px rgba(34, 211, 238, 0.18); }
  .field textarea { min-height: 110px; }
  .modal-actions { display: flex; gap: 8px; }
  .btn-primary {
    flex: 1; height: 36px; border-radius: 8px;
    background: linear-gradient(135deg, #0891b2 0%, #2563eb 100%);
    border: 1px solid rgba(103, 232, 249, 0.55);
    color: #fff; font-size: 12.5px; font-weight: 700;
  }
  .btn-primary:hover { filter: brightness(1.12); background: linear-gradient(135deg, #0891b2 0%, #2563eb 100%); }
  .btn-primary:disabled { opacity: 0.55; cursor: wait; }
  .btn-ghost {
    height: 30px; padding: 0 10px; border-radius: 7px;
    background: rgba(30, 41, 59, 0.9);
    border: 1px solid rgba(148, 163, 184, 0.28);
    color: #cbd5e1; font-size: 11px; font-weight: 600;
  }
  .modal-status { font-size: 11.5px; border-radius: 8px; padding: 8px 10px; display: none; line-height: 1.35; }
  .modal-status.show { display: block; }
  .modal-status.ok { background: rgba(22, 163, 74, 0.18); border: 1px solid rgba(74, 222, 128, 0.45); color: #86efac; }
  .modal-status.err { background: rgba(220, 38, 38, 0.18); border: 1px solid rgba(248, 113, 113, 0.45); color: #fca5a5; }
  .modal-note { font-size: 10.5px; color: #64748b; text-align: center; }

  .stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .stat-box {
    background: rgba(6, 11, 22, 0.85);
    border: 1px solid rgba(56, 189, 248, 0.2);
    border-radius: 9px; padding: 9px 10px;
  }
  .stat-box span { display: block; font-size: 10px; color: #94a3b8; font-weight: 600; text-transform: uppercase; }
  .stat-box strong { display: block; font-size: 15px; color: #f8fafc; margin-top: 2px; }
  .shiny-list {
    max-height: 185px; overflow-y: auto;
    display: flex; flex-direction: column; gap: 5px;
    background: rgba(6, 11, 22, 0.8);
    border: 1px solid rgba(250, 204, 21, 0.2);
    border-radius: 9px; padding: 8px;
  }
  .shiny-row {
    display: flex; justify-content: space-between; gap: 8px;
    font-size: 11px; color: #e2e8f0;
    padding: 4px 6px; border-radius: 6px;
    background: rgba(250, 204, 21, 0.08);
  }
  .shiny-row small { color: #94a3b8; flex-shrink: 0; }
</style>
</head>
<body>
  <div class="shell">
    <div class="topbar">
      <div class="group">
        <div class="brand">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="10" fill="#091326" stroke="#22d3ee" stroke-width="2"/>
            <path d="M2 12h20" stroke="#22d3ee" stroke-width="2"/>
            <path d="M3 8.5A9.5 9.5 0 0 1 21 8.5" stroke="#38bdf8" stroke-width="2.4" stroke-linecap="round"/>
            <circle cx="12" cy="12" r="3.6" fill="#091326" stroke="#22d3ee" stroke-width="2"/>
            <circle cx="12" cy="12" r="1.5" fill="#e0f2fe"/>
          </svg>
          <span class="brand-title">POKE SIGMA</span>
          <span class="ver">v1.3.1</span>
        </div>

        <span class="acc-pill" id="pill-1" title="Duplo clique para renomear Conta 1"><span class="acc-dot"></span><span class="acc-name" id="name-1">Conta 1</span></span>
        <span class="live-badge" id="status-1"></span>
        <div class="cluster">
          <button type="button" class="icon" data-cmd="reload:1" title="Recarregar Conta 1">↻</button>
          <button type="button" class="icon" id="mute-1" data-cmd="mute:1" title="Mutar Conta 1">🔊</button>
        </div>
        <div class="cluster">
          <button type="button" class="icon" data-cmd="zoom:1:out" title="Diminuir zoom Conta 1">−</button>
          <button type="button" class="zoom-val" id="zoom-1" data-cmd="zoom:1:reset" title="Resetar zoom Conta 1">100%</button>
          <button type="button" class="icon" data-cmd="zoom:1:in" title="Aumentar zoom Conta 1">+</button>
        </div>
      </div>

      <div class="group">
        <div class="cluster">
          <button type="button" data-layout="split" class="active" title="50/50 (Ctrl+0)">50/50</button>
          <button type="button" data-layout="left" title="Só Conta 1 (Ctrl+1)">C1</button>
          <button type="button" data-layout="right" title="Só Conta 2 (Ctrl+2)">C2</button>
        </div>
        <div class="ratio-wrap" id="ratio-wrap" title="Ajustar divisão (duplo clique para 50/50)">
          <input type="range" id="split-slider" min="25" max="75" value="50" />
          <span class="ratio-label" id="ratio-label">50/50</span>
        </div>
        <div class="cluster">
          <button type="button" class="icon" id="mute-all" data-cmd="mute:all" title="Mutar todas (Ctrl+Shift+M)">🔇</button>
          <button type="button" class="icon" id="hud-btn" data-cmd="hud:toggle" title="Modo Limpo — ocultar HUDs (Ctrl+Shift+H)">👁</button>
          <button type="button" class="icon" id="pin-btn" data-cmd="pin:toggle" title="Sempre no topo">📌</button>
          <button type="button" class="icon" data-cmd="tray:hide" title="Minimizar para a bandeja (economia de RAM)">🗕</button>
        </div>
        <button type="button" class="summary-pill" id="open-summary" title="Resumo combinado e registro de Shinies">✨ <span id="shiny-count">0</span></button>
        <button type="button" class="feedback-btn" id="open-feedback" title="Enviar sugestão ou ajuste">✉</button>
        <button type="button" class="update-pill" id="update-btn" title="Clique para atualizar automaticamente">⬆ Update</button>
      </div>

      <div class="group">
        <div class="cluster">
          <button type="button" class="icon" data-cmd="zoom:2:out" title="Diminuir zoom Conta 2">−</button>
          <button type="button" class="zoom-val" id="zoom-2" data-cmd="zoom:2:reset" title="Resetar zoom Conta 2">100%</button>
          <button type="button" class="icon" data-cmd="zoom:2:in" title="Aumentar zoom Conta 2">+</button>
        </div>
        <div class="cluster">
          <button type="button" class="icon" id="mute-2" data-cmd="mute:2" title="Mutar Conta 2">🔊</button>
          <button type="button" class="icon" data-cmd="reload:2" title="Recarregar Conta 2">↻</button>
        </div>
        <span class="live-badge" id="status-2"></span>
        <span class="acc-pill c2" id="pill-2" title="Duplo clique para renomear Conta 2"><span class="acc-dot"></span><span class="acc-name" id="name-2">Conta 2</span></span>
      </div>
    </div>

    <!-- Feedback Modal -->
    <div class="modal-backdrop" id="feedback-modal">
      <div class="modal-card">
        <div class="modal-head">
          <div>
            <div class="modal-title">Enviar Sugestão ou Ajuste</div>
            <div class="modal-sub">Sua mensagem vai direto para o desenvolvedor.</div>
          </div>
          <button type="button" class="modal-close" id="close-feedback" title="Fechar">✕</button>
        </div>
        <div class="cat-row">
          <button type="button" class="cat-pill active" data-cat="Sugestão">💡 Sugestão</button>
          <button type="button" class="cat-pill" data-cat="Ajuste">🔧 Ajuste</button>
          <button type="button" class="cat-pill" data-cat="Bug">🐞 Bug</button>
        </div>
        <label class="field">
          Seu nome ou nick (opcional)
          <input type="text" id="fb-nick" maxlength="60" placeholder="Ex.: SeuNick" />
        </label>
        <label class="field">
          Mensagem
          <textarea id="fb-msg" maxlength="1500" placeholder="Descreva a melhoria, ajuste ou bug que você encontrou..."></textarea>
        </label>
        <div class="modal-status" id="fb-status"></div>
        <div class="modal-actions">
          <button type="button" class="btn-primary" id="fb-send">Enviar agora</button>
        </div>
        <div class="modal-note">Anti-spam ativo (máx. 3 por 24h) · nenhum dado da conta é enviado.</div>
      </div>
    </div>

    <!-- Summary & Shinies Modal -->
    <div class="modal-backdrop" id="summary-modal">
      <div class="modal-card">
        <div class="modal-head">
          <div>
            <div class="modal-title">Resumo das 2 Contas &amp; Shinies</div>
            <div class="modal-sub" id="sum-uptime">Sessão ativa: 00:00</div>
          </div>
          <button type="button" class="modal-close" id="close-summary" title="Fechar">✕</button>
        </div>
        <div class="stats-grid">
          <div class="stat-box"><span>Total XP / H</span><strong id="sum-xph">-</strong></div>
          <div class="stat-box"><span>Total Gold / H</span><strong id="sum-goldh">-</strong></div>
          <div class="stat-box"><span>Shinies</span><strong id="sum-shinies">0</strong></div>
        </div>
        <div style="font-size:11px;color:#94a3b8;line-height:1.5;">
          <div><strong style="color:#67e8f9;" id="sum-n1">Conta 1</strong>: <span id="sum-s1">-</span></div>
          <div><strong style="color:#c4b5fd;" id="sum-n2">Conta 2</strong>: <span id="sum-s2">-</span></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:11px;font-weight:700;color:#fef08a;">✨ Registro de Shinies</span>
          <button type="button" class="btn-ghost" id="clear-shinies">Limpar log</button>
        </div>
        <div class="shiny-list" id="shiny-list"><span style="color:#64748b;font-size:11px;">Nenhum Shiny registrado ainda.</span></div>
        <div class="modal-note">Atalhos: Ctrl+0 (50/50) · Ctrl+1 (C1) · Ctrl+2 (C2) · Ctrl+Shift+M (Mutar) · Ctrl+Shift+H (Modo Limpo)</div>
      </div>
    </div>

    <!-- Rename Account Modal -->
    <div class="modal-backdrop" id="rename-modal">
      <div class="modal-card" style="max-width:380px;">
        <div class="modal-head">
          <div>
            <div class="modal-title" id="rn-title">Renomear Conta 1</div>
            <div class="modal-sub">Escolha um nome personalizado ou volte ao nick automático do jogo.</div>
          </div>
          <button type="button" class="modal-close" id="close-rename" title="Fechar">✕</button>
        </div>
        <label class="field">
          Nome exibido na barra
          <input type="text" id="rn-input" maxlength="20" placeholder="Ex.: MeuNick" />
        </label>
        <div class="modal-actions">
          <button type="button" class="btn-ghost" id="rn-auto" style="height:36px;">Usar automático</button>
          <button type="button" class="btn-primary" id="rn-save">Salvar</button>
        </div>
      </div>
    </div>
  </div>

  <script>
    function send(msg) {
      if (window.ipc && typeof window.ipc.postMessage === 'function') {
        window.ipc.postMessage(msg);
      }
    }

    function fmtXp(v) {
      if (!v) return '-';
      if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M/h';
      if (v >= 1e3) return (v / 1e3).toFixed(1) + 'k/h';
      return v + '/h';
    }
    function fmtGold(v) {
      if (!v) return '-';
      const sign = v < 0 ? '-' : '';
      const abs = Math.abs(v);
      if (abs >= 1e6) return sign + (abs / 1e6).toFixed(2) + 'M$/h';
      if (abs >= 1e3) return sign + (abs / 1e3).toFixed(1) + 'k$/h';
      return sign + abs + '$/h';
    }

    document.querySelectorAll('[data-cmd]').forEach((btn) => {
      btn.addEventListener('click', () => send(btn.getAttribute('data-cmd')));
    });

    const layoutBtns = Array.from(document.querySelectorAll('[data-layout]'));
    const ratioWrap = document.getElementById('ratio-wrap');
    const splitSlider = document.getElementById('split-slider');
    const ratioLabel = document.getElementById('ratio-label');

    function setActiveLayoutBtn(mode) {
      layoutBtns.forEach((b) => b.classList.toggle('active', b.getAttribute('data-layout') === mode));
      ratioWrap.classList.toggle('hidden', mode !== 'split');
    }

    layoutBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-layout');
        setActiveLayoutBtn(mode);
        send('layout:' + mode);
      });
    });

    splitSlider.addEventListener('input', () => {
      const pct = Number(splitSlider.value) || 50;
      ratioLabel.textContent = pct + '/' + (100 - pct);
      send('ratio:' + pct);
    });
    ratioWrap.addEventListener('dblclick', () => {
      splitSlider.value = '50';
      ratioLabel.textContent = '50/50';
      send('ratio:50');
    });

    // Double-click account pills to rename (in-app modal)
    let rnAccountId = 1;
    function openRenameModal(id) {
      rnAccountId = id === 2 ? 2 : 1;
      document.getElementById('rn-title').textContent = 'Renomear Conta ' + rnAccountId;
      const input = document.getElementById('rn-input');
      const custom = rnAccountId === 1 ? customName1 : customName2;
      input.value = custom || accData[rnAccountId].trainer || '';
      openModal(rnModal);
      setTimeout(() => { input.focus(); input.select(); }, 60);
    }
    [1, 2].forEach((id) => {
      document.getElementById('pill-' + id).addEventListener('dblclick', () => openRenameModal(id));
    });

    const accData = {
      1: { name: 'Conta 1', trainer: '', badge: '', xp: 0, gold: 0, active: false },
      2: { name: 'Conta 2', trainer: '', badge: '', xp: 0, gold: 0, active: false },
    };
    let customName1 = '';
    let customName2 = '';

    function refreshNames() {
      const n1 = customName1 || accData[1].trainer || 'Conta 1';
      const n2 = customName2 || accData[2].trainer || 'Conta 2';
      document.getElementById('name-1').textContent = n1;
      document.getElementById('name-2').textContent = n2;
      document.getElementById('sum-n1').textContent = n1;
      document.getElementById('sum-n2').textContent = n2;
    }

    function refreshCombinedSummary() {
      const totalXp = (accData[1].xp || 0) + (accData[2].xp || 0);
      const totalGold = (accData[1].gold || 0) + (accData[2].gold || 0);
      document.getElementById('sum-xph').textContent = fmtXp(totalXp);
      document.getElementById('sum-goldh').textContent = fmtGold(totalGold);
      document.getElementById('sum-s1').textContent = (accData[1].badge || '-') + (accData[1].xp ? ' · ' + fmtXp(accData[1].xp) : '');
      document.getElementById('sum-s2').textContent = (accData[2].badge || '-') + (accData[2].xp ? ' · ' + fmtXp(accData[2].xp) : '');
    }

    window.__psUpdateTopbar = (st) => {
      if (!st) return;
      if (st.layout) setActiveLayoutBtn(st.layout);
      if (typeof st.splitPct === 'number') {
        splitSlider.value = String(st.splitPct);
        ratioLabel.textContent = st.splitPct + '/' + (100 - st.splitPct);
      }
      if (typeof st.alwaysOnTop === 'boolean') {
        document.getElementById('pin-btn').classList.toggle('active', st.alwaysOnTop);
      }
      if (typeof st.hudHidden === 'boolean') {
        const hb = document.getElementById('hud-btn');
        hb.classList.toggle('active', st.hudHidden);
        hb.textContent = st.hudHidden ? '🙈' : '👁';
      }
      if (typeof st.name1 === 'string') customName1 = st.name1;
      if (typeof st.name2 === 'string') customName2 = st.name2;
      refreshNames();

      if (typeof st.zoom1 === 'number') document.getElementById('zoom-1').textContent = Math.round(st.zoom1 * 100) + '%';
      if (typeof st.zoom2 === 'number') document.getElementById('zoom-2').textContent = Math.round(st.zoom2 * 100) + '%';
      if (typeof st.muted1 === 'boolean') {
        const b1 = document.getElementById('mute-1');
        b1.textContent = st.muted1 ? '🔇' : '🔊';
        b1.classList.toggle('muted', st.muted1);
      }
      if (typeof st.muted2 === 'boolean') {
        const b2 = document.getElementById('mute-2');
        b2.textContent = st.muted2 ? '🔇' : '🔊';
        b2.classList.toggle('muted', st.muted2);
      }
      if (typeof st.muted1 === 'boolean' && typeof st.muted2 === 'boolean') {
        document.getElementById('mute-all').classList.toggle('muted', st.muted1 && st.muted2);
      }
    };

    window.__psSetAccountStatus = (id, trainer, badge, active, xp, gold) => {
      const slot = id === 2 ? 2 : 1;
      accData[slot].trainer = trainer || accData[slot].trainer;
      accData[slot].badge = badge || '';
      accData[slot].active = Boolean(active);
      accData[slot].xp = Number(xp) || 0;
      accData[slot].gold = Number(gold) || 0;
      refreshNames();
      refreshCombinedSummary();

      const el = document.getElementById('status-' + slot);
      if (badge) {
        el.textContent = badge;
        el.title = badge;
        el.classList.add('show');
        el.classList.toggle('active', Boolean(active));
      } else {
        el.classList.remove('show', 'active');
      }
    };

    window.__psSetShinies = (count, items, uptimeStr) => {
      document.getElementById('shiny-count').textContent = String(count || 0);
      document.getElementById('sum-shinies').textContent = String(count || 0);
      if (uptimeStr) document.getElementById('sum-uptime').textContent = 'Sessão ativa: ' + uptimeStr;
      const list = document.getElementById('shiny-list');
      if (!Array.isArray(items) || items.length === 0) {
        list.innerHTML = '<span style="color:#64748b;font-size:11px;">Nenhum Shiny registrado ainda.</span>';
      } else {
        list.innerHTML = items.map((line) => {
          const safe = String(line).replace(/[<>&]/g, '');
          return '<div class="shiny-row"><span>' + safe + '</span></div>';
        }).join('');
      }
    };

    // 1-click Auto-Updater UI
    const updateBtn = document.getElementById('update-btn');
    window.__psShowUpdate = (tag) => {
      updateBtn.textContent = '⬆ ' + tag;
      updateBtn.classList.add('show');
    };
    window.__psUpdateStatus = (text, busy) => {
      updateBtn.textContent = text;
      updateBtn.disabled = Boolean(busy);
      updateBtn.classList.add('show');
    };
    updateBtn.addEventListener('click', () => {
      updateBtn.disabled = true;
      updateBtn.textContent = '⏳ Baixando...';
      send('update:start');
    });

    window.__psPlayChime = () => {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        const playTone = (freq, start, dur) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
          gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + start);
          osc.stop(ctx.currentTime + start + dur);
        };
        playTone(587.33, 0, 0.14);
        playTone(880.0, 0.12, 0.24);
      } catch {}
    };

    // --- Modals ---
    const fbModal = document.getElementById('feedback-modal');
    const sumModal = document.getElementById('summary-modal');
    const rnModal = document.getElementById('rename-modal');
    const rnInput = document.getElementById('rn-input');

    function closeAllModals() {
      fbModal.classList.remove('open');
      sumModal.classList.remove('open');
      rnModal.classList.remove('open');
      send('modal:close');
    }
    function openModal(el) {
      fbModal.classList.remove('open');
      sumModal.classList.remove('open');
      rnModal.classList.remove('open');
      el.classList.add('open');
      send('modal:open');
    }

    function saveRename() {
      send('rename:' + rnAccountId + ':' + rnInput.value.trim().slice(0, 20));
      closeAllModals();
    }

    document.getElementById('open-feedback').addEventListener('click', () => {
      if (fbModal.classList.contains('open')) closeAllModals();
      else {
        clearStatus();
        openModal(fbModal);
        setTimeout(() => document.getElementById('fb-msg').focus(), 60);
      }
    });
    document.getElementById('open-summary').addEventListener('click', () => {
      if (sumModal.classList.contains('open')) closeAllModals();
      else {
        send('shinies:refresh');
        openModal(sumModal);
      }
    });
    document.getElementById('close-feedback').addEventListener('click', closeAllModals);
    document.getElementById('close-summary').addEventListener('click', closeAllModals);
    document.getElementById('close-rename').addEventListener('click', closeAllModals);
    document.getElementById('rn-save').addEventListener('click', saveRename);
    document.getElementById('rn-auto').addEventListener('click', () => {
      send('rename:' + rnAccountId + ':');
      closeAllModals();
    });
    rnInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveRename();
      }
    });
    document.getElementById('clear-shinies').addEventListener('click', () => send('shinies:clear'));
    [fbModal, sumModal, rnModal].forEach((m) => {
      m.addEventListener('click', (e) => { if (e.target === m) closeAllModals(); });
    });

    // Global shortcuts inside topbar too
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && (fbModal.classList.contains('open') || sumModal.classList.contains('open') || rnModal.classList.contains('open'))) {
        closeAllModals();
        return;
      }
      if (!e.ctrlKey || e.altKey) return;
      if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) return;
      if (!e.shiftKey && e.key === '0') { e.preventDefault(); send('layout:split'); }
      else if (!e.shiftKey && e.key === '1') { e.preventDefault(); send('layout:left'); }
      else if (!e.shiftKey && e.key === '2') { e.preventDefault(); send('layout:right'); }
      else if (e.shiftKey && e.key.toLowerCase() === 'm') { e.preventDefault(); send('mute:all'); }
      else if (e.shiftKey && e.key.toLowerCase() === 'h') { e.preventDefault(); send('hud:toggle'); }
    });

    // Feedback form
    const fbNick = document.getElementById('fb-nick');
    const fbMsg = document.getElementById('fb-msg');
    const fbStatus = document.getElementById('fb-status');
    const fbSend = document.getElementById('fb-send');
    let selectedCat = 'Sugestão';

    function showStatus(text, isOk) {
      fbStatus.textContent = text;
      fbStatus.className = 'modal-status show ' + (isOk ? 'ok' : 'err');
    }
    function clearStatus() {
      fbStatus.className = 'modal-status';
      fbStatus.textContent = '';
    }

    const catBtns = Array.from(document.querySelectorAll('.cat-pill'));
    catBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCat = btn.getAttribute('data-cat');
        catBtns.forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    window.__psFeedbackDone = (ok, message) => {
      fbSend.disabled = false;
      fbSend.textContent = 'Enviar agora';
      showStatus(message || (ok ? 'Enviado com sucesso!' : 'Falha ao enviar.'), Boolean(ok));
      if (ok) fbMsg.value = '';
    };

    fbSend.addEventListener('click', () => {
      const msg = fbMsg.value.trim();
      const nick = fbNick.value.trim() || 'Não informado';
      if (msg.length < 10) {
        showStatus('Escreva pelo menos 10 caracteres descrevendo a sugestão ou bug.', false);
        return;
      }
      fbSend.disabled = true;
      fbSend.textContent = 'Enviando...';
      clearStatus();
      send('feedback:' + JSON.stringify({ categoria: selectedCat, nick, message: msg }));
    });
  </script>
</body>
</html>
"##;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum LayoutMode {
    Split,
    Left,
    Right,
}

impl LayoutMode {
    fn as_str(&self) -> &'static str {
        match self {
            LayoutMode::Split => "split",
            LayoutMode::Left => "left",
            LayoutMode::Right => "right",
        }
    }

    fn from_str(s: &str) -> Self {
        match s.trim() {
            "left" => LayoutMode::Left,
            "right" => LayoutMode::Right,
            _ => LayoutMode::Split,
        }
    }
}

#[derive(Debug, Clone, Copy)]
enum ZoomAction {
    In,
    Out,
    Reset,
}

#[derive(Debug, Clone)]
enum UserEvent {
    Reload(u8),
    Zoom(u8, ZoomAction),
    ToggleMute(u8),
    ToggleMuteAll,
    ToggleHudHidden,
    ToggleAlwaysOnTop,
    HideToTray,
    RestoreFromTray,
    RenameAccount(u8, String),
    SetLayout(LayoutMode),
    SetSplitRatio(u32),
    SetModalOpen(bool),
    SendFeedback(String),
    FeedbackResult(bool, String),
    AccountStatus(u8, String),
    RecordShiny(u8, String),
    RefreshShinies,
    ClearShinies,
    Notify(u8, String, String),
    UpdateAvailable(String, String, String), // tag, html_url, exe_download_url
    StartUpdate,
    UpdateStatus(String, bool, bool), // text, busy, exit_now
}

struct UiPrefs {
    layout: LayoutMode,
    split_pct: u32,
    always_on_top: bool,
    hud_hidden: bool,
    name1: String,
    name2: String,
    zoom1: f64,
    zoom2: f64,
    muted1: bool,
    muted2: bool,
}

impl Default for UiPrefs {
    fn default() -> Self {
        Self {
            layout: LayoutMode::Split,
            split_pct: 50,
            always_on_top: false,
            hud_hidden: false,
            name1: String::new(),
            name2: String::new(),
            zoom1: 1.0,
            zoom2: 1.0,
            muted1: false,
            muted2: false,
        }
    }
}

fn find_dev_root() -> Option<PathBuf> {
    if let Ok(exe) = env::current_exe() {
        let mut cur: Option<&Path> = exe.parent();
        for _ in 0..5 {
            if let Some(dir) = cur {
                if dir.join("extension").join("content.js").exists() {
                    return Some(dir.to_path_buf());
                }
                cur = dir.parent();
            }
        }
    }
    if let Ok(cwd) = env::current_dir() {
        if cwd.join("extension").join("content.js").exists() {
            return Some(cwd);
        }
    }
    None
}

fn resolve_data_base(dev_root: Option<&Path>) -> PathBuf {
    if let Some(root) = dev_root {
        return root.join("profiles");
    }
    let local = env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(env::temp_dir);
    local.join("PokeSigmaDual").join("profiles")
}

fn load_prefs(path: &Path) -> UiPrefs {
    let mut prefs = UiPrefs::default();
    if let Ok(content) = fs::read_to_string(path) {
        for line in content.lines() {
            if let Some((k, v)) = line.split_once('=') {
                match k.trim() {
                    "layout" => prefs.layout = LayoutMode::from_str(v),
                    "split_pct" => {
                        if let Ok(p) = v.trim().parse::<u32>() {
                            prefs.split_pct = p.clamp(25, 75);
                        }
                    }
                    "always_on_top" => prefs.always_on_top = v.trim() == "1" || v.trim().eq_ignore_ascii_case("true"),
                    "hud_hidden" => prefs.hud_hidden = v.trim() == "1" || v.trim().eq_ignore_ascii_case("true"),
                    "name1" => prefs.name1 = v.trim().chars().take(20).collect(),
                    "name2" => prefs.name2 = v.trim().chars().take(20).collect(),
                    "zoom1" => {
                        if let Ok(z) = v.trim().parse::<f64>() {
                            prefs.zoom1 = z.clamp(0.5, 1.5);
                        }
                    }
                    "zoom2" => {
                        if let Ok(z) = v.trim().parse::<f64>() {
                            prefs.zoom2 = z.clamp(0.5, 1.5);
                        }
                    }
                    "muted1" => prefs.muted1 = v.trim() == "1" || v.trim().eq_ignore_ascii_case("true"),
                    "muted2" => prefs.muted2 = v.trim() == "1" || v.trim().eq_ignore_ascii_case("true"),
                    _ => {}
                }
            }
        }
    }
    prefs
}

fn save_prefs(path: &Path, prefs: &UiPrefs) {
    let data = format!(
        "layout={}\nsplit_pct={}\nalways_on_top={}\nhud_hidden={}\nname1={}\nname2={}\nzoom1={:.1}\nzoom2={:.1}\nmuted1={}\nmuted2={}\n",
        prefs.layout.as_str(),
        prefs.split_pct,
        if prefs.always_on_top { 1 } else { 0 },
        if prefs.hud_hidden { 1 } else { 0 },
        prefs.name1.replace(['\n', '\r'], ""),
        prefs.name2.replace(['\n', '\r'], ""),
        prefs.zoom1,
        prefs.zoom2,
        if prefs.muted1 { 1 } else { 0 },
        if prefs.muted2 { 1 } else { 0 }
    );
    let _ = fs::write(path, data);
}

fn load_inject_script(dev_root: Option<&Path>) -> String {
    let raw = dev_root
        .and_then(|r| fs::read_to_string(r.join("extension").join("content.js")).ok())
        .unwrap_or_else(|| FALLBACK_CONTENT_JS.to_string());
    format!(
        "(() => {{\n  if (location.href.startsWith('https://poke.sigmaproject.online/') && !window.__psAutoHuntApi) {{\n{}\n  }}\n}})();",
        raw
    )
}

fn make_rect(x: i32, y: i32, width: u32, height: u32) -> Rect {
    Rect {
        position: PhysicalPosition::new(x, y).into(),
        size: PhysicalSize::new(width, height).into(),
    }
}

fn js_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 8);
    for ch in s.chars() {
        match ch {
            '\\' => out.push_str("\\\\"),
            '\'' => out.push_str("\\'"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            c => out.push(c),
        }
    }
    out
}

fn json_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 8);
    for ch in s.chars() {
        match ch {
            '\\' => out.push_str("\\\\"),
            '"' => out.push_str("\\\""),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if c.is_control() => {}
            c => out.push(c),
        }
    }
    out
}

fn ps_escape(s: &str) -> String {
    s.replace('\'', "''")
}

fn sync_topbar_ui(topbar: &WebView, prefs: &UiPrefs) {
    let js = format!(
        "window.__psUpdateTopbar && window.__psUpdateTopbar({{layout:'{}',splitPct:{},alwaysOnTop:{},hudHidden:{},name1:'{}',name2:'{}',zoom1:{:.2},zoom2:{:.2},muted1:{},muted2:{}}});",
        prefs.layout.as_str(),
        prefs.split_pct,
        prefs.always_on_top,
        prefs.hud_hidden,
        js_escape(&prefs.name1),
        js_escape(&prefs.name2),
        prefs.zoom1,
        prefs.zoom2,
        prefs.muted1,
        prefs.muted2
    );
    let _ = topbar.evaluate_script(&js);
}

fn format_uptime(start: Instant) -> String {
    let secs = start.elapsed().as_secs();
    let h = secs / 3600;
    let m = (secs % 3600) / 60;
    if h > 0 {
        format!("{h}h {:02}m", m)
    } else {
        format!("{:02}m {:02}s", m, secs % 60)
    }
}

fn push_shinies_ui(topbar: &WebView, shiny_path: &Path, start: Instant) {
    let lines: Vec<String> = fs::read_to_string(shiny_path)
        .unwrap_or_default()
        .lines()
        .rev()
        .take(50)
        .map(|l| l.to_string())
        .collect();
    let total = fs::read_to_string(shiny_path)
        .map(|s| s.lines().filter(|l| !l.trim().is_empty()).count())
        .unwrap_or(0);
    let arr_json = lines
        .iter()
        .map(|l| format!("\"{}\"", json_escape(l)))
        .collect::<Vec<_>>()
        .join(",");
    let js = format!(
        "window.__psSetShinies && window.__psSetShinies({}, [{}], '{}');",
        total,
        arr_json,
        js_escape(&format_uptime(start))
    );
    let _ = topbar.evaluate_script(&js);
}

fn apply_layout(
    size: PhysicalSize<u32>,
    scale_factor: f64,
    mode: LayoutMode,
    split_pct: u32,
    modal_open: bool,
    last_layout: &mut Option<(u32, u32, LayoutMode, u32, bool)>,
    topbar: &WebView,
    view1: &WebView,
    view2: &WebView,
) {
    if size.width == 0 || size.height == 0 {
        return;
    }

    let key = (size.width, size.height, mode, split_pct, modal_open);
    if *last_layout == Some(key) {
        return;
    }
    *last_layout = Some(key);

    let width = size.width;
    let height = size.height;

    if modal_open {
        let _ = view1.set_visible(false);
        let _ = view2.set_visible(false);
        let _ = topbar.set_bounds(make_rect(0, 0, width, height));
        let _ = topbar.focus();
        return;
    }

    let top_h = ((TOP_BAR_LOGICAL_HEIGHT * scale_factor).round() as u32).min(height);
    let div_w = (DIVIDER_LOGICAL_WIDTH * scale_factor).round().max(1.0) as u32;
    let body_h = height.saturating_sub(top_h);

    let _ = topbar.set_bounds(make_rect(0, 0, width, top_h));

    match mode {
        LayoutMode::Left => {
            let _ = view2.set_visible(false);
            let _ = view1.set_bounds(make_rect(0, top_h as i32, width, body_h));
            let _ = view1.set_visible(true);
        }
        LayoutMode::Right => {
            let _ = view1.set_visible(false);
            let _ = view2.set_bounds(make_rect(0, top_h as i32, width, body_h));
            let _ = view2.set_visible(true);
        }
        LayoutMode::Split => {
            let usable_w = width.saturating_sub(div_w);
            let left_w = ((usable_w as f64) * (split_pct.clamp(25, 75) as f64 / 100.0)).round() as u32;
            let left_w = left_w.min(usable_w);
            let right_w = usable_w.saturating_sub(left_w);
            let right_x = (left_w + div_w) as i32;

            let _ = view1.set_bounds(make_rect(0, top_h as i32, left_w, body_h));
            let _ = view1.set_visible(true);
            let _ = view2.set_bounds(make_rect(right_x, top_h as i32, right_w, body_h));
            let _ = view2.set_visible(true);
        }
    }
}

fn parse_ipc_command(body: &str) -> Option<UserEvent> {
    let s = body.trim();
    if let Some(json_payload) = s.strip_prefix("feedback:") {
        if !json_payload.is_empty() && json_payload.len() < 8000 {
            return Some(UserEvent::SendFeedback(json_payload.to_string()));
        }
        return None;
    }
    if let Some(pct_str) = s.strip_prefix("ratio:") {
        if let Ok(pct) = pct_str.parse::<u32>() {
            return Some(UserEvent::SetSplitRatio(pct.clamp(25, 75)));
        }
        return None;
    }
    if let Some(rest) = s.strip_prefix("rename:") {
        if let Some((id_str, name)) = rest.split_once(':') {
            let id = if id_str == "2" { 2 } else { 1 };
            return Some(UserEvent::RenameAccount(id, name.trim().chars().take(20).collect()));
        }
        return None;
    }

    match s {
        "reload:1" => Some(UserEvent::Reload(1)),
        "reload:2" => Some(UserEvent::Reload(2)),
        "mute:1" => Some(UserEvent::ToggleMute(1)),
        "mute:2" => Some(UserEvent::ToggleMute(2)),
        "mute:all" => Some(UserEvent::ToggleMuteAll),
        "hud:toggle" => Some(UserEvent::ToggleHudHidden),
        "pin:toggle" => Some(UserEvent::ToggleAlwaysOnTop),
        "tray:hide" => Some(UserEvent::HideToTray),
        "shinies:refresh" => Some(UserEvent::RefreshShinies),
        "shinies:clear" => Some(UserEvent::ClearShinies),
        "update:start" => Some(UserEvent::StartUpdate),
        "zoom:1:in" => Some(UserEvent::Zoom(1, ZoomAction::In)),
        "zoom:1:out" => Some(UserEvent::Zoom(1, ZoomAction::Out)),
        "zoom:1:reset" => Some(UserEvent::Zoom(1, ZoomAction::Reset)),
        "zoom:2:in" => Some(UserEvent::Zoom(2, ZoomAction::In)),
        "zoom:2:out" => Some(UserEvent::Zoom(2, ZoomAction::Out)),
        "zoom:2:reset" => Some(UserEvent::Zoom(2, ZoomAction::Reset)),
        "layout:split" => Some(UserEvent::SetLayout(LayoutMode::Split)),
        "layout:left" => Some(UserEvent::SetLayout(LayoutMode::Left)),
        "layout:right" => Some(UserEvent::SetLayout(LayoutMode::Right)),
        "modal:open" => Some(UserEvent::SetModalOpen(true)),
        "modal:close" => Some(UserEvent::SetModalOpen(false)),
        _ => None,
    }
}

fn parse_account_ipc(account_id: u8, body: &str) -> Option<UserEvent> {
    let s = body.trim();
    if let Some(json_str) = s.strip_prefix("status:") {
        if json_str.len() < 1536 {
            return Some(UserEvent::AccountStatus(account_id, json_str.to_string()));
        }
        return None;
    }
    if let Some(json_str) = s.strip_prefix("shiny:") {
        if json_str.len() < 1024 {
            return Some(UserEvent::RecordShiny(account_id, json_str.to_string()));
        }
        return None;
    }
    if let Some(rest) = s.strip_prefix("notify:") {
        let (title, body_txt) = rest.split_once('|').unwrap_or(("Poke Sigma Dual", rest));
        return Some(UserEvent::Notify(
            account_id,
            title.chars().take(60).collect(),
            body_txt.chars().take(180).collect(),
        ));
    }
    match s {
        "shortcut:layout:split" => Some(UserEvent::SetLayout(LayoutMode::Split)),
        "shortcut:layout:left" => Some(UserEvent::SetLayout(LayoutMode::Left)),
        "shortcut:layout:right" => Some(UserEvent::SetLayout(LayoutMode::Right)),
        "shortcut:mute:all" => Some(UserEvent::ToggleMuteAll),
        "shortcut:hud:toggle" => Some(UserEvent::ToggleHudHidden),
        _ => None,
    }
}

fn show_windows_toast(title: String, body: String) {
    std::thread::spawn(move || {
        let script = format!(
            "Add-Type -AssemblyName System.Windows.Forms; Add-Type -AssemblyName System.Drawing; $n = New-Object System.Windows.Forms.NotifyIcon; $n.Icon = [System.Drawing.SystemIcons]::Information; $n.BalloonTipTitle = '{}'; $n.BalloonTipText = '{}'; $n.Visible = $true; $n.ShowBalloonTip(5000); Start-Sleep -Seconds 6; $n.Dispose();",
            ps_escape(&title),
            ps_escape(&body)
        );
        let _ = Command::new("powershell")
            .creation_flags(CREATE_NO_WINDOW)
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])
            .status();
    });
}

fn simple_hash(s: &str) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in s.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    h
}

fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn read_fb_limit_state(path: &Path) -> (Vec<u64>, u64) {
    let now = now_unix_secs();
    let mut timestamps = Vec::new();
    let mut last_hash: u64 = 0;

    if let Ok(content) = fs::read_to_string(path) {
        for line in content.lines() {
            if let Some(ts_str) = line.strip_prefix("ts=") {
                if let Ok(ts) = ts_str.trim().parse::<u64>() {
                    if now.saturating_sub(ts) < 86_400 {
                        timestamps.push(ts);
                    }
                }
            } else if let Some(h_str) = line.strip_prefix("last_hash=") {
                if let Ok(h) = h_str.trim().parse::<u64>() {
                    last_hash = h;
                }
            }
        }
    }

    timestamps.sort_unstable();
    (timestamps, last_hash)
}

fn record_fb_limit_success(path: &Path, msg_hash: u64) {
    let (mut timestamps, _) = read_fb_limit_state(path);
    timestamps.push(now_unix_secs());
    let mut out = String::new();
    for ts in timestamps {
        out.push_str(&format!("ts={ts}\n"));
    }
    out.push_str(&format!("last_hash={msg_hash}\n"));
    let _ = fs::write(path, out);
}

fn validate_feedback(limit_path: &Path, msg: &str) -> Result<u64, String> {
    const COOLDOWN_SECS: u64 = 300;
    const MAX_PER_DAY: usize = 3;

    let trimmed = msg.trim();
    if trimmed.chars().count() < 10 {
        return Err("Escreva pelo menos 10 caracteres antes de enviar.".to_string());
    }
    let distinct: HashSet<char> = trimmed
        .chars()
        .filter(|c| !c.is_whitespace())
        .flat_map(|c| c.to_lowercase())
        .collect();
    if distinct.len() < 3 {
        return Err("Escreva uma mensagem válida (não apenas caracteres repetidos).".to_string());
    }

    let normalized: String = trimmed.to_lowercase().split_whitespace().collect::<Vec<_>>().join(" ");
    let msg_hash = simple_hash(&normalized);
    let (timestamps, last_hash) = read_fb_limit_state(limit_path);

    if msg_hash == last_hash && !timestamps.is_empty() {
        return Err("Essa mesma mensagem já foi enviada recentemente.".to_string());
    }
    if timestamps.len() >= MAX_PER_DAY {
        return Err("Limite diário atingido (máximo de 3 sugestões a cada 24h).".to_string());
    }
    if let Some(&last_ts) = timestamps.last() {
        let elapsed = now_unix_secs().saturating_sub(last_ts);
        if elapsed < COOLDOWN_SECS {
            let wait = COOLDOWN_SECS - elapsed;
            return Err(format!("Aguarde {}m {:02}s antes de enviar outra sugestão.", wait / 60, wait % 60));
        }
    }
    Ok(msg_hash)
}

fn extract_json_str(json: &str, key: &str) -> Option<String> {
    let needle = format!("\"{}\"", key);
    let idx = json.find(&needle)?;
    let rest = &json[idx + needle.len()..];
    let colon = rest.find(':')?;
    let after = rest[colon + 1..].trim_start();
    if !after.starts_with('"') {
        return None;
    }
    let val_start = &after[1..];
    let end = val_start.find('"')?;
    Some(val_start[..end].to_string())
}

fn extract_json_num(json: &str, key: &str) -> u64 {
    let needle = format!("\"{}\"", key);
    let Some(idx) = json.find(&needle) else { return 0; };
    let rest = &json[idx + needle.len()..];
    let Some(colon) = rest.find(':') else { return 0; };
    let after = rest[colon + 1..].trim_start();
    let digits: String = after.chars().take_while(|c| c.is_ascii_digit()).collect();
    digits.parse::<u64>().unwrap_or(0)
}

fn send_feedback_async(raw_json: String, limit_path: PathBuf, proxy: EventLoopProxy<UserEvent>) {
    const ENDPOINT: &str = "https://api.web3forms.com/submit";
    let access_key = option_env!("WEB3FORMS_KEY")
        .filter(|s| !s.is_empty())
        .unwrap_or("b82b45b0-ac8e-4b4f-81d4-d836a1aca3b0");

    let categoria = extract_json_str(&raw_json, "categoria").unwrap_or_else(|| "Sugestão".to_string());
    let nick = extract_json_str(&raw_json, "nick").unwrap_or_else(|| "Não informado".to_string());
    let message = extract_json_str(&raw_json, "message").unwrap_or_default();

    let msg_hash = match validate_feedback(&limit_path, &message) {
        Ok(h) => h,
        Err(err_msg) => {
            let _ = proxy.send_event(UserEvent::FeedbackResult(false, err_msg));
            return;
        }
    };

    let subject = format!("[Poke Sigma Dual] {} de {}", categoria, nick);
    let payload_json = format!(
        r#"{{"access_key":"{}","botcheck":"","subject":"{}","from_name":"Poke Sigma Dual","name":"{}","categoria":"{}","app":"Poke Sigma Dual v{}","message":"{}"}}"#,
        json_escape(access_key),
        json_escape(&subject),
        json_escape(&nick),
        json_escape(&categoria),
        APP_VERSION,
        json_escape(&message),
    );

    std::thread::spawn(move || {
        let mut cmd = Command::new("curl.exe");
        cmd.creation_flags(CREATE_NO_WINDOW)
            .args([
                "-sS",
                "--max-time",
                "15",
                "-X",
                "POST",
                ENDPOINT,
                "-H",
                "Content-Type: application/json",
                "-H",
                "Accept: application/json",
                "-H",
                &format!("User-Agent: PokeSigmaDual/{APP_VERSION}"),
                "--data-binary",
                "@-",
            ])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let result = match cmd.spawn() {
            Ok(mut child) => {
                if let Some(mut stdin) = child.stdin.take() {
                    let _ = stdin.write_all(payload_json.as_bytes());
                }
                match child.wait_with_output() {
                    Ok(output) => {
                        let out = String::from_utf8_lossy(&output.stdout).trim().to_string();
                        let out_low = out.to_lowercase();
                        if output.status.success()
                            && (out_low.contains("\"success\":true")
                                || out_low.contains("\"success\": true")
                                || out_low.contains("\"success\":\"true\""))
                        {
                            record_fb_limit_success(&limit_path, msg_hash);
                            (true, "Enviado com sucesso! Obrigado pela sugestão.".to_string())
                        } else {
                            let err_txt = String::from_utf8_lossy(&output.stderr).trim().to_string();
                            let detail = if let Some(m) = extract_json_str(&out, "message") {
                                m.chars().take(120).collect::<String>()
                            } else if !out.is_empty() {
                                out.chars().take(120).collect::<String>()
                            } else if !err_txt.is_empty() {
                                err_txt.chars().take(120).collect::<String>()
                            } else {
                                "sem resposta do servidor".to_string()
                            };
                            (false, format!("Não foi possível enviar agora ({detail})."))
                        }
                    }
                    Err(e) => (false, format!("Erro ao aguardar envio: {e}")),
                }
            }
            Err(e) => (false, format!("Erro ao iniciar curl.exe: {e}")),
        };

        let _ = proxy.send_event(UserEvent::FeedbackResult(result.0, result.1));
    });
}

fn version_tuple(v: &str) -> (u32, u32, u32) {
    let clean = v.trim().trim_start_matches(['v', 'V']);
    let mut parts = clean.split('.').map(|p| p.parse::<u32>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

fn extract_exe_download_url(body: &str) -> Option<String> {
    let mut search = body;
    while let Some(idx) = search.find("\"browser_download_url\"") {
        let rest = &search[idx + "\"browser_download_url\"".len()..];
        if let Some(colon) = rest.find(':') {
            let after = rest[colon + 1..].trim_start();
            if let Some(stripped) = after.strip_prefix('"') {
                if let Some(end) = stripped.find('"') {
                    let url = &stripped[..end];
                    if url.starts_with("https://github.com/") && url.ends_with("PokeSigmaDual.exe") {
                        return Some(url.to_string());
                    }
                }
            }
        }
        search = &rest[1..];
    }
    None
}

fn check_for_updates_async(proxy: EventLoopProxy<UserEvent>) {
    if !UPDATE_CHECK_URL.starts_with("https://api.github.com/") {
        return;
    }

    std::thread::spawn(move || {
        let output = Command::new("curl.exe")
            .creation_flags(CREATE_NO_WINDOW)
            .args([
                "-sS",
                "--max-time",
                "10",
                "-H",
                "Accept: application/vnd.github+json",
                "-H",
                &format!("User-Agent: PokeSigmaDual/{APP_VERSION}"),
                UPDATE_CHECK_URL,
            ])
            .output();

        if let Ok(out) = output {
            if out.status.success() {
                let body = String::from_utf8_lossy(&out.stdout);
                if let Some(tag) = extract_json_str(&body, "tag_name") {
                    if version_tuple(&tag) > version_tuple(APP_VERSION) {
                        let html_url = extract_json_str(&body, "html_url")
                            .filter(|u| u.starts_with("https://github.com/"))
                            .unwrap_or_default();
                        let exe_url = extract_exe_download_url(&body).unwrap_or_default();
                        let _ = proxy.send_event(UserEvent::UpdateAvailable(tag, html_url, exe_url));
                    }
                }
            }
        }
    });
}

fn download_and_apply_update_async(
    tag: String,
    html_url: String,
    exe_url: String,
    proxy: EventLoopProxy<UserEvent>,
) {
    std::thread::spawn(move || {
        if exe_url.starts_with("https://github.com/") {
            let update_dir = env::var_os("LOCALAPPDATA")
                .map(PathBuf::from)
                .unwrap_or_else(env::temp_dir)
                .join("PokeSigmaDual")
                .join("update");
            let _ = fs::create_dir_all(&update_dir);
            let safe_tag: String = tag.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '.').collect();
            let dest = update_dir.join(format!("PokeSigmaDual-{safe_tag}.exe"));

            let status = Command::new("curl.exe")
                .creation_flags(CREATE_NO_WINDOW)
                .args([
                    "-fsSL",
                    "--max-time",
                    "60",
                    "-o",
                    &dest.to_string_lossy(),
                    &exe_url,
                ])
                .status();

            if status.map(|s| s.success()).unwrap_or(false) {
                if let Ok(bytes) = fs::read(&dest) {
                    if bytes.len() > 200_000 && bytes.starts_with(b"MZ") {
                        let _ = Command::new(&dest).spawn();
                        let _ = proxy.send_event(UserEvent::UpdateStatus(
                            "✓ Atualizando...".to_string(),
                            true,
                            true,
                        ));
                        return;
                    }
                }
            }
        }

        // Fallback: open GitHub Release page in browser
        if html_url.starts_with("https://github.com/") {
            let _ = Command::new("rundll32")
                .args(["url.dll,FileProtocolHandler", &html_url])
                .spawn();
            let _ = proxy.send_event(UserEvent::UpdateStatus(
                format!("⬆ {tag} (aberto)"),
                false,
                false,
            ));
        } else {
            let _ = proxy.send_event(UserEvent::UpdateStatus(
                "Erro ao baixar".to_string(),
                false,
                false,
            ));
        }
    });
}

fn set_webview_muted(view: &WebView, muted: bool) {
    if let Ok(wv8) = view.webview().cast::<ICoreWebView2_8>() {
        unsafe {
            let _ = wv8.SetIsMuted(muted);
        }
    }
}

fn set_memory_mode(view1: &WebView, view2: &WebView, low: bool) {
    let level = if low {
        MemoryUsageLevel::Low
    } else {
        MemoryUsageLevel::Normal
    };
    let _ = view1.set_memory_usage_level(level);
    let _ = view2.set_memory_usage_level(level);
}

fn apply_hud_hidden(view1: &WebView, view2: &WebView, hidden: bool) {
    let js = format!(
        "window.__psSetHudHidden && window.__psSetHudHidden({});",
        if hidden { "true" } else { "false" }
    );
    let _ = view1.evaluate_script(&js);
    let _ = view2.evaluate_script(&js);
}

fn main() {
    let session_start = Instant::now();
    let dev_root = find_dev_root();
    let profiles_dir = resolve_data_base(dev_root.as_deref());
    let topbar_dir = profiles_dir.join("rust-topbar");
    let conta1_dir = profiles_dir.join("rust-conta-1");
    let conta2_dir = profiles_dir.join("rust-conta-2");
    let prefs_path = profiles_dir.join("ui-prefs.txt");
    let fb_limit_path = profiles_dir.join("fb-limit.txt");
    let shiny_log_path = profiles_dir.join("shinies.log");

    let _ = fs::create_dir_all(&topbar_dir);
    let _ = fs::create_dir_all(&conta1_dir);
    let _ = fs::create_dir_all(&conta2_dir);

    let mut prefs = load_prefs(&prefs_path);
    let inject_js = load_inject_script(dev_root.as_deref());
    let window_icon = Icon::from_rgba(ICON_64_RGBA.to_vec(), 64, 64).ok();
    let tray_icon_img = TrayIconImage::from_rgba(ICON_64_RGBA.to_vec(), 64, 64).ok();

    let event_loop = EventLoopBuilder::<UserEvent>::with_user_event().build();
    let proxy = event_loop.create_proxy();
    let fb_proxy = event_loop.create_proxy();
    let p1 = event_loop.create_proxy();
    let p2 = event_loop.create_proxy();
    let upd_proxy = event_loop.create_proxy();
    let dl_proxy = event_loop.create_proxy();
    let tray_proxy = event_loop.create_proxy();

    let tray_icon = tray_icon_img.and_then(|img| {
        TrayIconBuilder::new()
            .with_tooltip("Poke Sigma Dual — Clique para abrir")
            .with_icon(img)
            .build()
            .ok()
    });

    TrayIconEvent::set_event_handler(Some(move |event| {
        if let TrayIconEvent::Click {
            button: MouseButton::Left,
            button_state: MouseButtonState::Up,
            ..
        } = event
        {
            let _ = tray_proxy.send_event(UserEvent::RestoreFromTray);
        }
    }));

    let window = WindowBuilder::new()
        .with_title("Poke Sigma Dual")
        .with_window_icon(window_icon)
        .with_always_on_top(prefs.always_on_top)
        .with_inner_size(PhysicalSize::new(1600, 960))
        .with_maximized(true)
        .build(&event_loop)
        .expect("Falha ao criar janela principal");

    let mut ctx_topbar = WebContext::new(Some(topbar_dir));
    let mut ctx1 = WebContext::new(Some(conta1_dir));
    let mut ctx2 = WebContext::new(Some(conta2_dir));

    let init_size = window.inner_size();
    let init_scale = window.scale_factor();
    let top_h = ((TOP_BAR_LOGICAL_HEIGHT * init_scale).round() as u32).min(init_size.height);
    let body_h = init_size.height.saturating_sub(top_h);
    let half_w = init_size.width / 2;

    let init_sync_js = format!(
        "window.addEventListener('DOMContentLoaded', () => {{ window.__psUpdateTopbar && window.__psUpdateTopbar({{layout:'{}',splitPct:{},alwaysOnTop:{},hudHidden:{},name1:'{}',name2:'{}',zoom1:{:.2},zoom2:{:.2},muted1:{},muted2:{}}}); }});",
        prefs.layout.as_str(),
        prefs.split_pct,
        prefs.always_on_top,
        prefs.hud_hidden,
        js_escape(&prefs.name1),
        js_escape(&prefs.name2),
        prefs.zoom1,
        prefs.zoom2,
        prefs.muted1,
        prefs.muted2
    );

    let topbar_view = WebViewBuilder::new_with_web_context(&mut ctx_topbar)
        .with_bounds(make_rect(0, 0, init_size.width, top_h))
        .with_focused(false)
        .with_html(TOPBAR_HTML)
        .with_initialization_script(&init_sync_js)
        .with_ipc_handler(move |req| {
            if let Some(ev) = parse_ipc_command(req.body()) {
                let _ = proxy.send_event(ev);
            }
        })
        .build_as_child(&window)
        .expect("Falha ao criar barra superior");

    let view1 = WebViewBuilder::new_with_web_context(&mut ctx1)
        .with_bounds(make_rect(0, top_h as i32, half_w, body_h))
        .with_url(GAME_URL)
        .with_initialization_script(&inject_js)
        .with_ipc_handler(move |req| {
            if let Some(ev) = parse_account_ipc(1, req.body()) {
                let _ = p1.send_event(ev);
            }
        })
        .build_as_child(&window)
        .expect("Falha ao criar WebView da Conta 1");

    let view2 = WebViewBuilder::new_with_web_context(&mut ctx2)
        .with_bounds(make_rect(half_w as i32, top_h as i32, half_w, body_h))
        .with_focused(false)
        .with_url(GAME_URL)
        .with_initialization_script(&inject_js)
        .with_ipc_handler(move |req| {
            if let Some(ev) = parse_account_ipc(2, req.body()) {
                let _ = p2.send_event(ev);
            }
        })
        .build_as_child(&window)
        .expect("Falha ao criar WebView da Conta 2");

    if (prefs.zoom1 - 1.0).abs() > 0.01 {
        let _ = view1.zoom(prefs.zoom1);
    }
    if (prefs.zoom2 - 1.0).abs() > 0.01 {
        let _ = view2.zoom(prefs.zoom2);
    }
    set_webview_muted(&view1, prefs.muted1);
    set_webview_muted(&view2, prefs.muted2);
    if prefs.hud_hidden {
        apply_hud_hidden(&view1, &view2, true);
    }
    push_shinies_ui(&topbar_view, &shiny_log_path, session_start);
    check_for_updates_async(upd_proxy);

    let mut modal_open = false;
    let mut update_info: Option<(String, String, String)> = None;
    let mut last_layout: Option<(u32, u32, LayoutMode, u32, bool)> = None;

    apply_layout(
        window.inner_size(),
        window.scale_factor(),
        prefs.layout,
        prefs.split_pct,
        modal_open,
        &mut last_layout,
        &topbar_view,
        &view1,
        &view2,
    );

    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;
        let _keep_alive = (&ctx_topbar, &ctx1, &ctx2, &tray_icon);

        match event {
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                *control_flow = ControlFlow::Exit;
            }
            Event::WindowEvent {
                event: WindowEvent::Resized(new_size),
                ..
            } => {
                if new_size.width == 0 || new_size.height == 0 {
                    set_memory_mode(&view1, &view2, true);
                } else {
                    set_memory_mode(&view1, &view2, false);
                    apply_layout(
                        new_size,
                        window.scale_factor(),
                        prefs.layout,
                        prefs.split_pct,
                        modal_open,
                        &mut last_layout,
                        &topbar_view,
                        &view1,
                        &view2,
                    );
                }
            }
            Event::WindowEvent {
                event: WindowEvent::ScaleFactorChanged { scale_factor, new_inner_size },
                ..
            } => {
                last_layout = None;
                apply_layout(
                    *new_inner_size,
                    scale_factor,
                    prefs.layout,
                    prefs.split_pct,
                    modal_open,
                    &mut last_layout,
                    &topbar_view,
                    &view1,
                    &view2,
                );
            }
            Event::UserEvent(user_event) => match user_event {
                UserEvent::Reload(id) => {
                    let target = if id == 2 { &view2 } else { &view1 };
                    let _ = target.evaluate_script("location.reload()");
                }
                UserEvent::ToggleMute(id) => {
                    if id == 2 {
                        prefs.muted2 = !prefs.muted2;
                        set_webview_muted(&view2, prefs.muted2);
                    } else {
                        prefs.muted1 = !prefs.muted1;
                        set_webview_muted(&view1, prefs.muted1);
                    }
                    save_prefs(&prefs_path, &prefs);
                    sync_topbar_ui(&topbar_view, &prefs);
                }
                UserEvent::ToggleMuteAll => {
                    let next = !(prefs.muted1 && prefs.muted2);
                    prefs.muted1 = next;
                    prefs.muted2 = next;
                    set_webview_muted(&view1, next);
                    set_webview_muted(&view2, next);
                    save_prefs(&prefs_path, &prefs);
                    sync_topbar_ui(&topbar_view, &prefs);
                }
                UserEvent::ToggleHudHidden => {
                    prefs.hud_hidden = !prefs.hud_hidden;
                    apply_hud_hidden(&view1, &view2, prefs.hud_hidden);
                    save_prefs(&prefs_path, &prefs);
                    sync_topbar_ui(&topbar_view, &prefs);
                }
                UserEvent::ToggleAlwaysOnTop => {
                    prefs.always_on_top = !prefs.always_on_top;
                    window.set_always_on_top(prefs.always_on_top);
                    save_prefs(&prefs_path, &prefs);
                    sync_topbar_ui(&topbar_view, &prefs);
                }
                UserEvent::HideToTray => {
                    set_memory_mode(&view1, &view2, true);
                    window.set_visible(false);
                }
                UserEvent::RestoreFromTray => {
                    window.set_visible(true);
                    window.set_minimized(false);
                    window.set_focus();
                    set_memory_mode(&view1, &view2, false);
                }
                UserEvent::RenameAccount(id, name) => {
                    if id == 2 {
                        prefs.name2 = name;
                    } else {
                        prefs.name1 = name;
                    }
                    save_prefs(&prefs_path, &prefs);
                    sync_topbar_ui(&topbar_view, &prefs);
                }
                UserEvent::SetSplitRatio(pct) => {
                    prefs.split_pct = pct.clamp(25, 75);
                    save_prefs(&prefs_path, &prefs);
                    apply_layout(
                        window.inner_size(),
                        window.scale_factor(),
                        prefs.layout,
                        prefs.split_pct,
                        modal_open,
                        &mut last_layout,
                        &topbar_view,
                        &view1,
                        &view2,
                    );
                }
                UserEvent::Zoom(id, action) => {
                    let (target, z) = if id == 2 {
                        (&view2, &mut prefs.zoom2)
                    } else {
                        (&view1, &mut prefs.zoom1)
                    };
                    let next = match action {
                        ZoomAction::In => *z + 0.1,
                        ZoomAction::Out => *z - 0.1,
                        ZoomAction::Reset => 1.0,
                    };
                    *z = ((next.clamp(0.5, 1.5)) * 10.0).round() / 10.0;
                    let _ = target.zoom(*z);
                    save_prefs(&prefs_path, &prefs);
                    sync_topbar_ui(&topbar_view, &prefs);
                }
                UserEvent::SetLayout(mode) => {
                    prefs.layout = mode;
                    save_prefs(&prefs_path, &prefs);
                    sync_topbar_ui(&topbar_view, &prefs);
                    apply_layout(
                        window.inner_size(),
                        window.scale_factor(),
                        prefs.layout,
                        prefs.split_pct,
                        modal_open,
                        &mut last_layout,
                        &topbar_view,
                        &view1,
                        &view2,
                    );
                }
                UserEvent::SetModalOpen(open) => {
                    modal_open = open;
                    apply_layout(
                        window.inner_size(),
                        window.scale_factor(),
                        prefs.layout,
                        prefs.split_pct,
                        modal_open,
                        &mut last_layout,
                        &topbar_view,
                        &view1,
                        &view2,
                    );
                }
                UserEvent::SendFeedback(payload_json) => {
                    send_feedback_async(payload_json, fb_limit_path.clone(), fb_proxy.clone());
                }
                UserEvent::FeedbackResult(ok, msg) => {
                    let js = format!(
                        "window.__psFeedbackDone && window.__psFeedbackDone({}, '{}');",
                        if ok { "true" } else { "false" },
                        js_escape(&msg)
                    );
                    let _ = topbar_view.evaluate_script(&js);
                }
                UserEvent::AccountStatus(id, json_str) => {
                    let trainer = extract_json_str(&json_str, "trainer").unwrap_or_default();
                    let badge = extract_json_str(&json_str, "badge").unwrap_or_default();
                    let active = json_str.contains("\"active\":true");
                    let xp = extract_json_num(&json_str, "xpPerHour");
                    let gold = extract_json_num(&json_str, "goldPerHour");
                    let js = format!(
                        "window.__psSetAccountStatus && window.__psSetAccountStatus({}, '{}', '{}', {}, {}, {});",
                        id,
                        js_escape(&trainer),
                        js_escape(&badge),
                        if active { "true" } else { "false" },
                        xp,
                        gold
                    );
                    let _ = topbar_view.evaluate_script(&js);
                }
                UserEvent::RecordShiny(id, json_str) => {
                    let time = extract_json_str(&json_str, "time").unwrap_or_default();
                    let route = extract_json_str(&json_str, "route").unwrap_or_default();
                    let msg = extract_json_str(&json_str, "message").unwrap_or_default();
                    let line = format!("[{time}] Conta {id} ({route}) — {msg}");
                    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&shiny_log_path) {
                        let _ = writeln!(file, "{line}");
                    }
                    push_shinies_ui(&topbar_view, &shiny_log_path, session_start);
                }
                UserEvent::RefreshShinies => {
                    push_shinies_ui(&topbar_view, &shiny_log_path, session_start);
                }
                UserEvent::ClearShinies => {
                    let _ = fs::remove_file(&shiny_log_path);
                    push_shinies_ui(&topbar_view, &shiny_log_path, session_start);
                }
                UserEvent::Notify(id, title, body) => {
                    let _ = topbar_view.evaluate_script("window.__psPlayChime && window.__psPlayChime();");
                    let full_title = format!("Conta {id} — {title}");
                    show_windows_toast(full_title, body);
                }
                UserEvent::UpdateAvailable(tag, html_url, exe_url) => {
                    update_info = Some((tag.clone(), html_url, exe_url));
                    let js = format!(
                        "window.__psShowUpdate && window.__psShowUpdate('{}');",
                        js_escape(&tag)
                    );
                    let _ = topbar_view.evaluate_script(&js);
                }
                UserEvent::StartUpdate => {
                    if let Some((tag, html_url, exe_url)) = update_info.clone() {
                        download_and_apply_update_async(tag, html_url, exe_url, dl_proxy.clone());
                    }
                }
                UserEvent::UpdateStatus(text, busy, exit_now) => {
                    let js = format!(
                        "window.__psUpdateStatus && window.__psUpdateStatus('{}', {});",
                        js_escape(&text),
                        if busy { "true" } else { "false" }
                    );
                    let _ = topbar_view.evaluate_script(&js);
                    if exit_now {
                        *control_flow = ControlFlow::Exit;
                    }
                }
            },
            _ => {}
        }
    });
}
