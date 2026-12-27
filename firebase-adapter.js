// Adapter Firebase (Auth + Firestore + Storage) untuk IconContainer.
// Hanya memuat SDK resmi Firebase dari gstatic.com jika firebase-config.js sudah diisi.
(function () {
  const SDK = 'https://www.gstatic.com/firebasejs/11.1.0';
  const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

  function isConfigured(cfg) {
    return !!(
      cfg &&
      cfg.apiKey &&
      cfg.authDomain &&
      cfg.projectId &&
      cfg.storageBucket
    );
  }

  function safeSegment(s) {
    return String(s || 'icon')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'icon';
  }

  function extOf(file) {
    const map = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/gif': 'gif'
    };
    return map[file.type] || 'png';
  }

  function randId() {
    const a = new Uint8Array(8);
    crypto.getRandomValues(a);
    return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function wrapError(err, fallbackCode) {
    const e = new Error(err?.message || 'Firebase error');
    e.code = err?.code || fallbackCode;
    return e;
  }

  let promise = null;

  window.initFirebaseBackend = function () {
    if (promise) return promise;
    const cfg = window.ICONCONTAINER_CONFIG?.firebase;
    if (!isConfigured(cfg)) {
      promise = Promise.resolve(null);
      return promise;
    }

    promise = (async () => {
      const [
        { initializeApp },
        {
          getAuth,
          setPersistence,
          browserLocalPersistence,
          onAuthStateChanged,
          signInWithEmailAndPassword,
          signOut: fbSignOut,
          sendPasswordResetEmail
        },
        {
          getFirestore,
          collection,
          doc,
          getDoc,
          setDoc,
          addDoc,
          updateDoc,
          deleteDoc,
          query,
          where,
          limit,
          onSnapshot
        },
        {
          getStorage,
          ref,
          uploadBytes,
          getDownloadURL,
          deleteObject
        }
      ] = await Promise.all([
        import(`${SDK}/firebase-app.js`),
        import(`${SDK}/firebase-auth.js`),
        import(`${SDK}/firebase-firestore.js`),
        import(`${SDK}/firebase-storage.js`)
      ]);

      const app = initializeApp(cfg);
      const auth = getAuth(app);
      const fs = getFirestore(app);
      const storage = getStorage(app);

      await setPersistence(auth, browserLocalPersistence).catch(() => {});

      const makeDocRef = (pathOrParts) => {
        const refObj = Array.isArray(pathOrParts)
          ? doc(fs, ...pathOrParts)
          : doc(fs, pathOrParts);
        return {
          get: async () => {
            const snap = await getDoc(refObj);
            return { exists: snap.exists(), id: snap.id, data: () => snap.data() };
          },
          set: (data, opts) => setDoc(refObj, data, opts || {}),
          update: (data) => updateDoc(refObj, data),
          delete: () => deleteDoc(refObj)
        };
      };

      const makeQuery = (colName, constraints = []) => ({
        limit: (n) => makeQuery(colName, [...constraints, limit(n)]),
        where: (field, op, val) => makeQuery(colName, [...constraints, where(field, op, val)]),
        doc: (id) => makeDocRef([colName, id]),
        add: (data) => addDoc(collection(fs, colName), data),
        onSnapshot: (onNext, onErr) => {
          const q = constraints.length
            ? query(collection(fs, colName), ...constraints)
            : collection(fs, colName);
          return onSnapshot(q, onNext, onErr);
        }
      });

      const db = {
        collection: (name) => makeQuery(name),
        doc: (path) => makeDocRef(path)
      };

      const assets = {
        upload: async (file, hintSlug) => {
          if (!file || !ALLOWED_TYPES.includes(file.type)) {
            const e = new Error('Format gambar harus PNG, JPG, WebP, atau GIF.');
            e.code = 'unsupported_type';
            throw e;
          }
          if (file.size <= 0 || file.size >= MAX_BYTES) {
            const e = new Error('Ukuran gambar maksimal 5 MB.');
            e.code = 'file_too_large';
            throw e;
          }
          const path = `icons/${safeSegment(hintSlug || file.name.replace(/\.\w+$/, ''))}-${randId()}.${extOf(file)}`;
          const storageRef = ref(storage, path);
          try {
            await uploadBytes(storageRef, file, {
              contentType: file.type,
              cacheControl: 'public,max-age=31536000,immutable'
            });
            const url = await getDownloadURL(storageRef);
            return { id: url, url, path };
          } catch (err) {
            throw wrapError(err, 'upload_failed');
          }
        },
        delete: async (storagePath) => {
          if (!storagePath || typeof storagePath !== 'string' || !storagePath.startsWith('icons/')) {
            return;
          }
          try {
            await deleteObject(ref(storage, storagePath));
          } catch (_) {
            // Abaikan jika file sudah terhapus di Storage
          }
        }
      };

      async function checkAdmin(fbUser) {
        if (!fbUser) return false;
        try {
          const snap = await getDoc(doc(fs, 'admins', fbUser.uid));
          return snap.exists();
        } catch (_) {
          return false;
        }
      }

      const authApi = {
        currentUser: () => auth.currentUser,
        onAuthStateChanged: (cb) => onAuthStateChanged(auth, cb),
        signIn: (email, password) => signInWithEmailAndPassword(auth, email, password),
        signOut: () => fbSignOut(auth),
        resetPassword: (email) => sendPasswordResetEmail(auth, email),
        isAdmin: checkAdmin
      };

      const user = {
        id: async () => auth.currentUser?.uid || null,
        email: () => auth.currentUser?.email || '',
        canEdit: async () => checkAdmin(auth.currentUser)
      };

      return { mode: 'firebase', db, assets, user, auth: authApi };
    })().catch((err) => {
      console.error('Firebase gagal dimuat:', err);
      return null;
    });

    return promise;
  };
})();
