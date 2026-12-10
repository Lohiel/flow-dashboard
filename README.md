# Flow Dashboard

Dashboard de produtividade **Tauri v2 + React + TypeScript** com tema Tokyo Night para deep work/flow state.

## Stack
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS
- **Backend:** Rust, Tauri v2, Tokio, Serde
- **Dados:** JSON em `~/.local/share/flow-dashboard/`

## Funcionalidades
- Timer Pomodoro 50/10 com breathing guide + mini-timer flutuante
- Sessões com tags, stats, relatório semanal
- Gatilhos de distração (captura rápida `Super+T`, revisão semanal)
- Modo Lazer time-boxed (edita `/etc/hosts` + systemd timer)
- Sleep Manager (agenda suspend/hibernate com notificações)
- Spotify Web API + Web Playback SDK (controle nativo)
- Rituais: entrada, encerramento, revisão semanal, reset ambiente

## Build
```bash
# Pré-reqs: Rust stable, Node 20, libwebkit2gtk-4.1-dev, libayatana-appindicator3-dev
git clone https://github.com/Lohiel/flow-dashboard.git
cd flow-dashboard
npm install
npm run tauri build          # .deb/.AppImage em src-tauri/target/release/bundle/
```

## Dev
```bash
npm run dev                  # Vite (frontend)
npm run tauri dev            # Tauri + hot reload
```

## Scripts sistema (`~/.local/bin/`)
| Script | Uso |
|--------|-----|
| `leisure-mode.sh start\|stop\|status [min]` | Modo lazer |
| `ritual-entrada.sh` | Ritual matinal → Ghostty |
| `ritual-encerramento.sh` | Encerramento + relatório |
| `revisar-gatilhos.sh` | Revisão semanal guiada |
| `env-reset.sh` | Reset ambiente (tmux, hosts, notifs) |
| `sleep-manager.sh schedule\|cancel\|status` | Agenda sleep |

## Atalhos globais
| Tecla | Ação |
|-------|------|
| `Super+Shift+F` | Abrir/Fechar app |
| `Super+T` | Capturar gatilho |
| `Super+L` | Toggle Leisure Mode |

## Configuração
```bash
# ~/.config/flow-dashboard/env
SPOTIFY_CLIENT_ID=xxx
SPOTIFY_CLIENT_SECRET=xxx
SPOTIFY_REDIRECT_URI=http://localhost:8888/callback
```

## Licença
MIT