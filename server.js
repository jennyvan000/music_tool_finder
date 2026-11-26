// Zero-dependency server: serves /public and proxies YouTube search so the API key stays private.
const http = require('http');
const fs = require('fs');
const path = require('path');

// Minimal .env loader
try {
  fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*(\w+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
} catch {}

const PORT = process.env.PORT || 3000;
const KEY = process.env.YOUTUBE_API_KEY;
const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

// "Interpretation": expand vague keywords into terms YouTube understands better.
const HINTS = {
  'disney-inspired': 'disney style fairytale orchestral',
  superhero: 'superhero epic heroic theme',
  kids: 'playful children cartoon',
  dance: 'upbeat dance rhythm',
  adventure: 'adventure journey soundtrack',
  emotional: 'emotional touching piano strings',
  orchestral: 'orchestral score',
  magical: 'magical whimsical fantasy',
  villain: 'villain dark menacing theme',
  suspense: 'suspense tension underscore',
  chase: 'action chase fast-paced',
  lullaby: 'gentle lullaby soft',
  slow: 'slow tempo', 'mid-tempo': 'mid tempo', fast: 'fast tempo', 'high energy': 'high energy driving',
  calm: 'calm peaceful', woodwinds: 'woodwinds flute clarinet', synth: 'synthesizer', choir: 'choir vocals',
};
const buildQuery = (words) => words.map((w) => HINTS[w.toLowerCase()] || w).join(' ') + ' instrumental soundtrack';

const decode = (s) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
   .replace(/&quot;/g, '"').replace(/&#39;/g, "'");

const cache = new Map(); // saves API quota (each search costs 100 of your 10,000 daily units)

async function search(words, max) {
  const query = buildQuery(words);
  const cacheKey = `${query}|${max}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);

  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.search = new URLSearchParams({
    part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true',
    maxResults: String(max), q: query, key: KEY,
  });
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || 'YouTube API error');

  const out = {
    query,
    results: data.items.map((i) => ({
      id: i.id.videoId,
      title: decode(i.snippet.title),
      channel: decode(i.snippet.channelTitle),
      thumbnail: i.snippet.thumbnails.high?.url || i.snippet.thumbnails.medium.url,
      url: `https://www.youtube.com/watch?v=${i.id.videoId}`,
    })),
  };
  cache.set(cacheKey, out);
  return out;
}

// Simple per-IP rate limit so a shared link can't burn the whole YouTube quota.
const hits = new Map();
const LIMIT = 40, WINDOW = 60 * 60 * 1000; // 40 searches per hour per visitor
function limited(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > LIMIT;
}

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${req.headers.host}`);

  if (u.pathname === '/api/search') {
    if (!KEY) return send(res, 500, { error: 'Missing YOUTUBE_API_KEY. Add it to your .env file and restart.' });
    if (limited(req)) return send(res, 429, { error: 'Too many searches. Please try again in a while.' });
    const words = (u.searchParams.get('q') || '').split(',').map((w) => w.trim()).filter(Boolean).slice(0, 14);
    const max = Math.min(10, Math.max(5, parseInt(u.searchParams.get('max'), 10) || 5));
    if (!words.length) return send(res, 400, { error: 'Add at least one keyword.' });
    try { return send(res, 200, await search(words, max)); }
    catch (e) { return send(res, 502, { error: e.message }); }
  }

  const file = path.join(PUBLIC, path.normalize(u.pathname === '/' ? 'index.html' : u.pathname));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, buf, MIME[path.extname(file)] || 'application/octet-stream');
  });
}).listen(PORT, () => {
  console.log(`Music Reference Finder running at http://localhost:${PORT}`);
  if (!KEY) console.log('WARNING: YOUTUBE_API_KEY not found. Create a .env file with: YOUTUBE_API_KEY=your_key');
});
