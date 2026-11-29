import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  PoemBody,
  ProsodyControls,
  ProsodyProvider,
  ReadingDetails,
} from "./poem-prosody";
import type { ProsodyBook } from "@/lib/prosody";

const guangyun: ProsodyBook = {
  key: "guangyun",
  label: "广韵",
  lines: [],
  paragraphLineCounts: [],
};
const pingshuiyun: ProsodyBook = {
  key: "pingshuiyun",
  label: "平水韵",
  lines: [],
  paragraphLineCounts: [],
};

describe("prosody reader", () => {
  it("preserves ordinary reading before the switch is enabled", () => {
    const html = renderToStaticMarkup(
      <ProsodyProvider prosodyUrl="/api/test">
        <PoemBody
          paragraphs={["牀前明月光，", "疑是地上霜。"]}
          lines={null}
        />
      </ProsodyProvider>,
    );
    expect(html).toContain("<p>牀前明月光，</p><p>疑是地上霜。</p>");
    expect(html).not.toContain("prosody-character");
  });

  it("uses structural lines for the default grouped layout", () => {
    const html = renderToStaticMarkup(
      <ProsodyProvider prosodyUrl="/api/test">
        <PoemBody
          paragraphs={["一一一一一，二二二二二。三三三三三，四四四四四。"]}
          lines={["一一一一一，", "二二二二二。", "三三三三三，", "四四四四四。"]}
        />
      </ProsodyProvider>,
    );
    expect(html.match(/prosody-plain-line-group/g)).toHaveLength(2);
    expect(html).toContain("一一一一一，二二二二二。");
  });

  it("deduplicates equivalent rhyme and tone candidates", () => {
    const html = renderToStaticMarkup(
      <ReadingDetails token={{
        character: "瀟",
        readings: [
          {
            headword: "瀟", tone: "平", rhyme: "蕭",
            compactRhyme: "蕭韵", displayRhyme: "蕭韵",
          },
          {
            headword: "潚", tone: "平", rhyme: "蕭",
            compactRhyme: "蕭韵", displayRhyme: "蕭韵",
          },
          {
            headword: "潚", tone: "入", rhyme: "屋",
            compactRhyme: "屋韵", displayRhyme: "屋韵",
          },
        ],
      }} book={guangyun} />,
    );
    expect(html.match(/蕭韵/g)).toHaveLength(1);
    expect(html).toContain("屋韵");
    expect(html).toContain("<span>平声</span>");
    expect(html).toContain("<span>入声</span>");
  });

  it("shows a concise empty state for unmatched characters", () => {
    const html = renderToStaticMarkup(
      <ReadingDetails token={{ character: "蝴", readings: [] }} book={guangyun} />,
    );
    expect(html).toContain("暂无「蝴」的《广韵》记录");
  });

  it("keeps the rhyme book selector hidden until analysis is enabled", () => {
    const controls = renderToStaticMarkup(
      <ProsodyProvider
        prosodyUrl="/api/test"
        initialAnalysis={{ status: "ready", books: [pingshuiyun, guangyun] }}
      >
        <ProsodyControls placement="desktop" />
      </ProsodyProvider>,
    );
    expect(controls).not.toContain('aria-label="切换韵书"');
    expect(controls).not.toContain("平仄、韵部皆依");

    const details = renderToStaticMarkup(
      <ReadingDetails
        token={{
          character: "霜",
          readings: [{
            headword: "霜",
            tone: "平",
            rhyme: "陽",
            compactRhyme: "陽韵",
            displayRhyme: "下平七陽",
            supplementKind: "詞",
          }],
        }}
        book={pingshuiyun}
      />,
    );
    expect(details).toContain("下平七陽");
    expect(details).toContain("<span>平声</span>");
  });

  it("disables the switch with an explicit explanation if data is unavailable", () => {
    const html = renderToStaticMarkup(
      <ProsodyProvider
        prosodyUrl="/api/test"
        initialAnalysis={{ status: "unavailable", message: "当前数据版本未包含广韵字典。" }}
      >
        <ProsodyControls placement="desktop" />
      </ProsodyProvider>,
    );
    expect(html).toContain('role="switch"');
    expect(html).toContain('disabled=""');
    expect(html).toContain("当前数据版本未包含广韵字典。");
  });
});
