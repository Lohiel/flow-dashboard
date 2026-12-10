const SELECTED_KEY = 'fd.spotify.selectedPlaylist';

/** A playlist selected from the library reported by the local Spotify client. */
export function selectedFocusPlaylist(): string {
  const uri = localStorage.getItem(SELECTED_KEY) ?? '';
  return /^spotify:playlist:[A-Za-z0-9]{22}$/.test(uri) ? uri : '';
}

export function selectFocusPlaylist(uri: string): void {
  if (uri === '' || /^spotify:playlist:[A-Za-z0-9]{22}$/.test(uri)) {
    localStorage.setItem(SELECTED_KEY, uri);
  }
}
