use crate::storage::{self, Settings};
use chrono::Local;
use std::sync::RwLock;
use tauri::AppHandle;

/// Entrada de cache da última execução de um script: (script, timestamp, exit_code).
type ExecRecord = (String, String, Option<i32>);

/// Estado compartilhado da aplicação (injetado via `app.manage`).
pub struct AppState {
    pub app_handle: AppHandle,
    settings: RwLock<Settings>,
    last_execution: RwLock<Vec<ExecRecord>>,
}

impl AppState {
    pub fn new(app_handle: AppHandle) -> Self {
        Self {
            app_handle,
            settings: RwLock::new(Settings::load()),
            last_execution: RwLock::new(Vec::new()),
        }
    }

    /// Cópia das configurações atuais. Lock envenenado é recuperado (nunca panicar em runtime).
    pub fn get_settings(&self) -> Settings {
        self.settings
            .read()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .clone()
    }

    /// Substitui as configurações e persiste em disco.
    pub fn set_settings(&self, settings: Settings) -> Result<(), String> {
        let mut guard = self
            .settings
            .write()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        settings
            .save()
            .map_err(|e| format!("falha ao salvar configurações: {e}"))?;
        *guard = settings;
        Ok(())
    }

    /// Registra a execução mais recente de um script (p/ diagnósticos). Mantém só as 50 últimas.
    pub fn record_execution(&self, script: &str, exit_code: i32) {
        let ts = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let mut guard = self
            .last_execution
            .write()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        guard.retain(|(name, _, _)| name != script);
        guard.push((script.to_string(), ts, Some(exit_code)));
        let len = guard.len();
        if len > 50 {
            guard.drain(..len - 50);
        }
    }

    /// Última execução registrada de um script: (timestamp, exit_code).
    pub fn last_execution_for(&self, script: &str) -> Option<(String, i32)> {
        let guard = self
            .last_execution
            .read()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        guard
            .iter()
            .rev()
            .find(|(name, _, _)| name == script)
            .map(|(_, ts, code)| (ts.clone(), code.unwrap_or(-1)))
    }

    /// Loga no app.log (best-effort).
    pub fn log(&self, message: &str) {
        storage::log_event(message);
    }
}
