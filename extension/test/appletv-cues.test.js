import { describe, expect, it } from "vitest";
import {
  buildDisplayCues,
  cleanCueText,
  pickEnglishTrack,
  rawCuesFromTrack
} from "../src/content/appletv-cues.js";

const raw = (start, end, text, order, line = NaN) => ({ start, end, text, line, order });

describe("cleaning Apple TV cue text", () => {
  it("drops WebVTT tags and decodes entities", () => {
    expect(cleanCueText("<c.white.bg_black>[Felix] <i>My organization...</i></c>")).toBe("My organization...");
    expect(cleanCueText("<c.white.bg_black>Tom &amp; Jerry&#39;s</c>")).toBe("Tom & Jerry's");
  });

  it("drops zero-width characters, so a blank cue is empty", () => {
    expect(cleanCueText("\u200B")).toBe("");
  });

  it("drops bracketed notes, speaker labels and sound descriptions", () => {
    expect(cleanCueText("[dramatic music playing]")).toBe("");
    expect(cleanCueText("[Felix] Hello there.")).toBe("Hello there.");
    expect(cleanCueText("Wait [door slams] what was that?")).toBe("Wait what was that?");
  });

  it("keeps parentheses and music notes, which can be dialogue or lyrics", () => {
    expect(cleanCueText("(sighs) Fine.")).toBe("(sighs) Fine.");
    expect(cleanCueText("♪ Hello darkness ♪")).toBe("♪ Hello darkness ♪");
  });

  it("returns an empty string for anything that is not text", () => {
    expect(cleanCueText(undefined)).toBe("");
    expect(cleanCueText(null)).toBe("");
  });
});

describe("merging the lines that show together", () => {
  it("keeps separate cues separate", () => {
    expect(buildDisplayCues([raw(1000, 2000, "One.", 0), raw(3000, 4000, "Two.", 1)])).toEqual([
      { start: 1000, end: 2000, text: "One." },
      { start: 3000, end: 4000, text: "Two." }
    ]);
  });

  it("joins cues that show at the same moment, in track order", () => {
    const cues = buildDisplayCues([
      raw(1000, 3000, "Great source of pride.", 0),
      raw(1000, 3000, "We caught 'em.", 1),
      raw(1000, 3000, "We burned 'em--", 2)
    ]);
    expect(cues).toEqual([{ start: 1000, end: 3000, text: "Great source of pride. We caught 'em. We burned 'em--" }]);
  });

  it("orders lines by their position when the cues give one", () => {
    const cues = buildDisplayCues([raw(0, 1000, "bottom", 0, 90), raw(0, 1000, "top", 1, 10)]);
    expect(cues[0].text).toBe("top bottom");
  });

  it("splits a stretch where a line joins or leaves, and merges equal neighbours", () => {
    const cues = buildDisplayCues([
      raw(1000, 3000, "and it was from the", 0),
      raw(2000, 4000, "wives pacing back and forth", 1)
    ]);
    expect(cues).toEqual([
      { start: 1000, end: 2000, text: "and it was from the" },
      { start: 2000, end: 3000, text: "and it was from the wives pacing back and forth" },
      { start: 3000, end: 4000, text: "wives pacing back and forth" }
    ]);
    expect(buildDisplayCues([raw(0, 1000, "Same", 0), raw(1000, 2000, "Same", 1)])).toEqual([
      { start: 0, end: 2000, text: "Same" }
    ]);
  });

  it("skips empty and broken cues, and leaves gaps empty", () => {
    expect(buildDisplayCues([
      raw(0, 1000, "", 0),
      raw(500, 400, "backwards", 1),
      raw(Number.NaN, 900, "no start", 2),
      raw(5000, 6000, "Late.", 3)
    ])).toEqual([{ start: 5000, end: 6000, text: "Late." }]);
    expect(buildDisplayCues([])).toEqual([]);
  });
});

function track(kind, language, cues = []) {
  return { kind, language, cues };
}

describe("picking the English track", () => {
  it("prefers the loaded captions track over subtitles", () => {
    const subtitles = track("subtitles", "en", [{}]);
    const captions = track("captions", "en", [{}]);
    expect(pickEnglishTrack([subtitles, captions])).toBe(captions);
  });

  it("falls back to a loaded English subtitles track", () => {
    const subtitles = track("subtitles", "en", [{}]);
    expect(pickEnglishTrack([track("captions", "zh-Hant", [{}]), subtitles])).toBe(subtitles);
  });

  it("ignores tracks with no cues, other languages and metadata tracks", () => {
    expect(pickEnglishTrack([
      track("subtitles", "en", []),
      track("captions", "en", null),
      track("subtitles", "zh-Hant", [{}]),
      track("metadata", "en", [{}])
    ])).toBeNull();
    expect(pickEnglishTrack(null)).toBeNull();
  });

  it("accepts regional English", () => {
    const british = track("captions", "en-GB", [{}]);
    expect(pickEnglishTrack([british])).toBe(british);
  });
});

describe("reading a text track", () => {
  it("converts cue times to milliseconds and cleans the text", () => {
    const cues = [
      { startTime: 9.8, endTime: 10.4, text: "<c.white.bg_black>[Felix] <i>My organization...</i></c>", line: "auto" },
      { startTime: 10.6, endTime: 12.7, text: "[dramatic music playing]", line: 85 }
    ];
    expect(rawCuesFromTrack({ cues })).toEqual([
      { start: 9800, end: 10400, text: "My organization...", line: Number.NaN, order: 0 },
      { start: 10600, end: 12700, text: "", line: 85, order: 1 }
    ]);
    expect(rawCuesFromTrack({ cues: null })).toEqual([]);
  });
});
