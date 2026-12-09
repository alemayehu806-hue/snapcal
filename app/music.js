// 30-second song previews from Apple's public iTunes Search API (no key needed).
// shortcut: previews only; full in-app songs need the Spotify iOS SDK + a dev build + Premium.
export async function findPreview(title, artist) {
  const term = encodeURIComponent(`${title} ${artist}`);
  const r = await fetch(`https://itunes.apple.com/search?term=${term}&entity=song&limit=1`);
  if (!r.ok) throw new Error(`Music search failed (${r.status})`);
  const t = (await r.json()).results?.[0];
  if (!t?.previewUrl) throw new Error('No preview available for this song');
  return {
    title: t.trackName,
    artist: t.artistName,
    previewUrl: t.previewUrl,
    artwork: t.artworkUrl100?.replace('100x100', '300x300'),
  };
}

