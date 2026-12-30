import { buildDisplayCues, pickEnglishTrack, rawCuesFromTrack } from "./appletv-cues.js";
import { createCue } from "./platform.js";
import { createCueTimeline } from "./track-cues.js";

// Apple TV: the player publishes its captions as text tracks on the <video>
// (the site draws the viewer's chosen language itself, natively). This adapter
// reads the English track's cues, serves them by playback time, and hides the
// site's own captions with CSS while LocalSubs shows its own. It never changes
// which track the viewer picked in the player.

const HIDE_NATIVE_CLASS = "localsubs-atv-hide-native";
const STYLE_ID = "localsubs-atv-style";
const POLL_MS = 500;
const RESTORE_NATIVE_DELAY_MS = 300;
// How long a playing video may go without an English track before saying so.
const NO_CAPTIONS_AFTER_MS = 12000;
const PANEL_TOP_PX = 76;

export function createAppleTvPlatform({
  getSettings = () => ({}),
  document: doc = document,
  window: win = window
} = {}) {
  let events = null;
  let pollTimer = null;
  let restoreTimer = null;
  let currentVideo = null;
  let currentSource = "";
  let currentTrack = null;
  let loadedCueCount = -1;
  let videoKey = 0;
  let waitingSince = 0;
  let noticeShown = false;

  const timeline = createCueTimeline({
    getTimeMs: () => (currentVideo ? currentVideo.currentTime * 1000 : null),
    onCueChange: () => events?.onChange({}),
    window: win
  });

  // The page also plays muted trailers in its shelves; only the player view
  // (or a video with sound that is playing) is a video to subtitle.
  function isPlaybackVideo(video) {
    if (video.closest("dialog.playback-view")) return true;
    return !video.muted && !video.paused && video.currentTime > 0;
  }

  function findVideo() {
    return Array.from(doc.querySelectorAll("video")).find(isPlaybackVideo) || null;
  }

  function resetForVideo(video) {
    currentVideo = video;
    currentSource = video ? video.currentSrc || video.src || "" : "";
    currentTrack = null;
    loadedCueCount = -1;
    videoKey += 1;
    waitingSince = 0;
    noticeShown = false;
    timeline.setCues([]);
    events?.onReset();
  }

  function loadCues(track) {
    const display = buildDisplayCues(rawCuesFromTrack(track));
    const cues = display
      .map((cue) => createCue({
        id: `${videoKey}:${cue.start}`,
        text: cue.text,
        start: cue.start,
        end: cue.end,
        source: "track"
      }))
      .filter(Boolean);
    timeline.setCues(cues);
    events?.onChange({ reposition: true });
  }

  function sync() {
    const video = findVideo();
    const source = video ? video.currentSrc || video.src || "" : "";
    if (video !== currentVideo || source !== currentSource) resetForVideo(video);
    if (!video) return;

    const track = pickEnglishTrack(video.textTracks);
    if (track) {
      waitingSince = 0;
      const count = track.cues.length;
      if (track !== currentTrack || count !== loadedCueCount) {
        currentTrack = track;
        loadedCueCount = count;
        loadCues(track);
      }
      return;
    }

    if (video.paused || noticeShown || getSettings().translationEnabled === false) return;
    const now = Date.now();
    if (waitingSince === 0) waitingSince = now;
    if (now - waitingSince >= NO_CAPTIONS_AFTER_MS) {
      noticeShown = true;
      events?.showStatus("noCaptions");
    }
  }

  function ensureStyle() {
    if (doc.getElementById(STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `html.${HIDE_NATIVE_CLASS} video::cue { visibility: hidden !important; }`;
    (doc.head || doc.documentElement).appendChild(style);
  }

  // The site's captions are drawn by the browser from the track the viewer
  // chose, so CSS hides them without touching the player's state. Restoring
  // waits a moment so a short gap between two cues does not flash them back.
  const nativeSubtitles = {
    suppress() {
      win.clearTimeout(restoreTimer);
      restoreTimer = null;
      ensureStyle();
      doc.documentElement.classList.add(HIDE_NATIVE_CLASS);
      return true;
    },
    restore() {
      if (restoreTimer !== null || !doc.documentElement.classList.contains(HIDE_NATIVE_CLASS)) return;
      restoreTimer = win.setTimeout(() => {
        restoreTimer = null;
        doc.documentElement.classList.remove(HIDE_NATIVE_CLASS);
      }, RESTORE_NATIVE_DELAY_MS);
    }
  };

  return {
    id: "appletv",
    // Apple's controls run along the top of the player, so the button sits
    // below them.
    panelInset: { top: PANEL_TOP_PX },
    nativeSubtitles,
    shouldRun() {
      return true;
    },
    start(nextEvents) {
      events = nextEvents;
      timeline.start();
      pollTimer = win.setInterval(sync, POLL_MS);
      sync();
    },
    stop() {
      win.clearInterval(pollTimer);
      pollTimer = null;
      win.clearTimeout(restoreTimer);
      restoreTimer = null;
      doc.documentElement.classList.remove(HIDE_NATIVE_CLASS);
      timeline.stop();
      events = null;
    },
    getCurrentCue() {
      return timeline.currentCue();
    },
    // The whole loaded track is in hand, so the next lines can be translated
    // before they show.
    getUpcomingCues(count) {
      return timeline.upcomingCues(count);
    },
    // The site's own captions run on their own timing and would flash up in
    // every gap between cues.
    keepsNativeHiddenBetweenCues() {
      return timeline.size > 0;
    },
    hasActiveContent() {
      return false;
    },
    // The overlay has to sit in the same stacking context as the player's
    // controls to be drawn above them. The video's own container is nested
    // below the controls, so use the whole player, or in fullscreen the
    // element the page made fullscreen.
    getHost() {
      const video = currentVideo || findVideo();
      if (!video) return doc.body || doc.documentElement;
      const fullscreen = doc.fullscreenElement;
      if (fullscreen instanceof HTMLElement && fullscreen !== video && fullscreen.contains(video)) return fullscreen;
      return video.closest(".video-player") || video.parentElement || doc.body || doc.documentElement;
    },
    getState() {
      return { videoKey, cueCount: timeline.size };
    }
  };
}
