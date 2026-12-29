<div align="center">

<img src="docs/logo.png" alt="Poke Sigma Dual Logo" width="112" />

# Poke Sigma Dual

**Aplicativo desktop ultraleve em Rust + WebView2 para rodar 2 contas lado a lado no Poke Sigma, com automação de captura, benchmark de XP/Gold e alertas inteligentes.**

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

[Recursos](#-recursos) • [Instalação](#-instalação-rápida) • [Privacidade](#-privacidade-e-dados-locais) • [Por que Rust?](#-por-que-rust--webview2)

</div>

---

## ✨ Recursos

### 🖥️ App Desktop Nativo (1 Janela, 2 Contas)
| Recurso | Descrição |
| --- | --- |
| **Sessões 100% Isoladas** | Roda **Conta 1** e **Conta 2** simultaneamente na mesma janela, sem desconectar uma à outra e sem precisar de aba anônima. |
| **Layout Flexível** | Alterne entre **`50 / 50`**, **`Conta 1`** ou **`Conta 2`** e ajuste a proporção com o **slider (`25%`–`75%`)** — duplo clique reseta para `50/50`. |
| **Resumo ao Vivo** | A barra superior exibe a rota e o status atual de cada conta mesmo quando o painel flutuante está minimizado. |
| **Mute Nativo por Conta** | Botão **`🔊 / 🔇`** usando `ICoreWebView2_8::SetIsMuted` (silencia áudio HTML5 e Web Audio API de cada conta separadamente). |
| **Zoom & Preferências Salvas** | Zoom individual (`50%`–`150%`), **Sempre no Topo (`📌`)**, layout, divisão e mute são lembrados automaticamente. |
| **Envio Direto de Sugestões** | Botão **`✉ Sugestões`** na barra superior para enviar melhorias, ajustes ou bugs direto pelo app (sem precisar ter e-mail logado). |
| **Atualização Automática** | Avisa na barra superior com um botão verde **`⬆ vX.Y.Z`** sempre que uma nova Release for publicada no GitHub. |

### 🎮 Painel Flutuante Integrado (`Auto-Hunt`)
Arrastável, minimizável e injetado automaticamente nas duas contas:

- **Aba `Capturar`**
  - Abre periodicamente a aba **Hunts** com o filtro **"Só não capturados"** ativo.
  - Detecta a rota atual (suporta `ROTA · ESPÉCIE` e `ROTA - ESPÉCIE`) e troca automaticamente para a próxima carta não capturada clicando em **`Caçar aqui`** quando o Pokémon é capturado.
  - **Avançar região ao zerar:** ao concluir todos os não capturados de uma região, pula automaticamente para a próxima região desbloqueada (`Kanto → Johto → Hoenn → ...`).
  - **Auto-reconexão:** detecta desconexões ou tela vazia, recarrega a conta e retoma o modo ativo.
- **Aba `XP / Gold`**
  - **Escolha a métrica:** ranqueie por **`XP / H`** ou **`Lucro / H`** (lendo `XP / H`, `LOOT / H` e `BALANÇO` direto da aba **Análise `N`**).
  - **Detectar +20% automático:** lê o tooltip **`Tipos do Dia`** perto do cartão do treinador e seleciona os tipos bônus automaticamente.
  - **Ignora hunts bloqueadas:** detecta cartas com cadeado (**`🔒 NÍVEL ...`**) e testa todas as hunts desbloqueadas do maior nível (**`Máx hunts (0=todas)`**).
  - **Virada automática do bônus:** lê `"termina em Xh Ymin"` e pode re-executar o teste sozinho quando o bônus diário virar.
  - **Histórico salvo:** armazena os resultados de `XP/h` e `Gold/h` de cada hunt medida para consulta rápida.
- **Alertas Inteligentes (`🔔 / 🔕`)**
  - Notificação nativa do Windows + sinal sonoro (toca mesmo com as contas mutadas) para **Shiny** detectado/capturado, **`VOTAR AGORA`** disponível, conclusão de região e fim de benchmark.

---

## 🚀 Instalação Rápida

1. Baixe **[PokeSigmaDual.exe](https://github.com/MD4NT4S/pokesigmadual/releases/latest/download/PokeSigmaDual.exe)** (ou o **[.zip](https://github.com/MD4NT4S/pokesigmadual/releases/latest/download/PokeSigmaDual.zip)** se preferir).
2. Dê duplo clique para abrir — **não precisa instalar nada** (usa o Microsoft Edge WebView2 já presente no Windows 10/11).
3. Faça login na **Conta 1** (esquerda) e na **Conta 2** (direita) uma única vez.

> **Aviso do Windows SmartScreen:** por ser um executável independente sem certificado de assinatura pago, o Windows pode exibir *"O Windows protegeu o computador"* na primeira execução. Basta clicar em **Mais informações → Executar assim mesmo**.

---

## 🔒 Privacidade e Dados Locais

O **Poke Sigma Dual** foi projetado para ser 100% seguro para compartilhar entre amigos:

- **Zero coleta de dados:** senhas, cookies e sessões **nunca** são enviados a servidores externos nem incluídos no executável.
- **Feedback anônimo:** o botão **`✉ Sugestões`** envia exclusivamente a categoria, o nick opcional e o texto digitado.
- **Persistência limpa:** mesmo deixando o `.exe` solto na Área de Trabalho, tudo fica organizado em `%LOCALAPPDATA%\PokeSigmaDual\`:

```text
%LOCALAPPDATA%\PokeSigmaDual\
├── profiles\
│   ├── rust-conta-1\   # Sessão isolada e histórico da Conta 1
│   ├── rust-conta-2\   # Sessão isolada e histórico da Conta 2
│   ├── rust-topbar\    # Cache da barra superior
│   └── ui-prefs.txt    # Layout, divisão, zoom, mute e Sempre no Topo
└── runtime\
    └── v1.2.2\         # Binário interno + WebView2Loader.dll
```

> Ao baixar uma versão nova, a pasta `profiles\` é **preservada intacta** — você não perde logins, preferências nem histórico.

---

## ⚡ Por que Rust + WebView2?

| Critério | Electron | Poke Sigma Dual (Rust + WebView2) |
| --- | :---: | :---: |
| **Tamanho do download** | ~100–140 MB | **~1,5 MB** |
| **Motor de navegador** | Embute outro Chromium inteiro | Usa o **WebView2** nativo do Windows |
| **Consumo de RAM / Inicialização** | Mais pesado | **Ultraleve e instantâneo** |
| **Executável portátil único** | Requer instalador ou pasta | **1 único arquivo `.exe`** |

---

<div align="center">

<sub>Feito como ferramenta independente pela comunidade — não possui afiliação oficial com o Poke Sigma.</sub>

</div>
