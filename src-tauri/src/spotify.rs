use serde::Serialize;

#[derive(Serialize)]
pub struct LocalSpotifyStatus {
    available: bool,
    playing: bool,
    title: Option<String>,
    artist: Option<String>,
    art_url: Option<String>,
}

impl LocalSpotifyStatus {
    fn unavailable() -> Self {
        Self { available: false, playing: false, title: None, artist: None, art_url: None }
    }
}

#[cfg(target_os = "linux")]
fn player_status() -> Result<LocalSpotifyStatus, String> {
    use std::collections::HashMap;
    use zbus::{blocking::{Connection, Proxy}, zvariant::OwnedValue};

    let connection = Connection::session().map_err(|e| format!("Sessão de mídia indisponível: {e}"))?;
    let proxy = Proxy::new(&connection, "org.mpris.MediaPlayer2.spotify", "/org/mpris/MediaPlayer2", "org.mpris.MediaPlayer2.Player")
        .map_err(|e| e.to_string())?;
    let playback: String = match proxy.get_property("PlaybackStatus") {
        Ok(value) => value,
        Err(_) => return Ok(LocalSpotifyStatus::unavailable()),
    };
    let metadata: HashMap<String, OwnedValue> = proxy.get_property("Metadata").unwrap_or_default();
    let title = metadata.get("xesam:title").and_then(|v| v.try_clone().ok()).and_then(|v| String::try_from(v).ok());
    let artist = metadata.get("xesam:artist")
        .and_then(|v| v.try_clone().ok())
        .and_then(|v| Vec::<String>::try_from(v).ok())
        .map(|artists| artists.join(", "));
    let art_url = metadata.get("mpris:artUrl").and_then(|v| v.try_clone().ok()).and_then(|v| String::try_from(v).ok())
        .filter(|url| url.starts_with("https://i.scdn.co/"));
    Ok(LocalSpotifyStatus { available: true, playing: playback == "Playing", title, artist, art_url })
}

#[cfg(not(target_os = "linux"))]
fn player_status() -> Result<LocalSpotifyStatus, String> { Ok(LocalSpotifyStatus::unavailable()) }

#[tauri::command]
pub async fn spotify_local_status() -> Result<LocalSpotifyStatus, String> {
    tauri::async_runtime::spawn_blocking(player_status).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn spotify_local_control(action: String) -> Result<(), String> {
    let method = match action.as_str() {
        "play" => "Play", "pause" => "Pause", "next" => "Next", "previous" => "Previous",
        _ => return Err("Controle de mídia inválido".into()),
    };
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "linux")]
        {
            use zbus::blocking::{Connection, Proxy};
            let connection = Connection::session().map_err(|e| e.to_string())?;
            let proxy = Proxy::new(&connection, "org.mpris.MediaPlayer2.spotify", "/org/mpris/MediaPlayer2", "org.mpris.MediaPlayer2.Player")
                .map_err(|e| e.to_string())?;
            proxy.call::<_, _, ()>(method, &()).map_err(|e| format!("Abra o Spotify e inicie uma playlist: {e}"))
        }
        #[cfg(not(target_os = "linux"))]
        { let _ = method; Err("Controle local do Spotify disponível no Linux".into()) }
    }).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn spotify_local_open() -> Result<(), String> {
    #[cfg(target_os = "linux")]
    { std::process::Command::new("spotify").spawn().map(|_| ()).map_err(|e| format!("Não foi possível abrir o Spotify: {e}")) }
    #[cfg(not(target_os = "linux"))]
    { Err("Abertura local do Spotify disponível no Linux".into()) }
}

#[tauri::command]
pub async fn spotify_play_playlist(uri: String) -> Result<(), String> {
    crate::spotify_bridge::queue(&uri)?;
    #[cfg(target_os = "linux")]
    if !player_status()?.available {
        let _ = std::process::Command::new("spotify").spawn();
    }
    Ok(())
}
