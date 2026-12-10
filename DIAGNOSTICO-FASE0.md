# Fase 0 — Diagnóstico (16/10/2026)

## Estado real vs. descrição da missão
A missão descreve um app Tauri + React + TS + Tailwind. O repositório continha uma
**iteração anterior degenerada**: frontend estático de arquivo único (`src-frontend/index.html`)
com o app inteiro em JS inline, criado após a perda do código React original (ver
`~/FLOW_DASHBOARD_*.md` de sessões anteriores). O relatório anterior afirmava
"✅ verificado", mas é fabricado: o módulo JS sequer carregava.

## Bugs encontrados (baseline commit 74dbf66 → migração 6f81e80)

### P0 — não compila / não abre / não funciona
| ID | Arquivo | Causa raiz |
|----|---------|-----------|
| P0-1 | src-frontend/index.html:1268 | `import ... from '@tauri-apps/api/core'` (bare specifier) sem node_modules/bundler/import map → módulo morre, **nenhum botão funciona** |
| P0-2 | /usr/bin/flow-dashboard + autostart | binário instalado (13/10) é anterior ao código atual (15/10); autostart executa versão desatualizada/quebrada |
| P0-3 | src-tauri | sem single-instance (re-login/duplo clique abre 2 janelas) |
| P0-4 | app inteiro | páginas do contrato (Triggers/Sleep/Settings, timers 50/15min) não existem — gate de aceite da missão impossível sem reconstrução |
| P0-5 | src/main.rs | comandos síncronos bloqueantes, sem timeout, erro cru se script ausente |
| P0-6 | repo | sem git (resolvido: init + baseline) |

### P1 — funcionalidade quebrada
- P1-1 `AppState` morto: `leisure_status`/`focus_status` nunca são atualizados.
- P1-2 Polling: spawn de processo a cada 5s, sem timeout, sem proteção contra sobreposição.
- P1-3 `read_triggers_log`: arquivo inteiro em memória, sem limite, linhas malformadas passam.
- P1-4 `write_micro_task_file`: falha se `~/.local/share/leisure-mode/` não existir (hoje o .txt nem existe).
- P1-5 Paths hardcoded `/home/lohan/...`.
- P1-6 Zero persistência (settings/sessões); CSP `null`.

### P2 — UX/performance
- Sem tema dark/light/system; sem tray; sem notificações; sem atalhos; sem estados de loading/erro/vazio padronizados; `.desktop` sem Icon/Terminal/StartupWMClass/delay; sem logs do app; sem i18n centralizado.

## Contratos reais (descobertos, não presumidos)
- `triggers.log`: linhas `[YYYY-MM-DD HH:MM:SS] mode=<modo> duration=<N>min` (28 linhas hoje).
- `leisure-mode.sh <modo> [dur-min]`: modos youtube/social/research/on (+ off/status).
- `ritual-entrada.sh [projeto]`: **interativo** (tmux attach) → app deve disparar em emulador de terminal, nunca com output().
- `revisar-gatilhos.sh [dias]`, `env-reset.sh`, `sleep-manager {status|enable|disable|test|next|skip-today|move-bedtime HH:MM}`: seguros com output capturado + timeout.
- `current-micro-task.txt`: inexistente hoje; app trata ausência com estado vazio.

## Estratégia aprovada (decisão documentada)
Reconstruir o frontend conforme a missão (Vite + React 18 + TS strict + Tailwind Tokyo Night + Recharts) e endurecer o backend Rust, mantendo os scripts intocáveis. Backup: `~/flow-dashboard.bak-2026-10-16-1321`.

## Plano de execução
- Wave 1 (paralelo): AGENTE-INFRA (scaffold frontend raiz) + AGENTE-RUST (backend src-tauri).
- Wave 2 (paralelo): AGENTE-FRONTEND-CORE (5 páginas reais, hooks, timers por timestamp) + AGENTE-INTEGRAÇÃO (autostart, simulação env -i, validação de scripts).
- Wave 3 (paralelo): AGENTE-QA (Vitest + cargo test + adversarial) + AGENTE-REVISOR (red team do diff).
- Gate final (coordenador): tsc, build (tamanhos antes/depois), clippy -D warnings, cargo test, tauri build, execução real do app, teste de script ausente, simulação de autostart com env limpo.
