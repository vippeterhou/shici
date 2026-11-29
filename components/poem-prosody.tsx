"use client";

import { X } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  fromProsodyPayload,
  rhymeLabels,
  toneLabel,
  type PoemProsody,
  type PoemProsodyPayload,
  type ProsodyBook,
  type ProsodyToken,
} from "@/lib/prosody";
import { groupPoemLines } from "@/lib/poem-lines";

const ProsodyContext = createContext<{
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  bookKey: string | null;
  setBookKey: (bookKey: string) => void;
  showTones: boolean;
  setShowTones: (show: boolean) => void;
  showAllRhymes: boolean;
  setShowAllRhymes: (show: boolean) => void;
  analysis: PoemProsody | null;
  loading: boolean;
  error: string | null;
} | null>(null);
const ProsodyDisplayContext = createContext<{
  book: ProsodyBook | null;
  showTones: boolean;
  showAllRhymes: boolean;
} | undefined>(undefined);

function selectProsodyBook(
  books: ProsodyBook[],
  bookKey: string | null,
): ProsodyBook | null {
  return books.find((book) => book.key === bookKey) ??
    books[0] ??
    null;
}

export function ProsodyProvider({
  children,
  prosodyUrl,
  initialAnalysis = null,
}: {
  children: ReactNode;
  prosodyUrl: string;
  initialAnalysis?: PoemProsody | null;
}) {
  const [enabled, setEnabled] = useState(false);
  const [bookKey, setBookKey] = useState<string | null>(null);
  const [showTones, setShowTones] = useState(true);
  const [showAllRhymes, setShowAllRhymes] = useState(false);
  const [analysis, setAnalysis] = useState<PoemProsody | null>(initialAnalysis);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const books = analysis?.status === "ready" ? analysis.books : [];
  const activeBook = selectProsodyBook(books, bookKey);
  const displayBook = enabled ? activeBook : null;
  const display = useMemo(
    () => ({ book: displayBook, showTones, showAllRhymes }),
    [displayBook, showTones, showAllRhymes],
  );

  useEffect(() => () => request.current?.abort(), []);

  const updateEnabled = (nextEnabled: boolean) => {
    if (!nextEnabled) {
      setEnabled(false);
      return;
    }
    if (analysis?.status === "unavailable") {
      return;
    }
    setEnabled(true);
    if (analysis || request.current) {
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(null);
    void fetch(prosodyUrl, { signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (
          !response.ok ||
          !payload ||
          typeof payload !== "object" ||
          !("status" in payload) ||
          (payload.status !== "ready" && payload.status !== "unavailable")
        ) {
          throw new Error(`Prosody request failed with status ${response.status}`);
        }
        const nextAnalysis = fromProsodyPayload(payload as PoemProsodyPayload);
        setAnalysis(nextAnalysis);
        if (nextAnalysis.status === "unavailable") {
          setEnabled(false);
        }
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") {
          return;
        }
        setEnabled(false);
        setError("声韵分析计算失败，请重试。");
      })
      .finally(() => {
        if (request.current === controller) {
          request.current = null;
          setLoading(false);
        }
      });
  };

  return (
    <ProsodyContext
      value={{
        enabled,
        setEnabled: updateEnabled,
        bookKey,
        setBookKey,
        showTones,
        setShowTones,
        showAllRhymes,
        setShowAllRhymes,
        analysis,
        loading,
        error,
      }}
    >
      <ProsodyDisplayContext value={display}>
        {children}
      </ProsodyDisplayContext>
    </ProsodyContext>
  );
}

function groupByCounts<T>(values: T[], counts: number[]): T[][] {
  let offset = 0;
  return counts.map((count) => {
    const group = values.slice(offset, offset + count);
    offset += count;
    return group;
  });
}

function useProsody() {
  const context = useContext(ProsodyContext);
  if (!context) {
    throw new Error("Prosody controls must be rendered inside ProsodyProvider.");
  }
  return context;
}

function useProsodyDisplay() {
  const display = useContext(ProsodyDisplayContext);
  if (display === undefined) {
    throw new Error("Poem body must be rendered inside ProsodyProvider.");
  }
  return display;
}

export function ProsodyControls({
  notice,
  placement,
}: {
  notice?: string;
  placement: "desktop" | "mobile";
}) {
  const {
    enabled,
    setEnabled,
    bookKey,
    setBookKey,
    showTones,
    setShowTones,
    showAllRhymes,
    setShowAllRhymes,
    analysis,
    loading,
    error,
  } = useProsody();
  const descriptionId = useId();
  const bookPickerId = useId();
  const unavailable = analysis?.status === "unavailable";
  const books = analysis?.status === "ready" ? analysis.books : [];
  const activeBook = selectProsodyBook(books, bookKey);
  const description = unavailable ? analysis.message : error;

  return (
    <section
      className={`prosody-controls prosody-controls-${placement}`}
      aria-label="声韵分析"
      aria-busy={loading}
    >
      <label className="prosody-switch">
        <span className="prosody-switch-copy">
          声韵分析
          {loading ? (
            <span className="prosody-loading-spinner" aria-hidden />
          ) : null}
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-describedby={description ? descriptionId : undefined}
          checked={enabled}
          disabled={loading || unavailable}
          onChange={(event) => {
            setEnabled(event.target.checked);
          }}
        />
      </label>
      <span className="sr-only" role="status" aria-live="polite">
        {loading ? "正在计算声韵…" : ""}
      </span>
      {enabled && books.length > 1 && activeBook ? (
        <div className="prosody-book-picker">
          <span className="prosody-book-label" id={bookPickerId}>韵书</span>
          <div
            className="prosody-book-segments"
            role="radiogroup"
            aria-labelledby={bookPickerId}
            aria-label="切换韵书"
          >
            {books.map((book) => (
              <label
                className="prosody-book-segment"
                data-active={activeBook.key === book.key}
                key={book.key}
              >
                <input
                  type="radio"
                  name={`${bookPickerId}-book`}
                  value={book.key}
                  checked={activeBook.key === book.key}
                  onChange={() => {
                    setBookKey(book.key);
                  }}
                />
                <span>{book.label}</span>
              </label>
            ))}
          </div>
        </div>
      ) : null}
      {enabled && activeBook ? (
        <>
          <label className="prosody-switch prosody-option-switch">
            <span>平仄</span>
            <input
              type="checkbox"
              role="switch"
              checked={showTones}
              onChange={(event) => {
                setShowTones(event.target.checked);
              }}
            />
          </label>
          <label className="prosody-switch prosody-option-switch">
            <span>逐字韵部</span>
            <input
              type="checkbox"
              role="switch"
              checked={showAllRhymes}
              onChange={(event) => {
                setShowAllRhymes(event.target.checked);
              }}
            />
          </label>
        </>
      ) : null}
      {enabled && notice ? <p className="prosody-notice">{notice}</p> : null}
      {description ? <p id={descriptionId}>{description}</p> : null}
    </section>
  );
}

export function PoemBody({
  paragraphs,
  lines,
}: {
  paragraphs: string[];
  lines: string[] | null;
}) {
  const {
    book: activeBook,
    showTones,
    showAllRhymes,
  } = useProsodyDisplay();
  const [selected, setSelected] = useState<{
    token: ProsodyToken;
    book: ProsodyBook;
  } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const annotated = activeBook !== null;

  useEffect(() => {
    if (selected && annotated) {
      dialog.current?.showModal();
    }
  }, [selected, annotated]);

  if (!annotated) {
    if (lines) {
      return (
        <div className="reader-body reader-body-prosody">
          <div className="prosody-lines">
            {groupPoemLines(lines, (line) => line).map((lineGroup, groupIndex) => (
              <p
                className="prosody-line-group prosody-plain-line-group"
                key={groupIndex}
              >
                {lineGroup.join("")}
              </p>
            ))}
          </div>
        </div>
      );
    }
    return (
      <div className="reader-body">
        {paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      </div>
    );
  }

  const renderTokens = (
    line: ProsodyBook["lines"][number],
    showRhyme: boolean,
  ) => {
    const endingIndex = showRhyme
      ? line.tokens.findLastIndex((token) => token.readings !== null)
      : -1;
    return line.tokens.map((token, tokenIndex) => {
      if (token.readings === null) {
        let precedingIndex = tokenIndex - 1;
        while (precedingIndex >= 0 && line.tokens[precedingIndex].readings === null) {
          precedingIndex--;
        }
        if (precedingIndex >= 0) {
          return null;
        }
        return (
          <span className="prosody-punctuation" aria-hidden key={tokenIndex}>
            {token.character}
          </span>
        );
      }
      const tone = toneLabel(token.readings);
      const toneDisplay = tone === "?" ? "—" : tone;
      const characterRhymes = showAllRhymes || tokenIndex === endingIndex
        ? rhymeLabels(token.readings)
        : null;
      const characterRhymeLabel = characterRhymes?.length === 1
        ? characterRhymes[0]
        : characterRhymes?.map((rhyme) => rhyme.replace(/韵$/u, "")).join("/");
      const character = (
        <button
          type="button"
          className="prosody-character"
          data-show-tone={showTones}
          key={tokenIndex}
          aria-label={`${token.character}：${tone === "?" ? "未匹配" : tone}${
            characterRhymes ? `，${characterRhymes.join("、")}` : ""
          }，查看声韵候选`}
          aria-haspopup="dialog"
          onClick={() => setSelected({ token, book: activeBook })}
        >
          {showTones ? (
            <span className="prosody-tone" data-tone={tone}>{toneDisplay}</span>
          ) : null}
          <span className="prosody-glyph">{token.character}</span>
          <span
            className="prosody-character-rhyme"
            data-empty={!characterRhymes}
            aria-hidden
          >
            {characterRhymeLabel ?? "—"}
          </span>
        </button>
      );
      const trailingPunctuation: ProsodyToken[] = [];
      for (let index = tokenIndex + 1; line.tokens[index]?.readings === null; index++) {
        trailingPunctuation.push(line.tokens[index]);
      }
      if (!trailingPunctuation.length) {
        return character;
      }
      return (
        <span
          className="prosody-character-ending"
          data-show-tone={showTones}
          key={tokenIndex}
        >
          {character}
          {trailingPunctuation.map((punctuation, index) => (
            <span className="prosody-punctuation" aria-hidden key={index}>
              {punctuation.character}
            </span>
          ))}
        </span>
      );
    });
  };

  return (
    <>
      <div className="reader-body reader-body-prosody">
        <div className={`prosody-lines${lines ? "" : " prosody-lines-original"}`}>
          {lines
            ? groupPoemLines(activeBook.lines, (line) => line.text)
              .map((lineGroup, groupIndex) => (
                <div
                  className={`prosody-line-group${
                    lineGroup.some(
                      (line) =>
                        line.tokens.filter((token) => token.readings !== null).length > 7,
                    )
                      ? " prosody-line-group-long"
                      : ""
                  }`}
                  key={groupIndex}
                >
                  {lineGroup.map((line, lineIndex) => (
                    <div className="prosody-line" key={lineIndex}>
                      <div className="prosody-line-text" aria-label={line.text}>
                        {renderTokens(line, lineIndex === lineGroup.length - 1)}
                      </div>
                    </div>
                  ))}
                </div>
              ))
            : groupByCounts(activeBook.lines, activeBook.paragraphLineCounts)
                .map((paragraphLines, paragraphIndex) => (
                  <p className="prosody-original-paragraph" key={paragraphIndex}>
                    {paragraphLines.map((line, lineIndex) => (
                      <span
                        className="prosody-original-line"
                        aria-label={line.text}
                        key={lineIndex}
                      >
                        {renderTokens(
                          line,
                          lineIndex === paragraphLines.length - 1,
                        )}
                      </span>
                    ))}
                  </p>
                ))}
        </div>
      </div>
      <dialog
        ref={dialog}
        className="prosody-dialog"
        aria-labelledby={headingId}
        onClose={() => setSelected(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            const bounds = event.currentTarget.getBoundingClientRect();
            if (
              event.clientX < bounds.left || event.clientX > bounds.right ||
              event.clientY < bounds.top || event.clientY > bounds.bottom
            ) {
              event.currentTarget.close();
            }
          }
        }}
      >
        <button
          type="button"
          className="prosody-close"
          aria-label="关闭声韵候选"
          onClick={() => dialog.current?.close()}
        >
          <X aria-hidden />
        </button>
        <div className="prosody-dialog-body">
          <div className="prosody-dialog-title">
            <h2 id={headingId}>{selected?.token.character}</h2>
            <span>{selected?.book.label}</span>
          </div>
          {selected ? <ReadingDetails token={selected.token} book={selected.book} /> : null}
        </div>
      </dialog>
    </>
  );
}

export function ReadingDetails({
  token,
  book,
}: {
  token: ProsodyToken;
  book: ProsodyBook;
}) {
  const readings = token.readings ?? [];
  if (!readings.length) {
    return (
      <p className="prosody-empty-reading">
        暂无「{token.character}」的《{book.label}》记录
      </p>
    );
  }
  const candidates = readings.filter((reading, index) => {
    return readings.findIndex((candidate) =>
      candidate.displayRhyme === reading.displayRhyme &&
      candidate.tone === reading.tone
    ) === index;
  });
  return (
    <ul className="prosody-reading-list">
      {candidates.map((reading) => (
        <li key={`${reading.displayRhyme}-${reading.tone}`}>
          <span>{reading.tone}声</span>
          <span>·</span>
          <span>{reading.displayRhyme}</span>
        </li>
      ))}
    </ul>
  );
}
