// Statistik dan form Request lewat Supabase, tanpa pustaka tambahan.
// Alamat dan publishable key boleh publik: aturan akses di supabase/setup.sql yang menjaga datanya.
window.initCloud = (url, key) => {
  if (!url || !key) return null;
  const KEY = 'ic_cloud_v1'; // sesi login admin (refresh token), hanya di browser admin
  const fail = (message) => Object.assign(new Error(message), { code: 'cloud' });
  let session = null, refreshing = null;
  const saved = () => {
    try {
      return localStorage.getItem(KEY) || '';
    } catch {
      return '';
    }
  };

  async function call(path, { method = 'POST', body, token, keepalive } = {}) {
    let res;
    try {
      res = await fetch(url + path, {
        method,
        keepalive,
        headers: { apikey: key, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        body: body && JSON.stringify(body)
      });
    } catch {
      throw fail('Supabase tidak bisa dihubungi. Cek koneksi internet, atau apakah proyeknya sedang dijeda.');
    }
    const text = await res.text();
    if (res.ok) return text ? JSON.parse(text) : null;
    const e = fail(`Supabase menolak permintaan (${res.status}).`);
    e.status = res.status;
    throw e;
  }

  const keep = (r) => {
    session = { token: r.access_token, until: Date.now() + (r.expires_in - 60) * 1000 };
    localStorage.setItem(KEY, r.refresh_token);
  };
  const forget = () => {
    session = null;
    localStorage.removeItem(KEY);
  };
  async function token() {
    if (session && Date.now() < session.until) return session.token;
    // Refresh token hanya berlaku sekali, jadi permintaan yang bersamaan menunggu satu pembaruan
    refreshing ||= call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: saved() } })
      .then(keep)
      .catch((e) => {
        if (!e.status || e.status >= 500 || e.status === 429) throw e;
        forget();
        throw fail('Sesi Supabase berakhir. Masuk lagi.');
      })
      .finally(() => (refreshing = null));
    await refreshing;
    return session.token;
  }
  const admin = async (path, opts = {}) => {
    try {
      return await call(path, { ...opts, token: await token() });
    } catch (e) {
      if (e.status === 401 || e.status === 403) throw fail('Akun ini bukan admin. Pakai akun yang ada saat setup.sql dijalankan.');
      throw e;
    }
  };

  return {
    track: (kind, slug = '') => call('/rest/v1/rpc/ic_track', { body: { kind, slug }, keepalive: true }).catch(() => {}),
    sendRequest: (kind, message, icon) => call('/rest/v1/rpc/ic_send_request', { body: { kind, message, icon } }),
    connected: () => !!saved(),
    signIn: async (email, password) => {
      let r;
      try {
        r = await call('/auth/v1/token?grant_type=password', { body: { email, password } });
      } catch (e) {
        throw e.status === 400 ? fail('Email atau password Supabase salah.') : e;
      }
      keep(r);
      try {
        await admin('/rest/v1/rpc/ic_stats', { body: { since: new Date().toISOString() } });
      } catch (e) {
        forget();
        throw e.status === 404 ? fail('Database belum siap. Jalankan supabase/setup.sql dulu.') : e;
      }
    },
    signOut: () => {
      if (session) call('/auth/v1/logout?scope=local', { token: session.token }).catch(() => {});
      forget();
    },
    stats: (since) => admin('/rest/v1/rpc/ic_stats', { body: { since: since.toISOString() } }),
    requests: () => admin('/rest/v1/ic_requests?select=id,at,kind,text,icon,done&order=at.desc&limit=500', { method: 'GET' }),
    setDone: (id, done) => admin(`/rest/v1/ic_requests?id=eq.${+id}`, { method: 'PATCH', body: { done } }),
    removeRequest: (id) => admin(`/rest/v1/ic_requests?id=eq.${+id}`, { method: 'DELETE' })
  };
};
