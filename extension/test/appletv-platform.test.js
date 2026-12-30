// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppleTvPlatform } from "../src/content/appletv-platform.js";

function vttCue(startTime, endTime, text, line = "auto") {
  return { startTime, endTime, text, line };
}

function textTrack(kind, language, cues = []) {
  return { kind, language, cues };
}

// jsdom has no media: give the <video> the few properties the adapter reads.
function mountPlayer({ tracks = [], inDialog = true, muted = false, paused = false, currentTime = 0, source = "blob:one" } = {}) {
  const player = "<div class=\"video-player\"><div class=\"video-player__content\">" +
    "<div id=\"main-video-container\"><video></video></div></div></div>";
  document.body.innerHTML = inDialog ? `<dialog class="playback-view" open>${player}</dialog>` : player;
  const video = document.querySelector("video");
  const state = { tracks, muted, paused, currentTime, source };
  Object.defineProperties(video, {
    textTracks: { get: () => state.tracks, configurable: true },
    muted: { get: () => state.muted, configurable: true },
    paused: { get: () => state.paused, configurable: true },
    currentTime: { get: () => state.currentTime, configurable: true },
    currentSrc: { get: () => state.source, configurable: true }
  });
  return { video, state };
}

describe("Apple TV platform adapter", () => {
  let platform;
  let events;
  let settings;

  beforeEach(() => {
    vi.useFakeTimers();
    settings = { translationEnabled: true };
    events = { onChange: vi.fn(), onReset: vi.fn(), onSubtitleNode: vi.fn(), showStatus: vi.fn() };
    platform = createAppleTvPlatform({ getSettings: () => settings });
  });

  afterEach(() => {
    platform.stop();
    vi.clearAllTimers();
    vi.useRealTimers();
    document.body.innerHTML = "";
    document.documentElement.classList.remove("localsubs-atv-hide-native");
    document.getElementById("localsubs-atv-style")?.remove();
  });

  const captions = (cues) => textTrack("captions", "en", cues);

  it("serves the English captions by playback time", () => {
    const { state } = mountPlayer({
      tracks: [
        textTrack("subtitles", "zh-Hant", [vttCue(1, 3, "中文")]),
        captions([vttCue(1, 3, "<c.white.bg_black>Hello there.</c>"), vttCue(5, 7, "General Kenobi.")])
      ],
      currentTime: 2
    });
    platform.start(events);
    expect(platform.getCurrentCue()).toMatchObject({ text: "Hello there.", start: 1000, end: 3000, source: "track" });
    state.currentTime = 4;
    expect(platform.getCurrentCue()).toBeNull();
    state.currentTime = 6;
    expect(platform.getCurrentCue().text).toBe("General Kenobi.");
    expect(platform.getUpcomingCues(2)).toEqual([]);
    state.currentTime = 0;
    expect(platform.getUpcomingCues(2).map((cue) => cue.text)).toEqual(["Hello there.", "General Kenobi."]);
  });

  it("shows the lines of one caption as one cue and skips sound descriptions", () => {
    mountPlayer({
      tracks: [captions([
        vttCue(1, 3, "Great source of pride."),
        vttCue(1, 3, "We caught 'em."),
        vttCue(4, 5, "[dramatic music playing]")
      ])],
      currentTime: 2
    });
    platform.start(events);
    expect(platform.getCurrentCue().text).toBe("Great source of pride. We caught 'em.");
    expect(platform.getUpcomingCues(5)).toEqual([]);
  });

  it("picks up cues the player loads later", () => {
    const track = captions([vttCue(1, 3, "First.")]);
    const { state } = mountPlayer({ tracks: [track], currentTime: 8 });
    platform.start(events);
    expect(platform.getCurrentCue()).toBeNull();
    track.cues.push(vttCue(8, 10, "Second."));
    vi.advanceTimersByTime(600);
    state.currentTime = 9;
    expect(platform.getCurrentCue().text).toBe("Second.");
    expect(events.onChange).toHaveBeenCalled();
  });

  it("starts over when the video changes", () => {
    const { state } = mountPlayer({ tracks: [captions([vttCue(1, 3, "Episode one.")])], currentTime: 2 });
    platform.start(events);
    expect(platform.getCurrentCue().text).toBe("Episode one.");
    events.onReset.mockClear();
    state.source = "blob:two";
    state.tracks = [captions([vttCue(1, 3, "Episode two.")])];
    vi.advanceTimersByTime(600);
    expect(events.onReset).toHaveBeenCalledTimes(1);
    expect(platform.getCurrentCue().text).toBe("Episode two.");
  });

  it("ignores a muted trailer outside the player view", () => {
    mountPlayer({ tracks: [captions([vttCue(0, 9, "Trailer.")])], inDialog: false, muted: true, currentTime: 2 });
    platform.start(events);
    expect(platform.getCurrentCue()).toBeNull();
  });

  it("subtitles a playing video with sound even outside the player dialog", () => {
    mountPlayer({ tracks: [captions([vttCue(0, 9, "Film.")])], inDialog: false, currentTime: 2 });
    platform.start(events);
    expect(platform.getCurrentCue().text).toBe("Film.");
  });

  it("says so when a playing video has no English captions for a while", () => {
    mountPlayer({ tracks: [textTrack("subtitles", "zh-Hant", [vttCue(0, 9, "中文")])], currentTime: 2 });
    platform.start(events);
    vi.advanceTimersByTime(10000);
    expect(events.showStatus).not.toHaveBeenCalled();
    vi.advanceTimersByTime(4000);
    expect(events.showStatus).toHaveBeenCalledWith("noCaptions");
    vi.advanceTimersByTime(30000);
    expect(events.showStatus).toHaveBeenCalledTimes(1);
  });

  it("stays quiet about missing captions while paused or when translation is off", () => {
    const { state } = mountPlayer({ tracks: [], paused: true, currentTime: 2 });
    platform.start(events);
    vi.advanceTimersByTime(30000);
    expect(events.showStatus).not.toHaveBeenCalled();
    state.paused = false;
    settings.translationEnabled = false;
    vi.advanceTimersByTime(30000);
    expect(events.showStatus).not.toHaveBeenCalled();
  });

  describe("overlay host", () => {
    let fullscreen = null;

    beforeEach(() => {
      fullscreen = null;
      Object.defineProperty(document, "fullscreenElement", { get: () => fullscreen, configurable: true });
      mountPlayer({ tracks: [captions([vttCue(0, 9, "Hi.")])], currentTime: 1 });
      platform.start(events);
    });

    afterEach(() => {
      delete document.fullscreenElement;
    });

    // The video's own container sits below the controls in the page's
    // stacking order, so the overlay goes in the whole player instead.
    it("is the whole player, not the video's container", () => {
      expect(platform.getHost()).toBe(document.querySelector(".video-player"));
    });

    it("is the fullscreen element while the player is fullscreen", () => {
      fullscreen = document.querySelector(".video-player__content");
      expect(platform.getHost()).toBe(fullscreen);
    });

    it("ignores a fullscreen element that does not hold the video", () => {
      fullscreen = document.body.appendChild(document.createElement("div"));
      expect(platform.getHost()).toBe(document.querySelector(".video-player"));
    });

    it("falls back to the video's parent when the page has no .video-player", () => {
      document.querySelector(".video-player").className = "renamed";
      expect(platform.getHost()).toBe(document.getElementById("main-video-container"));
    });
  });

  it("moves the LocalSubs button below the site's top controls", () => {
    expect(platform.panelInset.top).toBeGreaterThan(16);
  });

  it("hides the site's captions with CSS and restores them after a short gap", () => {
    mountPlayer({ tracks: [captions([vttCue(0, 9, "Hi.")])], currentTime: 1 });
    platform.start(events);
    expect(platform.nativeSubtitles.suppress()).toBe(true);
    expect(document.documentElement.classList.contains("localsubs-atv-hide-native")).toBe(true);
    expect(document.getElementById("localsubs-atv-style").textContent).toContain("video::cue");
    platform.nativeSubtitles.restore();
    expect(document.documentElement.classList.contains("localsubs-atv-hide-native")).toBe(true);
    vi.advanceTimersByTime(400);
    expect(document.documentElement.classList.contains("localsubs-atv-hide-native")).toBe(false);
    platform.nativeSubtitles.suppress();
    platform.nativeSubtitles.restore();
    platform.nativeSubtitles.suppress();
    vi.advanceTimersByTime(400);
    expect(document.documentElement.classList.contains("localsubs-atv-hide-native")).toBe(true);
  });

  it("keeps the site's captions hidden between cues only once it has cues", () => {
    mountPlayer({ tracks: [], currentTime: 1 });
    platform.start(events);
    expect(platform.keepsNativeHiddenBetweenCues()).toBe(false);
    mountPlayer({ tracks: [captions([vttCue(0, 9, "Hi.")])], currentTime: 1 });
    vi.advanceTimersByTime(600);
    expect(platform.keepsNativeHiddenBetweenCues()).toBe(true);
  });

  it("stop() puts the site's captions back and ends polling", () => {
    mountPlayer({ tracks: [captions([vttCue(0, 9, "Hi.")])], currentTime: 1 });
    platform.start(events);
    platform.nativeSubtitles.suppress();
    platform.stop();
    expect(document.documentElement.classList.contains("localsubs-atv-hide-native")).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
