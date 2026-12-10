use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{LazyLock, Mutex};

static LOCK: LazyLock<Mutex<()>> = LazyLock::new(|| Mutex::new(()));

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ProjectLink {
    pub project: String,
    pub folder: Option<String>,
    pub note: Option<String>,
}

fn storage_path() -> Result<PathBuf, String> {
    dirs::config_dir()
        .map(|base| base.join("flow-dashboard").join("project-links.json"))
        .ok_or_else(|| "Pasta de configuração indisponível".to_string())
}

fn load_from(path: &Path) -> Result<Vec<ProjectLink>, String> {
    if !path.exists() {
        return Ok(Vec::new());
    }
    let bytes = fs::read(path).map_err(|e| format!("Não foi possível ler os projetos: {e}"))?;
    serde_json::from_slice(&bytes).map_err(|e| format!("Arquivo de projetos inválido: {e}"))
}

fn save_to(path: &Path, links: &[ProjectLink]) -> Result<(), String> {
    let parent = path.parent().ok_or("Caminho de configuração inválido")?;
    fs::create_dir_all(parent)
        .map_err(|e| format!("Não foi possível criar a configuração: {e}"))?;
    let temp = path.with_extension("json.tmp");
    let bytes = serde_json::to_vec_pretty(links).map_err(|e| e.to_string())?;
    let mut file =
        fs::File::create(&temp).map_err(|e| format!("Não foi possível salvar os projetos: {e}"))?;
    file.write_all(&bytes)
        .map_err(|e| format!("Não foi possível salvar os projetos: {e}"))?;
    file.sync_all()
        .map_err(|e| format!("Não foi possível salvar os projetos: {e}"))?;
    fs::rename(&temp, path).map_err(|e| format!("Não foi possível concluir o salvamento: {e}"))
}

fn checked_path(raw: Option<String>, folder: bool) -> Result<Option<String>, String> {
    let Some(raw) = raw.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    if raw.len() > 4096 || !Path::new(&raw).is_absolute() {
        return Err("Use um caminho absoluto válido".into());
    }
    let path = fs::canonicalize(&raw).map_err(|e| format!("Caminho não encontrado: {e}"))?;
    if (folder && !path.is_dir()) || (!folder && !path.is_file()) {
        return Err(if folder {
            "A pasta indicada não existe"
        } else {
            "A nota indicada não é um arquivo"
        }
        .into());
    }
    Ok(Some(path.to_string_lossy().into_owned()))
}

fn obsidian_uri(path: &Path) -> Option<String> {
    if path.extension().and_then(|ext| ext.to_str()) != Some("md")
        || !path
            .ancestors()
            .any(|parent| parent.join(".obsidian").is_dir())
    {
        return None;
    }
    let encoded: String = path
        .to_string_lossy()
        .as_bytes()
        .iter()
        .map(|byte| {
            if byte.is_ascii_alphanumeric() || b"-_.~".contains(byte) {
                (*byte as char).to_string()
            } else {
                format!("%{byte:02X}")
            }
        })
        .collect();
    Some(format!("obsidian://open?path={encoded}"))
}

#[tauri::command]
pub fn get_project_links() -> Result<Vec<ProjectLink>, String> {
    let _guard = LOCK.lock().map_err(|e| e.to_string())?;
    load_from(&storage_path()?)
}

#[tauri::command]
pub fn save_project_link(
    project: String,
    folder: Option<String>,
    note: Option<String>,
) -> Result<ProjectLink, String> {
    let project = project.trim().to_string();
    if project.is_empty() || project.len() > 100 || project.chars().any(char::is_control) {
        return Err("Nome de projeto inválido".into());
    }
    let link = ProjectLink {
        project: project.clone(),
        folder: checked_path(folder, true)?,
        note: checked_path(note, false)?,
    };
    let _guard = LOCK.lock().map_err(|e| e.to_string())?;
    let path = storage_path()?;
    let mut links = load_from(&path)?;
    links.retain(|item| !item.project.eq_ignore_ascii_case(&project));
    if link.folder.is_some() || link.note.is_some() {
        if links.len() >= 100 {
            return Err("Limite de projetos atingido".into());
        }
        links.push(link.clone());
        links.sort_by(|a, b| a.project.to_lowercase().cmp(&b.project.to_lowercase()));
    }
    save_to(&path, &links)?;
    Ok(link)
}

#[tauri::command]
pub fn open_project_resource(project: String, kind: String) -> Result<(), String> {
    let links = get_project_links()?;
    let link = links
        .iter()
        .find(|item| item.project.eq_ignore_ascii_case(project.trim()))
        .ok_or("Projeto sem arquivos vinculados")?;
    let path = match kind.as_str() {
        "folder" | "editor" => link
            .folder
            .as_ref()
            .ok_or("Configure a pasta deste projeto")?,
        "note" => link.note.as_ref().ok_or("Configure a nota deste projeto")?,
        _ => return Err("Tipo de recurso inválido".into()),
    };
    if !Path::new(path).exists() {
        return Err("O arquivo ou pasta não está mais disponível".into());
    }
    let app = if kind == "editor" {
        which::which("code")
            .or_else(|_| {
                let snap = PathBuf::from("/snap/bin/code");
                if snap.exists() {
                    Ok(snap)
                } else {
                    Err(which::Error::CannotFindBinaryPath)
                }
            })
            .map_err(|_| "VS Code não foi encontrado".to_string())?
    } else {
        PathBuf::from("/usr/bin/xdg-open")
    };
    let target = if kind == "note" {
        obsidian_uri(Path::new(path)).unwrap_or_else(|| path.clone())
    } else {
        path.clone()
    };
    Command::new(&app)
        .arg(target)
        .spawn()
        .map_err(|e| format!("Não foi possível abrir {}: {e}", app.display()))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn project_links_roundtrip_and_reject_invalid_file() {
        let dir = std::env::temp_dir().join(format!("fd-links-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("links.json");
        let links = vec![ProjectLink {
            project: "Cadastro".into(),
            folder: Some(dir.to_string_lossy().into_owned()),
            note: None,
        }];
        save_to(&path, &links).unwrap();
        assert_eq!(load_from(&path).unwrap(), links);
        assert!(checked_path(Some("relative/path".into()), true).is_err());
        fs::write(&path, "{broken").unwrap();
        assert!(load_from(&path).is_err());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn note_in_vault_uses_obsidian_uri() {
        let dir = std::env::temp_dir().join(format!("fd-vault-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join(".obsidian")).unwrap();
        let note = dir.join("Meu projeto.md");
        fs::write(&note, "# Teste").unwrap();
        let uri = obsidian_uri(&note).unwrap();
        assert!(uri.starts_with("obsidian://open?path=%2F"));
        assert!(uri.contains("Meu%20projeto.md"));
        fs::remove_dir_all(&dir).unwrap();
    }
}
