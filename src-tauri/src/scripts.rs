use serde::{Deserialize, Serialize};
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use tokio::process::Command;
use tokio::time::{timeout, Duration};

/// Resultado da execução de um script externo.
#[derive(Debug, Clone)]
pub struct ScriptOutput {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: i32,
    pub success: bool,
    pub duration_ms: u128,
}

/// Diagnóstico de um script (contrato: ScriptDiagnosticSchema no frontend — campo `executavel`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScriptDiagnostic {
    pub nome: String,
    pub path: String,
    pub existe: bool,
    pub executavel: bool,
    pub ultima_execucao: Option<String>,
    pub ultimo_exit_code: Option<i32>,
}

/// Resolve caminho iniciando em `~/` para o home real (nunca confiar em PATH do autostart).
pub fn resolve_script_path<P: AsRef<Path>>(path: P) -> Option<PathBuf> {
    let path_ref = path.as_ref();
    let as_str = path_ref.to_string_lossy();
    if let Some(rest) = as_str.strip_prefix("~/") {
        dirs::home_dir().map(|home| home.join(rest))
    } else {
        Some(path_ref.to_path_buf())
    }
}

/// Verifica existência + bit de execução.
pub fn is_script_executable<P: AsRef<Path>>(path: P) -> bool {
    let path_ref = path.as_ref();
    path_ref.is_file()
        && std::fs::metadata(path_ref)
            .map(|m| m.permissions().mode() & 0o111 != 0)
            .unwrap_or(false)
}

/// Executa script com argumentos e timeout; captura stdout/stderr/exit code.
/// NUNCA passa por shell: argumentos vão direto ao exec (imune a injeção).
pub async fn run_script<P: AsRef<Path>>(
    script_path: P,
    args: &[String],
    timeout_secs: u64,
) -> Result<ScriptOutput, String> {
    let start = std::time::Instant::now();
    let path_buf = resolve_script_path(&script_path).ok_or_else(|| {
        format!(
            "não foi possível resolver o caminho do script: {}",
            script_path.as_ref().display()
        )
    })?;
    if !path_buf.is_file() {
        return Err(format!("script não encontrado: {}", path_buf.display()));
    }
    if !is_script_executable(&path_buf) {
        return Err(format!(
            "script sem permissão de execução: {}",
            path_buf.display()
        ));
    }

    let mut command = Command::new(&path_buf);
    command.args(args);
    command.stdout(Stdio::piped());
    command.stderr(Stdio::piped());

    let result = timeout(Duration::from_secs(timeout_secs), command.output()).await;

    match result {
        Ok(Ok(output)) => {
            let duration = start.elapsed();
            Ok(ScriptOutput {
                stdout: String::from_utf8_lossy(&output.stdout).to_string(),
                stderr: String::from_utf8_lossy(&output.stderr).to_string(),
                exit_code: output.status.code().unwrap_or(-1),
                success: output.status.success(),
                duration_ms: duration.as_millis(),
            })
        }
        Ok(Err(e)) => Err(format!("falha ao executar o script: {e}")),
        Err(_) => Err(format!(
            "tempo esgotado ({timeout_secs}s) ao executar o script"
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolve_tilde_para_home_real() {
        let resolved = resolve_script_path("~/.local/bin/leisure-mode.sh").unwrap();
        let home = dirs::home_dir().unwrap();
        assert_eq!(resolved, home.join(".local/bin/leisure-mode.sh"));
        assert!(!resolved.starts_with("~"));
    }

    #[test]
    fn resolve_caminho_absoluto_inalterado() {
        let resolved = resolve_script_path("/usr/bin/ghostty").unwrap();
        assert_eq!(resolved, PathBuf::from("/usr/bin/ghostty"));
    }
}
