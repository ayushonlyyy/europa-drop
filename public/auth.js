import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

const firebaseConfig = {
  apiKey: "AIzaSyDIFEZHuxkKK4kBPRudqKMZ1ghj_f72M-A",
  authDomain: "europa-drop.firebaseapp.com",
  projectId: "europa-drop",
  storageBucket: "europa-drop.firebasestorage.app",
  messagingSenderId: "1068467662384",
  appId: "1:1068467662384:web:f8683cfb08a5f1222d07f5"
};
const auth = getAuth(initializeApp(firebaseConfig));
window.getToken = async () => (auth.currentUser ? auth.currentUser.getIdToken() : null);
window.loginGoogle = () => signInWithPopup(auth, new GoogleAuthProvider());

const G = '<svg viewBox="0 0 24 24"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.05H12v3.88h5.38a4.6 4.6 0 01-2 3.02v2.5h3.23c1.89-1.74 2.99-4.3 2.99-7.35z"/><path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.61-2.42l-3.23-2.5c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.58A10 10 0 0012 22z"/><path fill="#FBBC05" d="M6.41 13.92a6 6 0 010-3.84V7.5H3.07a10 10 0 000 9z"/><path fill="#EA4335" d="M12 5.96c1.47 0 2.79.5 3.83 1.5l2.87-2.87A9.97 9.97 0 0012 2 10 10 0 003.07 7.5l3.34 2.58C7.2 7.72 9.4 5.96 12 5.96z"/></svg>';
const box = $('#au');
onAuthStateChanged(auth, (u) => {
  if (!u) {
    box.innerHTML = `<button class="btn ghost gl" id="gl">${G}Continue with Google</button>`;
    $('#gl').onclick = () => window.loginGoogle().catch(() => {});
    return;
  }
  box.innerHTML = '<img alt="" referrerpolicy="no-referrer"><span class="mu"></span><button class="btn ghost" id="lo">Log out</button>';
  const im = box.querySelector('img');
  if (u.photoURL) im.src = u.photoURL; else im.hidden = true;
  box.querySelector('span').textContent = u.displayName || u.email || 'Signed in';
  $('#lo').onclick = () => signOut(auth);
});
