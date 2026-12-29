# Poke Sigma Dual v1.2 (Rust + WebView2)

Aplicativo desktop nativo em **Rust** (`tao` + `wry` usando o **WebView2** já instalado no Windows) em **1 única janela** com **Conta 1** (esquerda) e **Conta 2** (direita), sessões isoladas e persistentes, ícone de Pokébola neon, envio direto de sugestões por e-mail e o painel flutuante (**HUD**) de automação já embutido.

## Recursos da v1.2

### Barra superior (App Rust)
- **Resumo ao vivo por conta** (`Conta 1` / `Conta 2` mostram rota/status atual mesmo com o HUD minimizado).
- **Layout:** **`50 / 50`**, **`Conta 1`**, **`Conta 2`** + **slider de divisão** (`25%`–`75%`, duplo clique reseta para `50/50`), salvo automaticamente.
- **Sempre no topo (`📌`)** para deixar o app visível sobre outras janelas.
- **Mute nativo (`🔊 / 🔇`)** por conta (`ICoreWebView2_8::SetIsMuted`), zoom individual e recarregar (`↻`).
- **Alertas sonoros + notificação do Windows** (funciona mesmo com as contas mutadas!).
- **Envio direto de sugestões (`✉ Sugestões`)** direto para o desenvolvedor sem precisar ter e-mail logado no app.
- **Aviso automático de nova versão:** já vinculado a [MD4NT4S/pokesigmadual](https://github.com/MD4NT4S/pokesigmadual/releases). Sempre que uma Release com tag maior (ex.: `v1.3.0`) for publicada, o app mostra o botão verde **`⬆ v1.3.0`** na barra superior.

### Painel flutuante (`Auto-Hunt v1.2`)
- **Aba `Capturar`:** troca automática usando o filtro **"Só não capturados"**, com **avanço automático de região ao zerar** e **auto-reconexão** se cair.
- **Aba `XP / Gold`:** escolha entre **`XP / H`** ou **`Lucro / H`**, **`Detectar +20%`** (lê o tooltip `"Tipos do Dia"`), **`Máx hunts (0=todas)`**, **re-rodar automático na virada do +20%**, e **Histórico salvo** por hunt.
- **Sininho (`🔔 / 🔕`):** ativa/silencia alertas de **Shiny**, **`VOTAR AGORA`**, conclusão de região e fim de benchmark.

## Como usar

1. Dê duplo clique em **`Iniciar.bat`** (ou abra **`dist\PokeSigmaDual.exe`**).
2. Faça login na **Conta 1** e na **Conta 2**.
   - No modo local (pela pasta do projeto), os logins ficam em `profiles\rust-conta-1` e `profiles\rust-conta-2`.
   - No executável portátil (`dist\PokeSigmaDual.exe`), ficam isolados em `%LOCALAPPDATA%\PokeSigmaDual\profiles`.

## Compartilhar com amigos (sem seus dados!)

Envie apenas **um** dos arquivos da pasta **`dist\`**:
- `dist\PokeSigmaDual.exe` (executável único portátil)
- `dist\PokeSigmaDual.zip` (para WhatsApp/Discord)

Nenhum login, cookie, senha ou arquivo da pasta `profiles\` entra no executável.

## Publicar nova atualização para amigos

1. Atualize a versão em `rust-app/Cargo.toml`, `rust-app/launcher/Cargo.toml`, `rust-app/launcher/src/main.rs` e `rust-app/src/main.rs`.
2. Recompile tudo e gere `dist\PokeSigmaDual.exe` e `dist\PokeSigmaDual.zip`.
3. No GitHub (`https://github.com/MD4NT4S/pokesigmadual/releases/new`), crie uma tag (ex.: `v1.3.0`) e anexe `dist\PokeSigmaDual.exe`.

## Recompilar tudo

```bash
node scripts/generateIcon.js
cargo build --release --manifest-path rust-app/Cargo.toml
cargo build --release --manifest-path rust-app/launcher/Cargo.toml
```
