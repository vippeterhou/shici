import type { Poem } from "@/lib/types";
import { isHanCharacter } from "@/scripts/ngrams.mjs";

const paragraphLayoutCorpora = new Set(["shijing", "sc300", "qsc"]);

export function splitPoemLines(paragraphs: string[]): string[] {
  return paragraphs.flatMap((paragraph) =>
    (paragraph.match(/[^，。！？!?；：:;\n]+[，。！？!?；：:;]*/gu) ?? [])
      .map((line) => line.trim())
      .filter((line) => [...line].some(isHanCharacter)),
  );
}

export function getPoemDisplayLines(
  poem: Pick<
    Poem,
    | "corpus"
    | "paragraphs"
    | "sentenceCount"
    | "sentenceLengths"
    | "uniformSentenceLength"
  >,
): string[] | null {
  if (
    paragraphLayoutCorpora.has(poem.corpus) ||
    poem.uniformSentenceLength === null
  ) {
    return null;
  }
  const lines = splitPoemLines(poem.paragraphs);
  if (
    lines.length !== poem.sentenceCount ||
    lines.some((line, index) =>
      [...line].filter(isHanCharacter).length !== poem.sentenceLengths[index]
    )
  ) {
    return null;
  }
  return lines;
}

export function getPoemProsodyLines(
  poem: Pick<Poem, "paragraphs">,
): string[] | null {
  const lines = splitPoemLines(poem.paragraphs);
  return lines.length ? lines : null;
}

export function groupPoemLines<T>(
  lines: T[],
  getText: (line: T) => string,
): T[][] {
  const groups: T[][] = [];
  let current: T[] = [];

  for (const [index, line] of lines.entries()) {
    current.push(line);
    const text = getText(line).trim();
    const isLastLine = index === lines.length - 1;
    if (
      text.endsWith("。") ||
      (/[！？!?]$/u.test(text) && (current.length % 2 === 0 || isLastLine))
    ) {
      groups.push(current);
      current = [];
    }
  }

  for (let index = 0; index < current.length; index += 2) {
    groups.push(current.slice(index, index + 2));
  }
  return groups;
}
