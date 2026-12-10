use notify_debouncer_full::notify::RecursiveMode;
use notify_debouncer_full::{new_debouncer, DebounceEventResult};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

/// Observa o DIRETÓRIO pai (não os arquivos): triggers.log e current-micro-task.txt
/// podem não existir ainda — observação de arquivo inexistente mataria o watcher.
/// Emite 'triggers-log-changed' e 'micro-task-changed' quando os arquivos-alvo mudam.
pub fn start_watcher(app_handle: AppHandle) {
    std::thread::spawn(move || {
        let Some(dir) = dirs::home_dir().map(|h| h.join(".local/share/leisure-mode")) else {
            crate::storage::log_event("watcher: sem diretório home; watcher desativado");
            return;
        };
        let triggers = dir.join("triggers.log");
        let micro_task = dir.join("current-micro-task.txt");
        // Arquivo-sinal do atalho global do GNOME (Wayland): o keybinding nativo
        // grava aqui e o watcher dispara o início do flow. O plugin
        // global-shortcut do Tauri é X11-only e não dispara no Wayland.
        let flow_signal = dir.join("flow-start.signal");
        // Atalho global do mini timer (Wayland: o global-shortcut é X11-only;
        // o keybinding nativo do GNOME grava este arquivo — mesmo padrão do flow).
        let mini_signal = dir.join("mini-toggle.signal");

        // O diretório pode não existir no primeiro boot (nenhum leisure mode
        // executado ainda) — criamos em vez de desativar o watcher.
        if let Err(e) = std::fs::create_dir_all(&dir) {
            crate::storage::log_event(&format!("watcher: falha ao criar {dir:?}: {e:?}"));
            return;
        }

        let mut debouncer = match new_debouncer(
            Duration::from_millis(500),
            None,
            move |res: DebounceEventResult| {
                match res {
                    Ok(events) => {
                        // 1 log por flush (o debouncer entrega N eventos juntos)
                        let mut hit_triggers = false;
                        let mut hit_micro = false;
                        let mut hit_flow = false;
        let mut hit_mini = false;
                        for event in events {
                            // ignora Access/Open/Close: só mudança de conteúdo interessa
                            if !matches!(
                                event.kind,
                                notify_debouncer_full::notify::event::EventKind::Create(_)
                                    | notify_debouncer_full::notify::event::EventKind::Modify(_)
                                    | notify_debouncer_full::notify::event::EventKind::Remove(_)
                            ) {
                                continue;
                            }
                            for path in &event.paths {
                                if *path == triggers {
                                    hit_triggers = true;
                                } else if *path == micro_task {
                                    hit_micro = true;
                                } else if *path == flow_signal {
                                    hit_flow = true;
                                } else if *path == mini_signal {
                                    hit_mini = true;
                                }
                            }
                        }
                        if hit_triggers {
                            let _ = app_handle.emit("triggers-log-changed", ());
                        }
                        if hit_micro {
                            let _ = app_handle.emit("micro-task-changed", ());
                        }
                        if hit_flow {
                            // Sem truncate aqui: uma escrita do watcher geraria um
                            // novo evento Modify e um loop infinito. O script do
                            // keybinding grava um timestamp novo a cada acionamento,
                            // então cada disparo é uma escrita genuína.
                            crate::tray::trigger_start_flow(&app_handle);
                        }
                        if hit_mini {
                            // Alterna o mini timer (mesma ação da bandeja).
                            crate::tray::toggle_mini_timer(&app_handle);
                        }
                        if hit_triggers || hit_micro || hit_flow || hit_mini {
                            crate::storage::log_event("watcher: dados de leisure atualizados");
                        }
                    }
                    Err(errors) => {
                        crate::storage::log_event(&format!(
                            "watcher: erros de observação: {errors:?}"
                        ));
                    }
                }
            },
        ) {
            Ok(d) => d,
            Err(e) => {
                crate::storage::log_event(&format!("watcher: falha ao criar debouncer: {e:?}"));
                return;
            }
        };

        // Observa com retry: sistemas de arquivo ainda montando / concorrência
        // com outras instâncias podem falhar transitivamente no primeiro boot.
        let mut watching = false;
        for attempt in 0..10 {
            match debouncer.watch(&dir, RecursiveMode::NonRecursive) {
                Ok(()) => {
                    watching = true;
                    break;
                }
                Err(e) if attempt == 9 => {
                    crate::storage::log_event(&format!(
                        "watcher: falha ao observar {dir:?} após 10 tentativas: {e:?}"
                    ));
                }
                Err(_) => std::thread::sleep(Duration::from_secs(1)),
            }
        }

        if watching {
            crate::storage::log_event(&format!("watcher: observando {dir:?}"));
        } else {
            return;
        }

        // mantém a thread viva segurando o debouncer (sem busy-loop)
        std::thread::park();
    });
}
