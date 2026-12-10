import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { selectedFocusPlaylist, selectFocusPlaylist } from '@/lib/focus-playlists';

type Status = Awaited<ReturnType<typeof api.spotifyLocalStatus>>;
type Library = Awaited<ReturnType<typeof api.spotifyLibrary>>;

function PlaylistPicker() {
  const [library, setLibrary] = useState<Library>({ connected: false, playlists: [] });
  const [selected, setSelected] = useState(selectedFocusPlaylist);
  const [error, setError] = useState('');

  useEffect(() => {
    const refresh = () => { void api.spotifyLibrary().then(data => {
      const chosen = selectedFocusPlaylist();
      if (data.connected && chosen && !data.playlists.some(item => item.uri === chosen)) {
        selectFocusPlaylist('');
        setSelected('');
      }
      setLibrary(data); setError('');
    }).catch(e => setError(e instanceof Error ? e.message : String(e))); };
    refresh();
    const interval = window.setInterval(refresh, 5_000);
    return () => clearInterval(interval);
  }, []);

  const listed = library.playlists.some(item => item.uri === selected);
  return <div className="mt-3 border-t border-[rgb(var(--color-border))] pt-3 text-sm">
    <label className="block font-medium" htmlFor="focus-playlist-choice">Playlist ao iniciar foco</label>
    <select id="focus-playlist-choice" value={listed ? selected : ''} onChange={e => { setSelected(e.target.value); selectFocusPlaylist(e.target.value); }} disabled={!library.connected} className="mt-1 w-full rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-primary))] px-2 py-1.5">
      <option value="">Não iniciar música</option>
      {library.playlists.map(item => <option key={item.uri} value={item.uri}>{item.name}</option>)}
    </select>
    {!library.connected && <p className="mt-2 text-xs text-[rgb(var(--color-fg-secondary))]">Abra o Spotify para carregar suas playlists.</p>}
    {library.connected && library.playlists.length === 0 && <p className="mt-2 text-xs text-[rgb(var(--color-fg-secondary))]">Nenhuma playlist encontrada na sua biblioteca do Spotify.</p>}
    {error && <p role="alert" className="mt-1 text-xs text-red-400">{error}</p>}
  </div>;
}

/** Controls the installed Spotify desktop app through Linux MPRIS. */
export function SpotifyPlayer({ compact = false }: { compact?: boolean }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try { setStatus(await api.spotifyLocalStatus()); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), 5_000);
    return () => clearInterval(interval);
  }, [refresh]);

  const control = async (action: 'play' | 'pause' | 'next' | 'previous') => {
    setBusy(true);
    try { await api.spotifyLocalControl(action); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  if (!status?.available) return compact ? null : (
    <div className="rounded-[var(--radius-md)] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-secondary))] p-4">
      <h3 className="font-semibold">Spotify para o foco</h3>
      <p className="mt-1 text-sm text-[rgb(var(--color-fg-secondary))]">Abra o Spotify no computador para carregar e escolher suas playlists.</p>
      <button type="button" onClick={() => { void api.spotifyLocalOpen().then(() => { window.setTimeout(() => void refresh(), 2000); }).catch(e => setError(e instanceof Error ? e.message : String(e))); }} className="mt-3 rounded-md bg-[#1db954] px-3 py-2 text-sm font-semibold text-black">Abrir Spotify</button>
      {error && <p role="alert" className="mt-2 text-sm text-red-400">{error}</p>}
      <PlaylistPicker />
    </div>
  );

  return (
    <div className={compact ? 'px-3 pb-1' : 'rounded-[var(--radius-md)] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-secondary))] p-3'}>
      <div className="flex min-w-0 items-center gap-2">
        {status.art_url && <img src={status.art_url} alt="" className="h-9 w-9 shrink-0 rounded" />}
        <div className="min-w-0 flex-1 text-xs"><div className="truncate font-semibold">{status.title ?? 'Spotify'}</div><div className="truncate text-[rgb(var(--color-fg-secondary))]">{status.artist ?? 'Escolha uma playlist no Spotify'}</div></div>
        <button type="button" disabled={busy} onClick={() => void control('previous')} aria-label="Faixa anterior" title="Faixa anterior" className="px-1">⏮</button>
        <button type="button" disabled={busy} onClick={() => void control(status.playing ? 'pause' : 'play')} aria-label={status.playing ? 'Pausar Spotify' : 'Reproduzir Spotify'} title={status.playing ? 'Pausar Spotify' : 'Reproduzir Spotify'} className="px-1">{status.playing ? '⏸' : '▶'}</button>
        <button type="button" disabled={busy} onClick={() => void control('next')} aria-label="Próxima faixa" title="Próxima faixa" className="px-1">⏭</button>
      </div>
      {error && <p role="alert" className="mt-1 truncate text-xs text-red-400" title={error}>{error}</p>}
      {!compact && <PlaylistPicker />}
    </div>
  );
}
