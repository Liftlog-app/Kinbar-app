import { STORAGE_KEY } from '../data/shape';
import { SEEN_KEY } from '../home/seen';
import { HIST_SEEN_KEY } from '../history/seen';
import { clearFiles } from '../transfer/files';

// Small things the phone keeps beside the store: which workout Home and History last showed, copies
// of saved data that couldn't be read, and files from Import and export. They go when an account or
// all data is deleted. storage: the same one the store uses.
export async function clearLeftovers(storage) {
  const drop = (k) => Promise.resolve(storage.removeItem(k)).catch(() => {});
  let keys = [];
  try {
    keys = storage.getAllKeys ? await storage.getAllKeys() : [];
  } catch {
    // The two known keys still go.
  }
  await Promise.all([SEEN_KEY, HIST_SEEN_KEY, ...keys.filter((k) => k.startsWith(`${STORAGE_KEY}.unreadable.`))].map(drop));
  clearFiles();
}
