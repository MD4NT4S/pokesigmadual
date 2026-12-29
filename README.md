<div align="center">

<img src="docs/logo.png" alt="Poke Sigma Dual Logo" width="112" />

# Poke Sigma Dual

**Aplicativo desktop ultraleve em Rust + WebView2 para rodar 2 contas lado a lado no Poke Sigma, com automação de captura, benchmark de XP/Gold, alertas e auto-atualização.**

[![Release](https://img.shields.io/github/v/release/MD4NT4S/pokesigmadual?style=flat-square&color=06b6d4&label=vers%C3%A3o)](https://github.com/MD4NT4S/pokesigmadual/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/MD4NT4S/pokesigmadual/total?style=flat-square&color=0ea5e9&label=downloads)](https://github.com/MD4NT4S/pokesigmadual/releases)
[![Build](https://img.shields.io/github/actions/workflow/status/MD4NT4S/pokesigmadual/release.yml?style=flat-square&label=build)](https://github.com/MD4NT4S/pokesigmadual/actions)
[![Platform](https://img.shields.io/badge/plataforma-Windows%2010%2F11-2563eb?style=flat-square&logo=windows)](https://github.com/MD4NT4S/pokesigmadual/releases/latest)
[![Built with Rust](https://img.shields.io/badge/feito%20em-Rust%20%2B%20WebView2-f97316?style=flat-square&logo=rust)](https://www.rust-lang.org/)

<br />

<a href="https://github.com/MD4NT4S/pokesigmadual/releases/latest/download/PokeSigmaDual.exe">
  <img src="https://img.shields.io/badge/⬇%20Baixar%20PokeSigmaDual.exe-0891b2?style=for-the-badge" alt="Baixar PokeSigmaDual.exe" />
</a>
&nbsp;
<a href="https://github.com/MD4NT4S/pokesigmadual/releases/latest/download/PokeSigmaDual.zip">
  <img src="https://img.shields.io/badge/📦%20Baixar%20(.zip)-1e293b?style=for-the-badge" alt="Baixar PokeSigmaDual.zip" />
</a>

[Recursos](#-recursos) • [Atalhos](#-atalhos-rápidos) • [Instalação](#-instalação-rápida) • [Privacidade](#-privacidade-e-dados-locais)

</div>

---

## ✨ Recursos

### 🖥️ App Desktop Nativo (1 Janela, 2 Contas)
| Recurso | Descrição |
| --- | --- |
| **Sessões 100% Isoladas** | Roda **Conta 1** e **Conta 2** simultaneamente na mesma janela, sem desconectar uma à outra. |
| **Nick Automático + Renomear** | Detecta o nome real do treinador automaticamente; **duplo clique** na pílula permite renomear como quiser. |
| **Auto-Atualização com 1 Clique** | Quando sai versão nova, clique no botão verde **`⬆ vX.Y.Z`** — o app baixa, atualiza e reabre sozinho mantendo seus logins. |
| **Bandeja do Sistema + Economia de RAM** | Botão **`🗕`** minimiza para a Pokébola perto do relógio e ativa o modo `Low Memory` do WebView2. |
| **Resumo Combinado & Log de Shinies** | Botão **`✨`** exibe tempo de sessão, **XP/h e Gold/h somados** das 2 contas e histórico salvo de Shinies. |
| **Layout Flexível & Modo Limpo** | **`50/50`**, **`C1`**, **`C2`**, slider de divisão (`25%`–`75%`), **Sempre no Topo (`📌`)** e **Modo Limpo (`👁`)** para ocultar os HUDs. |
| **Mute Nativo Individual / Total** | Botões **`🔊 / 🔇`** por conta ou para mutar as duas de uma vez (silencia HTML5 e Web Audio API). |
| **Envio Direto de Sugestões** | Botão **`✉`** na barra superior com envio direto pelo app e proteção anti-spam. |

### 🎮 Painel Flutuante Integrado (`Auto-Hunt`)
- **Aba `Capturar`:** usa o filtro **"Só não capturados"**, troca automaticamente quando captura, **avança de região ao zerar** e faz **auto-reconexão** se cair.
- **Aba `XP / Gold`:** ranqueia por **`XP / H`** ou **`Lucro / H`**, **Detecta o +20% do dia**, ignora hunts com cadeado (`🔒 NÍVEL ...`), re-executa na virada do bônus e salva histórico por hunt.
- **Alertas Inteligentes (`🔔 / 🔕`):** notificação nativa do Windows + sinal sonoro (toca mesmo com o jogo mutado) para **Shiny**, **`VOTAR AGORA`**, **`TAREFAS`** com recompensa pronta, conclusão de região e fim de benchmark.

---

## ⌨️ Atalhos Rápidos

| Atalho | Ação |
| --- | --- |
| `Ctrl + 0` | Layout `50 / 50` |
| `Ctrl + 1` | Só `Conta 1` |
| `Ctrl + 2` | Só `Conta 2` |
| `Ctrl + Shift + M` | Mutar / desmutar as 2 contas |
| `Ctrl + Shift + H` | Ativar / desativar Modo Limpo (oculta os HUDs) |

---

## 🚀 Instalação Rápida

1. Baixe **[PokeSigmaDual.exe](https://github.com/MD4NT4S/pokesigmadual/releases/latest/download/PokeSigmaDual.exe)** (ou o **[.zip](https://github.com/MD4NT4S/pokesigmadual/releases/latest/download/PokeSigmaDual.zip)**).
2. Dê duplo clique para abrir — **não precisa instalar nada** (usa o WebView2 já presente no Windows 10/11).
3. Faça login na **Conta 1** e na **Conta 2** uma única vez.

> **Aviso do Windows SmartScreen:** por ser um executável independente sem certificado pago, o Windows pode mostrar *"O Windows protegeu o computador"* na 1ª vez — clique em **Mais informações → Executar assim mesmo**.

---

## 🔒 Privacidade e Dados Locais

- **Zero coleta de dados:** senhas, cookies e sessões ficam exclusivamente no seu computador em `%LOCALAPPDATA%\PokeSigmaDual\profiles\`.
- **Atualizações preservam tudo:** baixar uma versão nova mantém intactos seus logins, preferências, histórico de XP/Gold e log de Shinies.

```text
%LOCALAPPDATA%\PokeSigmaDual\
├── profiles\
│   ├── rust-conta-1\   # Sessão isolada da Conta 1
│   ├── rust-conta-2\   # Sessão isolada da Conta 2
│   ├── shinies.log     # Registro global de Shinies
│   └── ui-prefs.txt    # Layout, divisão, zoom, mute, nomes e preferências
└── runtime\
    └── v1.3.0\         # Binário interno + WebView2Loader.dll
```

---

## ⚡ Por que Rust + WebView2?

| Critério | Electron | Poke Sigma Dual (Rust + WebView2) |
| --- | :---: | :---: |
| **Tamanho do download** | ~100–140 MB | **~1,6 MB** |
| **Motor de navegador** | Embute outro Chromium inteiro | Usa o **WebView2** nativo do Windows |
| **Consumo de RAM** | Alto | **Baixo (+ modo economia na bandeja)** |
| **Portabilidade** | Instalador ou pasta | **1 único arquivo `.exe`** |

---

<div align="center">

<sub>Feito como ferramenta independente pela comunidade — não possui afiliação oficial com o Poke Sigma.</sub>

</div>
