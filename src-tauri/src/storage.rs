use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::{self, BufRead, BufReader, Write};
use std::path::PathBuf;

// ---------- Configurações (contrato: src/types/index.ts SettingsSchema) ----------

fn default_theme() -> String {
    "dark".to_string()
}
fn default_flow_minutes() -> u32 {
    50
}
fn default_leisure_minutes() -> u32 {
    15
}
fn default_true() -> bool {
    true
}
/// Configurações do aplicativo com defaults por campo (arquivo parcial/corrompido cai no default).
///
/// Nota (auditoria 2026-10-19): `sleep_bedtime` e `autostart_delay_secs` foram removidos.
/// O bedtime real vive nos drop-ins dos timers systemd (gerenciados por `sleep-manager`),
/// e o autostart aponta direto para o binário — nenhum dos dois tinha efeito aqui.
/// Campos desconhecidos em settings.json antigos são ignorados pelo serde (migração safe).
#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
pub struct Settings {
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_flow_minutes")]
    pub flow_minutes: u32,
    #[serde(default = "default_leisure_minutes")]
    pub leisure_minutes: u32,
    #[serde(default = "default_true")]
    pub minimize_to_tray: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: default_theme(),
            flow_minutes: default_flow_minutes(),
            leisure_minutes: default_leisure_minutes(),
            minimize_to_tray: default_true(),
        }
    }
}

impl Settings {
    /// Carrega as configurações; arquivo ausente ou inválido → defaults.
    pub fn load() -> Self {
        let Some(path) = Self::config_path() else {
            return Self::default();
        };
        match fs::read_to_string(&path) {
            Ok(content) => serde_json::from_str(&content).unwrap_or_default(),
            Err(_) => Self::default(),
        }
    }

    /// Salva as configurações no disco, criando o diretório se preciso.
    pub fn save(&self) -> io::Result<()> {
        let Some(path) = Self::config_path() else {
            return Err(io::Error::other("diretório de configuração indisponível"));
        };
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::write(&path, serde_json::to_string_pretty(self)?)?;
        Ok(())
    }

    fn config_path() -> Option<PathBuf> {
        let base = dirs::config_dir().or_else(|| dirs::home_dir().map(|h| h.join(".config")))?;
        Some(base.join("flow-dashboard").join("settings.json"))
    }
}

// ---------- Sessões de Flow (contrato: FlowSessionSchema) ----------

/// Sessão de foco concluída (append-only em flow-sessions.jsonl).
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct FlowSession {
    pub started_at: String,
    pub ended_at: String,
    pub completed: bool,
    pub minutes: u32,
}

impl FlowSession {
    fn sessions_path() -> Option<PathBuf> {
        let base = dirs::data_dir().or_else(|| dirs::home_dir().map(|h| h.join(".local/share")))?;
        Some(base.join("flow-dashboard").join("flow-sessions.jsonl"))
    }

    /// Carrega todas as sessões; linhas malformadas são ignoradas.
    pub fn load_all() -> io::Result<Vec<FlowSession>> {
        let Some(path) = Self::sessions_path() else {
            return Ok(Vec::new());
        };
        if !path.is_file() {
            return Ok(Vec::new());
        }
        let file = fs::File::open(&path)?;
        let reader = BufReader::new(file);
        Ok(reader
            .lines()
            .map_while(Result::ok)
            .filter_map(|line| serde_json::from_str::<FlowSession>(&line).ok())
            .collect())
    }

    /// Adiciona a sessão ao arquivo (append-only).
    pub fn append(&self) -> io::Result<()> {
        let Some(path) = Self::sessions_path() else {
            return Err(io::Error::other("diretório de dados indisponível"));
        };
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let mut file = OpenOptions::new().create(true).append(true).open(&path)?;
        // UMA write_all: evita intercalação entre appends concorrentes.
        let line = format!("{}\n", serde_json::to_string(self)?);
        file.write_all(line.as_bytes())
    }
}

// ---------- Registros de Tempo (Toggl Style — flow-entries.jsonl) ----------

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct FlowEntry {
    pub id: String,
    pub description: String,
    pub project: String,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub duration_secs: u64,
}

impl FlowEntry {
    pub(crate) fn entries_path() -> Option<PathBuf> {
        let base = dirs::data_dir().or_else(|| dirs::home_dir().map(|h| h.join(".local/share")))?;
        Some(base.join("flow-dashboard").join("flow-entries.jsonl"))
    }

    pub fn load_all() -> io::Result<Vec<FlowEntry>> {
        let Some(path) = Self::entries_path() else {
            return Ok(Vec::new());
        };
        if !path.is_file() {
            return Ok(Vec::new());
        }
        let file = fs::File::open(&path)?;
        let reader = BufReader::new(file);
        Ok(reader
            .lines()
            .map_while(Result::ok)
            .filter_map(|line| serde_json::from_str::<FlowEntry>(&line).ok())
            .collect())
    }

    /// Salva todas as entradas de forma ATÔMICA (tmp + rename): um crash no
    /// meio da gravação nunca deixa o JSONL truncado — fica a versão antiga
    /// ou a nova completa.
    pub fn save_all(entries: &[FlowEntry]) -> io::Result<()> {
        let Some(path) = Self::entries_path() else {
            return Err(io::Error::other("diretório de dados indisponível"));
        };
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let tmp = path.with_extension("jsonl.tmp");
        {
            let mut file = fs::File::create(&tmp)?;
            let mut buf = String::new();
            for entry in entries {
                buf.push_str(&serde_json::to_string(entry)?);
                buf.push('\n');
            }
            file.write_all(buf.as_bytes())?;
            let _ = file.sync_all();
        }
        fs::rename(&tmp, &path)
    }
}

// ---------- Log do próprio app (~/.local/share/flow-dashboard/app.log) ----------

/// Registra um evento com timestamp; rotação simples a 1MB (app.log → app.log.1).
/// Nunca falha ruidosamente: log é best-effort.
pub fn log_event(message: &str) {
    let Some(base) = dirs::data_dir().or_else(|| dirs::home_dir().map(|h| h.join(".local/share")))
    else {
        return;
    };
    let dir = base.join("flow-dashboard");
    if fs::create_dir_all(&dir).is_err() {
        return;
    }
    let path = dir.join("app.log");
    let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&path) else {
        return;
    };
    if file.metadata().map(|m| m.len()).unwrap_or(0) > 1_000_000 {
        let old = dir.join("app.log.1");
        let _ = fs::remove_file(&old);
        let _ = fs::rename(&path, &old);
    }
    let ts = chrono::Local::now().format("%Y-%m-%d %H:%M:%S");
    // UMA write_all (não writeln!): o fmt de writeln! faz vários write() e duas
    // threads logando ao mesmo tempo intercalam fragmentos no arquivo.
    let line = format!("[{ts}] {message}\n");
    let _ = file.write_all(line.as_bytes());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_defaults_quando_arquivo_ausente() {
        let s = Settings::default();
        assert_eq!(s.theme, "dark");
        assert_eq!(s.flow_minutes, 50);
        assert_eq!(s.leisure_minutes, 15);
        assert!(s.minimize_to_tray);
    }

    #[test]
    fn settings_campos_antigos_sao_ignorados_migracao() {
        let parsed: Settings = serde_json::from_str(
            r#"{"theme":"light","sleep_bedtime":"22:00","flow_minutes":45,"leisure_minutes":20,"minimize_to_tray":false,"autostart_delay_secs":9}"#,
        )
        .unwrap();
        assert_eq!(parsed.theme, "light");
        assert_eq!(parsed.flow_minutes, 45);
        assert_eq!(parsed.leisure_minutes, 20);
        assert!(!parsed.minimize_to_tray);
    }

    #[test]
    fn settings_parse_parcial_usa_defaults_por_campo() {
        let parsed: Settings = serde_json::from_str(r#"{"theme":"light"}"#).unwrap();
        assert_eq!(parsed.theme, "light");
        assert_eq!(parsed.flow_minutes, 50);
        assert!(parsed.minimize_to_tray);
    }

    #[test]
    fn settings_arquivo_corrompido_cai_no_default() {
        let parsed: Settings = serde_json::from_str("{não é json").unwrap_or_default();
        assert_eq!(parsed, Settings::default());
    }

    #[test]
    fn flow_session_roundtrip_jsonl() {
        let session = FlowSession {
            started_at: "2026-10-16T08:00:00Z".into(),
            ended_at: "2026-10-16T08:50:00Z".into(),
            completed: true,
            minutes: 50,
        };
        let line = serde_json::to_string(&session).unwrap();
        let parsed: FlowSession = serde_json::from_str(&line).unwrap();
        assert_eq!(parsed.minutes, 50);
        assert!(parsed.completed);
    }

    #[test]
    fn flow_entry_roundtrip_jsonl() {
        let entry = FlowEntry {
            id: "test_123".into(),
            description: "Test task".into(),
            project: "Development".into(),
            started_at: "2026-10-21T08:00:00Z".into(),
            ended_at: Some("2026-10-21T08:30:00Z".into()),
            duration_secs: 1800,
        };
        let line = serde_json::to_string(&entry).unwrap();
        let parsed: FlowEntry = serde_json::from_str(&line).unwrap();
        assert_eq!(parsed.id, "test_123");
        assert_eq!(parsed.duration_secs, 1800);
        assert!(parsed.ended_at.is_some());
    }
}
