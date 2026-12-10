// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { selectedFocusPlaylist, selectFocusPlaylist } from './focus-playlists';

beforeEach(() => localStorage.clear());

describe('playlist escolhida na biblioteca do Spotify', () => {
  it('persiste uma playlist válida e permite limpar a escolha', () => {
    const uri = 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M';
    selectFocusPlaylist(uri);
    expect(selectedFocusPlaylist()).toBe(uri);
    selectFocusPlaylist('');
    expect(selectedFocusPlaylist()).toBe('');
  });
  it('ignora URI que não é de playlist', () => {
    selectFocusPlaylist('spotify:track:37i9dQZF1DXcBWIGoYBM5M');
    expect(selectedFocusPlaylist()).toBe('');
  });
});
