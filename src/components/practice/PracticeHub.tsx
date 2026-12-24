import React, { useEffect, useRef, useState } from 'react';
import { PracticeModeId, VocabSourceId } from '../../data/vocabSchema';
import {
  SOURCES_INFO,
  getForeignSetMeta,
  getGroupVerbSetMeta,
  getSetWordRange,
  getSomarthokSetMeta,
  getSourcePracticeModes,
  getWordSentenceQuestions,
  isPhraseSource,
  isPrepositionSource,
  isGroupVerbSource,
  isOneWordSource,
  isBanglaSource,
  isBagdharaSource,
  isEkkothaySource,
  isBiporitSource,
  isShobdarthoSource,
  isSomarthokSource,
  isSomoccharitoSource
} from '../../data/catalog';
import {
  loadSourceWords,
  loadAllCorpusWords,
  getFavouriteSetWords,
  isSourceLoaded,
  setNeedsAllCorporaForMeaning,
  prefetchBanglaFont
} from '../../data/index';
import { ArrowLeft, BookOpen, FileText, CheckSquare, Sparkles, Split } from 'lucide-react';

export type { PracticeModeId };

interface PracticeHubProps {
  sourceId: VocabSourceId;
  setNumber: number;
  setLabel: string;
  favouriteWordCount?: number;
  favouriteIds?: string[];
  onBackToSet: () => void;
  onSelectMode: (mode: PracticeModeId) => void;
}

export const PracticeHub: React.FC<PracticeHubProps> = ({
  sourceId,
  setNumber,
  setLabel,
  favouriteWordCount,
  favouriteIds,
  onBackToSet,
  onSelectMode
}) => {
  const sourceInfo = SOURCES_INFO[sourceId];
  const isPhrase = isPhraseSource(sourceId);
  const isPrep = isPrepositionSource(sourceId);
  const isGroupVerb = isGroupVerbSource(sourceId);
  const isOneWord = isOneWordSource(sourceId);
  const isBagdhara = isBagdharaSource(sourceId);
  const isEkkothay = isEkkothaySource(sourceId);
  const isBiporit = isBiporitSource(sourceId);
  const isShobdartho = isShobdarthoSource(sourceId);
  const isSomarthok = isSomarthokSource(sourceId);
  const isSomoccharito = isSomoccharitoSource(sourceId);
  const isBangla = isBanglaSource(sourceId);
  const { startWordIndex: startIdx, endWordIndex: endIdx, wordCount } = getSetWordRange(sourceId, setNumber);
  const isFav = favouriteWordCount !== undefined;
  const foreignMeta = sourceId === 'foreign' ? getForeignSetMeta(setNumber) : undefined;
  const gvQuestionCount = isGroupVerb && !isFav ? (getGroupVerbSetMeta(setNumber)?.questionCount ?? wordCount) : wordCount;
  const somarthokQuestionCount = isSomarthok && !isFav ? (getSomarthokSetMeta(setNumber)?.questionCount ?? wordCount) : wordCount;
  const singularNoun = isPhrase ? 'phrase' : isBiporit || isSomoccharito ? 'pair' : isPrep || isGroupVerb || isOneWord || isBagdhara || isEkkothay ? 'entry' : 'word';
  const pluralNoun = isPhrase ? 'phrases' : isBiporit || isSomoccharito ? 'pairs' : isPrep || isGroupVerb || isOneWord || isBagdhara || isEkkothay ? 'entries' : 'words';
  const [sourceLoadedTick, setSourceLoadedTick] = useState(0);

  useEffect(() => {
    prefetchBanglaFont();
    loadSourceWords(sourceId)
      .then(() => {
        setSourceLoadedTick(t => t + 1);
        if (!isPhrase && !isPrep && !isGroupVerb && !isOneWord && !isBangla && (isFav || setNeedsAllCorporaForMeaning(sourceId, setNumber))) {
          return loadAllCorpusWords();
        }
      })
      .catch(() => undefined);
  }, [sourceId, setNumber, isFav, isPhrase, isPrep, isGroupVerb, isOneWord, isBangla]);

  const favQuestionCount = isFav && (isGroupVerb || isSomarthok) && favouriteIds && isSourceLoaded(sourceId) && sourceLoadedTick >= 0
    ? getFavouriteSetWords(sourceId, favouriteIds, setNumber).reduce(
        (sum, w) => sum + getWordSentenceQuestions(w).length,
        0
      )
    : undefined;

  const allModes: {
    id: PracticeModeId;
    title: string;
    description: string;
    icon: React.ReactNode;
    badge: string;
  }[] = [
    {
      id: 'meaning',
      title: 'Find the Meaning',
      description: isPhrase
        ? 'Choose the correct meaning among 4 plausible options.'
        : 'Choose the correct dictionary definition among 4 plausible options.',
      icon: <BookOpen size={20} color="#2563eb" />,
      badge: '4 Options'
    },
    {
      id: 'sentence',
      title: isOneWord ? 'One Word Substitution' : 'Sentence Completion',
      description: isPrep
        ? 'Fill in the blank with the appropriate preposition among 4 options.'
        : isGroupVerb
        ? 'Fill in the blank with the appropriate phrasal verb among 4 options.'
        : isOneWord
        ? 'Choose the single word that best substitutes the given expression among 4 options.'
        : 'Exam-style sentences with blanks and 5 plausible options. Includes full Bangla option breakdowns.',
      icon: <FileText size={20} color="#059669" />,
      badge: isPrep || isGroupVerb || isOneWord ? '4 Options' : '5 Options'
    },
    {
      id: 'multi_synonym',
      title: 'Synonyms (Multiple)',
      description: 'Select the 3 correct synonyms among 6 options. Comprehensive test of lexical range.',
      icon: <CheckSquare size={20} color="#d97706" />,
      badge: '6 Options · 3 Correct'
    },
    {
      id: 'single_synonym',
      title: 'Synonym (Single)',
      description: 'Single-choice synonym drill: pick the closest synonym among 4 options with trap distractors.',
      icon: <Sparkles size={20} color="#6a4fb3" />,
      badge: '4 Options'
    },
    {
      id: 'single_antonym',
      title: 'Antonym (Single)',
      description: 'Pick the word most nearly opposite in meaning among 4 options, including synonym trap distractors.',
      icon: <Split size={20} color="#dc2626" />,
      badge: '4 Options (Opposite)'
    },
    {
      id: 'bangla_mcq',
      title: isBagdhara ? 'Idioms MCQ' : isEkkothay ? 'One-Word MCQ' : isBiporit ? 'Antonyms MCQ' : isShobdartho ? 'Word Meaning MCQ' : isSomarthok ? 'Synonyms MCQ' : 'Confusable Pairs MCQ',
      description: isBagdhara
        ? 'Choose the exact meaning of Bengali idioms across exam-style MCQs.'
        : isEkkothay
        ? 'Choose the exact Bengali one-word expression for each phrase across exam-style MCQs.'
        : isBiporit
        ? 'Choose the exact antonym of Bengali words across exam-style MCQs.'
        : isShobdartho
        ? 'Choose the exact meaning of Bengali words across exam-style MCQs.'
        : isSomarthok
        ? 'Choose the exact synonym or spot the odd one out across exam-style Bengali MCQs.'
        : 'Choose the exact meaning of confusable Bengali word pairs across exam-style MCQs.',
      icon: <FileText size={20} color="#6a4fb3" />,
      badge: '4 Options (ক–ঘ)'
    }
  ];

  const allowedModes = new Set(getSourcePracticeModes(sourceId));
  const modes = allModes
    .filter(m => allowedModes.has(m.id))
    .map((m, idx) => ({
      ...m,
      title: `${idx + 1}. ${m.title}`
    }));

  const isEmptyFav = isFav && favouriteWordCount === 0;
  const kbdStateRef = useRef({ modes, onSelectMode });
  kbdStateRef.current = { modes, onSelectMode };

  useEffect(() => {
    if (isEmptyFav || modes.length === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if (target instanceof Element) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (target instanceof HTMLElement && target.isContentEditable) return;
        if (target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
      }
      if (document.querySelector('[role="alertdialog"], [role="menu"]')) return;

      const { modes: currentModes, onSelectMode: selectMode } = kbdStateRef.current;
      if (e.key.length === 1 && e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (idx < currentModes.length) {
          e.preventDefault();
          selectMode(currentModes[idx].id);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEmptyFav, modes.length]);

  if (isEmptyFav) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div>
          <button
            type="button"
            onClick={onBackToSet}
            className="pill-button"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <ArrowLeft size={16} />
            <span>Back to Set</span>
          </button>
        </div>
        <div style={{
          backgroundColor: '#ffffff',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)',
          padding: '28px 24px',
          textAlign: 'center',
          color: 'var(--text-secondary)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          This favourites set is empty now.
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div>
        <button
          type="button"
          onClick={onBackToSet}
          className="pill-button"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ArrowLeft size={16} />
          <span>Back to Set</span>
        </button>
      </div>

      <div className="hub-header-card" style={{ gap: '18px' }}>
        <div>
          <div className={isBangla ? 'hub-card-eyebrow bangla-text' : 'hub-card-eyebrow'}>
            {sourceInfo.title}
          </div>
          <h2 className="hub-card-title">
            <span className={isBangla ? 'bangla-text' : undefined}>{setLabel}</span> | Practice Modes
          </h2>
          <p className="hub-card-desc">
            {isFav
              ? isGroupVerb || isSomarthok
                ? favQuestionCount !== undefined
                  ? `${favouriteWordCount} favourite ${favouriteWordCount === 1 ? singularNoun : pluralNoun} · ${favQuestionCount} question${favQuestionCount === 1 ? '' : 's'}`
                  : `${favouriteWordCount} favourite ${favouriteWordCount === 1 ? singularNoun : pluralNoun}`
                : `${favouriteWordCount} favourite ${favouriteWordCount === 1 ? singularNoun : pluralNoun} · ${favouriteWordCount} question${favouriteWordCount === 1 ? '' : 's'} per mode`
              : isPhrase
              ? `${sourceId === 'foreign' && foreignMeta ? `${foreignMeta.rangeLabel} · ` : ''}${wordCount} question${wordCount === 1 ? '' : 's'}`
              : isPrep
              ? `${wordCount} question${wordCount === 1 ? '' : 's'}`
              : isGroupVerb
              ? `${gvQuestionCount} question${gvQuestionCount === 1 ? '' : 's'}`
              : isOneWord
              ? `${wordCount} question${wordCount === 1 ? '' : 's'}`
              : isBagdhara
              ? `${wordCount} question${wordCount === 1 ? '' : 's'}`
              : isEkkothay
              ? `${wordCount} question${wordCount === 1 ? '' : 's'}`
              : isBiporit
              ? `${wordCount} question${wordCount === 1 ? '' : 's'}`
              : isShobdartho
              ? `${wordCount} question${wordCount === 1 ? '' : 's'}`
              : isSomarthok
              ? `${somarthokQuestionCount} question${somarthokQuestionCount === 1 ? '' : 's'}`
              : isSomoccharito
              ? `${wordCount} question${wordCount === 1 ? '' : 's'}`
              : `Words ${startIdx}–${endIdx} · ${wordCount} questions per mode`}
          </p>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))',
          gap: '14px'
        }}>
          {modes.map(m => (
            <div
              key={m.id}
              className="card-hover-practice"
              role="button"
              tabIndex={0}
              aria-label={m.title}
              onClick={() => onSelectMode(m.id)}
              onKeyDown={e => {
                if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  onSelectMode(m.id);
                }
              }}
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                padding: '18px 16px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                transition: 'border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease',
                boxShadow: 'var(--shadow-sm)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {m.icon}
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {m.title}
                  </h3>
                </div>
              </div>

              <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {m.description}
              </p>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: '6px' }}>
                <span
                  className={isBangla ? 'bangla-text' : undefined}
                  style={{
                    fontSize: '0.725rem',
                    fontWeight: 600,
                    backgroundColor: 'var(--practice-bg)',
                    color: 'var(--practice-desc)',
                    padding: '2px 8px',
                    borderRadius: '4px'
                  }}
                >
                  {m.badge}
                </span>
                <span style={{ fontSize: '0.825rem', fontWeight: 600, color: 'var(--practice-cta)' }}>
                  Start →
                </span>
              </div>
            </div>
          ))}
        </div>

        {modes.length > 1 && (
          <div className="practice-kbd-hint">
            {`Keys: 1-${modes.length} to choose practice mode`}
          </div>
        )}
      </div>
    </div>
  );
};
