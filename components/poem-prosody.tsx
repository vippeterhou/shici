"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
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

const ProsodyContext = createContext<{
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  bookKey: string | null;
  setBookKey: (bookKey: string) => void;
  analysis: PoemProsody | null;
  loading: boolean;
  error: string | null;
} | null>(null);
const ProsodyDisplayContext = createContext<ProsodyBook | null | undefined>(
  undefined,
);

function selectProsodyBook(
  books: ProsodyBook[],
  bookKey: string | null,
): ProsodyBook | null {
  return books.find((book) => book.key === bookKey) ??
    books.find((book) => book.key === "pingshuiyun") ??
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
  const [analysis, setAnalysis] = useState<PoemProsody | null>(initialAnalysis);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const books = analysis?.status === "ready" ? analysis.books : [];
  const activeBook = selectProsodyBook(books, bookKey);
  const displayBook = enabled ? activeBook : null;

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
        analysis,
        loading,
        error,
      }}
    >
      <ProsodyDisplayContext value={displayBook}>
        {children}
      </ProsodyDisplayContext>
    </ProsodyContext>
  );
}

function groupCouplets<T>(lines: T[]): T[][] {
  return Array.from(
    { length: Math.ceil(lines.length / 2) },
    (_, index) => lines.slice(index * 2, index * 2 + 2),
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

function useDisplayedProsodyBook(): ProsodyBook | null {
  const book = useContext(ProsodyDisplayContext);
  if (book === undefined) {
    throw new Error("Poem body must be rendered inside ProsodyProvider.");
  }
  return book;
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
  const activeBook = useDisplayedProsodyBook();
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
            {groupCouplets(lines).map((couplet, coupletIndex) => (
              <p
                className="prosody-couplet prosody-plain-couplet"
                key={coupletIndex}
              >
                {couplet.join("")}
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

  const renderTokens = (line: ProsodyBook["lines"][number]) => {
    const endingIndex = line.tokens.findLastIndex((token) => token.readings !== null);
    const ending = line.tokens[endingIndex];
    const rhymes = rhymeLabels(ending.readings!);
    return line.tokens.map((token, tokenIndex) => {
      if (token.readings === null) {
        return (
          <span className="prosody-punctuation" aria-hidden key={tokenIndex}>
            {token.character}
          </span>
        );
      }
      const tone = toneLabel(token.readings);
      const character = (
        <button
          type="button"
          className={`prosody-character${tone === "平/仄" || tone === "?" ? " prosody-uncertain" : ""}`}
          key={tokenIndex}
          aria-label={`${token.character}：${tone === "?" ? "未匹配" : tone}，查看声韵候选`}
          aria-haspopup="dialog"
          onClick={() => setSelected({ token, book: activeBook })}
        >
          <span className="prosody-tone" data-tone={tone}>{tone}</span>
          <span className="prosody-glyph">{token.character}</span>
        </button>
      );
      if (tokenIndex !== endingIndex) {
        return character;
      }
      return (
        <span className="prosody-ending" key={tokenIndex}>
          {character}
          <button
            type="button"
            className="prosody-rhyme"
            aria-label={`句末字${ending.character}：${rhymes.join("、")}，查看声韵候选`}
            aria-haspopup="dialog"
            onClick={() => setSelected({ token: ending, book: activeBook })}
          >
            {rhymes.map((rhyme) => <span key={rhyme}>{rhyme}</span>)}
          </button>
        </span>
      );
    });
  };

  return (
    <>
      <div className="reader-body reader-body-prosody">
        <div className={`prosody-lines${lines ? "" : " prosody-lines-original"}`}>
          {lines
            ? groupCouplets(activeBook.lines).map((couplet, coupletIndex) => (
                <div
                  className={`prosody-couplet${
                    couplet.some(
                      (line) =>
                        line.tokens.filter((token) => token.readings !== null).length > 7,
                    )
                      ? " prosody-couplet-long"
                      : ""
                  }`}
                  key={coupletIndex}
                >
                  {couplet.map((line, lineIndex) => (
                    <div className="prosody-line" key={coupletIndex * 2 + lineIndex}>
                      <div className="prosody-line-text" aria-label={line.text}>
                        {renderTokens(line)}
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
                        {renderTokens(line)}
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
        <header className="prosody-dialog-header">
          <h2 id={headingId}>
            {selected?.token.character} · {selected?.book.label}候选
          </h2>
          <button type="button" className="prosody-close" onClick={() => dialog.current?.close()}>
            关闭
          </button>
        </header>
        {selected ? <ReadingDetails token={selected.token} book={selected.book} /> : null}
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
  const direct = readings.filter((reading) => reading.headword === token.character);
  const variants = readings.filter((reading) => reading.headword !== token.character);
  const uncertain = new Set(readings.map(({ tone, rhyme }) => `${tone}:${rhyme}`)).size > 1;
  if (!readings.length) {
    return <p>尚未匹配到「{token.character}」的《{book.label}》记录，含字形映射查询；不使用普通话声调代替。</p>;
  }
  return (
    <>
      {uncertain ? <p className="prosody-detail-note">存在多个声韵候选，分别列出如下。</p> : null}
      {direct.length ? (
        <section className="prosody-reading-group">
          <h3>原字「{token.character}」的记录</h3>
          <ul>
            {direct.map((reading) => (
              <li key={`${reading.tone}-${reading.displayRhyme}-${reading.supplementKind ?? ""}`}>
                {reading.tone}声 · {reading.displayRhyme}
                {reading.supplementKind ? `（${reading.supplementKind}补字）` : ""}
                <span>（{reading.tone === "平" ? "平" : "仄"}）</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {variants.length ? (
        <section className="prosody-reading-group">
          <h3>字形映射候选</h3>
          <ul>
            {variants.map((reading) => (
              <li key={`${reading.headword}-${reading.tone}-${reading.displayRhyme}-${reading.supplementKind ?? ""}`}>
                据「{reading.headword}」查得：{reading.tone}声 · {reading.displayRhyme}
                {reading.supplementKind ? `（${reading.supplementKind}补字）` : ""}
                <span>（{reading.tone === "平" ? "平" : "仄"}）</span>
              </li>
            ))}
          </ul>
          <p>这些是映射字形的韵书记录，不代表每条读音都适用于此处的「{token.character}」。</p>
        </section>
      ) : null}
      <p className="prosody-detail-note">以上为字典候选，未经本诗语境校订；不依据格律自动选读音。</p>
    </>
  );
}
