// ============================================================
// firebase.js — Mood-Based Music Recommender (Moodify)
// The ONLY place initializeApp() runs. Re-exports Auth/Firestore
// APIs so the rest of the app imports from one location.
// Replace firebaseConfig below with your own values from:
// Firebase Console → Project Settings → Your apps → Web app
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  sendPasswordResetEmail,
  sendEmailVerification,
  onAuthStateChanged,
  updateProfile,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import {
  getFirestore,
  collection, doc, setDoc, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, limit, onSnapshot, serverTimestamp,
  arrayUnion, arrayRemove, increment,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// ─── REPLACE WITH YOUR FIREBASE CONFIG ──────────────────────
const firebaseConfig = {
  apiKey: "AIzaSyC9YlWEK6z0RyYXjuaryrhAxDwUSRtiijQ",
  authDomain: "music-recommend-system-bfd2a.firebaseapp.com",
  projectId: "music-recommend-system-bfd2a",
  storageBucket: "music-recommend-system-bfd2a.firebasestorage.app",
  messagingSenderId: "146202447329",
  appId: "1:146202447329:web:7abdecb99e231e899d56a0",
  measurementId: "G-GTFJPYQ90K",
};
// ────────────────────────────────────────────────────────────

// Initialize once
let app, auth, db, googleProvider;
try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: "select_account" });
  console.info("[Firebase] initialized:", firebaseConfig.projectId);
} catch (err) {
  console.error("[Firebase] initialization failed:", err);
  throw err;
}

export {
  app, auth, db, googleProvider,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, signInWithPopup, sendPasswordResetEmail,
  sendEmailVerification, onAuthStateChanged, updateProfile,
  collection, doc, setDoc, getDoc, getDocs, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, limit, onSnapshot, serverTimestamp,
  arrayUnion, arrayRemove, increment,
};
