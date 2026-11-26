# Music Reference Finder

Search YouTube for music references from keywords, refine by instrument/mood/tempo/genre, save references with notes.

## Run locally
1. `echo "YOUTUBE_API_KEY=your_key" > .env`
2. `npm start`
3. Open http://localhost:3000

## Deploy (GitHub + Render)
1. Push this folder to a GitHub repo (`.env` is git-ignored, so your key is not uploaded).
2. On render.com: New > Blueprint > pick the repo.
3. Paste `YOUTUBE_API_KEY` when asked, then Apply.
4. Share the `https://....onrender.com` link.

Free instances sleep when idle; the first load after a pause can take ~30-60s.
Searches are limited to 40/hour per visitor to protect the daily YouTube quota (10,000 units, 100 per search).
