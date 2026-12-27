// Konfigurasi publik Firebase Web App untuk IconContainer.
// PENTING:
// - Jangan pernah menaruh password admin atau service account private key di file ini.
// - Nilai config web Firebase memang bersifat publik (client identifier).
// - Keamanan data SEPENUHNYA dijaga di server melalui firestore.rules dan storage.rules
//   yang hanya mengizinkan UID di koleksi Firestore `admins/{uid}` untuk menulis data.
//
// Isi nilai di bawah dari Firebase Console:
// Project settings -> General -> Your apps -> Web app -> firebaseConfig
window.ICONCONTAINER_CONFIG = {
  firebase: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: ''
  }
};
