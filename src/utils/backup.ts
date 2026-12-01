import { isValidWordId } from '../data/favourites';

export interface BackupContents {
  studied: string[];
  favourites: string[];
}

export function downloadBackup(studied: Iterable<string>, favourites: Iterable<string>): void {
  const payload = {
    app: 'vocabulary-pro',
    version: 1,
    exportedAt: new Date().toISOString(),
    studiedWordIds: Array.from(studied),
    favouriteWordIds: Array.from(favourites)
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vocabulary-pro-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readBackupFile(file: File): Promise<BackupContents> {
  const text = await file.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Not valid JSON');
  }
  const obj = data as Record<string, unknown> | null;
  if (
    !obj ||
    obj.app !== 'vocabulary-pro' ||
    !Array.isArray(obj.studiedWordIds) ||
    !Array.isArray(obj.favouriteWordIds)
  ) {
    throw new Error('Not a Vocabulary Pro backup');
  }
  return {
    studied: obj.studiedWordIds.filter(isValidWordId),
    favourites: obj.favouriteWordIds.filter(isValidWordId)
  };
}
