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
  async function syncPublished(idb) {
    let data;
    try {
      const res = await fetch('content.json', { cache: 'no-cache' });
      if (!res.ok) return;
      data = await res.json();
    } catch {
      return; // pakai data yang sudah tersimpan
    }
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
          const untouched = (id) => local.has(id) && old.has(id) && stable(local.get(id)) === stable(old.get(id));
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
          const all = await getAll(idb, 'things');
          const things = all.filter((t) => t.status === 'live'); // draft tidak boleh ikut terpublikasi
          const categories = await getAll(idb, 'categories');
          const cleanThings = [];
          for (const t of things.sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9))) {
            const { imagePath, ...rest } = t;
            if (imagePath && imagePath.startsWith('local:')) {
              const rec = await getOne(idb, 'assets', imagePath);
              if (rec?.blob) {
                const ext = extFromType(rec.type || rec.blob.type);
                const fname = `${safeSlug(t.slug || t.name)}.${ext}`;
                zip.file(`img/${fname}`, rec.blob);
                rest.image = `img/${fname}`;
              }
            }
            cleanThings.push(rest);
          }
          const cleanCats = categories.sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9));
          zip.file('content.json', JSON.stringify({ things: cleanThings, categories: cleanCats }, null, 2) + '\n');
          return { blob: await zip.generateAsync({ type: 'blob' }), drafts: all.length - things.length };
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
          const salt = randHex(16);
          const hash = await deriveHash(nextPass, salt, PBKDF2_ITERS);
          writeJson(localStorage, AUTH_KEY, { username: uname, salt, hash, iterations: PBKDF2_ITERS });
          writeJson(sessionStorage, SESSION_KEY, { username: uname, token: randHex(16) });
          notifyAuth();
          return getSessionUser();
        },
        signOut: async () => {
          sessionStorage.removeItem(SESSION_KEY);
          notifyAuth();
        }
      };

      const user = {
        id: async () => getSessionUser()?.uid || null,
        email: () => getSessionUser()?.username || '',
        canEdit: async () => !!getSessionUser()
      };

      return { mode: 'local', db, assets, user, auth };
    })();

    return backendPromise;
  };
})();
