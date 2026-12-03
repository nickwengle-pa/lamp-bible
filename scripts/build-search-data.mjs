#!/usr/bin/env node
/**
 * Builds the offline verse-search data in public/search/.
 *
 * Both texts are public domain:
 *   - Berean Standard Bible (BSB), dedicated to the public domain in 2023
 *   - King James Version (KJV)
 * Source: https://github.com/scrollmapper/bible_databases (formats/json)
 *
 * Output (one file per translation, same shape):
 *   { "id": "bsb", "counts": [[31, 25, ...], ...], "text": ["In the beginning ...", ...] }
 * counts[book][chapter - 1] is the number of verses in that chapter, and
 * text is every verse in canonical order (Genesis 1:1 ... Revelation 22:21).
 *
 * Usage: node scripts/build-search-data.mjs [folder with BSB.json and KJV.json]
 * Without a folder, the two files are downloaded.
 */
import fs from "node:fs/promises";
import path from "node:path";

const SOURCE =
  "https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json";
const OUT_DIR = path.resolve("public/search");
const TRANSLATIONS = [
  { id: "bsb", file: "BSB.json" },
  { id: "kjv", file: "KJV.json" },
];

async function load(file) {
  const localDir = process.argv[2];
  if (localDir) {
    return JSON.parse(await fs.readFile(path.join(localDir, file), "utf8"));
  }
  const res = await fetch(`${SOURCE}/${file}`);
  if (!res.ok) throw new Error(`Download failed for ${file} (${res.status})`);
  return res.json();
}

function clean(text) {
  return text
    // KJV Psalm 119 acrostic headings, e.g. "נ NUN. Thy word is ..."
    .replace(/^[֐-׿]\s+[A-Z]+\.\s*/, "")
    // KJV supplied-word brackets
    .replace(/[[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

await fs.mkdir(OUT_DIR, { recursive: true });
let reference = null;

for (const { id, file } of TRANSLATIONS) {
  const data = await load(file);
  if (data.books.length !== 66) throw new Error(`${file}: expected 66 books`);
  const counts = [];
  const text = [];
  for (const book of data.books) {
    const bookCounts = [];
    for (const chapter of book.chapters) {
      chapter.verses.forEach((v, i) => {
        if (v.verse !== i + 1) {
          throw new Error(`${file}: ${book.name} ${chapter.chapter} skips verse ${i + 1}`);
        }
        text.push(clean(v.text));
      });
      bookCounts.push(chapter.verses.length);
    }
    counts.push(bookCounts);
  }
  // Every translation must line up verse-for-verse with the first one.
  if (reference && JSON.stringify(reference) !== JSON.stringify(counts)) {
    throw new Error(`${file}: verse numbering differs from ${TRANSLATIONS[0].file}`);
  }
  reference = counts;
  const outFile = path.join(OUT_DIR, `${id}.json`);
  await fs.writeFile(outFile, JSON.stringify({ id, counts, text }));
  const { size } = await fs.stat(outFile);
  console.log(`${id}: ${text.length} verses, ${(size / 1e6).toFixed(2)} MB -> ${outFile}`);
}
