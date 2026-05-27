// ============================================================
// backend/server.js
// Tiny Node + Express server that talks to the Spotify Web API
// using the Client Credentials flow and returns Hindi/Bollywood
// songs to the frontend by mood.
//
// Endpoints:
//   GET  /api/health                -> { ok: true }
//   GET  /api/songs?mood=happy      -> [{ id,title,artist,image,external_url,mood,... }]
//
// Environment variables (see .env.example):
//   SPOTIFY_CLIENT_ID
//   SPOTIFY_CLIENT_SECRET
//   PORT (optional, defaults to 5000)
// ============================================================

import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;
const PORT = process.env.PORT || 5000;

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.warn(
    "[backend] ⚠️  SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET not set. " +
    "Copy .env.example to .env and fill them in."
  );
}

// ─────────────────────────────────────────────────────────────
// Mood → Hindi/Bollywood Spotify search queries
// We use multiple queries per mood and pick one at random on each
// request so refreshes give different results.
// ─────────────────────────────────────────────────────────────
const MOOD_QUERIES = {
  happy:        ["bollywood happy hits", "hindi feel good songs", "bollywood dance hits", "hindi peppy songs"],
  sad:          ["hindi sad songs", "bollywood breakup songs", "hindi dard bhare geet", "arijit singh sad"],
  romantic:     ["bollywood love songs", "hindi romantic hits", "arijit singh romantic", "hindi pyaar songs"],
  angry:        ["bollywood rock", "hindi rap angry", "divine hindi hip hop", "bollywood intense"],
  chill:        ["hindi chill", "bollywood lofi", "hindi acoustic", "indie hindi chill"],
  // existing UI uses "motivated" — we keep that id
  motivated:    ["bollywood motivational songs", "hindi inspirational", "bollywood workout", "hindi josh songs"],
  party:        ["bollywood party hits", "hindi party songs", "bollywood club", "hindi dj songs"],
  // existing UI uses "relaxed" — emotional / soulful Hindi
  relaxed:      ["hindi soulful", "bollywood emotional", "hindi acoustic unplugged", "arijit singh soulful"],
  // existing UI uses "focused" — instrumental / soft Bollywood
  focused:      ["bollywood instrumental", "hindi soft songs", "ar rahman instrumental", "hindi background music"],
};

// Mood → emoji (used as a fallback cover when image missing)
const MOOD_EMOJI = {
  happy:"😊", sad:"😢", romantic:"💖", angry:"🔥",
  chill:"😎", motivated:"💪", party:"🎉",
  relaxed:"🌿", focused:"🎧",
};

// ─────────────────────────────────────────────────────────────
// Spotify OAuth (Client Credentials) — cached in memory
// ─────────────────────────────────────────────────────────────
let cachedToken = null;
let tokenExpiresAt = 0;

async function getSpotifyToken() {
  // Reuse the cached token until ~1 min before expiry
  if (cachedToken && Date.now() < tokenExpiresAt - 60_000) {
    return cachedToken;
  }
  if (!CLIENT_ID || !CLIENT_SECRET) {
    throw new Error("Spotify credentials missing on server (.env)");
  }

  const basic = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64");
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Authorization": `Basic ${basic}`,
      "Content-Type":  "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Spotify token error ${res.status}: ${text}`);
  }
  const data = await res.json();
  cachedToken = data.access_token;
  tokenExpiresAt = Date.now() + data.expires_in * 1000;
  return cachedToken;
}

// Shuffle helper
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Map a Spotify track API object → shape the frontend expects
function normalizeTrack(t, mood) {
  return {
    id:           t.id,
    title:        t.name,
    artist:       (t.artists || []).map(a => a.name).join(", "),
    album:        t.album?.name || "",
    image:        t.album?.images?.[0]?.url || "",
    external_url: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
    preview_url:  t.preview_url || "",
    mood,
    emoji:        MOOD_EMOJI[mood] || "🎵",
    genre:        "Bollywood",
  };
}

// ─────────────────────────────────────────────────────────────
// GET /api/songs?mood=happy
// ─────────────────────────────────────────────────────────────
app.get("/api/songs", async (req, res) => {
  const mood = String(req.query.mood || "happy").toLowerCase();
  const queries = MOOD_QUERIES[mood] || MOOD_QUERIES.happy;
  const query = queries[Math.floor(Math.random() * queries.length)];

  try {
    const token = await getSpotifyToken();

    // Random offset so refreshes return different songs
    const offset = Math.floor(Math.random() * 40);
    const url =
      `https://api.spotify.com/v1/search` +
      `?q=${encodeURIComponent(query)}` +
      `&type=track&market=IN&limit=20&offset=${offset}`;

    const r = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!r.ok) {
      const text = await r.text();
      throw new Error(`Spotify search failed ${r.status}: ${text}`);
    }

    const data = await r.json();
    const tracks = (data.tracks?.items || []).map(t => normalizeTrack(t, mood));
    res.json({ mood, query, songs: shuffle(tracks) });
  } catch (err) {
    console.error("[/api/songs]", err.message);
    res.status(500).json({
      error: "spotify_failed",
      message: err.message,
      mood,
    });
  }
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`✅ Spotify backend running on http://localhost:${PORT}`);
});
