/* global window, setTimeout, fetch, Spicetify, console, setInterval */
/* Flow Dashboard bridge: reads the library inside the signed-in desktop client. */
(function initFlowBridge() {
  if (!window.Spicetify?.Player?.playUri || !window.Spicetify?.CosmosAsync?.get) {
    setTimeout(initFlowBridge, 500);
    return;
  }

  const token = '__FLOW_TOKEN__';
  const base = 'http://127.0.0.1:8999';
  const valid = /^spotify:playlist:[A-Za-z0-9]{22}$/;
  let syncing = false;

  async function bridge(path, method = 'GET', body) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { 'X-Flow-Bridge': token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new Error(`Flow bridge HTTP ${response.status}`);
    return response.json();
  }

  function collect(root) {
    const result = new Map();
    const visit = (rows) => {
      if (!Array.isArray(rows)) return;
      for (const row of rows) {
        const uri = row?.uri ?? row?.link?.uri ?? row?.data?.uri;
        const name = row?.name ?? row?.title ?? row?.data?.name ?? row?.metadata?.name;
        if (typeof uri === 'string' && valid.test(uri) && typeof name === 'string' && name.trim()) {
          result.set(uri, { uri, name: name.trim().slice(0, 120) });
        }
        visit(row?.rows);
        visit(row?.items);
        visit(row?.children);
      }
    };
    visit(Array.isArray(root) ? root : root?.rows ?? root?.items ?? root?.content?.items);
    return [...result.values()];
  }

  async function syncLibrary() {
    if (syncing) return;
    syncing = true;
    try {
      const root = await Spicetify.CosmosAsync.get('sp://core-playlist/v1/rootlist');
      let playlists = collect(root);
      if (!playlists.length && Spicetify.Platform?.RootlistAPI?.getContents) {
        playlists = collect(await Spicetify.Platform.RootlistAPI.getContents({ flatten: true }));
      }
      await bridge('/playlists', 'POST', playlists);
    } catch (error) {
      console.warn('[Flow Dashboard] Falha ao ler playlists:', error);
    } finally {
      syncing = false;
    }
  }

  async function receiveCommands() {
    try {
      const command = await bridge('/commands');
      if (valid.test(command?.playUri ?? '')) {
        await Spicetify.Player.playUri(command.playUri);
      }
    } catch {
      // The dashboard may be closed while Spotify remains open.
    }
  }

  void syncLibrary();
  void receiveCommands();
  setInterval(syncLibrary, 30_000);
  setInterval(receiveCommands, 2_000);
})();
