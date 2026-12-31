import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { fakeOf } from '../device/seams';

const MAX = 30 * 1024 * 1024;

const drop = (f) => { try { f.delete(); } catch { /* the phone clears this folder itself */ } };
// Exports the share sheet was given, and copies of picked files.
export function clearFiles() {
  try {
    for (const f of new Directory(Paths.cache).list()) if (/\.csv$/i.test(f.name || '')) drop(f);
  } catch {
    // No such folder here (the web, tests).
  }
}

// Ask for a file and read it as text: { name, text }, null when cancelled, or { error }.
// Any type is allowed, because phones label CSV files in different ways.
export async function pickText() {
  const fake = fakeOf('pickText');
  if (fake) return fake();
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (r.canceled || !r.assets || !r.assets.length) return null;
  const a = r.assets[0];
  if (a.size > MAX) return { error: 'That file is too big to be a workout export.' };
  const text = a.file ? await a.file.text() : await new File(a.uri).text();
  // The picker made a copy for the app to read; it isn't needed any more.
  if (!a.file) drop(new File(a.uri));
  return { name: a.name, text };
}

// Write a file and open the phone's share sheet (save to Files or Drive, or send it).
export async function shareText(name, text) {
  if (!(await Sharing.isAvailableAsync())) return { error: 'This phone can’t share files.' };
  const f = new File(Paths.cache, name);
  f.create({ overwrite: true });
  f.write(text);
  await Sharing.shareAsync(f.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: name });
  return {};
}
