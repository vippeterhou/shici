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
