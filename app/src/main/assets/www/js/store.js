// Imported songs, kept on the phone in IndexedDB.

const open = () => new Promise((resolve, reject) => {
  const req = indexedDB.open('trumpet', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('songs', { keyPath: 'id' });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('songs', mode);
      const req = fn(tx.objectStore('songs'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const allSongs = () => run('readonly', (s) => s.getAll());
export const saveSong = (song) => run('readwrite', (s) => s.put(song));
export const deleteSong = (id) => run('readwrite', (s) => s.delete(id));
