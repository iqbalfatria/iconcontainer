// Backend lokal tanpa Firebase untuk IconContainer CMS.
// - Autentikasi admin: username + password di-hash dengan PBKDF2-SHA256 (Web Crypto API)
//   dan disimpan hanya di browser ini (tidak ada password hardcoded di repo publik).
// - Penyimpanan data & gambar: IndexedDB di browser ini + fitur Export ZIP (jszip.min.js).
// CATATAN: Karena GitHub Pages bersifat statis (tanpa server), autentikasi ini hanya
// pengunci UI sisi klien dan perubahan tersimpan lokal sampai di-export & di-push ke GitHub.
(function () {
  const AUTH_KEY = 'ic_admin_auth_v1';
  const SESSION_KEY = 'ic_admin_session_v1';
  const FAIL_KEY = 'ic_admin_fails_v1';
  const SEED_KEY = 'ic_local_seeded_v1';
  const BASE_KEY = 'ic_published_base_v1';
  const PENDING_KEY = 'ic_publish_pending_v1';
  const PENDING_MS = 10 * 60 * 1000;
  const POLL_MS = 60 * 1000; // seberapa sering halaman mengecek ikon baru
  const GH_KEY = 'ic_github_v1'; // token GitHub, terenkripsi dengan password admin
  const GH_SESSION = 'ic_github_session_v1'; // token yang sudah dibuka, hanya selama tab ini login
  const ST_KEY = 'ic_stats_v1'; // token baca statistik GoatCounter, disimpan dengan cara yang sama
  const ST_SESSION = 'ic_stats_session_v1';
  const SECRETS = [[GH_KEY, GH_SESSION], [ST_KEY, ST_SESSION]];
  const GH_API = 'https://api.github.com/repos/iqbalfatria/iconcontainer';
  const GH_BRANCH = 'main';
  const DB_NAME = 'iconcontainer_local_db';
  const DB_VER = 1;
  const STORES = ['things', 'categories', 'requests', 'assets'];
  const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  const MAX_BYTES = 5 * 1024 * 1024; // batas setelah dikompres
  const MAX_INPUT_BYTES = 20 * 1024 * 1024; // batas file asli
  const MAX_SIDE = 1024; // sisi terpanjang dalam piksel, cukup tajam untuk halaman detail di layar retina
  const QUALITY = 0.85;
  const PBKDF2_ITERS = 600000; // anjuran OWASP untuk PBKDF2-SHA256
  const MAX_FAILS = 5;
  const LOCK_MS = 30000;

  const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const fromHex = (hex) => new Uint8Array((hex.match(/.{1,2}/g) || []).map((b) => parseInt(b, 16)));
  const randHex = (len = 16) => {
    const a = new Uint8Array(len);
    crypto.getRandomValues(a);
    return toHex(a);
  };
  const safeSlug = (s) =>
    String(s || 'icon')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'icon';
  const extFromType = (t) => ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[t] || 'png');

  const fail = (code, message) => Object.assign(new Error(message), { code });

  // GIF, WebP bergerak, dan APNG tidak disentuh, karena canvas hanya menyimpan satu frame
  async function isAnimated(file) {
    if (file.type === 'image/gif') return true;
    if (file.type === 'image/jpeg') return false;
    const head = new TextDecoder('latin1').decode(await file.slice(0, 65536).arrayBuffer());
    return file.type === 'image/webp' ? head.slice(12, 16) === 'VP8X' && head.includes('ANIM') : head.includes('acTL');
  }

  // Perkecil ke MAX_SIDE dan simpan sebagai WebP (transparansi tetap ada).
  // File asli dipakai kalau hasilnya tidak lebih kecil.
  async function compress(file) {
    if (await isAnimated(file)) return file;
    let bmp;
    try {
      bmp = await createImageBitmap(file);
    } catch {
      throw fail('unsupported_type', 'Gambar tidak bisa dibaca. File mungkin rusak.');
    }
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bmp.width * k));
    canvas.height = Math.max(1, Math.round(bmp.height * k));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const encode = (type) => new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
    let out = await encode('image/webp');
    // Browser tanpa encoder WebP (misalnya Safari) mengembalikan PNG: pakai format aslinya
    if (out?.type !== 'image/webp') out = await encode(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png');
    return out && out.size < file.size ? out : file;
  }

  async function deriveHash(password, saltHex, iters = PBKDF2_ITERS) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: fromHex(saltHex), iterations: iters, hash: 'SHA-256' },
      key,
      256
    );
    return toHex(bits);
  }

  function safeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  function readJson(storage, key) {
    try {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writeJson(storage, key, val) {
    storage.setItem(key, JSON.stringify(val));
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: 'id' });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function txOp(idb, store, mode, fn) {
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(store, mode);
      const os = tx.objectStore(store);
      let result;
      try {
        result = fn(os);
      } catch (e) {
        reject(e);
        return;
      }
      tx.oncomplete = () => resolve(result && 'result' in result ? result.result : result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
  }

  const getAll = (idb, store) => txOp(idb, store, 'readonly', (os) => os.getAll());
  const getOne = (idb, store, id) => txOp(idb, store, 'readonly', (os) => os.get(id));
  const putOne = (idb, store, val) => txOp(idb, store, 'readwrite', (os) => os.put(val));
  const delOne = (idb, store, id) => txOp(idb, store, 'readwrite', (os) => os.delete(id));

  const digest = async (x) => toHex(await crypto.subtle.digest('SHA-256', typeof x === 'string' ? new TextEncoder().encode(x) : x));
  const plain = ({ imagePath, ...r }) => (imagePath ? { ...r, imagePath } : r);
  const withId = (r) => ({ ...r, id: String(r.id || r.slug || safeSlug(r.name)) });
  // Bentuk JSON dengan urutan key tetap, untuk membandingkan isi dua entri
  const stable = (v) =>
    JSON.stringify(v, (k, x) =>
      x && typeof x === 'object' && !Array.isArray(x)
        ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]]))
        : x
    );

  // Samakan IndexedDB dengan content.json yang dipublikasikan, di setiap kunjungan.
  // - Browser pengunjung (tanpa akun admin): isinya selalu mengikuti content.json.
  // - Browser admin: hanya entri yang belum diubah di CMS yang ikut diperbarui. Entri yang
  //   diubah, ditambah, atau dihapus di CMS dibiarkan. Acuannya content.json terakhir (BASE_KEY).
  // Mengembalikan true kalau content.json berubah sejak terakhir dibaca.
  let lastText = null;
  async function syncPublished(idb) {
    let text, data;
    try {
      const res = await fetch('content.json', { cache: 'no-cache' });
      if (!res.ok) return false;
      text = await res.text();
      if (text === lastText) return false;
      data = JSON.parse(text);
    } catch {
      return false; // pakai data yang sudah tersimpan
    }
    // Baru saja publish dari browser ini: abaikan versi lama sampai deploy GitHub Pages selesai
    const pending = readJson(localStorage, PENDING_KEY);
    if (pending) {
      if ((await digest(text)) !== pending.hash && Date.now() - pending.at < PENDING_MS) return false;
      localStorage.removeItem(PENDING_KEY);
    }
    await mergePublished(idb, data);
    lastText = text;
    return true;
  }

  async function mergePublished(idb, data) {
    const isAdminBrowser = !!localStorage.getItem(AUTH_KEY);
    const next = { things: (data.things || []).map(withId), categories: (data.categories || []).map(withId) };
    let base = readJson(localStorage, BASE_KEY);
    // Browser admin dari versi lama belum punya acuan: anggap semua isinya sebagai perubahan lokal
    if (!base && isAdminBrowser && localStorage.getItem(SEED_KEY)) base = next;

    await new Promise((resolve, reject) => {
      const tx = idb.transaction(['things', 'categories'], 'readwrite');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      for (const name of ['things', 'categories']) {
        const os = tx.objectStore(name);
        if (!isAdminBrowser) {
          os.clear();
          for (const r of next[name]) os.put(r);
          continue;
        }
        const req = os.getAll();
        req.onsuccess = () => {
          const local = new Map(req.result.map((r) => [r.id, r]));
          const old = new Map(((base && base[name]) || []).map((r) => [r.id, r]));
          const pub = new Map(next[name].map((r) => [r.id, r]));
          const untouched = (id) => local.has(id) && old.has(id) && stable(plain(local.get(id))) === stable(plain(old.get(id)));
          for (const [id, r] of pub) if (untouched(id) || (!local.has(id) && !old.has(id))) os.put(r);
          for (const id of old.keys()) if (!pub.has(id) && untouched(id) && local.get(id).status !== 'draft') os.delete(id);
        };
      }
    });
    try {
      writeJson(localStorage, BASE_KEY, next);
      localStorage.setItem(SEED_KEY, '1');
    } catch {
      // localStorage penuh: acuan lama tetap dipakai
    }
  }

  /* ---------- publikasi otomatis ke GitHub ---------- */
  async function tokenKey(password, salt) {
    const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: fromHex(salt), iterations: PBKDF2_ITERS, hash: 'SHA-256' },
      raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    );
  }
  async function lockToken([key, session], token, password) {
    const salt = randHex(16), iv = randHex(12);
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: fromHex(iv) }, await tokenKey(password, salt), new TextEncoder().encode(token));
    writeJson(localStorage, key, { salt, iv, data: toHex(data) });
    sessionStorage.setItem(session, token);
  }
  async function unlockToken([key, session], password) {
    const rec = readJson(localStorage, key);
    if (!rec) return;
    try {
      const out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromHex(rec.iv) }, await tokenKey(password, rec.salt), fromHex(rec.data));
      sessionStorage.setItem(session, new TextDecoder().decode(out));
    } catch {
      localStorage.removeItem(key); // tidak bisa dibuka lagi: minta token baru
    }
  }

  async function gh(path, { token = sessionStorage.getItem(GH_SESSION), body, method = body ? 'POST' : 'GET', raw = false } = {}) {
    let res;
    try {
      res = await fetch(GH_API + path, {
        method,
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' },
        body: body && JSON.stringify(body)
      });
    } catch {
      throw fail('github', 'GitHub tidak bisa dihubungi. Cek koneksi internet.');
    }
    if (res.ok) return raw ? res.text() : res.json();
    const e = fail('github', {
      401: 'Token GitHub salah atau sudah kedaluwarsa. Hubungkan ulang dengan token baru.',
      403: 'Token GitHub tidak punya izin menulis. Beri izin Contents: Read and write.',
      404: 'Token GitHub tidak punya akses ke repo ini.'
    }[res.status] || `GitHub menolak permintaan (${res.status}).`);
    e.status = res.status;
    throw e;
  }
  const toBase64 = (blob) =>
    new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result.split(',')[1]);
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(blob);
    });
  // Lisensi thiings.co melarang file ikonnya dibagikan ulang, sedangkan repo ini publik
  const noShare = (t) => /^https:\/\/([\w-]+\.)*thiings\.co(\/|$)/.test(t.source || '');

  let backendPromise = null;

  window.initLocalBackend = function () {
    if (backendPromise) return backendPromise;
    backendPromise = (async () => {
      const idb = await openDb();
      const assetUrls = new Map();
      const listeners = { things: new Set(), categories: new Set(), requests: new Set() };
      const authListeners = new Set();

      await syncPublished(idb);

      async function hydrateAssetUrl(assetId) {
        if (!assetId) return '';
        if (assetUrls.has(assetId)) return assetUrls.get(assetId);
        const rec = await getOne(idb, 'assets', assetId);
        if (!rec?.blob) return '';
        const url = URL.createObjectURL(rec.blob);
        assetUrls.set(assetId, url);
        return url;
      }

      async function emit(colName) {
        const set = listeners[colName];
        if (!set || !set.size) return;
        const rows = await getAll(idb, colName);
        if (colName === 'things') {
          for (const row of rows) {
            if (row.imagePath && row.imagePath.startsWith('local:')) {
              const url = await hydrateAssetUrl(row.imagePath);
              if (url) row.image = url;
            }
          }
        }
        for (const sub of set) {
          let filtered = rows;
          for (const w of sub.wheres) {
            if (w.op === '==') filtered = filtered.filter((r) => r[w.field] === w.val);
          }
          if (sub.max) filtered = filtered.slice(0, sub.max);
          sub.cb({
            metadata: { fromCache: false },
            docs: filtered.map((r) => ({ id: r.id, data: () => { const { id, ...rest } = r; return rest; } }))
          });
        }
      }

      function makeDocRef(colName, docId) {
        return {
          get: async () => {
            const rec = await getOne(idb, colName, docId);
            if (!rec) return { exists: false, id: docId, data: () => undefined };
            const { id, ...rest } = rec;
            return { exists: true, id, data: () => rest };
          },
          set: async (data) => {
            await putOne(idb, colName, { ...data, id: docId });
            await emit(colName);
          },
          update: async (patch) => {
            const cur = (await getOne(idb, colName, docId)) || { id: docId };
            await putOne(idb, colName, { ...cur, ...patch, id: docId });
            await emit(colName);
          },
          delete: async () => {
            await delOne(idb, colName, docId);
            await emit(colName);
          }
        };
      }

      function makeQuery(colName, opts = { wheres: [], max: null }) {
        return {
          limit: (n) => makeQuery(colName, { ...opts, max: n }),
          where: (field, op, val) => makeQuery(colName, { ...opts, wheres: [...opts.wheres, { field, op, val }] }),
          doc: (id) => makeDocRef(colName, id),
          add: async (data) => {
            const id = randHex(8);
            await putOne(idb, colName, { ...data, id });
            await emit(colName);
            return makeDocRef(colName, id);
          },
          onSnapshot: (onNext) => {
            const sub = { wheres: opts.wheres, max: opts.max, cb: onNext };
            listeners[colName].add(sub);
            emit(colName);
            return () => listeners[colName].delete(sub);
          }
        };
      }

      const db = {
        collection: (name) => makeQuery(name),
        doc: (path) => {
          const [col, ...rest] = String(path).split('/');
          return makeDocRef(col, rest.join('/'));
        }
      };

      // Isi yang dipublikasikan: semua ikon Live beserta gambarnya
      async function collect(skipImage = () => false) {
        const byOrder = (a, b) => (a.order ?? 1e9) - (b.order ?? 1e9);
        const all = await getAll(idb, 'things');
        const live = all.filter((t) => t.status === 'live').sort(byOrder); // draft tidak boleh ikut terpublikasi
        const files = [], things = [];
        let skipped = 0;
        for (const t of live) {
          const { imagePath, ...rest } = t;
          if (/^blob:/.test(rest.image || '')) rest.image = '';
          const rec = imagePath && imagePath.startsWith('local:') ? await getOne(idb, 'assets', imagePath) : null;
          if (rec?.blob && skipImage(t)) {
            rest.image = '';
            skipped++;
          } else if (rec?.blob) {
            // Nama file memuat hash isinya, supaya gambar yang diganti tidak tertahan cache browser
            const hash = (await digest(await rec.blob.arrayBuffer())).slice(0, 8);
            rest.image = `img/${safeSlug(t.slug || t.name)}-${hash}.${extFromType(rec.type || rec.blob.type)}`;
            files.push({ path: rest.image, blob: rec.blob });
          }
          things.push(rest);
        }
        const categories = (await getAll(idb, 'categories')).sort(byOrder);
        return { text: JSON.stringify({ things, categories }, null, 2) + '\n', files, drafts: all.length - live.length, skipped };
      }

      async function publishOnce() {
        const head = (await gh(`/git/ref/heads/${GH_BRANCH}`)).object.sha;
        const baseTree = (await gh(`/git/commits/${head}`)).tree.sha;
        const remoteText = await gh(`/contents/content.json?ref=${head}`, { raw: true });
        const remote = JSON.parse(remoteText);
        await mergePublished(idb, remote); // ambil dulu perubahan di GitHub yang belum ada di sini
        const { text, files, skipped } = await collect(noShare);
        const done = async (changed) => {
          const d = JSON.parse(text);
          writeJson(localStorage, BASE_KEY, { things: d.things.map(withId), categories: d.categories.map(withId) });
          if (changed) writeJson(localStorage, PENDING_KEY, { hash: await digest(text), at: Date.now() });
          await Promise.all([emit('things'), emit('categories')]);
          return { changed, skipped };
        };
        if (text === remoteText) return done(false);
        const was = new Set((remote.things || []).map((t) => t.image).filter((p) => /^img\/[\w-]+\.\w+$/.test(p || '')));
        const now = new Set(JSON.parse(text).things.map((t) => t.image));
        const tree = [{ path: 'content.json', mode: '100644', type: 'blob', content: text }];
        for (const f of files) {
          if (was.has(f.path)) continue;
          const blob = await gh('/git/blobs', { body: { content: await toBase64(f.blob), encoding: 'base64' } });
          tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
        }
        const old = [...was].filter((p) => !now.has(p));
        if (old.length) {
          const full = await gh(`/git/trees/${baseTree}?recursive=1`);
          const exists = new Set(full.tree.map((x) => x.path));
          for (const p of old) if (exists.has(p)) tree.push({ path: p, mode: '100644', type: 'blob', sha: null });
        }
        const newTree = await gh('/git/trees', { body: { base_tree: baseTree, tree } });
        const commit = await gh('/git/commits', { body: { message: 'Update icons from the CMS', tree: newTree.sha, parents: [head] } });
        await gh(`/git/refs/heads/${GH_BRANCH}`, { method: 'PATCH', body: { sha: commit.sha, force: false } });
        return done(true);
      }

      async function checkPassword(password) {
        const rec = getAuthRecord();
        if (!rec || !safeEqual(await deriveHash(password, rec.salt, rec.iterations), rec.hash)) {
          throw fail('auth/wrong-password', 'Password admin salah.');
        }
      }

      // Statistik pengunjung dari GoatCounter. Hanya membaca, pencatatannya ada di app.js (track).
      async function statsPage(site, query, token = sessionStorage.getItem(ST_SESSION)) {
        let res;
        try {
          res = await fetch(`${site}/api/v0/stats/hits?${new URLSearchParams(query)}`, {
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
          });
        } catch {
          throw fail('stats', 'GoatCounter tidak bisa dihubungi. Cek koneksi internet atau pemblokir iklan.');
        }
        if (res.ok) return res.json();
        const e = fail('stats', {
          401: 'Token GoatCounter salah atau sudah dihapus.',
          403: 'Token GoatCounter tidak punya izin "Read statistics".',
          429: 'Terlalu sering memuat statistik. Tunggu sebentar.'
        }[res.status] || `GoatCounter menolak permintaan (${res.status}).`);
        e.status = res.status;
        throw e;
      }
      const stats = {
        connected: () => !!getSessionUser() && !!sessionStorage.getItem(ST_SESSION),
        connect: async (site, token, password) => {
          await checkPassword(password);
          await statsPage(site, { limit: 1 }, token);
          await lockToken(SECRETS[1], token, password);
        },
        disconnect: () => {
          localStorage.removeItem(ST_KEY);
          sessionStorage.removeItem(ST_SESSION);
        },
        // Jumlah kunjungan per path selama beberapa hari terakhir, termasuk hari ini
        load: async (site, days) => {
          const start = new Date();
          start.setHours(0, 0, 0, 0);
          start.setDate(start.getDate() - days + 1);
          const end = new Date(Math.ceil(Date.now() / 36e5) * 36e5);
          const iso = (d) => d.toISOString().slice(0, 19) + 'Z';
          const hits = [];
          for (let page = 0; page < 20; page++) {
            const query = { start: iso(start), end: iso(end), group: 'day', limit: 100 };
            if (hits.length) query.exclude_paths = hits.map((h) => h.path_id).join(',');
            const r = await statsPage(site, query);
            hits.push(...(r.hits || []));
            if (!r.more || !r.hits?.length) break;
            await new Promise((ok) => setTimeout(ok, 300)); // batas GoatCounter: 4 permintaan per detik
          }
          return Object.fromEntries(hits.map((h) => [h.path, h.count]));
        }
      };

      const publisher = {
        configured: () => !!localStorage.getItem(GH_KEY),
        connected: () => !!getSessionUser() && !!sessionStorage.getItem(GH_SESSION),
        connect: async (token, password) => {
          await checkPassword(password);
          await gh(`/git/ref/heads/${GH_BRANCH}`, { token });
          await lockToken(SECRETS[0], token, password);
        },
        disconnect: () => {
          localStorage.removeItem(GH_KEY);
          sessionStorage.removeItem(GH_SESSION);
        },
        publish: async () => {
          try {
            return await publishOnce();
          } catch (e) {
            if (e.status !== 422 && e.status !== 409) throw e;
            return publishOnce(); // main bergerak di tengah jalan: ulangi dari versi terbaru
          }
        }
      };

      // Cek content.json secara berkala dan saat tab dibuka kembali, lalu tampilkan ikon baru
      const updateListeners = new Set();
      let checking = false;
      async function check() {
        if (checking || document.hidden) return;
        checking = true;
        try {
          const before = new Set((await getAll(idb, 'things')).map((t) => t.id));
          if (await syncPublished(idb)) {
            const added = (await getAll(idb, 'things')).filter((t) => t.status === 'live' && !before.has(t.id)).length;
            await Promise.all([emit('categories'), emit('things')]);
            updateListeners.forEach((cb) => cb(added));
          }
        } catch {
          // coba lagi di pengecekan berikutnya
        }
        checking = false;
      }
      setInterval(check, POLL_MS);
      document.addEventListener('visibilitychange', check);

      const assets = {
        upload: async (file, hintSlug) => {
          if (!file || !ALLOWED_TYPES.includes(file.type)) {
            throw fail('unsupported_type', 'Format gambar harus PNG, JPG, WebP, atau GIF.');
          }
          if (file.size <= 0 || file.size > MAX_INPUT_BYTES) {
            throw fail('file_too_large', 'Ukuran gambar maksimal 20 MB.');
          }
          const img = await compress(file);
          if (img.size > MAX_BYTES) {
            throw fail('file_too_large', 'Gambar masih lebih dari 5 MB dan tidak bisa dikompres lagi.');
          }
          const ext = extFromType(img.type);
          const id = `local:${safeSlug(hintSlug || file.name.replace(/\.\w+$/, ''))}-${randHex(4)}.${ext}`;
          await putOne(idb, 'assets', { id, blob: img, type: img.type, name: `${safeSlug(hintSlug)}.${ext}` });
          const url = URL.createObjectURL(img);
          assetUrls.set(id, url);
          return { id: url, url, path: id, before: file.size, after: img.size };
        },
        delete: async (assetPath) => {
          if (!assetPath || !assetPath.startsWith('local:')) return;
          const url = assetUrls.get(assetPath);
          if (url) {
            URL.revokeObjectURL(url);
            assetUrls.delete(assetPath);
          }
          await delOne(idb, 'assets', assetPath);
        },
        exportZip: async () => {
          if (!window.JSZip) {
            await new Promise((res, rej) => {
              const s = document.createElement('script');
              s.src = 'jszip.min.js';
              s.onload = res;
              s.onerror = rej;
              document.head.append(s);
            });
          }
          const zip = new JSZip();
          const { text, files, drafts } = await collect();
          for (const f of files) zip.file(f.path, f.blob);
          zip.file('content.json', text);
          return { blob: await zip.generateAsync({ type: 'blob' }), drafts };
        }
      };

      function getAuthRecord() {
        return readJson(localStorage, AUTH_KEY);
      }

      function getSessionUser() {
        const rec = getAuthRecord();
        const sess = readJson(sessionStorage, SESSION_KEY);
        if (!rec || !sess || sess.username !== rec.username || !sess.token) return null;
        return { uid: 'local-admin', username: rec.username, email: rec.username };
      }

      function notifyAuth() {
        const u = getSessionUser();
        authListeners.forEach((cb) => cb(u));
      }

      function getLockRemaining() {
        const f = readJson(localStorage, FAIL_KEY);
        if (!f || !f.lockedUntil) return 0;
        const left = f.lockedUntil - Date.now();
        return left > 0 ? Math.ceil(left / 1000) : 0;
      }

      function recordFail() {
        const cur = readJson(localStorage, FAIL_KEY) || { count: 0, lockedUntil: 0 };
        const nextCount = cur.count + 1;
        const lockedUntil = nextCount >= MAX_FAILS ? Date.now() + LOCK_MS : 0;
        writeJson(localStorage, FAIL_KEY, { count: lockedUntil ? 0 : nextCount, lockedUntil });
      }

      function clearFails() {
        localStorage.removeItem(FAIL_KEY);
      }

      const auth = {
        hasAccount: () => !!getAuthRecord(),
        currentUser: () => getSessionUser(),
        onAuthStateChanged: (cb) => {
          authListeners.add(cb);
          cb(getSessionUser());
          return () => authListeners.delete(cb);
        },
        isAdmin: async (u) => !!u && !!getSessionUser(),
        setupAccount: async (username, password) => {
          if (getAuthRecord()) {
            const e = new Error('Akun admin sudah dibuat.');
            e.code = 'auth/account-exists';
            throw e;
          }
          const uname = String(username || '').trim();
          if (uname.length < 3 || uname.length > 40) {
            const e = new Error('Username harus 3–40 karakter.');
            e.code = 'auth/invalid-username';
            throw e;
          }
          if (String(password || '').length < 8) {
            const e = new Error('Password minimal 8 karakter.');
            e.code = 'auth/weak-password';
            throw e;
          }
          const salt = randHex(16);
          const hash = await deriveHash(password, salt, PBKDF2_ITERS);
          writeJson(localStorage, AUTH_KEY, { username: uname, salt, hash, iterations: PBKDF2_ITERS });
          writeJson(sessionStorage, SESSION_KEY, { username: uname, token: randHex(16) });
          clearFails();
          notifyAuth();
          return getSessionUser();
        },
        signIn: async (username, password) => {
          const waitSec = getLockRemaining();
          if (waitSec > 0) {
            const e = new Error(`Terlalu banyak percobaan gagal. Coba lagi dalam ${waitSec} detik.`);
            e.code = 'auth/too-many-requests';
            throw e;
          }
          const rec = getAuthRecord();
          if (!rec) {
            const e = new Error('Akun admin belum dibuat.');
            e.code = 'auth/no-account';
            throw e;
          }
          const uname = String(username || '').trim();
          const hash = await deriveHash(String(password || ''), rec.salt, rec.iterations || PBKDF2_ITERS);
          if (!safeEqual(uname.toLowerCase(), rec.username.toLowerCase()) || !safeEqual(hash, rec.hash)) {
            recordFail();
            const e = new Error('Username atau password salah.');
            e.code = 'auth/invalid-credential';
            throw e;
          }
          clearFails();
          if ((rec.iterations || 0) < PBKDF2_ITERS) {
            // Akun dari versi lama: simpan ulang password yang sama dengan hash yang lebih kuat
            const salt = randHex(16);
            const stronger = await deriveHash(String(password), salt, PBKDF2_ITERS);
            writeJson(localStorage, AUTH_KEY, { username: rec.username, salt, hash: stronger, iterations: PBKDF2_ITERS });
          }
          await Promise.all(SECRETS.map((k) => unlockToken(k, String(password))));
          writeJson(sessionStorage, SESSION_KEY, { username: rec.username, token: randHex(16) });
          notifyAuth();
          return getSessionUser();
        },
        changeCredentials: async (currentPassword, newUsername, newPassword) => {
          const rec = getAuthRecord();
          if (!rec) throw new Error('Akun admin belum dibuat.');
          const curHash = await deriveHash(String(currentPassword || ''), rec.salt, rec.iterations || PBKDF2_ITERS);
          if (!safeEqual(curHash, rec.hash)) {
            const e = new Error('Password saat ini salah.');
            e.code = 'auth/wrong-password';
            throw e;
          }
          const uname = String(newUsername || rec.username).trim();
          if (uname.length < 3 || uname.length > 40) {
            const e = new Error('Username harus 3–40 karakter.');
            e.code = 'auth/invalid-username';
            throw e;
          }
          if (newPassword && newPassword.length < 8) {
            const e = new Error('Password baru minimal 8 karakter.');
            e.code = 'auth/weak-password';
            throw e;
          }
          const nextPass = newPassword || currentPassword;
          for (const k of SECRETS) {
            if (!localStorage.getItem(k[0])) continue;
            if (!sessionStorage.getItem(k[1])) await unlockToken(k, currentPassword);
            const token = sessionStorage.getItem(k[1]);
            if (token) await lockToken(k, token, nextPass);
          }
          const salt = randHex(16);
          const hash = await deriveHash(nextPass, salt, PBKDF2_ITERS);
          writeJson(localStorage, AUTH_KEY, { username: uname, salt, hash, iterations: PBKDF2_ITERS });
          writeJson(sessionStorage, SESSION_KEY, { username: uname, token: randHex(16) });
          notifyAuth();
          return getSessionUser();
        },
        signOut: async () => {
          sessionStorage.removeItem(SESSION_KEY);
          for (const k of SECRETS) sessionStorage.removeItem(k[1]);
          notifyAuth();
        }
      };

      const user = {
        id: async () => getSessionUser()?.uid || null,
        email: () => getSessionUser()?.username || '',
        canEdit: async () => !!getSessionUser()
      };

      return { mode: 'local', db, assets, user, auth, publisher, stats, onUpdate: (cb) => updateListeners.add(cb) };
    })();

    return backendPromise;
  };
})();
