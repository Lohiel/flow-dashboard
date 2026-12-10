use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

const ADDRESS: &str = "127.0.0.1:8999";
const MAX_BODY: usize = 256 * 1024;

#[derive(Clone, Deserialize, Serialize)]
pub struct Playlist {
    name: String,
    uri: String,
}

#[derive(Serialize)]
pub struct Library {
    connected: bool,
    playlists: Vec<Playlist>,
}

#[derive(Default)]
struct BridgeState {
    playlists: Vec<Playlist>,
    last_seen: Option<Instant>,
    pending: Option<String>,
}

static STATE: OnceLock<Mutex<BridgeState>> = OnceLock::new();
static RUNNING: OnceLock<()> = OnceLock::new();

fn state() -> &'static Mutex<BridgeState> {
    STATE.get_or_init(|| Mutex::new(BridgeState::default()))
}

pub fn valid_uri(uri: &str) -> bool {
    uri.strip_prefix("spotify:playlist:")
        .is_some_and(|id| id.len() == 22 && id.bytes().all(|b| b.is_ascii_alphanumeric()))
}

fn normalize_playlists(playlists: Vec<Playlist>) -> Vec<Playlist> {
    playlists.into_iter()
        .filter(|p| valid_uri(&p.uri) && !p.name.trim().is_empty() && p.name.len() <= 120)
        .take(500)
        .collect()
}

pub fn start() -> Result<(), String> {
    let token_path = dirs::config_dir().ok_or("Diretório de configuração indisponível")?
        .join("flow-dashboard/spotify-bridge-token");
    let token = std::fs::read_to_string(token_path).map_err(|e| format!("Token da ponte Spotify ausente: {e}"))?;
    let token = token.trim().to_string();
    if token.len() < 32 { return Err("Token da ponte Spotify inválido".into()); }
    let listener = TcpListener::bind(ADDRESS).map_err(|e| format!("Ponte Spotify indisponível: {e}"))?;
    let _ = RUNNING.set(());
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            handle(stream, &token);
        }
    });
    Ok(())
}

fn respond(stream: &mut TcpStream, code: &str, body: &str) {
    let response = format!(
        "HTTP/1.1 {code}\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: X-Flow-Bridge, Content-Type\r\nAccess-Control-Allow-Private-Network: true\r\nCache-Control: no-store\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(response.as_bytes());
}

fn handle(mut stream: TcpStream, token: &str) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(3)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(3)));
    let mut request = Vec::new();
    let mut buf = [0_u8; 4096];
    let header_end = loop {
        if request.len() > 8192 { respond(&mut stream, "413 Payload Too Large", "{}"); return; }
        match stream.read(&mut buf) {
            Ok(0) | Err(_) => return,
            Ok(n) => request.extend_from_slice(&buf[..n]),
        }
        if let Some(pos) = request.windows(4).position(|w| w == b"\r\n\r\n") { break pos + 4; }
    };
    let headers = match std::str::from_utf8(&request[..header_end]) {
        Ok(h) => h.to_string(), Err(_) => { respond(&mut stream, "400 Bad Request", "{}"); return; }
    };
    let first = headers.lines().next().unwrap_or("");
    if first.starts_with("OPTIONS ") { respond(&mut stream, "204 No Content", ""); return; }
    let authorized = headers.lines().any(|line| line.split_once(':').is_some_and(|(k, v)| k.eq_ignore_ascii_case("X-Flow-Bridge") && v.trim() == token));
    if !authorized { respond(&mut stream, "403 Forbidden", "{}"); return; }
    if first.starts_with("GET /commands ") {
        let pending = state().lock().ok().and_then(|mut s| { s.last_seen = Some(Instant::now()); s.pending.take() });
        let body = serde_json::json!({ "playUri": pending }).to_string();
        respond(&mut stream, "200 OK", &body);
    } else if first.starts_with("POST /playlists ") {
        let length = headers.lines().find_map(|line| line.split_once(':').and_then(|(k, v)| k.eq_ignore_ascii_case("Content-Length").then(|| v.trim().parse::<usize>().ok()).flatten()));
        let Some(length) = length.filter(|n| *n <= MAX_BODY) else { respond(&mut stream, "413 Payload Too Large", "{}"); return; };
        while request.len() - header_end < length {
            match stream.read(&mut buf) {
                Ok(0) | Err(_) => return,
                Ok(n) => request.extend_from_slice(&buf[..n]),
            }
        }
        let parsed: Result<Vec<Playlist>, _> = serde_json::from_slice(&request[header_end..header_end + length]);
        let Ok(playlists) = parsed else { respond(&mut stream, "400 Bad Request", "{}"); return; };
        let playlists = normalize_playlists(playlists);
        if let Ok(mut s) = state().lock() { s.playlists = playlists; s.last_seen = Some(Instant::now()); }
        respond(&mut stream, "200 OK", "{}");
    } else {
        respond(&mut stream, "404 Not Found", "{}");
    }
}

#[tauri::command]
pub fn spotify_library() -> Library {
    if let Ok(s) = state().lock() {
        let connected = s.last_seen.is_some_and(|last| last.elapsed() < Duration::from_secs(20));
        return Library { connected, playlists: if connected { s.playlists.clone() } else { Vec::new() } };
    }
    Library { connected: false, playlists: Vec::new() }
}

pub fn queue(uri: &str) -> Result<(), String> {
    if RUNNING.get().is_none() { return Err("Ponte Spotify indisponível".into()); }
    if !valid_uri(uri) { return Err("Playlist inválida".into()); }
    let mut s = state().lock().map_err(|e| e.to_string())?;
    s.pending = Some(uri.to_string());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_only_playlist_items() {
        let payload = r#"[{"name":"Foco","uri":"spotify:playlist:37i9dQZF1DXcBWIGoYBM5M"},{"name":"Track","uri":"spotify:track:37i9dQZF1DXcBWIGoYBM5M"}]"#;
        let parsed: Vec<Playlist> = serde_json::from_str(payload).unwrap();
        let filtered = normalize_playlists(parsed);
        assert_eq!(filtered.len(), 1);
        assert_eq!(filtered[0].name, "Foco");
    }
}
