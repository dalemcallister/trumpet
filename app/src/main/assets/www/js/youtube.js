/** The video id in a YouTube link, or null. */
export function videoId(text) {
  const m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?![\w-])/.exec(text);
  return m && m[1];
}

export const embedUrl = (id) => `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0`;

export const searchUrl = (song) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`${song} trumpet tutorial`)}`;
