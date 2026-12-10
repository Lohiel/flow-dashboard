# Flow Dashboard

Um dashboard de produtividade **Tauri v2 + React + TypeScript** com tema Tokyo Night, projetado para deep work e flow state seguindo o **Ultimate Ubuntu Blueprint**.

> **Live:** https://github.com/Lohiel/flow-dashboard

---

## 🎯 Visão Geral

O Flow Dashboard é uma aplicação desktop nativa que centraliza:

- **Timer imersivo** — Pomodoro 50/10 (ultradian rhythm) com breathing guide
- **Sessões de trabalho** — Registro, tags, estatísticas, relatórios semanais
- **Gatilhos de distração** — Captura rápida, categorização, revisão semanal
- **Mini-timer flutuante** — Always-on-top para foco contínuo
- **Integração Spotify** — Playlists de foco, controle nativo
- **Modo Lazer (Leisure Mode)** — Acesso time-boxed a sites bloqueados via `/etc/hosts`
- **Sleep Manager** — Agendamento de suspensão/hibernação com notificações
- **Rituais** — Entrada (manhã), encerramento (noite), revisão semanal

---

## 🏗️ Arquitetura

```
flow-dashboard/
├── src/                    # Frontend React + TypeScript
│   ├── components/         # UI components (Tokyo Night design system)
│   ├── hooks/              # Custom hooks (useData, useTimer, useBreathing)
│   ├── lib/                # Business logic (api, tracker, reports, sleep, triggers)
│   ├── pages/              # Page components (Flow, Sessions, Triggers, Settings, Sleep, Leisure)
│   ├── types/              # TypeScript types
│   └── App.tsx             # Root component + providers
├── src-tauri/              # Backend Rust (Tauri v2)
│   ├── src/
│   │   ├── commands.rs     # Tauri commands (invoke from frontend)
│   │   ├── main.rs         # Entry point, tray, menu, window setup
│   │   ├── state.rs        # AppState (Arc<RwLock<>>) + persistence
│   │   ├── storage.rs      # JSON file storage (~/.local/share/flow-dashboard/)
│   │   ├── sessions.rs     # Session CRUD, stats, weekly reports
│   │   ├── triggers.rs     # Trigger CRUD, categories, weekly review
│   │   ├── spotify.rs      # Spotify Web API integration (OAuth + PKCE)
│   │   ├── spotify_bridge.rs # WebSocket bridge for Spotify Web Playback SDK
│   │   ├── commands.rs     # System commands (leisure-mode, sleep, hosts)
│   │   ├── scripts.rs      # External script execution (rituals, capture)
│   │   ├── tray.rs         # System tray menu
│   │   ├── validate.rs     # Input validation
│   │   └── watcher.rs      # File watcher for config changes
│   ├── Cargo.toml
│   ├── tauri.conf.json     # Tauri config (window, bundle, plugins)
│   └── build.rs            # Build script (version, git hash)
├── .github/workflows/      # CI/CD (optional)
└── package.json            # Frontend deps + scripts
```

### Tech Stack

| Camada | Tecnologia |
|--------|------------|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS |
| **UI** | Componentes próprios (Tokyo Night), Radix primitives |
| **Estado** | React Context + `useData` hook (polling 10-15s fallback) |
| **Backend** | Rust, Tauri v2, Tokio, Serde |
| **Persistência** | JSON em `~/.local/share/flow-dashboard/` |
| **Sistema** | Systemd timers, `/etc/hosts` management, DBus/Notifications |
| **Spotify** | Web API + Web Playback SDK (WebSocket bridge) |

---

## ⚡ Funcionalidades Principais

### Timer & Flow (FlowPage)
- **Pomodoro 50/10** — Ciclos ultradianos com transição suave
- **Breathing Guide** — Animação 4-7-8 sincronizada com breaks
- **Mini-timer** — Janela flutuante always-on-top (Frameless, transparent)
- **Projetos/Projetos** — Seleção rápida, cores, tempo estimado vs real
- **Auto-pause** — Detecta inatividade (configurável)

### Sessões (SessionsPage)
- **CRUD completo** — Iniciar, pausar, retomar, finalizar, editar, excluir
- **Tags** — Categorização flexível (trabalho, estudo, pessoal, etc.)
- **Estatísticas** — Tempo total, média, streak, heatmap semanal
- **Relatório semanal** — Geração automática (Markdown), exportação

### Gatilhos (TriggersPage)
- **Captura rápida** — `Super+T` ou botão flutuante → modal em <200ms
- **Categorias** — Interno/Externo, Digital/Físico, Emocional/Ambiental
- **Revisão semanal** — Agrupamento por padrão, ações corretivas
- **Estatísticas** — Frequência, horários de pico, evolução temporal

### Modo Lazer (LeisurePage)
- **Time-boxed** — 30/60/90 min ou custom
- **Mecanismo** — Edita `/etc/hosts` (comenta linhas de bloqueio) + `systemd` timer para restauração
- **Scripts** — `~/.local/bin/leisure-mode.sh start|stop|status`
- **Persistência** — Sobrevive a reboot (systemd oneshot + timer)

### Sleep Manager (SleepPage)
- **Agendamento** — Suspend/hibernate em horário fixo ou countdown
- **Notificações** — 30min, 10min, 5min, 1min antes
- **Snooze** — Adiar em 10/30/60 min
- **Integração** — `systemctl suspend/hibernate`, `logind` inhibitors

### Spotify Integration
- **OAuth + PKCE** — Fluxo seguro, tokens em `~/.local/share/flow-dashboard/spotify_tokens.json`
- **Playlists de foco** — Busca, seleção, shuffle, repeat
- **Web Playback SDK** — Controle nativo (play/pause/next/prev/volume/seek) via WebSocket bridge
- **Device selection** — Escolhe device ativo (desktop, mobile, web)

### Rituais
| Ritual | Script | Trigger |
|--------|--------|---------|
| **Entrada** | `~/.local/bin/ritual-entrada.sh` | Login / App start |
| **Encerramento** | `~/.local/bin/ritual-encerramento.sh` | Fim do dia / App quit |
| **Revisão semanal** | `~/.local/bin/revisar-gatilhos.sh` | Domingo / Manual |
| **Reset ambiente** | `~/.local/bin/env-reset.sh` | Troca de contexto |

---

## 🚀 Instalação

### Pré-requisitos
```bash
# Sistema
sudo apt update && sudo apt install -y \
  libwebkit2gtk-4.1-dev libayatana-appindicator3-dev \
  librsvg2-dev patchelf pkg-config libssl-dev \
  libgtk-3-dev libayatana-appindicator3-dev \
  libwebkit2gtk-4.1-dev libsoup2.4-dev \
  libjavascriptcoregtk-4.1-dev

# Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"
rustup default stable

# Node.js (via fnm/nvm)
fnm install 20 && fnm use 20
# ou
nvm install 20 && nvm use 20

# Tauri CLI
cargo install tauri-cli --version "^2"
```

### Build
```bash
git clone https://github.com/Lohiel/flow-dashboard.git
cd flow-dashboard

# Frontend deps
npm install

# Build Tauri (produz .deb/.AppImage em src-tauri/target/release/bundle/)
npm run tauri build
# ou direto:
cargo build --release --manifest-path src-tauri/Cargo.toml
```

### Instalar .deb
```bash
sudo dpkg -i src-tauri/target/release/bundle/deb/flow-dashboard_*_amd64.deb
sudo apt -f install
```

### Autostart (opcional)
```bash
# Cria .desktop em ~/.config/autostart/
cp assets/flow-dashboard.desktop ~/.config/autostart/
# O script aponta para ~/.local/bin/flow-dashboard (wrapper que chama o binário instalado)
```

---

## ⚙️ Configuração

### Variáveis de Ambiente
```bash
# ~/.config/flow-dashboard/env (ou .env na raiz do projeto)
SPOTIFY_CLIENT_ID=your_client_id
SPOTIFY_CLIENT_SECRET=your_client_secret
SPOTIFY_REDIRECT_URI=http://localhost:8888/callback
```

### Estrutura de Dados
```
~/.local/share/flow-dashboard/
├── sessions.json         # Sessões de trabalho
├── triggers.json         # Gatilhos capturados
├── projects.json         # Projetos/cores
├── settings.json         # Configurações do app
├── spotify_tokens.json   # OAuth tokens (auto-refresh)
├── leisure-mode/         # Estado do leisure mode
│   ├── active            # flag (exists = ativo)
│   ├── ends_at           # timestamp ISO
│   └── original_hosts    # backup do /etc/hosts
└── sleep/                # Agendamentos de sleep
    └── schedule.json
```

### Tokyo Night Theme
Cores definidas em `tailwind.config.js` e `src/index.css`:
```css
:root {
  --bg: #1a1b26;
  --bg-alt: #24283b;
  --fg: #c0caf5;
  --muted: #565f89;
  --accent: #7aa2f7;
  --accent-alt: #bb9af7;
  --border: #292e42;
  --success: #9ece6a;
  --warning: #e0af68;
  --error: #f7768e;
}
```

---

## 🎹 Atalhos Globais

| Atalho | Ação |
|--------|------|
| `Super+Shift+F` | Abrir/Fechar Flow Dashboard |
| `Super+T` | Capturar gatilho rápido |
| `Super+Shift+T` | Abrir TriggersPage |
| `Super+L` | Toggle Leisure Mode |
| `Super+Shift+S` | Sleep Manager (abrir) |
| `Super+Shift+R` | Ritual de entrada |

> Configurados via `src-tauri/src/main.rs` (GlobalShortcut) + GNOME custom shortcuts.

---

## 📦 Scripts de Sistema (`~/.local/bin/`)

| Script | Descrição |
|--------|-----------|
| `flow-dashboard` | Wrapper para binário instalado |
| `leisure-mode.sh start\|stop\|status [min]` | Gerencia modo lazer |
| `ritual-entrada.sh` | Ritual matinal interativo → abre Ghostty |
| `ritual-encerramento.sh` | Encerramento: exporta relatório, backup |
| `revisar-gatilhos.sh` | Revisão semanal guiada (fzf + editor) |
| `env-reset.sh` | Reset de ambiente (tmux, hosts, notificações) |
| `sleep-manager.sh schedule\|cancel\|status` | Agenda sleep/hibernate |

---

## 🔧 Desenvolvimento

### Dev Mode (Hot Reload)
```bash
# Terminal 1: Frontend (Vite)
npm run dev

# Terminal 2: Backend (Tauri)
npm run tauri dev
# ou
cargo run --manifest-path src-tauri/Cargo.toml
```

### Estrutura de Commits
```
feat: nova funcionalidade
fix: correção de bug
chore: manutenção, deps, build
docs: documentação
refactor: refatoração sem mudança de comportamento
test: testes
style: formatação, lint
```

### Testes
```bash
# Frontend
npm run test        # Vitest + React Testing Library
npm run test:ui     # UI mode

# Backend
cargo test --manifest-path src-tauri/Cargo.toml
```

### Lint/Format
```bash
npm run lint        # ESLint + Prettier
cargo fmt --all     # Rustfmt
cargo clippy        # Clippy lints
```

---

## 📊 Build & Distribuição

### GitHub Actions (`.github/workflows/release.yml`)
```yaml
# Build matrix: ubuntu-latest, windows-latest, macos-latest
# Artifacts: .deb, .AppImage, .msi, .dmg
# Auto-release on tag push (v*)
```

### Versionamento
- `Cargo.toml` + `package.json` + `src-tauri/tauri.conf.json` sincronizados
- `build.rs` injeta `git describe --tags --always --dirty` no binário
- Tag: `v<major>.<minor>.<patch>`

---

## 🐛 Troubleshooting

### Tauri não carrega (localhost refused)
```bash
# SEMPRE use npm run tauri build / npm run tauri dev
# NÃO use cargo build direto — embute devUrl e falha em produção
```

### Emit → Listen não chega ao JS (Tauri 2.12)
```rust
// Backend: app_handle.emit("event-name", payload).unwrap();
// Frontend: useData hook tem polling 10-15s como fallback
// Verifique: window.__TAURI__.event.listen()
```

### Spotify Web Playback SDK não conecta
- Verifique `SPOTIFY_CLIENT_ID` no Spotify Developer Dashboard
- Redirect URI: `http://localhost:8888/callback` (exato)
- Browser permite popups para `localhost:8888`

### Leisure Mode não restaura `/etc/hosts`
```bash
# Verifique systemd timer
systemctl list-timers --all | grep leisure
systemctl status leisure-mode-restore.service
# Logs
journalctl -u leisure-mode-restore -f
```

### Permissão `/etc/hosts`
```bash
# leisure-mode.sh usa sudo tee
# Configure NOPASSWD em /etc/sudoers.d/flow-dashboard:
# lohan ALL=(ALL) NOPASSWD: /usr/bin/tee /etc/hosts
```

---

## 📄 Licença

MIT License — veja [LICENSE](LICENSE)

---

## 🤝 Contribuição

1. Fork → Branch (`feat/nova-funcionalidade`)
2. Commit convencional + testes
3. PR com descrição clara + screenshots se UI
4. CI passa → Review → Merge

---

## 📚 Referências

- **Ultimate Ubuntu Blueprint** — Filosofia de deep work/flow state
- **Tauri v2 Docs** — https://tauri.app/v2/
- **Tokyo Night Theme** — https://github.com/tokyo-night/tokyo-night-vscode-theme
- **Spotify Web API** — https://developer.spotify.com/documentation/web-api/
- **Systemd Timers** — https://www.freedesktop.org/software/systemd/man/systemd.timer.html

---

> **Desenvolvido com ❤️ para otimizar flow state no Ubuntu 24.04+ (GNOME/Wayland)**