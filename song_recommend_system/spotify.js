// ============================================================
// spotify.js — Frontend helper that calls our backend Spotify API
// ============================================================
//
// The backend exposes:   GET {API_BASE}/api/songs?mood=happy
// and returns Hindi/Bollywood tracks from the Spotify Web API.
//
// Change API_BASE by setting `window.SPOTIFY_API_BASE` BEFORE this
// script loads (e.g. in index.html). Defaults to localhost:5000.
//
// Public API (used by script.js):
//   fetchSongsForMood(mood)   -> Promise<Song[]>   (always >= 10 items)
//   openOnSpotify(song)       -> opens that exact track in Spotify
// ============================================================

export const SPOTIFY_API_BASE =
  (typeof window !== "undefined" && window.SPOTIFY_API_BASE) ||
  "http://localhost:5000";

// ─────────────────────────────────────────────────────────────
// Rich Hindi / Bollywood fallback songs (10+ per mood)
// Used only when the backend is unreachable. Each song still
// opens the *real track* on Spotify via a search deep-link, so
// the play button always lands on the right song.
// ─────────────────────────────────────────────────────────────
const MOOD_EMOJI = {
  happy:"😊", sad:"😢", romantic:"💖", angry:"🔥",
  chill:"😎", motivated:"💪", party:"🎉",
  relaxed:"🌿", focused:"🎧",
};

// Build a fallback song that opens the matching track on Spotify
function fb(mood, title, artist) {
  const q = encodeURIComponent(`${title} ${artist}`);
  return {
    id: `fb-${mood}-${title}-${artist}`.replace(/\s+/g, "_").toLowerCase(),
    title,
    artist,
    album: "",
    image: "",                                  // no album art -> uses emoji gradient
    external_url: `https://open.spotify.com/search/${q}`,
    preview_url: "",
    mood,
    emoji: MOOD_EMOJI[mood] || "🎵",
    genre: "Bollywood",
  };
}

const FALLBACK_BY_MOOD = {
  happy: [
    fb("happy","Badtameez Dil","Benny Dayal"),
    fb("happy","Gallan Goodiyaan","Yashita Sharma"),
    fb("happy","London Thumakda","Labh Janjua"),
    fb("happy","Kar Gayi Chull","Badshah"),
    fb("happy","Nashe Si Chadh Gayi","Arijit Singh"),
    fb("happy","The Disco Song","Vishal Dadlani"),
    fb("happy","Senorita","Farhan Akhtar"),
    fb("happy","Balam Pichkari","Vishal Dadlani"),
    fb("happy","Tamma Tamma Again","Bappi Lahiri"),
    fb("happy","Aankh Marey","Mika Singh"),
  ],
  sad: [
    fb("sad","Channa Mereya","Arijit Singh"),
    fb("sad","Tum Hi Ho","Arijit Singh"),
    fb("sad","Agar Tum Saath Ho","Alka Yagnik"),
    fb("sad","Kabira","Tochi Raina"),
    fb("sad","Phir Le Aya Dil","Arijit Singh"),
    fb("sad","Judaai","Rekha Bhardwaj"),
    fb("sad","Bhula Dena","Mustafa Zahid"),
    fb("sad","Humdard","Arijit Singh"),
    fb("sad","Muskurane","Arijit Singh"),
    fb("sad","Hamari Adhuri Kahani","Arijit Singh"),
  ],
  romantic: [
    fb("romantic","Tum Mile","Neeraj Shridhar"),
    fb("romantic","Raabta","Arijit Singh"),
    fb("romantic","Pehla Nasha","Udit Narayan"),
    fb("romantic","Tera Ban Jaunga","Akhil Sachdeva"),
    fb("romantic","Tu Hi Hai","Dhvani Bhanushali"),
    fb("romantic","Janam Janam","Arijit Singh"),
    fb("romantic","Tujhe Kitna Chahne Lage","Arijit Singh"),
    fb("romantic","Mere Sohneya","Sachet Tandon"),
    fb("romantic","Tum Se Hi","Mohit Chauhan"),
    fb("romantic","Ae Dil Hai Mushkil","Arijit Singh"),
  ],
  angry: [
    fb("angry","Sadda Haq","Mohit Chauhan"),
    fb("angry","Bhaag DK Bose","Ram Sampath"),
    fb("angry","Zinda","Siddharth Mahadevan"),
    fb("angry","Mere Gully Mein","Divine"),
    fb("angry","Apna Time Aayega","Ranveer Singh"),
    fb("angry","Jee Karda","Daler Mehndi"),
    fb("angry","Aazaadiyan","Mohit Chauhan"),
    fb("angry","Brothers Anthem","Vishal Dadlani"),
    fb("angry","Sultan Title Track","Sukhwinder Singh"),
    fb("angry","Get Ready To Fight","Benny Dayal"),
  ],
  chill: [
    fb("chill","Phir Se Ud Chala","Mohit Chauhan"),
    fb("chill","Ilahi","Arijit Singh"),
    fb("chill","Safarnama","Lucky Ali"),
    fb("chill","Khoya Khoya Chand","Shaan"),
    fb("chill","Iktara","Kavita Seth"),
    fb("chill","Phir Le Aya Dil","Rekha Bhardwaj"),
    fb("chill","Nadaan Parinde","Mohit Chauhan"),
    fb("chill","Tum Ho","Mohit Chauhan"),
    fb("chill","Kabhi Kabhi Aditi","Rashid Ali"),
    fb("chill","Jeene Laga Hoon","Atif Aslam"),
  ],
  motivated: [
    fb("motivated","Zinda","Siddharth Mahadevan"),
    fb("motivated","Lakshya","Shankar Mahadevan"),
    fb("motivated","Chak De India","Sukhwinder Singh"),
    fb("motivated","Dangal Title Track","Daler Mehndi"),
    fb("motivated","Brothers Anthem","Vishal Dadlani"),
    fb("motivated","Ziddi Dil","Vishal Dadlani"),
    fb("motivated","Kar Har Maidaan Fateh","Sukhwinder Singh"),
    fb("motivated","Jeetenge Hum","Salim Merchant"),
    fb("motivated","Apna Time Aayega","Ranveer Singh"),
    fb("motivated","Roobaroo","Naresh Iyer"),
  ],
  party: [
    fb("party","Kala Chashma","Badshah"),
    fb("party","Lungi Dance","Yo Yo Honey Singh"),
    fb("party","Abhi Toh Party Shuru Hui Hai","Badshah"),
    fb("party","Saturday Saturday","Indeep Bakshi"),
    fb("party","DJ Waley Babu","Badshah"),
    fb("party","Proper Patola","Diljit Dosanjh"),
    fb("party","High Rated Gabru","Guru Randhawa"),
    fb("party","Tareefan","Badshah"),
    fb("party","Morni Banke","Guru Randhawa"),
    fb("party","Garmi","Badshah"),
  ],
  relaxed: [
    fb("relaxed","Tum Hi Ho","Arijit Singh"),
    fb("relaxed","Kun Faya Kun","A. R. Rahman"),
    fb("relaxed","Mitwa","Shafqat Amanat Ali"),
    fb("relaxed","Khwaja Mere Khwaja","A. R. Rahman"),
    fb("relaxed","Tere Bina","A. R. Rahman"),
    fb("relaxed","Maa","Shankar Mahadevan"),
    fb("relaxed","O Re Piya","Rahat Fateh Ali Khan"),
    fb("relaxed","Naina","Arijit Singh"),
    fb("relaxed","Tum Ho Toh","Mohit Chauhan"),
    fb("relaxed","Phir Mohabbat","Mohammed Irfan"),
  ],
  focused: [
    fb("focused","Mausam & Escape","A. R. Rahman"),
    fb("focused","Naina (Instrumental)","A. R. Rahman"),
    fb("focused","Dil Se Re","A. R. Rahman"),
    fb("focused","Bombay Theme","A. R. Rahman"),
    fb("focused","Tere Bina","A. R. Rahman"),
    fb("focused","Khamoshiyan","Arijit Singh"),
    fb("focused","Agar Tum Saath Ho","Arijit Singh"),
    fb("focused","Phir Se Ud Chala","Mohit Chauhan"),
    fb("focused","Iktara","Kavita Seth"),
    fb("focused","Kabira","Tochi Raina"),
  ],
};

/**
 * Fetch Bollywood/Hindi songs for a mood from the backend.
 * - Always resolves to an array of >= 10 songs.
 * - On any backend/Spotify failure it returns a rich Hindi fallback list
 *   so the UI never looks empty.
 */
export async function fetchSongsForMood(mood) {
  const key = String(mood || "happy").toLowerCase();
  try {
    const res = await fetch(
      `${SPOTIFY_API_BASE}/api/songs?mood=${encodeURIComponent(key)}`,
      { headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error("backend " + res.status);
    const data = await res.json();
    const songs = Array.isArray(data.songs) ? data.songs : [];
    if (songs.length >= 1) {
      // Top-up with fallback entries if Spotify returned fewer than 10
      if (songs.length < 10) {
        const extras = (FALLBACK_BY_MOOD[key] || FALLBACK_BY_MOOD.happy)
          .filter(f => !songs.some(s => s.title === f.title));
        return songs.concat(extras).slice(0, Math.max(10, songs.length));
      }
      return songs;
    }
    throw new Error("empty");
  } catch (e) {
    console.warn("[spotify] using fallback for mood", key, "-", e.message);
    return FALLBACK_BY_MOOD[key] || FALLBACK_BY_MOOD.happy;
  }
}

/**
 * Open the exact song on Spotify (web player or installed app).
 * Called ONLY when the user clicks a song's play button — never on
 * mood selection.
 */
export function openOnSpotify(song) {
  const url =
    song?.external_url ||
    (song?.id && !String(song.id).startsWith("fb-")
      ? `https://open.spotify.com/track/${song.id}`
      : null) ||
    (song?.title
      ? `https://open.spotify.com/search/${encodeURIComponent(
          `${song.title} ${song.artist || ""}`.trim()
        )}`
      : "https://open.spotify.com");
  window.open(url, "_blank", "noopener");
}
