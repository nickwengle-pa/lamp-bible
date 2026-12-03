import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  SearchTextFile,
  VerseSearchIndex,
  buildSearchIndex,
  describeHit,
  editDistance,
  searchVerses,
  stem,
} from "../verse-search";

const load = (id: string): SearchTextFile =>
  JSON.parse(fs.readFileSync(path.resolve("public/search", `${id}.json`), "utf8"));

let index: VerseSearchIndex;

beforeAll(() => {
  index = buildSearchIndex([load("bsb"), load("kjv")]);
});

/** Reference of the best hit for a query. */
function top(query: string, scope?: Parameters<typeof searchVerses>[2]): string {
  const { hits } = searchVerses(index, query, scope);
  return hits.length ? describeHit(index, query, hits[0].index).reference : "(none)";
}

describe("verse search", () => {
  it("lines the two texts up verse for verse", () => {
    expect(index.size).toBe(31102);
    const last = index.size - 1;
    expect(`${index.chapter[last]}:${index.verse[last]}`).toBe("22:21");
  });

  it("finds a verse from a phrase", () => {
    expect(top("for god so loved the world")).toBe("John 3:16");
    expect(top("be still and know")).toBe("Psalm 46:10");
    expect(top("plans to prosper you")).toBe("Jeremiah 29:11");
    expect(top("i can do all things")).toBe("Philippians 4:13");
  });

  it("finds old King James wording and shows it in the KJV", () => {
    const query = "thy word is a lamp unto my feet";
    const { hits } = searchVerses(index, query);
    const best = describeHit(index, query, hits[0].index);
    expect(best.reference).toBe("Psalm 119:105");
    expect(best.translation).toBe("kjv");
    expect(best.text.slice(best.highlights[0][0], best.highlights[0][1])).toBe(
      "Thy word is a lamp unto my feet"
    );
  });

  it("forgives typos, partial words and word order", () => {
    expect(top("the lord is my shepard")).toBe("Psalm 23:1");
    expect(top("mustard seed faith move mountain")).toMatch(/^(Matthew 17:20|Luke 17:6)$/);
    expect(top("love neighbor yourself")).toMatch(/^(Matthew|Mark|Luke|Romans|Galatians|James|Leviticus)/);
    expect(top("faith hope lov")).toBe("1 Corinthians 13:13");
  });

  it("lists every place a phrase appears, and filters by testament or book", () => {
    const all = searchVerses(index, "do not be afraid");
    expect(all.hits.length).toBeGreaterThan(100);
    const nt = searchVerses(index, "do not be afraid", { kind: "nt" });
    expect(nt.hits.length).toBeGreaterThan(0);
    expect(nt.hits.length).toBeLessThan(all.hits.length);
    expect(nt.hits.every((h) => index.book[h.index] >= 39)).toBe(true);
    const psalmsTotal = all.bookCounts.get(18) ?? 0;
    const psalms = searchVerses(index, "do not be afraid", { kind: "book", book: 18 });
    expect(psalms.hits.length).toBe(psalmsTotal);
  });

  it("does not mark stray common words", () => {
    const query = "thy word is a lamp";
    const { hits } = searchVerses(index, query);
    const r = describeHit(index, query, hits[0].index);
    // only the phrase itself, not the later "a light"
    expect(r.highlights).toHaveLength(1);
  });

  it("returns nothing for an empty query", () => {
    expect(searchVerses(index, "  ").hits).toHaveLength(0);
  });
});

describe("matching helpers", () => {
  it("stems word endings together", () => {
    expect(stem("loved")).toBe(stem("love"));
    expect(stem("loveth")).toBe(stem("love"));
    expect(stem("loving")).toBe(stem("love"));
  });

  it("measures typos", () => {
    expect(editDistance("shepard", "shepherd", 2)).toBe(2);
    expect(editDistance("form", "from", 1)).toBe(1);
    expect(editDistance("grace", "peace", 1)).toBe(2);
  });
});
