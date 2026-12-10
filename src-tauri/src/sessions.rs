//! Sessões de foco — modelo v1 (referência: histórico do Toggl Track).
//!
//! Contrato: `~/.local/share/flow-dashboard/sessions.jsonl`, uma sessão por
//! linha, campo `v` para migrações futuras. A sessão ATIVA vive no mesmo
//! arquivo com `ended_at: null` — sobrevive a crash, suspensão e reboot
//! porque a duração é sempre recalculada por wall clock (timestamps absolutos).
//!
//! Substitui `flow-entries.jsonl` como modelo único de tempo (D1): a migração
//! acontece uma única vez, marcando os registros antigos com
//! `origem: "importada"`; o arquivo antigo permanece intacto e legível.

use serde::{Deserialize, Serialize};
use std::fs;
use std::collections::HashSet;
use std::io::{self, BufRead, BufReader, Write};
use std::path::PathBuf;

pub const SESSIONS_V: u32 = 1;

/// Versão do esquema para novas sessões e validação de leitura.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Session {
    pub v: u32,
    pub id: String,
    pub started_at: String,
    #[serde(default)]
    pub ended_at: Option<String>,
    #[serde(default)]
    pub duration_secs: u64,
    pub trilha: String,
    #[serde(default)]
    pub tag: Option<String>,
    #[serde(default)]
    pub alvo: Option<String>,
    #[serde(default)]
    pub pronto: Option<String>,
    #[serde(default)]
    pub resultado: Option<String>,
    #[serde(default)]
    pub foco: Option<u8>,
    #[serde(default)]
    pub flow: Option<u8>,
    #[serde(default)]
    pub distracoes: Option<u32>,
    #[serde(default)]
    pub proximo_passo: Option<String>,
    pub origem: String,
}

/// Trilha configurável (nome + cor) — persistida em trilhas.json.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Trilha {
    pub nome: String,
    pub cor: String,
}

pub fn resume_candidates(sessions: &[Session]) -> Vec<Session> {
    let mut completed: Vec<_> = sessions.iter()
        .filter(|s| s.ended_at.is_some() && (s.alvo.is_some() || s.proximo_passo.is_some()))
        .cloned().collect();
    completed.sort_by_key(|s| {
        std::cmp::Reverse(
            s.ended_at
                .as_deref()
                .and_then(|value| chrono::DateTime::parse_from_rfc3339(value).ok())
                .map(|time| time.timestamp_millis())
                .unwrap_or_default(),
        )
    });
    let mut seen = HashSet::new();
    completed.into_iter().filter(|s| {
        let key = s.tag.as_deref().map(str::trim).filter(|tag| !tag.is_empty())
            .map(str::to_lowercase).unwrap_or_else(|| "sem-projeto".into());
        seen.insert(key)
    }).take(3).collect()
}

pub fn trilhas_padrao() -> Vec<Trilha> {
    vec![
        Trilha { nome: "Acadêmica".into(), cor: "#7aa2f7".into() },
        Trilha { nome: "Técnica".into(), cor: "#bb9af7".into() },
        Trilha { nome: "Mental".into(), cor: "#7dcfff".into() },
        Trilha { nome: "Física".into(), cor: "#9ece6a".into() },
        Trilha { nome: "Social".into(), cor: "#e0af68".into() },
    ]
}

// ---------- Caminhos ----------

pub fn sessions_path() -> Option<PathBuf> {
    let base = dirs::data_dir().or_else(|| dirs::home_dir().map(|h| h.join(".local/share")))?;
    Some(base.join("flow-dashboard").join("sessions.jsonl"))
}

pub fn trilhas_path() -> Option<PathBuf> {
    let base = dirs::data_dir().or_else(|| dirs::home_dir().map(|h| h.join(".local/share")))?;
    Some(base.join("flow-dashboard").join("trilhas.json"))
}

// ---------- I/O com paths injetáveis (testes usam diretórios temporários) ----------

/// Lê todas as sessões; linhas corrompidas são IGNORADAS (registradas no app.log)
/// — um arquivo parcialmente gravado nunca derruba o histórico inteiro.
pub fn load_all_from(path: &PathBuf) -> io::Result<Vec<Session>> {
    let file = match fs::File::open(path) {
        Ok(f) => f,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e),
    };
    let mut sessions = Vec::new();
    let mut corrompidas = 0usize;
    for (n, line) in BufReader::new(file).lines().enumerate() {
        let Ok(line) = line else { continue };
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        match serde_json::from_str::<Session>(trimmed) {
            Ok(s) => sessions.push(s),
            Err(e) => {
                corrompidas += 1;
                crate::storage::log_event(&format!(
                    "sessions: linha {} de {} ignorada (JSON inválido: {e})",
                    n + 1,
                    path.display()
                ));
            }
        }
    }
    if corrompidas > 0 {
        crate::storage::log_event(&format!(
            "sessions: {corrompidas} linha(s) corrompida(s) descartada(s) na leitura"
        ));
    }
    Ok(sessions)
}

/// Gravação ATÔMICA: tmp + rename (crash no meio nunca truncates o histórico).
pub fn save_all_to(path: &PathBuf, sessions: &[Session]) -> io::Result<()> {
    // A leitura tolerante serve para consultar o histórico. Uma mutação nunca
    // pode apagar silenciosamente linhas que não conseguiu interpretar.
    match fs::read_to_string(path) {
        Ok(raw) => {
            for line in raw.lines().filter(|line| !line.trim().is_empty()) {
                serde_json::from_str::<Session>(line).map_err(|_| io::Error::new(
                    io::ErrorKind::InvalidData,
                    "Histórico contém registros inválidos; arquivo preservado. Recupere o arquivo antes de salvar alterações.",
                ))?;
            }
        }
        Err(e) if e.kind() == io::ErrorKind::NotFound => {}
        Err(e) => return Err(e),
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension("jsonl.tmp");
    {
        let mut file = fs::File::create(&tmp)?;
        let mut buf = String::new();
        for s in sessions {
            buf.push_str(&serde_json::to_string(s)?);
            buf.push('\n');
        }
        file.write_all(buf.as_bytes())?;
        file.sync_all()?;
    }
    fs::rename(&tmp, path)
}

pub fn load_all() -> io::Result<Vec<Session>> {
    match sessions_path() {
        Some(p) => load_all_from(&p),
        None => Err(io::Error::other("diretório de dados indisponível")),
    }
}

pub fn save_all(sessions: &[Session]) -> io::Result<()> {
    match sessions_path() {
        Some(p) => save_all_to(&p, sessions),
        None => Err(io::Error::other("diretório de dados indisponível")),
    }
}

// ---------- Trilhas ----------

pub fn load_trilhas() -> io::Result<Vec<Trilha>> {
    let Some(path) = trilhas_path() else {
        return Err(io::Error::other("diretório de dados indisponível"));
    };
    match fs::read_to_string(&path) {
        Ok(txt) => match serde_json::from_str::<Vec<Trilha>>(&txt) {
            Ok(t) if !t.is_empty() => Ok(t),
            Ok(_) => Ok(trilhas_padrao()), // lista vazia → defaults
            Err(e) => {
                crate::storage::log_event(&format!("trilhas: JSON inválido ({e}); usando padrão"));
                Ok(trilhas_padrao())
            }
        },
        Err(_) => Ok(trilhas_padrao()), // ausente → defaults (não é erro)
    }
}

pub fn save_trilhas(trilhas: &[Trilha]) -> io::Result<()> {
    let Some(path) = trilhas_path() else {
        return Err(io::Error::other("diretório de dados indisponível"));
    };
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension("json.tmp");
    {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(serde_json::to_string_pretty(trilhas)?.as_bytes())?;
        let _ = file.sync_all();
    }
    fs::rename(&tmp, &path)
}

// ---------- Lógica pura (testável) ----------

pub fn new_id(prefix: &str) -> String {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("{prefix}_{nanos}")
}

/// A sessão ativa é a única com `ended_at: null`.
pub fn active_from(sessions: &[Session]) -> Option<&Session> {
    sessions.iter().find(|s| s.ended_at.is_none())
}

/// Fecha a sessão ativa calculando a duração por wall clock. Relógio recuado
/// (skew/suspensão) → duração 0, nunca negativa.
pub fn close_active_to(sessions: &mut [Session], now_iso: &str) -> Option<usize> {
    let mut closed_idx = None;
    for (i, s) in sessions.iter_mut().enumerate() {
        if s.ended_at.is_none() {
            s.ended_at = Some(now_iso.to_string());
            if let (Ok(ini), Ok(fim)) = (
                chrono::DateTime::parse_from_rfc3339(&s.started_at),
                chrono::DateTime::parse_from_rfc3339(now_iso),
            ) {
                let diff = fim.signed_duration_since(ini).num_seconds();
                s.duration_secs = if diff > 0 { diff as u64 } else { 0 };
            }
            closed_idx = Some(i);
        }
    }
    closed_idx
}

/// Filtro por intervalo (início inclusivo, fim inclusivo) sobre `started_at`.
/// Timestamps inválidos são descartados do resultado (não causam erro).
pub fn filter_by_range(sessions: &[Session], inicio: &str, fim: &str) -> Vec<Session> {
    let (Ok(ini), Ok(fim)) = (
        chrono::DateTime::parse_from_rfc3339(inicio),
        chrono::DateTime::parse_from_rfc3339(fim),
    ) else {
        return Vec::new();
    };
    let mut out: Vec<Session> = sessions
        .iter()
        .filter(|s| match chrono::DateTime::parse_from_rfc3339(&s.started_at) {
            Ok(t) => t >= ini && t <= fim,
            Err(_) => false,
        })
        .cloned()
        .collect();
    out.sort_by(|a, b| b.started_at.cmp(&a.started_at));
    out
}

/// Migração única de flow-entries.jsonl → sessions.jsonl (D1/D6).
/// Só executa se sessions.jsonl AINDA NÃO EXISTE. Retorna o nº importado.
pub fn import_flow_entries_once() -> usize {
    let Some(sessions_path) = sessions_path() else { return 0 };
    if sessions_path.exists() {
        return 0; // já existe histórico novo: nunca reimportar
    }
    let Ok(entries) = crate::storage::FlowEntry::load_all() else { return 0 };
    if entries.is_empty() {
        return 0;
    }
    let sessions: Vec<Session> = entries
        .iter()
        .map(|e| Session {
            v: SESSIONS_V,
            id: new_id("sess"),
            started_at: e.started_at.clone(),
            ended_at: e.ended_at.clone(),
            duration_secs: e.duration_secs,
            trilha: mapear_trilha(&e.project).to_string(),
            tag: Some(e.project.clone()),
            alvo: Some(e.description.clone()),
            pronto: None,
            resultado: None,
            foco: None,
            flow: None,
            distracoes: None,
            proximo_passo: None,
            origem: "importada".to_string(),
        })
        .collect();
    let n = sessions.len();
    match save_all_to(&sessions_path, &sessions) {
        Ok(()) => {
            crate::storage::log_event(&format!(
                "sessions: {n} registro(s) de flow-entries.jsonl importado(s) (origem=importada)"
            ));
            n
        }
        Err(e) => {
            crate::storage::log_event(&format!("sessions: migração falhou: {e}"));
            0
        }
    }
}

/// Mapeamento projeto antigo → trilha (D6); o projeto original fica na tag.
fn mapear_trilha(project: &str) -> &'static str {
    match project {
        "Estudo" => "Acadêmica",
        "Leitura" => "Mental",
        _ => "Técnica",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resume_candidates_keep_latest_per_project_without_date_cutoff() {
        let mut old = sessao_teste("old", "2020-01-01T09:00:00Z", Some("2020-01-01T10:00:00Z"));
        old.tag = Some("Cadastro".into());
        let mut newer = sessao_teste("new", "2026-11-16T09:00:00Z", Some("2026-11-16T10:00:00Z"));
        newer.tag = Some("CADASTRO".into());
        let mut other = sessao_teste("other", "2021-01-01T09:00:00Z", Some("2021-01-01T10:00:00Z"));
        other.tag = Some("Ubuntu".into());
        let got = resume_candidates(&[old, newer, other]);
        assert_eq!(got.iter().map(|s| s.id.as_str()).collect::<Vec<_>>(), vec!["new", "other"]);
    }

    #[test]
    fn old_session_without_result_remains_readable() {
        let current = sessao_teste("legacy", "2026-11-16T10:00:00Z", Some("2026-11-16T10:20:00Z"));
        let mut value = serde_json::to_value(current).unwrap();
        value.as_object_mut().unwrap().remove("resultado");
        let loaded: Session = serde_json::from_value(value).unwrap();
        assert_eq!(loaded.resultado, None);
        assert_eq!(loaded.proximo_passo.as_deref(), Some("Escrever testes"));
    }

    #[test]
    fn mutation_preserves_corrupted_history() {
        let dir = temp_dir("preserve-corruption");
        let path = dir.join("sessions.jsonl");
        let original = "{interrupted write\n";
        fs::write(&path, original).unwrap();
        assert!(save_all_to(&path, &[]).is_err());
        assert_eq!(fs::read_to_string(&path).unwrap(), original);
        fs::remove_dir_all(dir).unwrap();
    }

    fn sessao_teste(id: &str, ini: &str, fim: Option<&str>) -> Session {
        Session {
            v: SESSIONS_V,
            id: id.to_string(),
            started_at: ini.to_string(),
            ended_at: fim.map(|s| s.to_string()),
            duration_secs: 0,
            trilha: "Técnica".into(),
            tag: Some("Rust".into()),
            alvo: Some("Implementar sessões".into()),
            pronto: None,
            resultado: None,
            foco: Some(4),
            flow: Some(3),
            distracoes: Some(2),
            proximo_passo: Some("Escrever testes".into()),
            origem: "flow".into(),
        }
    }

    fn temp_dir(nome: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("fd-sess-test-{nome}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn grava_le_roundtrip_atomico() {
        let dir = temp_dir("roundtrip");
        let path = dir.join("sessions.jsonl");
        let lista = vec![
            sessao_teste("s1", "2026-10-21T08:00:00-03:00", Some("2026-10-21T08:50:00-03:00")),
            sessao_teste("s2", "2026-10-21T09:00:00-03:00", None),
        ];
        save_all_to(&path, &lista).unwrap();
        // gravação atômica: não sobra .tmp
        assert!(!path.with_extension("jsonl.tmp").exists());
        let lido = load_all_from(&path).unwrap();
        assert_eq!(lido.len(), 2);
        assert_eq!(lido[1].id, "s2");
        assert!(lido[1].ended_at.is_none()); // sessão ativa sobrevive ao roundtrip
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn linha_corrompida_e_ignorada_sem_perder_o_resto() {
        let dir = temp_dir("corrompida");
        let path = dir.join("sessions.jsonl");
        let boa = sessao_teste("s1", "2026-10-21T08:00:00-03:00", Some("2026-10-21T08:10:00-03:00"));
        let conteudo = format!(
            "{}\n{{json quebrado}}\n\n{{\"v\":1,\"id\":\"s2\",\"started_at\":\"não-é-data\",\"trilha\":\"x\",\"origem\":\"flow\"}}\n{}\n",
            serde_json::to_string(&boa).unwrap(),
            serde_json::to_string(&sessao_teste("s3", "2026-10-21T10:00:00-03:00", None)).unwrap(),
        );
        fs::write(&path, conteudo).unwrap();
        let lido = load_all_from(&path).unwrap();
        // JSON sintaticamente quebrado é descartado; linha VÁLIDA com timestamp
        // inválido sobrevive ao load (esquema guarda String) — consultas por
        // intervalo (filter_by_range) filtram timestamps não parseáveis.
        assert_eq!(lido.len(), 3);
        let ids: Vec<&str> = lido.iter().map(|s| s.id.as_str()).collect();
        assert_eq!(ids, ["s1", "s2", "s3"]);
        // e o filtro por intervalo exclui a de timestamp inválido:
        let no_range = filter_by_range(&lido, "2026-10-21T00:00:00-03:00", "2026-10-21T23:59:59-03:00");
        assert_eq!(no_range.iter().map(|s| s.id.as_str()).collect::<Vec<_>>(), ["s3", "s1"]);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn sessao_ativa_sobrevive_a_crash_e_fecho_por_wall_clock() {
        let mut lista = vec![sessao_teste("s1", "2026-10-21T08:00:00-03:00", None)];
        // "crash": arquivo em disco com sessão aberta; releitura mantém estado
        let dir = temp_dir("crash");
        let path = dir.join("sessions.jsonl");
        save_all_to(&path, &lista).unwrap();
        let reaberto = load_all_from(&path).unwrap();
        assert!(active_from(&reaberto).is_some());

        // fechamento por wall clock: 50min exatos
        let idx = close_active_to(&mut lista, "2026-10-21T08:50:00-03:00");
        assert_eq!(idx, Some(0));
        assert_eq!(lista[0].duration_secs, 3000);
        // relógio recuado → 0, nunca negativo
        let mut lista2 = vec![sessao_teste("s2", "2026-10-21T10:00:00-03:00", None)];
        close_active_to(&mut lista2, "2026-10-21T09:00:00-03:00");
        assert_eq!(lista2[0].duration_secs, 0);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn filtro_por_intervalo_inclusivo_e_ordenado() {
        let lista = vec![
            sessao_teste("a", "2026-10-19T08:00:00-03:00", Some("2026-10-19T09:00:00-03:00")),
            sessao_teste("b", "2026-10-21T08:00:00-03:00", Some("2026-10-21T09:00:00-03:00")),
            sessao_teste("c", "2026-10-21T10:00:00-03:00", Some("2026-10-21T11:00:00-03:00")),
            sessao_teste("d", "2026-10-23T08:00:00-03:00", Some("2026-10-23T09:00:00-03:00")),
        ];
        let r = filter_by_range(&lista, "2026-10-21T00:00:00-03:00", "2026-10-21T23:59:59-03:00");
        assert_eq!(r.iter().map(|s| s.id.as_str()).collect::<Vec<_>>(), ["c", "b"]);
        // limite exato é inclusivo
        let r2 = filter_by_range(&lista, "2026-10-19T08:00:00-03:00", "2026-10-19T08:00:00-03:00");
        assert_eq!(r2.len(), 1);
        // intervalo inválido → vazio (nunca erro)
        assert!(filter_by_range(&lista, "ruim", "2026-10-21T00:00:00-03:00").is_empty());
    }

    #[test]
    fn migracao_importa_flow_entries_como_importada() {
        let dir = temp_dir("migracao");
        let spath = dir.join("sessions.jsonl");
        // simula flow-entries.jsonl no diretório padrão global? Não — migração usa
        // caminhos globais; aqui testamos o MAPEAMENTO puro com um patch local:
        let entrada = crate::storage::FlowEntry {
            id: "entry_1".into(),
            description: "teste".into(),
            project: "Estudo".into(),
            started_at: "2026-10-21T18:22:47-03:00".into(),
            ended_at: Some("2026-10-21T18:23:04-03:00".into()),
            duration_secs: 17,
        };
        // reconstrói a mesma transformação de import_flow_entries_once
        let s = Session {
            v: SESSIONS_V,
            id: new_id("sess"),
            started_at: entrada.started_at.clone(),
            ended_at: entrada.ended_at.clone(),
            duration_secs: entrada.duration_secs,
            trilha: mapear_trilha(&entrada.project).to_string(),
            tag: Some(entrada.project.clone()),
            alvo: Some(entrada.description.clone()),
            pronto: None,
            resultado: None,
            foco: None,
            flow: None,
            distracoes: None,
            proximo_passo: None,
            origem: "importada".to_string(),
        };
        save_all_to(&spath, &[s]).unwrap();
        let lido = load_all_from(&spath).unwrap();
        assert_eq!(lido.len(), 1);
        assert_eq!(lido[0].trilha, "Acadêmica");
        assert_eq!(lido[0].tag.as_deref(), Some("Estudo"));
        assert_eq!(lido[0].origem, "importada");
        assert_eq!(mapear_trilha("Desenvolvimento"), "Técnica");
        assert_eq!(mapear_trilha("Leitura"), "Mental");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn trilhas_padrao_validas() {
        let t = trilhas_padrao();
        assert_eq!(t.len(), 5);
        for tr in &t {
            assert!(!tr.nome.is_empty());
            assert!(tr.cor.starts_with('#'));
        }
    }
}
