export function validateConfig(config) {
  if (!config.apiKey || !config.deviceUid || !config.databaseUrl) throw new Error('Tracker setup is not complete yet.');
  const url = new URL(config.databaseUrl);
  if (url.protocol !== 'https:' || !/\.(firebaseio\.com|firebasedatabase\.app)$/.test(url.hostname) || url.pathname !== '/' || url.search || url.hash || url.port || url.username || url.password) throw new Error('Invalid tracker database URL.');
  return url.origin;
}

export function createRelay(config, storage, fetcher = fetch) {
  const database = validateConfig(config);
  const storageKey = 'taco-tracker-session:' + database + ':' + config.deviceUid;
  let refreshToken = storage.getItem(storageKey), idToken = null, expiresAt = 0;
  let refreshing;
  async function json(url, options) {
    const response = await fetcher(url, {...options, signal: AbortSignal.timeout(8000)});
    const data = await response.json();
    if (!response.ok) throw new Error('Tracker connection failed (' + response.status + ').');
    return data;
  }
  async function refresh(token = refreshToken) {
    if (!token) throw new Error('Open your private setup link once on this phone.');
    const data = await json('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(config.apiKey), {
      method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({grant_type: 'refresh_token', refresh_token: token}).toString()
    });
    if (data.user_id !== config.deviceUid || !data.id_token || !data.refresh_token || !(Number(data.expires_in) > 60)) throw new Error('This setup link belongs to a different tracker or is invalid.');
    storage.setItem(storageKey, data.refresh_token);
    refreshToken = data.refresh_token;
    idToken = data.id_token;
    expiresAt = Date.now() + Number(data.expires_in) * 1000 - 60000;
  }
  async function deviceUrl(field) {
    if (!idToken || Date.now() >= expiresAt) {
      refreshing ??= refresh().finally(() => { refreshing = null; });
      await refreshing;
    }
    return database + '/devices/' + encodeURIComponent(config.deviceUid) + '/' + field + '.json?auth=' + encodeURIComponent(idToken);
  }
  return {
    connect: token => refresh(token),
    async readSelection() {
      const count = await json(await deviceUrl('selection'));
      if (count === null) return 0;
      if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid selection count.');
      return count;
    },
    async send(command) {
      return json(await deviceUrl('command'), {
        method: 'PUT', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({...command, updatedAt: {'.sv': 'timestamp'}})
      });
    }
  };
}
