import type { VocabSourceId } from './data/vocabSchema';
import { loadSourceWords, prefetchBanglaFont, prefetchSourceWords } from './data/index';

const ALL_SOURCES: VocabSourceId[] = [
  'gre333',
  'wordsmart1',
  'wordsmart2',
  'idioms',
  'foreign',
  'prepositions',
  'groupverbs',
  'oneword',
  'bagdhara',
  'ekkothay',
  'biporit',
  'shobdartho',
  'somarthok',
  'somoccharito'
];

let scheduled = false;
let started = false;

function pause(ms: number): Promise<void> {
  return new Promise(resolve => window.setTimeout(resolve, ms));
}

function afterFirstPaintAndLoad(): Promise<void> {
  const loaded =
    document.readyState === 'complete'
      ? Promise.resolve()
      : new Promise<void>(resolve => window.addEventListener('load', () => resolve(), { once: true }));

  return loaded.then(
    () =>
      new Promise<void>(resolve => {
        requestAnimationFrame(() => {
          window.setTimeout(resolve, 60);
        });
      })
  );
}

function prefersReducedData(): boolean {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(conn?.saveData);
}

/**
 * Starts warming vocabulary datasets and the Bangla font immediately after
 * the initial Home paint completes:
 * 1. First paint / LCP finishes uncontested (keeping PageSpeed ~99-100).
 * 2. Active book + Bangla font load right away (~60ms after load).
 * 3. Remaining books load right behind with brief 120ms breathers so JSON
 *    parsing never blocks user taps.
 */
export function scheduleBackgroundWarmup(getActiveSource: () => VocabSourceId): void {
  if (scheduled || typeof window === 'undefined') return;
  scheduled = true;

  const run = async () => {
    if (started) return;
    started = true;

    const active = getActiveSource();
    prefetchBanglaFont();
    await loadSourceWords(active).catch(() => undefined);

    if (prefersReducedData()) return;
    for (const src of ALL_SOURCES) {
      if (src === active) continue;
      await pause(120);
      await loadSourceWords(src).catch(() => undefined);
    }
  };

  afterFirstPaintAndLoad()
    .then(run)
    .catch(() => undefined);
}

export function warmSourceNow(sourceId: VocabSourceId): void {
  prefetchBanglaFont();
  prefetchSourceWords(sourceId);
}
