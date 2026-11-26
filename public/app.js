const TAGS = ['Orchestral', 'Disney-inspired', 'Superhero', 'Kids', 'Dance', 'Adventure', 'Emotional',
  'Magical', 'Villain', 'Suspense', 'Chase', 'Lullaby', 'Cinematic', 'Epic', 'Whimsical', 'Heroic',
  'Playful', 'Romantic', 'Dark', 'Uplifting', 'Piano', 'Strings', 'Brass', 'Choir', 'Percussion',
  'Fantasy', 'Sci-fi', 'Western', 'Jazz', 'Electronic', 'Folk', 'Celebration'];

// "Generated suggestions": related ideas for whatever is selected.
const RELATED = {
  orchestral: ['Cinematic', 'Strings', 'Brass', 'Epic'],
  'disney-inspired': ['Magical', 'Whimsical', 'Romantic', 'Fantasy'],
  superhero: ['Heroic', 'Brass', 'Epic', 'Chase'],
  kids: ['Playful', 'Whimsical', 'Lullaby', 'Celebration'],
  dance: ['Electronic', 'Celebration', 'Percussion', 'Jazz'],
  adventure: ['Epic', 'Chase', 'Fantasy', 'Percussion'],
  emotional: ['Piano', 'Strings', 'Romantic', 'Uplifting'],
  villain: ['Dark', 'Choir', 'Suspense', 'Brass'],
  magical: ['Choir', 'Fantasy', 'Whimsical', 'Strings'],
};
const DEFAULT_RELATED = ['Cinematic', 'Uplifting', 'Piano', 'Epic'];

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.flat());
  return n;
};

const FILTERS = {
  Instrumentation: ['Piano', 'Strings', 'Brass', 'Woodwinds', 'Choir', 'Percussion', 'Guitar', 'Synth'],
  Mood: ['Emotional', 'Uplifting', 'Dark', 'Playful', 'Epic', 'Calm'],
  'Tempo / Energy': ['Slow', 'Mid-tempo', 'Fast', 'High energy'],
  Genre: ['Cinematic', 'Classical', 'Jazz', 'Electronic', 'Folk', 'Pop'],
};
const filters = new Set();

let keywords = [];
let searchGroup = '';
let saved = JSON.parse(localStorage.getItem('mrf-saved') || '[]');

/* ---------- keywords ---------- */
const has = (w) => keywords.some((k) => k.toLowerCase() === w.toLowerCase());
function addKeyword(w) { w = w.trim(); if (w && !has(w) && keywords.length < 8) keywords.push(w); renderKeywords(); }
function removeKeyword(w) { keywords = keywords.filter((k) => k.toLowerCase() !== w.toLowerCase()); renderKeywords(); }
function toggleKeyword(w) { has(w) ? removeKeyword(w) : addKeyword(w); }

function renderKeywords() {
  document.querySelectorAll('.chip').forEach((c) => c.remove());
  keywords.forEach((k) => $('#chips').append(el('span', { class: 'chip' }, k,
    el('button', { type: 'button', 'aria-label': 'Remove ' + k, onclick: () => removeKeyword(k) }, '×'))));
  $('#tags').replaceChildren(...TAGS.map((t) =>
    el('button', { class: 'tag', 'aria-pressed': has(t), onclick: () => toggleKeyword(t) }, t)));

  const rel = [...new Set(keywords.flatMap((k) => RELATED[k.toLowerCase()] || []))];
  const pool = (rel.length ? rel : DEFAULT_RELATED).filter((t) => !has(t)).slice(0, 6);
  $('#relatedWrap').hidden = !pool.length;
  $('#related').replaceChildren(...pool.map((t) => el('button', { class: 'tag', onclick: () => addKeyword(t) }, '+ ' + t)));
}

$('#field').addEventListener('click', () => $('#input').focus());
$('#input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    if ($('#input').value.trim()) { addKeyword($('#input').value); $('#input').value = ''; }
    else if (e.key === 'Enter') runSearch();
  } else if (e.key === 'Backspace' && !$('#input').value && keywords.length) {
    removeKeyword(keywords[keywords.length - 1]);
  }
});
$('#clearBtn').addEventListener('click', () => {
  keywords = []; filters.clear(); renderKeywords(); renderFilters(); $('#results').replaceChildren(); setStatus('');
});

/* ---------- refine filters ---------- */
function renderFilters() {
  $('#filters').replaceChildren(...Object.entries(FILTERS).map(([label, opts]) =>
    el('div', { class: 'filter-group' }, el('span', {}, label),
      ...opts.map((o) => el('button', {
        class: 'tag', 'aria-pressed': filters.has(o),
        onclick: () => { filters.has(o) ? filters.delete(o) : filters.add(o); renderFilters(); },
      }, o)))));
  $('#applyBtn').textContent = filters.size ? `Refine results (${filters.size})` : 'Refine results';
}
$('#applyBtn').addEventListener('click', () => runSearch());
$('#resetFilters').addEventListener('click', () => { filters.clear(); renderFilters(); });

/* ---------- search ---------- */
const setStatus = (msg, isError) => { $('#status').textContent = msg; $('#status').classList.toggle('error', !!isError); };

async function runSearch() {
  if ($('#input').value.trim()) { addKeyword($('#input').value); $('#input').value = ''; }
  if (!keywords.length && !filters.size) return setStatus('Add at least one keyword or filter to search.', true);

  searchGroup = (keywords.length ? keywords : [...filters]).join(' + ');
  $('#searchBtn').disabled = true;
  $('#results').replaceChildren();
  setStatus('Searching YouTube…');
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent([...keywords, ...filters].join(','))}&max=${$('#count').value}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    setStatus(data.results.length ? `Showing ${data.results.length} references for “${data.query}”` : 'No results. Try different keywords.');
    $('#results').replaceChildren(...data.results.map(card));
  } catch (err) {
    setStatus(err.message, true);
  } finally {
    $('#searchBtn').disabled = false;
  }
}
$('#searchBtn').addEventListener('click', runSearch);

/* ---------- result card ---------- */
function card(r) {
  const group = searchGroup;
  const media = el('div', { class: 'media' });
  const showThumb = () => media.replaceChildren(
    el('img', { src: r.thumbnail, alt: '', loading: 'lazy' }),
    el('button', { class: 'play', 'aria-label': 'Play ' + r.title, onclick: play }, '▶'));
  function play() {
    document.querySelectorAll('.media').forEach((m) => m._reset && m._reset()); // one player at a time
    media.replaceChildren(el('iframe', {
      src: `https://www.youtube-nocookie.com/embed/${r.id}?autoplay=1`,
      allow: 'autoplay; encrypted-media; picture-in-picture', allowfullscreen: '', title: r.title,
    }));
  }
  media._reset = showThumb;
  showThumb();

  const saveBtn = el('button', { class: 'btn' }, 'Save');
  const sync = () => {
    const isSaved = saved.some((s) => s.id === r.id && s.group === group);
    saveBtn.textContent = isSaved ? 'Saved ✓' : 'Save';
    saveBtn.classList.toggle('saved', isSaved);
  };
  saveBtn.addEventListener('click', () => {
    const i = saved.findIndex((s) => s.id === r.id && s.group === group);
    i >= 0 ? saved.splice(i, 1) : saved.push({ id: r.id, title: r.title, channel: r.channel, thumbnail: r.thumbnail, url: r.url, group });
    persist(); sync();
  });
  sync();
  const onSync = () => (saveBtn.isConnected ? sync() : window.removeEventListener('mrf-sync', onSync));
  window.addEventListener('mrf-sync', onSync);

  return el('article', { class: 'card' }, media,
    el('div', { class: 'info' },
      el('h3', {}, r.title),
      el('span', { class: 'muted' }, r.channel),
      el('div', { class: 'actions' }, saveBtn,
        el('a', { class: 'btn', href: r.url, target: '_blank', rel: 'noopener' }, 'Open on YouTube'))));
}

/* ---------- reference board ---------- */
function persist() { localStorage.setItem('mrf-saved', JSON.stringify(saved)); renderBoard(); window.dispatchEvent(new Event('mrf-sync')); }

function noteBox(s) {
  const t = el('textarea', { class: 'note', rows: '2', placeholder: 'Why this reference? e.g. love the string arrangement' });
  t.value = s.note || '';
  t.addEventListener('input', () => { s.note = t.value; localStorage.setItem('mrf-saved', JSON.stringify(saved)); });
  return t;
}

function renderBoard() {
  $('#savedCount').textContent = saved.length;
  if (!saved.length) {
    $('#board').replaceChildren(el('p', { class: 'muted' }, 'Nothing saved yet. Save a result to keep it here, grouped by the keywords you searched.'));
    return;
  }
  const groups = {};
  saved.forEach((s) => (groups[s.group] ||= []).push(s));
  $('#board').replaceChildren(...Object.entries(groups).map(([name, items]) =>
    el('div', { class: 'group' }, el('h4', {}, `${name} (${items.length})`),
      items.map((s) => el('div', { class: 'saved-item' },
        el('img', { src: s.thumbnail, alt: '' }),
        el('div', {}, el('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.title), el('small', {}, s.channel)),
        el('button', { 'aria-label': 'Remove ' + s.title, onclick: () => { saved = saved.filter((x) => x !== s); persist(); } }, '×'), noteBox(s))))))
}

renderKeywords();
renderFilters();
renderBoard();
