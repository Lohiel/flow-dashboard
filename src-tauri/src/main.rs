//! Flow Dashboard — backend Tauri v2.
//! Princípios: nenhum bloqueio da UI (comandos async + timeout), validação de
//! toda entrada, caminhos resolvidos contra $HOME, erros legíveis em PT-BR,
//! zero unwrap/expect em runtime.

mod commands;
mod project_links;
mod scripts;
mod spotify;
mod spotify_bridge;
mod sessions;
mod state;
mod storage;
mod tray;
mod triggers;
mod validate;
mod watcher;

use tauri::{image::Image, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

fn main() {
    // Atalhos globais (Copy — cópias diretas p/ handler e setup)
    let sc_flow = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyF);
    let sc_leisure = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyL);
    let sc_toggle = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyS);
    let sc_flow_h = sc_flow;
    let sc_leisure_h = sc_leisure;
    let sc_flow_s = sc_flow;
    let sc_leisure_s = sc_leisure;
    let sc_toggle_s = sc_toggle;

    let builder = tauri::Builder::default()
        // Single-instance: o callback roda na PRIMEIRA instância quando uma
        // segunda tenta iniciar (re-login, duplo clique) → traz a janela à frente.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_main_window(app);
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        if shortcut == &sc_flow_h {
                            tray::trigger_start_flow(app);
                        } else if shortcut == &sc_leisure_h {
                            tray::trigger_start_leisure(app, "youtube");
                        } else if shortcut == &sc_toggle {
                            if let Some(window) = app.get_webview_window("main") {
                                if window.is_visible().unwrap_or(false) {
                                    let _ = window.hide();
                                } else {
                                    let _ = window.show();
                                    let _ = window.set_focus();
                                }
                            }
                        }
                    }
                })
                .build(),
        )
        .setup(move |app| {
            let handle = app.handle().clone();
            app.manage(state::AppState::new(handle.clone()));
            if let Err(e) = spotify_bridge::start() {
                storage::log_event(&format!("ponte Spotify indisponível: {e}"));
            }

            // Bandeja: falha é logada mas não derruba o app.
            if let Err(e) = tray::setup_tray(&handle) {
                storage::log_event(&format!("tray indisponível: {e}"));
                eprintln!("tray indisponível: {e}");
            }
            // Status inicial do item da bandeja (sessão restaurada do boot, se houver).
            tray::update_status(&handle);

            // Atalhos globais.
            let gs = app.global_shortcut();
            gs.register(sc_flow_s)
                .map_err(|e| format!("atalho Ctrl+Shift+F: {e}"))?;
            gs.register(sc_leisure_s)
                .map_err(|e| format!("atalho Ctrl+Shift+L: {e}"))?;
            gs.register(sc_toggle_s)
                .map_err(|e| format!("atalho Ctrl+Shift+S: {e}"))?;

            // Migração única de flow-entries.jsonl → sessions.jsonl (best-effort).
            let importadas = sessions::import_flow_entries_once();
            if importadas > 0 {
                crate::storage::log_event(&format!(
                    "main: {importadas} registro(s) migrado(s) para sessions.jsonl"
                ));
            }

            // Watcher dos logs em thread dedicada (não ocupa o runtime tokio).
            watcher::start_watcher(handle.clone());

            // Fechar janela → bandeja (se configurado). O botão ✕ também passa aqui.
            if let Some(main_window) = handle.get_webview_window("main") {
                // Em GNOME/Wayland o ícone da janela não é inferido do
                // arquivo .desktop. Defini-lo aqui evita o fallback de
                // engrenagem genérica em ambientes que exibem o ícone no dock.
                if let Ok(icon) = Image::from_bytes(include_bytes!("../icons/128x128@2x.png")) {
                    let _ = main_window.set_icon(icon);
                }
                let handle_close = handle.clone();
                main_window.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        let minimize_to_tray = handle_close
                            .try_state::<state::AppState>()
                            .map(|s| s.get_settings().minimize_to_tray)
                            .unwrap_or(true);
                        if minimize_to_tray {
                            if let Some(window) = handle_close.get_webview_window("main") {
                                let _ = window.hide();
                                api.prevent_close();
                            }
                        }
                    }
                });
            }

            storage::log_event("aplicação iniciada");
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_settings,
            commands::save_settings,
            commands::get_leisure_status,
            commands::start_leisure_mode,
            commands::stop_leisure_mode,
            commands::start_ritual_entrada,
            commands::run_revisar_gatilhos,
            commands::run_env_reset,
            commands::get_sleep_manager_status,
            commands::sleep_manager_enable,
            commands::sleep_manager_disable,
            commands::sleep_manager_move_bedtime,
            commands::read_micro_task,
            commands::write_micro_task,
            commands::read_triggers,
            commands::get_flow_sessions,
            commands::add_flow_session,
            commands::get_flow_entries,
            commands::start_time_entry,
            commands::stop_time_entry,
            commands::delete_time_entry,
            commands::continue_time_entry,
            commands::start_session,
            commands::stop_session,
            commands::get_active_session,
            commands::list_sessions,
            commands::get_resume_sessions,
            commands::update_session,
            commands::delete_session,
            commands::create_manual_session,
            commands::get_trilhas,
            project_links::get_project_links,
            project_links::save_project_link,
            project_links::open_project_resource,
            commands::set_trilhas,
            commands::get_script_diagnostics,
            commands::notify,
            commands::minimize_window,
            commands::maximize_window,
            commands::close_window,
            commands::toggle_fullscreen,
            commands::mini_timer_show,
            commands::mini_timer_toggle,
            commands::show_main_window_cmd,
            commands::timer_remote,
            spotify::spotify_local_status,
            spotify::spotify_local_control,
            spotify::spotify_local_open,
            spotify::spotify_play_playlist,
            spotify_bridge::spotify_library,
        ]);

    builder
        .run(tauri::generate_context!())
        .expect("falha ao iniciar o aplicativo Tauri");
}
