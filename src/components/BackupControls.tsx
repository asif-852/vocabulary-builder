import React, { useEffect, useRef, useState } from 'react';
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
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const hasSavedData = progress.studiedWordIds.size > 0 || favourites.favouriteWordIds.size > 0;

  useEffect(() => {
    if (!status) return;
    const t = window.setTimeout(() => setStatus(null), 5000);
    return () => window.clearTimeout(t);
  }, [status]);

  const handleImport = async (file: File) => {
    try {
      const { studied, favourites: favs } = await readBackupFile(file);
      const newStudied = studied.filter(id => !progress.studiedWordIds.has(id)).length;
      const newFavs = favs.filter(id => !favourites.favouriteWordIds.has(id)).length;
      progress.markMultipleWordsStudied(studied, true);
      favourites.addFavourites(favs);
      setStatus({
        type: 'ok',
        text: `Imported ${newStudied} new studied, ${newFavs} new favourite.`
      });
    } catch {
      setStatus({
        type: 'err',
        text: "That file isn't a valid Vocabulary Pro backup."
      });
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div style={{ display: 'flex', gap: '6px' }}>
        <button
          type="button"
          className="pill-button"
          style={btnStyle}
          disabled={!hasSavedData}
          onClick={() => downloadBackup(progress.studiedWordIds, favourites.favouriteWordIds)}
          title={
            hasSavedData
              ? 'Export study progress and favourites as a backup file'
              : 'No study progress or favourites to export yet'
          }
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
      {status && (
        <div
          role="status"
          style={{
            fontSize: '0.74rem',
            lineHeight: 1.4,
            padding: '5px 8px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: status.type === 'ok' ? 'var(--success-bg)' : 'var(--danger-bg)',
            border: `1px solid ${status.type === 'ok' ? 'var(--success-border)' : 'var(--danger-border)'}`,
            color: status.type === 'ok' ? '#15803d' : '#b91c1c'
          }}
        >
          {status.text}
        </div>
      )}
    </div>
  );
};
