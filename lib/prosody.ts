import type { Poem } from "@/lib/types";

export type HistoricalTone = "平" | "上" | "去" | "入";
export type RhymeBookKey = "guangyun" | "pingshuiyun";

export interface CharacterReading {
  headword: string;
  tone: HistoricalTone;
  rhyme: string;
  compactRhyme: string;
  displayRhyme: string;
  supplementKind?: string;
}

export interface ProsodyToken {
  character: string;
  readings: CharacterReading[] | null;
}

export interface ProsodyLine {
  text: string;
  tokens: ProsodyToken[];
}

export interface ProsodyBook {
  key: RhymeBookKey;
  label: string;
  lines: ProsodyLine[];
  paragraphLineCounts: number[];
}

export interface ProsodyBookPayload {
  key: RhymeBookKey;
  label: string;
  lines: string[];
  readings: Record<string, CharacterReading[]>;
  paragraphLineCounts: number[];
}

export type PoemProsody =
  | {
      status: "ready";
      books: ProsodyBook[];
    }
  | { status: "unavailable"; message: string };

export type PoemProsodyPayload =
  | {
      status: "ready";
      books: ProsodyBookPayload[];
    }
  | { status: "unavailable"; message: string };

export function toProsodyPayload(analysis: PoemProsody): PoemProsodyPayload {
  if (analysis.status === "unavailable") {
    return analysis;
  }
  return {
    status: "ready",
    books: analysis.books.map((book) => {
      const readings: Record<string, CharacterReading[]> = {};
      for (const line of book.lines) {
        for (const token of line.tokens) {
          if (token.readings !== null && !(token.character in readings)) {
            readings[token.character] = token.readings;
          }
        }
      }
      return {
        key: book.key,
        label: book.label,
        lines: book.lines.map((line) => line.text),
        readings,
        paragraphLineCounts: book.paragraphLineCounts,
      };
    }),
  };
}

export function fromProsodyPayload(payload: PoemProsodyPayload): PoemProsody {
  if (payload.status === "unavailable") {
    return payload;
  }
  return {
    status: "ready",
    books: payload.books.map((book) => ({
      key: book.key,
      label: book.label,
      lines: book.lines.map((text) => ({
        text,
        tokens: [...text].map((character) => ({
          character,
          readings: Object.hasOwn(book.readings, character)
            ? book.readings[character]
            : null,
        })),
      })),
      paragraphLineCounts: book.paragraphLineCounts,
    })),
  };
}

export function supportsProsody(
  poem: Pick<Poem, "sentenceCount">,
): boolean {
  return poem.sentenceCount > 0;
}

export function toneLabel(readings: CharacterReading[]): "平" | "仄" | "平/仄" | "?" {
  if (!readings.length) {
    return "?";
  }
  const level = readings.some((reading) => reading.tone === "平");
  const oblique = readings.some((reading) => reading.tone !== "平");
  return level && oblique ? "平/仄" : level ? "平" : "仄";
}

export function rhymeLabels(readings: CharacterReading[]): string[] {
  if (!readings.length) {
    return ["归韵未匹配"];
  }
  return [...new Set(readings.map((reading) => reading.compactRhyme))];
}

export function formatPingshuiRhyme(
  section: string,
  ordinal: number,
  rhyme: string,
): string {
  return `${section.replace("聲", "")}${formatChineseOrdinal(ordinal)}${rhyme}`;
}

function formatChineseOrdinal(value: number): string {
  const digits = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  if (value <= 10) {
    return value === 10 ? "十" : digits[value];
  }
  const tens = Math.floor(value / 10);
  const units = value % 10;
  return `${tens === 1 ? "" : digits[tens]}十${units ? digits[units] : ""}`;
}
