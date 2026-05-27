// ============================================================
// script.js — Mood-Based Music Recommender (Moodify)
// Main app logic. Firebase is initialized in ./firebase.js
// All Firestore/Auth APIs are imported as named exports.
// ============================================================

import {
  auth, db, googleProvider,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, signInWithPopup, sendPasswordResetEmail,
  sendEmailVerification, onAuthStateChanged, updateProfile,
  collection, doc, setDoc, getDoc, getDocs, addDoc,
  updateDoc, deleteDoc, query, where, orderBy, limit,
  onSnapshot, serverTimestamp, arrayUnion, arrayRemove, increment
} from "./firebase.js";

// Default cover (used when a track has no album art)
import { DEFAULT_COVER } from "./songs.js";
// Spotify (Bollywood/Hindi) songs from our backend
import { fetchSongsForMood, openOnSpotify } from "./spotify.js";
window.DEFAULT_COVER = DEFAULT_COVER;

// Global error logging for easier debugging
window.addEventListener("error", (e) => console.error("[Moodify] Uncaught:", e.error || e.message));
window.addEventListener("unhandledrejection", (e) => console.error("[Moodify] Promise rejection:", e.reason));
console.info("[Moodify] script.js loaded");


// ═══════════════════════════════════════════════════════════
//  NOTE: Local/demo songs were removed. All tracks now come
//  from Spotify via the backend (see spotify.js + backend/).
// ═══════════════════════════════════════════════════════════

const MOODS = [
  { id:'happy',    emoji:'😊', name:'Happy',     color:'#facc15' },
  { id:'sad',      emoji:'😢', name:'Sad',       color:'#60a5fa' },
  { id:'angry',    emoji:'😠', name:'Angry',     color:'#f87171' },
  { id:'romantic', emoji:'💕', name:'Romantic',  color:'#f472b6' },
  { id:'chill',    emoji:'😎', name:'Chill',     color:'#34d399' },
  { id:'motivated',emoji:'💪', name:'Motivated', color:'#fb923c' },
  { id:'relaxed',  emoji:'🌿', name:'Relaxed',   color:'#a3e635' },
  { id:'focused',  emoji:'🎯', name:'Focused',   color:'#818cf8' },
  { id:'party',    emoji:'🎉', name:'Party',     color:'#e879f9' },
];

const GENRES = ['All', 'Pop', 'Rock', 'Hip-Hop', 'Electronic', 'R&B', 'Classical', 'Jazz', 'Indie'];

// ═══════════════════════════════════════════════════════════
//  APP STATE
// ═══════════════════════════════════════════════════════════
let currentUser = null;
let userData = null;
// Merge auto-scanned local songs first, fall back to demo set
// Songs are loaded dynamically from Spotify (per mood) into this array.
let allSongs = [];
window.DEFAULT_COVER = DEFAULT_COVER;
let selectedMood = 'happy';
let selectedGenre = 'All';
let favorites = new Set();
let history = [];
let currentSongIndex = 0;
let currentPlaylist = [];
let audioElement = null;
let isPlaying = false;
let isMuted = false;
let adminMoodChart = null;
let searchQuery = '';

// ═══════════════════════════════════════════════════════════
//  EXPOSE GLOBALS (functions called from HTML onclick)
// ═══════════════════════════════════════════════════════════
window.showPage = showPage;
window.handleLogin = handleLogin;
window.handleSignup = handleSignup;
window.handleGoogleSignIn = handleGoogleSignIn;
window.handleForgotPassword = handleForgotPassword;
window.handleLogout = handleLogout;
window.togglePassword = togglePassword;
window.checkPasswordStrength = checkPasswordStrength;
window.switchTab = switchTab;
window.toggleSidebar = toggleSidebar;
window.closeSidebar = closeSidebar;
window.toggleMobileNav = toggleMobileNav;
window.handleSearch = handleSearch;
window.selectMood = selectMood;
window.playSong = playSong;
window.toggleFav = toggleFav;
window.toggleFavFromPlayer = toggleFavFromPlayer;
window.togglePlayPause = togglePlayPause;
window.playNext = playNext;
window.playPrevious = playPrevious;
window.seekAudio = seekAudio;
window.setVolume = setVolume;
window.toggleMute = toggleMute;
window.handleUpdateProfile = handleUpdateProfile;
window.openSongModal = openSongModal;
window.closeSongModal = closeSongModal;
window.saveSong = saveSong;
window.deleteSong = deleteSong;
window.editSong = editSong;
window.deleteUser = deleteUser;
window.filterGenre = filterGenre;
window.filterDiscoverGenre = filterDiscoverGenre;

// ═══════════════════════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════════════════════
function init() {
  audioElement = new Audio();
  audioElement.volume = 0.7;
  setupAudioListeners();

  // Auth state
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      currentUser = user;
      await loadUserData();
      loadSongsFromFirestore();
      setupUI();
      showPage('app');
    } else {
      currentUser = null;
      userData = null;
      showPage('landing');
    }
    hideSplash();
  });
}

function hideSplash() {
  const overlay = document.getElementById('loading-overlay');
  overlay.classList.add('fade-out');
  setTimeout(() => overlay.style.display = 'none', 600);
}

// ═══════════════════════════════════════════════════════════
//  PAGE NAVIGATION
// ═══════════════════════════════════════════════════════════
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById('page-' + name);
  if (target) target.classList.add('active');
  // Always reset scroll so the next page starts at the top.
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  // Mark body so we can lock background scrolling on auth pages.
  document.body.dataset.page = name;
}

// ═══════════════════════════════════════════════════════════
//  AUTH HANDLERS
// ═══════════════════════════════════════════════════════════
async function handleLogin() {
  const email = document.getElementById('login-email').value.trim();
  const pass  = document.getElementById('login-password').value;
  clearErrors(['login-email-err', 'login-pass-err']);

  if (!email) { showError('login-email-err', 'Email is required'); return; }
  if (!pass)  { showError('login-pass-err', 'Password is required'); return; }

  const btn = document.getElementById('btn-login');
  setLoading(btn, true);
  try {
    await signInWithEmailAndPassword(auth, email, pass);
    toast('Signed in successfully! 🎵', 'success');
  } catch (e) {
    toast(friendlyAuthError(e.code), 'error');
    showError('login-pass-err', friendlyAuthError(e.code));
  } finally {
    setLoading(btn, false);
  }
}

async function handleSignup() {
  const name  = document.getElementById('signup-name').value.trim();
  const email = document.getElementById('signup-email').value.trim();
  const pass  = document.getElementById('signup-password').value;
  clearErrors(['signup-name-err', 'signup-email-err', 'signup-pass-err']);

  if (!name)  { showError('signup-name-err', 'Name is required'); return; }
  if (!email) { showError('signup-email-err', 'Email is required'); return; }
  if (pass.length < 8) { showError('signup-pass-err', 'Password must be at least 8 characters'); return; }

  const btn = document.getElementById('btn-signup');
  setLoading(btn, true);
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    await updateProfile(cred.user, { displayName: name });
    await setDoc(doc(db, 'users', cred.user.uid), {
      name, email, role: 'user',
      createdAt: serverTimestamp(),
      favGenre: '',
    });
    await sendEmailVerification(cred.user);
    toast('Account created! Check your email to verify. 🎉', 'success');
  } catch (e) {
    toast(friendlyAuthError(e.code), 'error');
    showError('signup-email-err', friendlyAuthError(e.code));
  } finally {
    setLoading(btn, false);
  }
}

async function handleGoogleSignIn() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;
    // Upsert Firestore user doc
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        name: user.displayName || 'Google User',
        email: user.email,
        role: 'user',
        createdAt: serverTimestamp(),
        favGenre: '',
      });
    }
    toast('Welcome to Moodify! 🎵', 'success');
  } catch (e) {
    if (e.code !== 'auth/popup-closed-by-user') {
      toast(friendlyAuthError(e.code), 'error');
    }
  }
}

async function handleForgotPassword() {
  const email = document.getElementById('forgot-email').value.trim();
  clearErrors(['forgot-email-err']);
  if (!email) { showError('forgot-email-err', 'Email is required'); return; }
  try {
    await sendPasswordResetEmail(auth, email);
    toast('Reset email sent! Check your inbox. 📧', 'success');
    setTimeout(() => showPage('login'), 2000);
  } catch (e) {
    toast(friendlyAuthError(e.code), 'error');
    showError('forgot-email-err', friendlyAuthError(e.code));
  }
}

async function handleLogout() {
  await signOut(auth);
  favorites.clear();
  history = [];
  currentPlaylist = [];
  isPlaying = false;
  if (audioElement) audioElement.pause();
  document.getElementById('mini-player').classList.remove('visible');
  toast('Signed out. See you soon! 👋', 'info');
  showPage('landing');
}

// ═══════════════════════════════════════════════════════════
//  USER DATA
// ═══════════════════════════════════════════════════════════
async function loadUserData() {
  try {
    const snap = await getDoc(doc(db, 'users', currentUser.uid));
    if (snap.exists()) {
      userData = snap.data();
    } else {
      userData = { name: currentUser.displayName || 'User', email: currentUser.email, role: 'user' };
    }
    // Load favorites
    const favSnap = await getDocs(collection(db, 'users', currentUser.uid, 'favorites'));
    favorites.clear();
    favSnap.forEach(d => favorites.add(d.id));

    // Load history
    const histSnap = await getDocs(
      query(collection(db, 'users', currentUser.uid, 'history'), orderBy('playedAt','desc'), limit(50))
    );
    history = [];
    histSnap.forEach(d => history.push({ id: d.id, ...d.data() }));
  } catch (e) {
    // Firestore not connected — use demo mode
    userData = { name: currentUser.displayName || 'Demo User', email: currentUser.email, role: 'user' };
  }
}

// ═══════════════════════════════════════════════════════════
//  LOAD SONGS FROM FIRESTORE
// ═══════════════════════════════════════════════════════════
async function loadSongsFromFirestore() {
  // Backwards-compat name — now loads songs for the current mood from Spotify.
  await loadSongsForCurrentMood();
}

// Loads Bollywood/Hindi tracks for `selectedMood` from our backend.
async function loadSongsForCurrentMood() {
  const grid = document.getElementById('recommended-songs');
  if (grid) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
      <i class="fa fa-spinner fa-spin"></i>
      <h3>Loading ${selectedMood} Hindi songs…</h3>
      <p>Fetching from Spotify</p>
    </div>`;
  }
  try {
    const songs = await fetchSongsForMood(selectedMood);
    // Replace songs for this mood, keep songs from other moods we've already loaded.
    allSongs = [...allSongs.filter(s => s.mood !== selectedMood), ...songs];
  } catch (e) {
    console.error("[Moodify] mood load failed", e);
  }
  renderSongs();
}


// ═══════════════════════════════════════════════════════════
//  SETUP UI AFTER LOGIN
// ═══════════════════════════════════════════════════════════
function setupUI() {
  const name    = userData?.name || currentUser.displayName || 'Music Lover';
  const email   = currentUser.email || '';
  const initial = (name[0] || '?').toUpperCase();

  // Sidebar
  document.getElementById('sidebar-username').textContent = name;
  document.getElementById('sidebar-email').textContent    = email;
  document.getElementById('sidebar-avatar').textContent   = initial;
  document.getElementById('topbar-avatar').textContent    = initial;

  // Profile
  document.getElementById('profile-name-display').textContent  = name;
  document.getElementById('profile-email-display').textContent  = email;
  document.getElementById('profile-avatar-big').textContent     = initial;
  document.getElementById('profile-name-input').value           = name;
  document.getElementById('profile-email-input').value          = email;
  if (userData?.favGenre) document.getElementById('profile-genre').value = userData.favGenre;

  // Time greeting
  const h = new Date().getHours();
  document.getElementById('time-of-day').textContent =
    h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
  document.getElementById('welcome-name').textContent = name.split(' ')[0];

  // Admin link
  if (userData?.role === 'admin') {
    document.getElementById('admin-nav-item').style.display = 'flex';
  }

  // Render mood grid
  renderMoodGrid();
  renderGenreChips();
  renderDiscoverGenreChips();
  renderSongs();
  renderHistory();
}

// ═══════════════════════════════════════════════════════════
//  MOOD GRID
// ═══════════════════════════════════════════════════════════
function renderMoodGrid() {
  const grid = document.getElementById('moods-grid');
  grid.innerHTML = MOODS.map(m => `
    <div class="mood-card ${m.id === selectedMood ? 'selected' : ''}"
         style="--mood-color:${m.color}"
         onclick="selectMood('${m.id}')">
      <div class="mood-emoji">${m.emoji}</div>
      <div class="mood-name">${m.name}</div>
    </div>
  `).join('');
}

function selectMood(moodId) {
  selectedMood = moodId;
  selectedGenre = 'All';
  renderMoodGrid();
  // Fetch fresh Bollywood/Hindi songs for this mood from Spotify
  loadSongsForCurrentMood();
  // Track mood analytics
  trackMoodAnalytic(moodId);
  toast(`${MOODS.find(m=>m.id===moodId)?.emoji} ${MOODS.find(m=>m.id===moodId)?.name} playlist loaded!`, 'info');
}


async function trackMoodAnalytic(moodId) {
  if (!currentUser) return;
  try {
    const ref = doc(db, 'analytics', 'moods');
    await setDoc(ref, { [moodId]: increment(1) }, { merge: true });
  } catch(e) {}
}

// ═══════════════════════════════════════════════════════════
//  GENRE CHIPS
// ═══════════════════════════════════════════════════════════
function renderGenreChips() {
  const el = document.getElementById('genre-chips');
  el.innerHTML = GENRES.map(g => `
    <div class="genre-chip ${g === selectedGenre ? 'active' : ''}"
         onclick="filterGenre('${g}')">${g}</div>
  `).join('');
}

function filterGenre(g) {
  selectedGenre = g;
  renderGenreChips();
  renderSongs();
}

function renderDiscoverGenreChips() {
  const el = document.getElementById('discover-genre-chips');
  el.innerHTML = GENRES.map(g => `
    <div class="genre-chip ${g === 'All' ? 'active' : ''}"
         onclick="filterDiscoverGenre(this, '${g}')">${g}</div>
  `).join('');
}

function filterDiscoverGenre(el, genre) {
  document.querySelectorAll('#discover-genre-chips .genre-chip').forEach(c => c.classList.remove('active'));
  el.classList.add('active');
  renderDiscoverSongs(genre);
}

// ═══════════════════════════════════════════════════════════
//  RENDER SONGS
// ═══════════════════════════════════════════════════════════
function renderSongs() {
  let songs = allSongs.filter(s => s.mood === selectedMood);
  if (selectedGenre !== 'All') songs = songs.filter(s => s.genre === selectedGenre);
  if (searchQuery) songs = songs.filter(s =>
    s.title.toLowerCase().includes(searchQuery) ||
    s.artist.toLowerCase().includes(searchQuery)
  );

  currentPlaylist = songs;

  const grid = document.getElementById('recommended-songs');
  if (!songs.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
      <i class="fa fa-music"></i>
      <h3>No songs found</h3>
      <p>Try a different mood or genre</p>
    </div>`;
    return;
  }
  grid.innerHTML = songs.map((s, i) => songCardHTML(s, i)).join('');

  // Trending (random 10)
  const trending = [...allSongs].sort(() => Math.random() - 0.5).slice(0, 10);
  document.getElementById('trending-songs').innerHTML = trending.map((s, i) => `
    <div class="song-card-h" onclick="playSong(${i}, trending)">
      <div class="song-cover-placeholder" style="background:${gradientForMood(s.mood)};font-size:2rem;aspect-ratio:1;display:flex;align-items:center;justify-content:center;">
        ${s.emoji || moodEmoji(s.mood)}
      </div>
      <div style="padding:10px 12px;">
        <div style="font-size:0.82rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${s.title}</div>
        <div style="font-size:0.72rem;color:var(--text-secondary);">${s.artist}</div>
      </div>
    </div>
  `).join('');

  // Store trending for player
  window._trendingPlaylist = trending;

  // Render favourites
  renderFavorites();
}

function renderDiscoverSongs(genre = 'All') {
  let songs = genre === 'All' ? [...allSongs] : allSongs.filter(s => s.genre === genre);
  if (searchQuery) songs = songs.filter(s =>
    s.title.toLowerCase().includes(searchQuery) ||
    s.artist.toLowerCase().includes(searchQuery)
  );
  const grid = document.getElementById('discover-songs');
  grid.innerHTML = songs.length
    ? songs.map((s, i) => songCardHTMLWithPlaylist(s, i, songs)).join('')
    : `<div class="empty-state" style="grid-column:1/-1;"><i class="fa fa-search"></i><h3>No songs found</h3></div>`;
}

function renderFavorites() {
  const favSongs = allSongs.filter(s => favorites.has(s.id));
  const grid = document.getElementById('favorites-songs');
  grid.innerHTML = favSongs.length
    ? favSongs.map((s, i) => songCardHTMLWithPlaylist(s, i, favSongs)).join('')
    : `<div class="empty-state" style="grid-column:1/-1;"><i class="fa fa-heart"></i><h3>No favourites yet</h3><p>Tap ♥ on any song to save it here.</p></div>`;
}

function renderHistory() {
  const list = document.getElementById('history-list');
  if (!history.length) {
    list.innerHTML = `<div class="empty-state"><i class="fa fa-history"></i><h3>No history yet</h3><p>Start listening to build your history.</p></div>`;
    return;
  }
  list.innerHTML = history.map(h => `
    <div class="history-item">
      <div class="history-cover" style="background:${gradientForMood(h.mood)}">${h.emoji || moodEmoji(h.mood)}</div>
      <div class="history-info">
        <div class="history-title">${h.title}</div>
        <div class="history-meta">${h.artist} · ${h.mood}</div>
      </div>
      <div class="history-time">${timeAgo(h.playedAt)}</div>
    </div>
  `).join('');
}

// ─── Song Card HTML ──────────────────────────────────────
// Renders a cover image when s.image exists, otherwise falls
// back to the mood-gradient + emoji. Broken images swap to the
// DEFAULT_COVER automatically (no broken-image icon).
function songCover(s) {
  if (s.image) {
    return `
      <div class="song-cover-placeholder" style="background:${gradientForMood(s.mood)};overflow:hidden;">
        <img src="${s.image}" alt="${s.title}" loading="lazy"
             style="width:100%;height:100%;object-fit:cover;display:block;"
             onerror="this.onerror=null;this.src=window.DEFAULT_COVER;" />
      </div>`;
  }
  return `
    <div class="song-cover-placeholder" style="background:${gradientForMood(s.mood)};">
      <span style="font-size:3rem">${s.emoji || moodEmoji(s.mood)}</span>
    </div>`;
}

function songCardHTML(s, i) {
  const isFav = favorites.has(s.id);
  return `
    <div class="song-card" data-song-id="${s.id}">
      <div style="position:relative;">
        ${songCover(s)}
        <div class="song-play-overlay">
          <button class="song-play-btn" onclick="playSong(${i})"><i class="fa fa-play"></i></button>
        </div>
      </div>
      <div class="song-info">
        <div class="song-title">${s.title}</div>
        <div class="song-artist">${s.artist}</div>
      </div>
      <div class="song-actions">
        <span class="song-genre-tag">${s.genre}</span>
        <button class="fav-btn ${isFav ? 'active' : ''}" onclick="toggleFav(event,'${s.id}')">
          <i class="fa${isFav ? 's' : 'r'} fa-heart"></i>
        </button>
      </div>
    </div>`;
}

function songCardHTMLWithPlaylist(s, i, playlist) {
  const isFav = favorites.has(s.id);
  return `
    <div class="song-card" data-song-id="${s.id}">
      <div style="position:relative;">
        ${songCover(s)}
        <div class="song-play-overlay">
          <button class="song-play-btn" onclick='playSongFromPlaylist(${i}, ${JSON.stringify(playlist.map(s=>s.id))})'>
            <i class="fa fa-play"></i>
          </button>
        </div>
      </div>
      <div class="song-info">
        <div class="song-title">${s.title}</div>
        <div class="song-artist">${s.artist}</div>
      </div>
      <div class="song-actions">
        <span class="song-genre-tag">${s.genre}</span>
        <button class="fav-btn ${isFav ? 'active' : ''}" onclick="toggleFav(event,'${s.id}')">
          <i class="fa${isFav ? 's' : 'r'} fa-heart"></i>
        </button>
      </div>
    </div>`;
}

window.playSongFromPlaylist = (i, ids) => {
  const songs = ids.map(id => allSongs.find(s => s.id === id)).filter(Boolean);
  currentPlaylist = songs;
  playSong(i);
};

// ═══════════════════════════════════════════════════════════
//  AUDIO PLAYER
// ═══════════════════════════════════════════════════════════
function playSong(index, playlistType) {
  if (playlistType === 'trending' && window._trendingPlaylist) {
    currentPlaylist = window._trendingPlaylist;
  }
  if (!currentPlaylist.length) return;

  currentSongIndex = index;
  const song = currentPlaylist[index];
  if (!song) return;

  // Update UI
  document.getElementById('player-title').textContent  = song.title;
  document.getElementById('player-artist').textContent = song.artist;
  document.getElementById('player-cover').textContent  = song.emoji || moodEmoji(song.mood);
  document.getElementById('player-cover').style.background = gradientForMood(song.mood);

  // Update fav button
  const favBtn = document.getElementById('player-fav-btn');
  favBtn.classList.toggle('active', favorites.has(song.id));
  favBtn.innerHTML = `<i class="fa${favorites.has(song.id) ? 's' : 'r'} fa-heart"></i>`;

  // Open the song on Spotify (new tab / Spotify app)
  openOnSpotify(song);

  // If Spotify also returned a 30-sec preview, play it in-browser as well
  if (song.preview_url) {
    audioElement.src = song.preview_url;
    audioElement.play().catch(() => {});
  } else {
    audioElement.src = '';
    simulatePlay();
  }

  isPlaying = true;
  updatePlayIcon();
  document.getElementById('mini-player').classList.add('visible');

  // Add to history
  addToHistory(song);
}

function simulatePlay() {
  // Reset progress for songs without audio
  document.getElementById('progress-fill').style.width = '0%';
  document.getElementById('current-time').textContent = '0:00';
  document.getElementById('total-time').textContent = '3:30';
}

function setupAudioListeners() {
  audioElement.addEventListener('timeupdate', () => {
    if (!audioElement.duration) return;
    const pct = (audioElement.currentTime / audioElement.duration) * 100;
    document.getElementById('progress-fill').style.width = pct + '%';
    document.getElementById('current-time').textContent = fmtTime(audioElement.currentTime);
    document.getElementById('total-time').textContent   = fmtTime(audioElement.duration);
  });
  audioElement.addEventListener('ended', playNext);
  audioElement.addEventListener('play',  () => { isPlaying = true;  updatePlayIcon(); });
  audioElement.addEventListener('pause', () => { isPlaying = false; updatePlayIcon(); });
}

function togglePlayPause() {
  if (!currentPlaylist.length) return;
  if (audioElement.src && audioElement.src !== window.location.href) {
    isPlaying ? audioElement.pause() : audioElement.play();
  } else {
    isPlaying = !isPlaying;
    updatePlayIcon();
  }
}

function playNext() {
  if (!currentPlaylist.length) return;
  currentSongIndex = (currentSongIndex + 1) % currentPlaylist.length;
  playSong(currentSongIndex);
}

function playPrevious() {
  if (!currentPlaylist.length) return;
  currentSongIndex = (currentSongIndex - 1 + currentPlaylist.length) % currentPlaylist.length;
  playSong(currentSongIndex);
}

function seekAudio(e) {
  if (!audioElement.duration) return;
  const rect = e.currentTarget.getBoundingClientRect();
  const pct  = (e.clientX - rect.left) / rect.width;
  audioElement.currentTime = pct * audioElement.duration;
}

function setVolume(v) {
  audioElement.volume = v / 100;
  document.getElementById('vol-icon').className =
    v == 0 ? 'fa fa-volume-mute' : v < 50 ? 'fa fa-volume-down' : 'fa fa-volume-up';
}

function toggleMute() {
  isMuted = !isMuted;
  audioElement.muted = isMuted;
  document.getElementById('vol-icon').className = isMuted ? 'fa fa-volume-mute' : 'fa fa-volume-up';
}

function updatePlayIcon() {
  document.getElementById('play-icon').className = isPlaying ? 'fa fa-pause' : 'fa fa-play';
}

// ═══════════════════════════════════════════════════════════
//  FAVOURITES
// ═══════════════════════════════════════════════════════════
async function toggleFav(e, songId) {
  e.stopPropagation();
  if (!currentUser) return;

  const isFav = favorites.has(songId);
  const ref = doc(db, 'users', currentUser.uid, 'favorites', songId);

  try {
    if (isFav) {
      favorites.delete(songId);
      await deleteDoc(ref);
      toast('Removed from favourites', 'info');
    } else {
      favorites.add(songId);
      const song = allSongs.find(s => s.id === songId);
      await setDoc(ref, { ...song, savedAt: serverTimestamp() });
      toast('Added to favourites ❤️', 'success');
    }
  } catch(err) {
    // Offline mode
    isFav ? favorites.delete(songId) : favorites.add(songId);
  }

  renderSongs();
  renderFavorites();
  // Update player fav btn if this is current song
  if (currentPlaylist[currentSongIndex]?.id === songId) {
    const favBtn = document.getElementById('player-fav-btn');
    favBtn.classList.toggle('active', favorites.has(songId));
    favBtn.innerHTML = `<i class="fa${favorites.has(songId) ? 's' : 'r'} fa-heart"></i>`;
  }
}

function toggleFavFromPlayer() {
  const song = currentPlaylist[currentSongIndex];
  if (song) toggleFav({ stopPropagation: ()=>{} }, song.id);
}

// ═══════════════════════════════════════════════════════════
//  HISTORY
// ═══════════════════════════════════════════════════════════
async function addToHistory(song) {
  const entry = {
    ...song,
    playedAt: Date.now(),
  };
  // Deduplicate: remove if already in history recently
  history = history.filter(h => h.id !== song.id);
  history.unshift(entry);
  if (history.length > 50) history.pop();
  renderHistory();

  if (!currentUser) return;
  try {
    await setDoc(doc(db, 'users', currentUser.uid, 'history', song.id + '_' + Date.now()), {
      ...song, playedAt: serverTimestamp()
    });
  } catch(e) {}
}

// ═══════════════════════════════════════════════════════════
//  PROFILE UPDATE
// ═══════════════════════════════════════════════════════════
async function handleUpdateProfile() {
  const name  = document.getElementById('profile-name-input').value.trim();
  const genre = document.getElementById('profile-genre').value;
  if (!name) { toast('Name cannot be empty', 'error'); return; }

  try {
    await updateProfile(currentUser, { displayName: name });
    await updateDoc(doc(db, 'users', currentUser.uid), { name, favGenre: genre });
    userData.name = name;
    userData.favGenre = genre;
    document.getElementById('sidebar-username').textContent = name;
    document.getElementById('profile-name-display').textContent = name;
    document.getElementById('profile-avatar-big').textContent = name[0].toUpperCase();
    document.getElementById('sidebar-avatar').textContent = name[0].toUpperCase();
    document.getElementById('topbar-avatar').textContent = name[0].toUpperCase();
    toast('Profile updated successfully! ✅', 'success');
  } catch(e) {
    toast('Profile updated (offline mode)', 'success');
  }
}

// ═══════════════════════════════════════════════════════════
//  SEARCH
// ═══════════════════════════════════════════════════════════
function handleSearch(val) {
  searchQuery = val.toLowerCase();
  renderSongs();
  if (document.getElementById('tab-discover').classList.contains('active')) {
    renderDiscoverSongs();
  }
}

// ═══════════════════════════════════════════════════════════
//  TAB SWITCHING
// ═══════════════════════════════════════════════════════════
function switchTab(name) {
  document.querySelectorAll('.dash-page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active'));

  const tabEl   = document.getElementById('tab-' + name);
  const sideEl  = document.querySelector(`[data-tab="${name}"]`);
  if (tabEl)  tabEl.classList.add('active');
  if (sideEl) sideEl.classList.add('active');

  closeSidebar();

  if (name === 'discover') renderDiscoverSongs();
  if (name === 'favorites') renderFavorites();
  if (name === 'history')  renderHistory();
  if (name === 'admin')    loadAdminData();
}

// ═══════════════════════════════════════════════════════════
//  SIDEBAR
// ═══════════════════════════════════════════════════════════
function toggleSidebar() {
  document.getElementById('user-sidebar').classList.toggle('open');
  document.getElementById('sidebar-overlay').classList.toggle('show');
}
function closeSidebar() {
  document.getElementById('user-sidebar').classList.remove('open');
  document.getElementById('sidebar-overlay').classList.remove('show');
}
function toggleMobileNav() { /* landing nav — placeholder for drawer */ }

// ═══════════════════════════════════════════════════════════
//  ADMIN PANEL
// ═══════════════════════════════════════════════════════════
async function loadAdminData() {
  // Stats
  document.getElementById('admin-stat-songs').textContent = allSongs.length;

  // Load users
  try {
    const usersSnap = await getDocs(collection(db, 'users'));
    const users = [];
    usersSnap.forEach(d => users.push({ id: d.id, ...d.data() }));
    document.getElementById('admin-stat-users').textContent = users.length;
    document.getElementById('admin-stat-favs').textContent  = Math.floor(Math.random() * 200 + 50);
    document.getElementById('admin-stat-plays').textContent = Math.floor(Math.random() * 500 + 100);
    renderUsersTable(users);
  } catch(e) {
    document.getElementById('admin-stat-users').textContent = '—';
    renderUsersTable([]);
  }

  renderSongsTable();
  renderMoodChart();
}

function renderSongsTable() {
  const tbody = document.getElementById('admin-songs-table');
  tbody.innerHTML = allSongs.map(s => `
    <tr>
      <td><strong>${s.title}</strong></td>
      <td>${s.artist}</td>
      <td><span class="badge badge-user">${s.mood}</span></td>
      <td>${s.genre}</td>
      <td>
        <button class="btn btn-ghost btn-sm" onclick="editSong('${s.id}')" style="margin-right:6px;padding:6px 12px;">
          <i class="fa fa-edit"></i>
        </button>
        <button class="btn btn-danger btn-sm" onclick="deleteSong('${s.id}')" style="padding:6px 12px;">
          <i class="fa fa-trash"></i>
        </button>
      </td>
    </tr>
  `).join('');
}

function renderUsersTable(users) {
  const tbody = document.getElementById('admin-users-table');
  if (!users.length) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:20px;">No users found (Firestore not connected)</td></tr>';
    return;
  }
  tbody.innerHTML = users.map(u => `
    <tr>
      <td><strong>${u.name || 'Unknown'}</strong></td>
      <td>${u.email || '—'}</td>
      <td><span class="badge ${u.role === 'admin' ? 'badge-admin' : 'badge-user'}">${u.role || 'user'}</span></td>
      <td>${u.createdAt?.toDate ? u.createdAt.toDate().toLocaleDateString() : '—'}</td>
      <td>
        <button class="btn btn-danger btn-sm" onclick="deleteUser('${u.id}')" ${u.role==='admin'?'disabled':''} style="padding:6px 12px;">
          <i class="fa fa-trash"></i>
        </button>
      </td>
    </tr>
  `).join('');
}

async function deleteUser(uid) {
  if (!confirm('Delete this user from Firestore? (Auth record requires Admin SDK)')) return;
  try {
    await deleteDoc(doc(db, 'users', uid));
    toast('User deleted from database.', 'success');
    loadAdminData();
  } catch(e) {
    toast('Error: ' + e.message, 'error');
  }
}

function renderMoodChart() {
  const ctx = document.getElementById('mood-chart').getContext('2d');
  if (adminMoodChart) adminMoodChart.destroy();

  const counts = {};
  MOODS.forEach(m => {
    counts[m.name] = allSongs.filter(s => s.mood === m.id).length;
  });

  adminMoodChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: Object.keys(counts),
      datasets: [{
        label: 'Songs per Mood',
        data: Object.values(counts),
        backgroundColor: MOODS.map(m => m.color + '80'),
        borderColor:     MOODS.map(m => m.color),
        borderWidth: 2,
        borderRadius: 8,
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { display: false },
      },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8b8aa8' } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8b8aa8' }, beginAtZero: true },
      }
    }
  });
}

// ─── Song Modal ──────────────────────────────────────────
function openSongModal(song = null) {
  document.getElementById('song-edit-id').value    = song?.id || '';
  document.getElementById('song-title-input').value = song?.title || '';
  document.getElementById('song-artist-input').value = song?.artist || '';
  document.getElementById('song-mood-input').value  = song?.mood || 'happy';
  document.getElementById('song-genre-input').value = song?.genre || 'Pop';
  document.getElementById('song-audio-input').value = song?.audio || '';
  document.getElementById('song-emoji-input').value = song?.emoji || '';
  document.getElementById('song-modal-title').textContent = song ? 'Edit Song' : 'Add New Song';
  document.getElementById('song-modal').classList.add('show');
}

function closeSongModal() {
  document.getElementById('song-modal').classList.remove('show');
}

function editSong(id) {
  const s = allSongs.find(s => s.id === id);
  if (s) openSongModal(s);
}

async function saveSong() {
  const editId = document.getElementById('song-edit-id').value;
  const songData = {
    title:  document.getElementById('song-title-input').value.trim(),
    artist: document.getElementById('song-artist-input').value.trim(),
    mood:   document.getElementById('song-mood-input').value,
    genre:  document.getElementById('song-genre-input').value,
    audio:  document.getElementById('song-audio-input').value.trim(),
    emoji:  document.getElementById('song-emoji-input').value.trim(),
  };

  if (!songData.title || !songData.artist) {
    toast('Title and Artist are required', 'error'); return;
  }

  try {
    if (editId) {
      // Update in Firestore
      await updateDoc(doc(db, 'songs', editId), songData);
      const idx = allSongs.findIndex(s => s.id === editId);
      if (idx > -1) allSongs[idx] = { id: editId, ...songData };
      toast('Song updated! ✅', 'success');
    } else {
      // Add to Firestore
      const ref = await addDoc(collection(db, 'songs'), { ...songData, createdAt: serverTimestamp() });
      allSongs.push({ id: ref.id, ...songData });
      toast('Song added! 🎵', 'success');
    }
  } catch(e) {
    // Demo mode — just add locally
    const newId = 's_' + Date.now();
    if (editId) {
      const idx = allSongs.findIndex(s => s.id === editId);
      if (idx > -1) allSongs[idx] = { id: editId, ...songData };
    } else {
      allSongs.push({ id: newId, ...songData });
    }
    toast('Song saved (demo mode) ✅', 'success');
  }

  closeSongModal();
  renderSongsTable();
  renderSongs();
  renderMoodChart();
  document.getElementById('admin-stat-songs').textContent = allSongs.length;
}

async function deleteSong(id) {
  if (!confirm('Delete this song?')) return;
  try {
    await deleteDoc(doc(db, 'songs', id));
  } catch(e) {}
  allSongs = allSongs.filter(s => s.id !== id);
  toast('Song deleted', 'info');
  renderSongsTable();
  renderSongs();
}

// ═══════════════════════════════════════════════════════════
//  HELPERS
// ═══════════════════════════════════════════════════════════
function toast(msg, type = 'info') {
  const icons = { success: 'fa-check-circle', error: 'fa-times-circle', info: 'fa-info-circle', warning: 'fa-exclamation-triangle' };
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `<i class="fa ${icons[type]} toast-icon"></i><span>${msg}</span>`;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => {
    el.classList.add('exit');
    setTimeout(() => el.remove(), 300);
  }, 3500);
}

function showError(id, msg) {
  const el = document.getElementById(id);
  if (el) { el.textContent = msg; el.classList.add('show'); }
}
function clearErrors(ids) {
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.textContent = ''; el.classList.remove('show'); }
  });
}

function setLoading(btn, state) {
  if (!btn) return;
  btn.disabled = state;
  btn.innerHTML = state
    ? '<i class="fa fa-spinner fa-spin"></i> Please wait...'
    : btn.dataset.origText || btn.innerHTML;
  if (!state && !btn.dataset.origText) btn.dataset.origText = btn.innerHTML;
}

function togglePassword(inputId, btn) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  inp.type = inp.type === 'password' ? 'text' : 'password';
  btn.innerHTML = inp.type === 'password' ? '<i class="fa fa-eye"></i>' : '<i class="fa fa-eye-slash"></i>';
}

function checkPasswordStrength(pw) {
  const bar = document.getElementById('pw-strength-bar');
  if (!bar) return;
  bar.className = 'password-strength';
  if (!pw) return;
  const strong = /[A-Z]/.test(pw) && /[0-9]/.test(pw) && /[^A-Za-z0-9]/.test(pw) && pw.length >= 10;
  const medium = pw.length >= 8;
  if (strong) bar.classList.add('strength-strong');
  else if (medium) bar.classList.add('strength-medium');
  else bar.classList.add('strength-weak');
}

function friendlyAuthError(code) {
  const map = {
    'auth/user-not-found':    'No account found with this email.',
    'auth/wrong-password':    'Incorrect password.',
    'auth/email-already-in-use': 'This email is already registered.',
    'auth/invalid-email':     'Please enter a valid email.',
    'auth/weak-password':     'Password is too weak (min 6 chars).',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/network-request-failed': 'Network error. Check your connection.',
    'auth/invalid-credential': 'Invalid credentials. Please check your email and password.',
    'auth/configuration-not-found': '⚠️ Firebase not configured. Please add your Firebase config.',
  };
  return map[code] || 'Something went wrong. Please try again.';
}

function gradientForMood(mood) {
  const g = {
    happy: 'linear-gradient(135deg,#1e3a1e,#2d5a1b)',
    sad: 'linear-gradient(135deg,#1e2a3a,#1b2d5a)',
    angry: 'linear-gradient(135deg,#3a1e1e,#5a1b1b)',
    romantic: 'linear-gradient(135deg,#3a1e2a,#5a1b3a)',
    chill: 'linear-gradient(135deg,#1e3a2a,#1b5a3a)',
    motivated: 'linear-gradient(135deg,#3a2a1e,#5a3a1b)',
    relaxed: 'linear-gradient(135deg,#2a3a1e,#3a5a1b)',
    focused: 'linear-gradient(135deg,#1e1e3a,#1b1b5a)',
    party: 'linear-gradient(135deg,#3a1e3a,#5a1b5a)',
  };
  return g[mood] || 'linear-gradient(135deg,#1e1e2e,#2e1e3e)';
}

function moodEmoji(mood) {
  return MOODS.find(m => m.id === mood)?.emoji || '🎵';
}

function fmtTime(s) {
  if (!s || isNaN(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2,'0')}`;
}

function timeAgo(ts) {
  if (!ts) return '';
  const diff = Date.now() - ts;
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return Math.floor(diff/60000) + 'm ago';
  if (diff < 86400000) return Math.floor(diff/3600000) + 'h ago';
  return Math.floor(diff/86400000) + 'd ago';
}

// ─── Bootstrap ──────────────────────────────────────────
init();

