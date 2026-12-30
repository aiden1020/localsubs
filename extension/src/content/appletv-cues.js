// Apple TV hands its captions to the page as WebVTT text tracks on the
// player's <video>. These helpers turn those cues into LocalSubs cues: clean
// the text, merge the lines that show together, and pick the English track.

const ENTITIES = Object.freeze({
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": "\"",
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
  "&lrm;": "",
  "&rlm;": ""
});

// WebVTT markup, entities, zero-width characters, and the bracketed notes of
// captions written for the deaf and hard of hearing: "[Felix] Hello" is just
// "Hello", and a cue that is only "[dramatic music playing]" is nothing to
// translate. Returns "" when no spoken text is left.
export function cleanCueText(text) {
  if (typeof text !== "string") return "";
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp|lrm|rlm);/g, (entity) => ENTITIES[entity])
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, "")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// One caption is often several cues that show at the same moment, one per
// line ("Great source of pride." / "We caught 'em." / "We burned 'em--"). The
// viewer reads them as one text, so translate them as one. Raw cues are
// { start, end, text, line, order } with times in milliseconds and text
// already cleaned; the result is non-overlapping { start, end, text } sorted
// by start, one per stretch of time in which the same lines are showing.
export function buildDisplayCues(rawCues) {
  const cues = rawCues
    .filter((cue) => cue.text && Number.isFinite(cue.start) && Number.isFinite(cue.end) && cue.end > cue.start)
    .sort((a, b) => a.start - b.start || a.order - b.order);
  if (cues.length === 0) return [];

  const boundaries = [...new Set(cues.flatMap((cue) => [cue.start, cue.end]))].sort((a, b) => a - b);
  const byLine = (a, b) => {
    if (Number.isFinite(a.line) && Number.isFinite(b.line) && a.line !== b.line) return a.line - b.line;
    return a.order - b.order;
  };

  const result = [];
  let active = [];
  let next = 0;
  for (let i = 0; i < boundaries.length - 1; i += 1) {
    const from = boundaries[i];
    const to = boundaries[i + 1];
    active = active.filter((cue) => cue.end > from);
    while (next < cues.length && cues[next].start <= from) {
      active.push(cues[next]);
      next += 1;
    }
    if (active.length === 0) continue;
    const text = [...active].sort(byLine).map((cue) => cue.text).join(" ");
    const last = result[result.length - 1];
    if (last && last.text === text && last.end === from) {
      last.end = to;
    } else {
      result.push({ start: from, end: to, text });
    }
  }
  return result;
}

const isEnglish = (track) => /^en(?:-|$)/i.test(track.language || "");

// The English track whose cues are loaded. The player keeps one English
// "captions" track loaded while it plays; the "subtitles" tracks only load
// when the viewer picks one, so they are the fallback.
export function pickEnglishTrack(textTracks) {
  const loaded = Array.from(textTracks || []).filter((track) => {
    return isEnglish(track) && (track.kind === "captions" || track.kind === "subtitles") && (track.cues?.length ?? 0) > 0;
  });
  return loaded.find((track) => track.kind === "captions") || loaded[0] || null;
}

// A track's cues as raw cues for buildDisplayCues.
export function rawCuesFromTrack(track) {
  const raw = [];
  const cues = track?.cues;
  for (let i = 0; i < (cues?.length ?? 0); i += 1) {
    const cue = cues[i];
    raw.push({
      start: cue.startTime * 1000,
      end: cue.endTime * 1000,
      text: cleanCueText(cue.text),
      line: typeof cue.line === "number" ? cue.line : NaN,
      order: i
    });
  }
  return raw;
}
