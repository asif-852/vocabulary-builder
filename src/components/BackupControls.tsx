import React, { useRef } from 'react';
import { Download, Upload } from 'lucide-react';
import { useStudyProgress } from '../hooks/useStudyProgress';
import type { FavouritesApi } from '../hooks/useFavourites';
import { downloadBackup, readBackupFile } from '../utils/backup';

interface BackupControlsProps {
  progress: ReturnType<typeof useStudyProgress>;
  favourites: FavouritesApi;
}

export const BackupControls: React.FC<BackupControlsProps> = ({ progress, favourites }) => {
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleImport = async (file: File) => {
    try {
      const { studied, favourites: favs } = await readBackupFile(file);
      const newStudied = studied.filter(id => !progress.studiedWordIds.has(id)).length;
      const newFavs = favs.filter(id => !favourites.favouriteWordIds.has(id)).length;
      progress.markMultipleWordsStudied(studied, true);
      favourites.addFavourites(favs);
      window.alert(
        `Backup imported: ${newStudied} new studied word${newStudied === 1 ? '' : 's'}, ${newFavs} new favourite word${newFavs === 1 ? '' : 's'}.`
      );
    } catch {
      window.alert("That file isn't a valid Vocabulary Pro backup.");
    }
  };

  const btnStyle: React.CSSProperties = {
    flex: 1,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '5px',
    padding: '5px 8px',
    fontSize: '0.76rem',
    whiteSpace: 'nowrap'
  };

  return (
    <div style={{ display: 'flex', gap: '6px' }}>
      <button
        type="button"
        className="pill-button"
        style={btnStyle}
        onClick={() => downloadBackup(progress.studiedWordIds, favourites.favouriteWordIds)}
        title="Export study progress and favourites as a backup file"
      >
        <Download size={13} />
        <span>Export</span>
      </button>
      <button
        type="button"
        className="pill-button"
        style={btnStyle}
        onClick={() => fileRef.current?.click()}
        title="Import and merge a backup file into this browser"
      >
        <Upload size={13} />
        <span>Import</span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={e => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleImport(f);
        }}
      />
    </div>
  );
};
