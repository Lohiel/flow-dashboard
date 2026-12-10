use chrono::{DateTime, Local, NaiveDateTime, TimeZone};
use lazy_static::lazy_static;
use regex::Regex;
use serde::{Deserialize, Serialize};

/// Entrada de `~/.local/share/leisure-mode/triggers.log`
/// Formato real: `[YYYY-MM-DD HH:MM:SS] mode=<modo> duration=<N>min`
/// O timestamp é escrito pelo script com `date` em horário LOCAL — parseado como
/// Local (antes era tratado como UTC, o que empurrava gatilhos das 21:00–23:59
/// para o dia seguinte na agregação do frontend).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TriggerEntry {
    pub timestamp: DateTime<Local>,
    pub mode: String,
    pub duration_min: u32,
}

lazy_static! {
    /// ATENÇÃO: `\[` é escape de UM colchete literal (duplo `\\[` casa barra invertida — bug clássico).
    static ref TRIGGER_RE: Regex = Regex::new(
        r"^\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\] mode=([a-z]+) duration=(\d+)min$"
    )
    .expect("regex de trigger é constante válida");
}

/// Limite de leitura do log (5 MB) — acima disso, apenas as últimas linhas são lidas.
pub const MAX_LOG_BYTES: u64 = 5 * 1024 * 1024;

/// Função PURA: parseia o conteúdo do log ignorando linhas malformadas.
pub fn parse_triggers_content(content: &str) -> Vec<TriggerEntry> {
    content.lines().filter_map(parse_trigger_line).collect()
}

/// Parseia UMA linha; devolve None se malformada.
pub fn parse_trigger_line(line: &str) -> Option<TriggerEntry> {
    let caps = TRIGGER_RE.captures(line.trim())?;
    let date_str = caps.get(1)?.as_str();
    let mode = caps.get(2)?.as_str().to_string();
    let duration_min: u32 = caps.get(3)?.as_str().parse().ok()?;
    let naive = NaiveDateTime::parse_from_str(date_str, "%Y-%m-%d %H:%M:%S").ok()?;
    // Horário local do sistema (o script grava com `date` local). Em transição de
    // fuso ambígua (DST), usa a primeira interpretação — Brasil não tem DST hoje.
    let timestamp = Local
        .from_local_datetime(&naive)
        .single()
        .or_else(|| Local.from_local_datetime(&naive).earliest())?;
    Some(TriggerEntry {
        timestamp,
        mode,
        duration_min,
    })
}

/// Lê e parseia o arquivo real. Arquivo ausente → lista vazia (estado normal).
/// Trunca no meio se passar de MAX_LOG_BYTES (proteção contra arquivo gigante).
pub fn read_triggers_entries() -> Result<Vec<TriggerEntry>, String> {
    let path = dirs::home_dir()
        .map(|h| h.join(".local/share/leisure-mode/triggers.log"))
        .ok_or_else(|| "não foi possível resolver o diretório home".to_string())?;
    if !path.is_file() {
        return Ok(Vec::new());
    }
    let bytes = std::fs::read(&path).map_err(|e| format!("falha ao ler triggers.log: {e}"))?;
    let content = if bytes.len() as u64 > MAX_LOG_BYTES {
        let slice = &bytes[(bytes.len() - MAX_LOG_BYTES as usize)..];
        // descarta a primeira linha parcial
        let start = slice
            .iter()
            .position(|&b| b == b'\n')
            .map(|i| i + 1)
            .unwrap_or(0);
        String::from_utf8_lossy(&slice[start..]).into_owned()
    } else {
        String::from_utf8_lossy(&bytes).into_owned()
    };
    Ok(parse_triggers_content(&content))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parseia_linha_valida_do_formato_real() {
        let e = parse_trigger_line("[2026-10-12 20:31:29] mode=on duration=30min").unwrap();
        assert_eq!(e.mode, "on");
        assert_eq!(e.duration_min, 30);
        assert_eq!(
            e.timestamp.format("%Y-%m-%d %H:%M:%S").to_string(),
            "2026-10-12 20:31:29"
        );
    }

    #[test]
    fn conteudo_vazio_ou_ausente_retorna_vazio() {
        assert!(parse_triggers_content("").is_empty());
        assert!(parse_triggers_content("\n\n  \n").is_empty());
    }

    #[test]
    fn linhas_malformadas_sao_ignoradas_sem_quebrar_as_validas() {
        let content = "lixo aleatório\n\
                       [2026-10-12 20:31:29] mode=youtube duration=15min\n\
                       [2026-13-99 99:99:99] mode=on duration=5min\n\
                       [2026-10-12 20:31:29] mode=INJECTION; rm -rf / duration=5min\n\
                       [2026-10-13 09:00:00] mode=social duration=15min\n";
        let entries = parse_triggers_content(content);
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].mode, "youtube");
        assert_eq!(entries[1].mode, "social");
    }

    #[test]
    fn utf8_invalido_nao_panica() {
        let bytes: Vec<u8> = b"[2026-10-12 20:31:29] mode=\xFF\xFE duration=5min".to_vec();
        let lossy = String::from_utf8_lossy(&bytes);
        // linha vira inválida (modo com replacement char) — ignorada, sem panic
        assert!(parse_triggers_content(&lossy).is_empty());
    }

    #[test]
    fn dez_mil_linhas_rapidas() {
        let mut content = String::with_capacity(10_000 * 45);
        for i in 0..10_000 {
            content.push_str(&format!(
                "[2026-10-12 20:{:02}:{:02}] mode=on duration=30min\n",
                i % 60,
                i % 60
            ));
        }
        let start = std::time::Instant::now();
        let entries = parse_triggers_content(&content);
        assert_eq!(entries.len(), 10_000);
        assert!(start.elapsed().as_millis() < 1_000);
    }

    #[test]
    fn regex_nao_casa_backslash_literal_bug_regressao() {
        // regressão do bug `\\[`: linha válida NÃO pode conter barra invertida antes do colchete
        assert!(parse_trigger_line("\\[2026-10-12 20:31:29] mode=on duration=30min").is_none());
    }
}
