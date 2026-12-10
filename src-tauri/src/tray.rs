use std::sync::{Mutex, OnceLock};
use chrono::Utc;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

/// Handle do menu da bandeja para atualizar o item de status em runtime.
static TRAY_MENU: OnceLock<Mutex<Option<Menu<Wry>>>> = OnceLock::new();
/// Id fixo do tray (lookup via tray_by_id em update_status).
const TRAY_ID: &str = "main";

/// Duração legível ("42min", "1h05min") para o item de status.
fn fmt_elapsed(secs: u64) -> String {
    if secs >= 3600 {
        format!("{}h{:02}min", secs / 3600, (secs % 3600) / 60)
    } else {
        format!("{}min", secs / 60)
    }
}

/// Atualiza o item de status da bandeja com a sessão em andamento (estilo
/// Toggl: a atividade corrente fica visível sem abrir o app). Chamado no
/// boot e após toda mutação que afeta a sessão ativa (comandos).
pub fn update_status(app: &AppHandle<Wry>) {
    let ativa = crate::sessions::load_all()
        .ok()
        .and_then(|list| crate::sessions::active_from(&list).cloned());
    let (status, tooltip) = match &ativa {
        Some(s) => {
            let desc = s.alvo.clone().unwrap_or_else(|| s.trilha.clone());
            // duração por wall clock (duration_secs só é calculado ao encerrar)
            let elapsed = chrono::DateTime::parse_from_rfc3339(&s.started_at)
                .map(|t| {
                    Utc::now()
                        .signed_duration_since(t.with_timezone(&Utc))
                        .num_seconds()
                        .max(0) as u64
                })
                .unwrap_or(0);
            let status = format!("▶ {} · {}", desc, fmt_elapsed(elapsed));
            (status.clone(), status)
        }
        None => ("Sem sessão em andamento".to_string(), "Flow Dashboard".to_string()),
    };
    // Item de menu: fonte confiável no GNOME (AppIndicator não renderiza tooltip).
    if let Some(menu) = TRAY_MENU.get().and_then(|m| m.lock().ok()) {
        if let Some(menu) = menu.as_ref() {
            if let Some(tauri::menu::MenuItemKind::MenuItem(item)) = menu.get("sess_status") {
                let _ = item.set_text(&status);
            }
        }
    }
    // Tooltip: unsupported no Linux (libappindicator) — best-effort p/ KDE/XFCE.
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let _ = tray.set_tooltip(Some(&tooltip));
    }
}

/// Cria (se necessário) a janela secundária do mini timer. Sem decoração,
/// sempre no topo (best-effort em Wayland), sem roubar foco, invisível até
/// o show explícito (evita flash e foco indevido na criação).
pub fn ensure_mini_timer(app: &AppHandle<Wry>) -> tauri::Result<tauri::WebviewWindow<Wry>> {
    if let Some(w) = app.get_webview_window("mini-timer") {
        return Ok(w);
    }
    tauri::WebviewWindowBuilder::new(
        app,
        "mini-timer",
        tauri::WebviewUrl::App("index.html".into()),
    )
    .title("Mini Timer — Flow Dashboard")
    .inner_size(340.0, 218.0)
    .min_inner_size(260.0, 180.0)
    .decorations(false)
    // Redimensionável: o grip no canto chama start_resize_dragging (o
    // compositor manipula a janela — funciona em Wayland e X11).
    .resizable(true)
    .always_on_top(true) // X11: efetivo; Wayland: compositor pode ignorar (GTK no-op)
    .skip_taskbar(true) // mesmo padrão — best-effort por ambiente
    .focused(false)
    .visible(false)
    .icon(Image::from_bytes(include_bytes!("../icons/128x128@2x.png"))?)?
    .build()
}

/// Mostra o mini timer (criando-o se necessário), sem roubar foco de outros apps.
pub fn show_mini_timer(app: &AppHandle<Wry>) {
    match ensure_mini_timer(app) {
        Ok(w) => {
            if let Err(e) = w.show() {
                crate::storage::log_event(&format!("mini: falha ao mostrar: {e}"));
            }
        }
        Err(e) => crate::storage::log_event(&format!("mini: falha ao criar janela: {e}")),
    }
}

/// Alterna mini timer (bandeja / atalho via arquivo-sinal). Criar a janela
/// NÃO encerra sessão nem mexe no timer — é só apresentação.
pub fn toggle_mini_timer(app: &AppHandle<Wry>) {
    match ensure_mini_timer(app) {
        Ok(w) => {
            let visivel = w.is_visible().unwrap_or(false);
            let res = if visivel { w.hide() } else { w.show() };
            if let Err(e) = res {
                crate::storage::log_event(&format!("mini: falha ao alternar: {e}"));
            } else {
                crate::storage::log_event(&format!(
                    "mini: {}",
                    if visivel { "ocultado" } else { "exibido" }
                ));
            }
        }
        Err(e) => crate::storage::log_event(&format!("mini: falha ao criar janela: {e}")),
    }
}

/// Injeta um "poke" de sincronização do timer nas janelas (padrão fd:* do
/// projeto — o emit→listen do Tauri 2.12 não entrega eventos ao JS).
/// Usado por: comandos de sessão (stop de sessão de foco) e comando
/// timer_remote (pausa/retomada vindas do mini timer).
pub fn inject_timer_remote(app: &AppHandle<Wry>, op: &str, labels: &[&str]) {
    let js = format!(
        "window.dispatchEvent(new CustomEvent('fd:timer-remote', {{ detail: '{op}' }}))"
    );
    for label in labels {
        if let Some(window) = app.get_webview_window(label) {
            if let Err(e) = window.eval(&js) {
                crate::storage::log_event(&format!(
                    "timer-remote: falha ao injetar '{op}' em '{label}': {e}"
                ));
            }
        }
    }
}

/// Cria ícone + menu + handlers da bandeja. Falha de tray não derruba o app (log + continua).
pub fn setup_tray(app: &AppHandle<Wry>) -> tauri::Result<TrayIcon<Wry>> {
    // ---- Menu (PT-BR) ----
    // Item de status (desabilitado): mostra a sessão em andamento —
    // atualizado por update_status em toda mutação de sessão.
    let sess_status = MenuItem::with_id(app, "sess_status", "Sem sessão em andamento", false, None::<&str>)?;
    let abrir = MenuItem::with_id(app, "open", "Abrir Flow Dashboard", true, None::<&str>)?;
    let iniciar_flow = MenuItem::with_id(app, "start_flow", "Iniciar Flow", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let leisure_yt = MenuItem::with_id(
        app,
        "leisure_youtube",
        "Leisure: YouTube",
        true,
        None::<&str>,
    )?;
    let leisure_social =
        MenuItem::with_id(app, "leisure_social", "Leisure: Social", true, None::<&str>)?;
    let leisure_research = MenuItem::with_id(
        app,
        "leisure_research",
        "Leisure: Research",
        true,
        None::<&str>,
    )?;
    let leisure_stop = MenuItem::with_id(app, "leisure_stop", "Parar Leisure", true, None::<&str>)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let sep3 = PredefinedMenuItem::separator(app)?;
    let timer_stop = MenuItem::with_id(app, "timer_stop", "Parar sessão", true, None::<&str>)?;
    let timer_resume = MenuItem::with_id(
        app,
        "timer_resume",
        "Retomar última sessão",
        true,
        None::<&str>,
    )?;
    let sair = MenuItem::with_id(app, "quit", "Sair", true, None::<&str>)?;
    let mini = MenuItem::with_id(app, "mini_toggle", "Mini timer", true, None::<&str>)?;

    let menu = Menu::new(app)?;
    menu.append(&sess_status)?;
    menu.append(&abrir)?;
    menu.append(&iniciar_flow)?;
    menu.append(&sep1)?;
    menu.append(&leisure_yt)?;
    menu.append(&leisure_social)?;
    menu.append(&leisure_research)?;
    menu.append(&leisure_stop)?;
    menu.append(&sep2)?;
    menu.append(&timer_stop)?;
    menu.append(&timer_resume)?;
    menu.append(&mini)?;
    menu.append(&sep3)?;
    menu.append(&sair)?;

    // Handle do menu guardado p/ update_status em runtime (OnceLock: set único).
    let _ = TRAY_MENU.set(Mutex::new(Some(menu.clone())));

    // ---- Ícone (RGBA obrigatório no Linux) ----
    let icon = Image::from_bytes(include_bytes!("../icons/32x32.png"))?;

    let tray = TrayIconBuilder::with_id(TRAY_ID)
        .icon(icon)
        .tooltip("Flow Dashboard")
        .menu(&menu)
        // clique esquerdo no ícone controla a janela; menu abre no clique direito
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let id = event.id().as_ref();
            match id {
                "open" => show_main_window(app),
                "start_flow" => trigger_start_flow(app),
                "leisure_youtube" => trigger_start_leisure(app, "youtube"),
                "leisure_social" => trigger_start_leisure(app, "social"),
                "leisure_research" => trigger_start_leisure(app, "research"),
                "leisure_stop" => trigger_stop_leisure(app),
                "timer_stop" => trigger_stop_session(app),
                "timer_resume" => trigger_resume_last_session(app),
                "mini_toggle" => toggle_mini_timer(app),
                "quit" => {
                    app.exit(0);
                }
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button, .. } = event {
                if button == tauri::tray::MouseButton::Left {
                    // alterna: visível → foca; oculto → mostra
                    if let Some(window) = tray.app_handle().get_webview_window("main") {
                        if window.is_visible().unwrap_or(false) {
                            let _ = window.set_focus();
                        } else {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                }
            }
        })
        .build(app)?;

    Ok(tray)
}

/// Mostra e foca a janela principal (idempotente).
pub fn show_main_window(app: &AppHandle<Wry>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

/// Ação compartilhada "iniciar flow" (atalho global, tray e watcher do
/// arquivo-sinal). Mostra a janela e injeta o evento DOM direto no webview:
/// o pipeline emit→listen do Tauri 2.12 não entrega eventos ao JS, e o plugin
/// global-shortcut usa X11 (não dispara com apps Wayland em foco).
pub fn trigger_start_flow(app: &AppHandle<Wry>) {
    show_main_window(app);
    if let Some(window) = app.get_webview_window("main") {
        match window.eval("window.dispatchEvent(new CustomEvent('fd:start-flow'))") {
            Ok(()) => crate::storage::log_event("flow: iniciar-flow disparado (evento injetado)"),
            Err(e) => crate::storage::log_event(&format!("flow: falha ao injetar evento: {e}")),
        }
    }
}

/// Inicia um modo de lazer a partir da bandeja/atalho: mostra a janela e injeta
/// 'fd:start-leisure' com o modo no detail. O LeisurePage decide a duração
/// (mesma tabela da página — sem duplicar valores entre Rust e TS).
/// `mode` vem de IDs fixos do menu (não de entrada do usuário).
pub fn trigger_start_leisure(app: &AppHandle<Wry>, mode: &str) {
    show_main_window(app);
    if let Some(window) = app.get_webview_window("main") {
        let js = format!(
            "window.dispatchEvent(new CustomEvent('fd:start-leisure', {{ detail: '{mode}' }}))"
        );
        match window.eval(&js) {
            Ok(()) => crate::storage::log_event(&format!(
                "tray: leisure '{mode}' solicitado (evento injetado)"
            )),
            Err(e) => {
                crate::storage::log_event(&format!("tray: falha ao injetar leisure '{mode}': {e}"))
            }
        }
    }
}

/// Encerra o leisure mode direto da bandeja (janela pode estar fechada).
/// O script é NOPASSWD no sudoers e já faz a restauração do /etc/hosts.
pub fn trigger_stop_leisure(_app: &AppHandle<Wry>) {
    tauri::async_runtime::spawn(async move {
        match crate::scripts::run_script(crate::commands::SCRIPT_LEISURE, &["off".to_string()], 30)
            .await
        {
            Ok(out) if out.success => {
                crate::storage::log_event("tray: leisure mode encerrado pela bandeja");
            }
            Ok(out) => crate::storage::log_event(&format!(
                "tray: falha ao encerrar leisure (exit {}): {}",
                out.exit_code,
                out.stderr.trim()
            )),
            Err(e) => crate::storage::log_event(&format!("tray: erro ao encerrar leisure: {e}")),
        }
    });
}


/// Parar a sessão em andamento direto da bandeja (janela pode estar fechada).
/// O registro persiste em sessions.jsonl com duração por wall clock —
/// o MESMO modelo da interface (rastreador da página Flow).
pub fn trigger_stop_session(app: &AppHandle<Wry>) {
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let app = &handle;
        match crate::commands::stop_session(handle.clone(), None, None, None, None) {
            Ok(s) => {
                let desc = s.alvo.clone().unwrap_or_else(|| s.trilha.clone());
                crate::storage::log_event(&format!(
                    "tray: sessão encerrada pela bandeja ({}) {}s",
                    desc, s.duration_secs
                ));
                notify_ok(app, "Sessão encerrada", &desc);
            }
            Err(e) => {
                crate::storage::log_event(&format!("tray: falha ao parar sessão: {e}"));
                notify_ok(app, "Flow Dashboard", "Nenhuma sessão em andamento");
            }
        }
    });
}

/// Retomar a última sessão pela bandeja: inicia uma NOVA sessão com a mesma
/// trilha/tag/alvo (sem sobrepor a anterior — o backend encerra automaticamente
/// qualquer sessão ativa antes de criar a nova).
pub fn trigger_resume_last_session(app: &AppHandle<Wry>) {
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let app = &handle;
        let sessions = match crate::sessions::load_all() {
            Ok(list) => list,
            Err(e) => {
                crate::storage::log_event(&format!("tray: falha ao ler sessões: {e}"));
                return;
            }
        };
        let last = sessions
            .iter()
            .filter(|s| s.ended_at.is_some())
            .max_by_key(|s| s.started_at.clone());
        let Some(last) = last else {
            notify_ok(app, "Flow Dashboard", "Nenhuma atividade anterior para retomar");
            return;
        };
        let desc = last.alvo.clone().unwrap_or_else(|| last.trilha.clone());
        match crate::commands::start_session(
            handle.clone(),
            last.trilha.clone(),
            last.tag.clone(),
            last.alvo.clone(),
            None,
            "manual".to_string(),
        ) {
            Ok(s) => {
                crate::storage::log_event(&format!(
                    "tray: sessão retomada pela bandeja ({})",
                    s.alvo.clone().unwrap_or_else(|| s.trilha.clone())
                ));
                notify_ok(app, "Sessão iniciada", &desc);
            }
            Err(e) => {
                crate::storage::log_event(&format!("tray: falha ao retomar sessão: {e}"));
                notify_ok(app, "Flow Dashboard", &format!("Falha ao retomar: {e}"));
            }
        }
    });
}

/// Notificação best-effort para feedback da bandeja (falha de notify só loga).
fn notify_ok(app: &AppHandle<Wry>, title: &str, body: &str) {
    use tauri_plugin_notification::NotificationExt;
    let _ = app
        .notification()
        .builder()
        .title(title)
        .body(body)
        .show();
}
