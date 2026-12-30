# Changelog

All notable user-facing changes are documented in this file. LocalSubs uses
semantic versioning.

Starting after 0.7.0, the Chrome extension and the native helper are released
separately with their own versions. Entries are headed "extension" or
"helper"; a helper update is published only when the helper changes. Versions
up to 0.7.0 covered both.

## [extension 0.9.0] - 2026-12-30

### Added

- Show LocalSubs dual subtitles on Apple TV. Apple TV's player loads the
  English captions on its own, so there is nothing to turn on: LocalSubs
  translates them, shows the Chinese line above the English one, and hides
  Apple's own captions, whichever subtitle language you picked. Speaker
  labels and sound descriptions such as "[dramatic music playing]" are left
  out.

### Changed

- LocalSubs now needs access to tv.apple.com, so Chrome may turn the
  extension off after the update until you approve the new permission.

Works with helper 0.6.0 and 0.7.0 (helper API 1).

## [extension 0.8.0] - 2026-11-02

### Added

- Show what LocalSubs is doing inside the video player, also in fullscreen
  and in the settings language: model download and loading progress, when
  dual subtitles are ready, and what to do when this computer can't
  translate in the browser, when the desktop component needs permission, or
  when a video has no English captions. This replaces the English message in
  the corner of the page.
- Start downloading the translation model as soon as the extension is
  installed, so it's usually ready by the first video. If the settings page
  is closed first, the download continues once a video plays.
- Uninstall a downloaded browser model from its card in settings, including
  the one in use.

### Changed

- The extension no longer asks for permission to communicate with native
  applications when it's installed. It asks only when you choose the
  desktop component. Desktop component users: Chrome doesn't keep this
  permission across the update, so settings open once after updating to let
  you allow it again.
- Settings show the desktop component only when it matters: collapsed at
  the bottom when the browser can translate, as setup steps at the top when
  it can't, and with its connection status when you use it.
- The model starts downloading when a video plays rather than with the first
  subtitle, so it no longer depends on captions being on.

### Fixed

- Download progress no longer sits at 0% for the first half minute; it shows
  as in progress until the first part of the model arrives.

Works with helper 0.6.0 and 0.7.0 (helper API 1).

## [extension 0.7.2] - 2026-11-02

### Changed

- Replace the two translation context sliders in advanced settings with one,
  "Earlier lines for context". It sets how many earlier subtitle lines are
  sent with each line, from 0 to 3; the default stays at 1, so translations
  don't change. A previously saved choice carries over as the number of lines
  it actually sent.

### Fixed

- Setting the context size to 0 now sends no earlier lines. Before, it still
  sent them.

Works with helper 0.6.0 and 0.7.0 (helper API 1).

## [extension 0.7.1] - 2026-10-29

### Changed

- The extension no longer asks for access to Hugging Face sites. Model
  downloads work without it, so the extension now asks only for access to the
  sites it adds subtitles to.

Works with helper 0.6.0 and 0.7.0 (helper API 1). The helper stays at 0.7.0.

## [0.7.0] - 2026-10-28

### Added

- Link a Windows setup video from the desktop setup steps in extension
  settings.
- Adjust translation, subtitle size, background opacity, and fast or quality
  mode from a LocalSubs panel inside the video player, including in
  fullscreen.
- Show LocalSubs dual subtitles on YouTube videos and Shorts with English
  captions, translated locally like HBO Max. Caption capture comes from the
  open-source yt-dual-subs project (MIT); LocalSubs never uses YouTube's own
  machine translation. Auto-generated captions are re-cut at sentence ends
  and split at clause boundaries to at most two subtitle lines, timed for
  reading speed, before translation.

### Changed

- The extension is now named "LocalSubs：YouTube、HBO Max 英文＋台灣繁中雙字幕",
  naming every supported site. Settings open each supported site from its own
  button.

### Fixed

- YouTube subtitles no longer blink at each new line. LocalSubs translates
  the next few lines while the current one shows, so a new line appears in
  Chinese and English at once, and YouTube's own captions stay hidden in the
  pauses between lines.
- Changing subtitle size or background opacity during playback no longer
  re-translates the current line. Dragging those sliders could leave the
  browser model returning empty translations, so LocalSubs fell back to the
  native subtitles until the page was reloaded.

### Removed

- Remove the "Show original text" setting. It had no visible effect: the
  original line is always shown when LocalSubs replaces the native subtitles,
  and the native subtitle already shows it otherwise.

### Native helper

- No changes. The helper is republished as 0.7.0 only because every LocalSubs
  component shares one version; updating it is optional. Helpers from 0.6.0
  keep working with this extension because both use helper API 1.

## [0.6.0] - 2026-10-23

### Added

- Offer Sotto-EN-ZH-TW-1.7B as the quality-first model for both browser
  inference and the native helper. Sotto 0.6B stays the speed-first default.
- Download, verify, switch, and remove official native helper models from
  extension settings or with `localsubs model download --channel <id>`.
- Support `localsubs benchmark --backend metal` on macOS to benchmark
  llama.cpp with GPU layer offload.

### Changed

- Redesign the settings page around two choices: speed-first or quality-first
  translation, and whether it runs in the browser or in the desktop component.
  Model download, switching, and status now live on the model cards.
- Replace the default LocalSubs 0.6B model with Sotto-EN-ZH-TW-0.6B for both
  the native helper and WebLLM, and remove the internal alpha model channels.
- Upgrade existing installs from settings in one step. Browser users download
  the new model once; the retired browser model cache is removed after the new
  model loads. Desktop users see a prompt when the desktop component needs an
  update, and superseded GGUF files in the LocalSubs model folder are removed
  only after the selected Sotto model is verified and responding.
- The native helper prefills the next subtitle's known prompt prefix while
  idle, so the following translation starts sooner.

### Fixed

- Show the underlying cause when browser translation fails instead of a
  generic "WebLLM is unavailable" message.

## [0.5.0] - 2026-08-11

### Added

- Run the LocalSubs MLC model directly in the extension through WebLLM and
  WebGPU, with browser inference selected by default for new installations.
- Let users switch between browser inference and the optional native helper,
  and show WebGPU capability, model download, preparation, and readiness in
  extension settings.

### Changed

- Use the optimized 64,024-token `q4f16_1` model with a bundled no-subgroup
  WebGPU library, a 256-token context window, and a 16-token output limit.
- Preheat an already downloaded browser model before the first subtitle while
  requiring uncached downloads to be started explicitly from settings.
- Preserve the native helper backend for existing installations and keep it
  available for CPU inference, NVIDIA CUDA, or browsers without compatible
  WebGPU support.

### Fixed

- Store WebLLM artifacts in IndexedDB so the bundled `chrome-extension://`
  model library does not fail through CacheStorage's `Cache.add()` path.

## [0.4.1] - 2026-08-06

### Fixed

- Bundle the 100-case benchmark dataset into the CLI so installed releases can
  run `localsubs benchmark` without a repository checkout or separate file.

### Changed

- Detect Windows and macOS on the extension options page and show the matching
  WinGet or Homebrew installation instructions. Unsupported platforms no
  longer display commands that cannot work there.

## [0.4.0] - 2026-08-04

### Added

- Native Windows 10/11 x64 helper support for Chrome, Chromium, and Microsoft
  Edge, including per-user Native Messaging registration.
- Managed, checksum-verified llama.cpp b10240 CPU and NVIDIA CUDA 12.4
  runtimes on Windows, with automatic CUDA-to-CPU fallback.
- `runtime status`, `runtime download`, `benchmark`, and deep `doctor`
  diagnostics for backend selection and inference health.
- `uninstall` command for removing browser registrations while preserving user
  data by default; `--purge --yes` also removes models, runtimes, logs, and
  settings.
- Windows browser end-to-end coverage and reproducible CPU/CUDA benchmark
  reports.
- Windows amd64 ZIP release artifact, generated WinGet portable manifests, and
  GitHub build provenance attestations.

### Changed

- The Go CLI/helper is now one cross-platform codebase rather than a separate
  Windows implementation.
- Setup selects the best available Windows backend with `--backend auto`.

[extension 0.9.0]: https://github.com/aiden1020/localsubs/releases/tag/extension-v0.9.0
[extension 0.8.0]: https://github.com/aiden1020/localsubs/releases/tag/extension-v0.8.0
[extension 0.7.2]: https://github.com/aiden1020/localsubs/releases/tag/extension-v0.7.2
[extension 0.7.1]: https://github.com/aiden1020/localsubs/releases/tag/extension-v0.7.1
[0.7.0]: https://github.com/aiden1020/localsubs/releases/tag/v0.7.0
[0.6.0]: https://github.com/aiden1020/localsubs/releases/tag/v0.6.0
[0.5.0]: https://github.com/aiden1020/localsubs/releases/tag/v0.5.0
[0.4.1]: https://github.com/aiden1020/localsubs/releases/tag/v0.4.1
[0.4.0]: https://github.com/aiden1020/localsubs/releases/tag/v0.4.0
