<br />
<div align="center">
  <a href="https://localsubs.aidenw.me">
    <img src="icons/logo.png" alt="Logo" width="80" height="80">
  </a>

  <h3 align="center">LocalSubs</h3>

  <p align="center">
Free English and Traditional Chinese dual subtitles for streaming video on macOS and Windows.
Keep the original dialogue on screen while Taiwan-optimized Traditional Chinese fills in what you miss. Translation runs locally on your device.

<br />

<a href="https://arxiv.org/abs/2607.09957">
  <img src="https://img.shields.io/badge/arXiv-2607.09957-b31b1b.svg" alt="arXiv:2607.09957">
</a>
<a href="https://huggingface.co/Aiden1020/Sotto-EN-ZH-TW-0.6B">
  <img src="https://img.shields.io/badge/%F0%9F%A4%97%20Hugging%20Face-Model-FFD21E.svg" alt="Hugging Face model">
</a>
<a href="https://huggingface.co/spaces/Aiden1020/localsubs-en-zh-tw-translation">
  <img src="https://img.shields.io/badge/%F0%9F%A4%97%20Hugging%20Face-Demo-FFD21E.svg" alt="Interactive Hugging Face demo">
</a>
<a href="https://localsubs.aidenw.me">
  <img src="https://img.shields.io/badge/Website-localsubs.aidenw.me-d9ff66.svg" alt="LocalSubs project website">
</a>

<br />
    
  </p>
</div>

https://github.com/user-attachments/assets/5bf883fb-ed50-43f2-a052-47e8f2c9c415

## Supported sites

| Site | Captions |
| --- | --- |
| YouTube | Videos and Shorts with English captions, including auto-generated ones |
| HBO Max | English subtitles |
| Apple TV | English captions, loaded by the player on its own |

Play a video with English captions and the Chinese line appears above the
English one. On YouTube, LocalSubs turns the captions on for you; on HBO Max,
turn English subtitles on in the player; on Apple TV, the player loads the
English captions itself, whichever subtitle language you pick. See
[Adding a site](#adding-a-site) to support another platform.

## Requirements

- macOS (Apple Silicon or Intel), or Windows 10/11 x64
- Chrome / Chromium / Microsoft Edge
- To translate in the browser: WebGPU with the `shader-f16` feature. Without
  it, use the optional desktop component (see [Installation](#installation))

## Inference architecture

The MV3 background service worker owns the inference router and exposes one
translation interface to the content script. It supports two backends:

- `webllm` is the default for new installations. It runs the MLC model in the
  extension service worker through WebGPU and does not require the Go helper.
- `native` connects to `localsubs_helper` through Chrome Native Messaging and
  runs llama.cpp on CPU or NVIDIA CUDA. Updates preserve this backend for users
  who installed an earlier native-only extension.

The WebLLM backend is GPU-only. The browser must expose a WebGPU adapter with
the `shader-f16` feature; there is no WebLLM CPU fallback. Unsupported devices
can use the native helper instead. Changing the backend in extension settings
unloads the inactive WebLLM engine or resets the native connection without a
browser restart.

Production uses WebLLM 0.2.84, a 256-token context window, and a 16-token
output limit. The speed-first model is `Sotto-EN-ZH-TW-0.6B-q4f16_1-MLC`
(about 290 MB) and the quality-first model is
`Sotto-EN-ZH-TW-1.7B-q4f16_1-MLC` (about 895 MB). Each one's `q4f16_1`
weights are loaded from `mlc-q4f16_1/` in its Hugging Face model repository,
and its WebGPU model library is bundled as `model-lib.wasm` and
`model-lib-quality.wasm`.

WebLLM artifacts use IndexedDB rather than CacheStorage. The latter cannot
reliably cache the bundled `chrome-extension://` WASM resource. The model
downloads automatically: the settings page that opens at install starts
downloading the default model, and otherwise the content script downloads it
once a video plays, showing progress in a card inside the player. An already
cached model is loaded before the first subtitle. A failed download is
reported rather than retried in a loop.

See [WEBLLM_EXPERIMENT.md](./WEBLLM_EXPERIMENT.md) for framework comparisons,
conversion details, benchmark results, and the production parameter choices.

## Installation

Install the [LocalSubs Chrome extension](https://chromewebstore.google.com/detail/dpacileladlkfgdjbdjdjhgnepicejjb).
New installations use WebLLM by default, so no helper is required. The
settings page that opens after installing starts downloading the browser model
(about 290 MB); if you close it, the download continues when a video plays, with
its progress shown in the player.

The native helper remains available as an optional backend under
**Use the desktop component (advanced)** at the bottom of settings. It offers
the lowest latency with the NVIDIA CUDA runtime and provides a fallback when
WebGPU is unavailable; when the browser has no usable WebGPU, settings show the
desktop component setup at the top instead.

The extension asks for Chrome's permission to communicate with native
applications (`nativeMessaging`) only when you choose the desktop component.
Existing native-helper users stay on that backend after upgrading to 0.8.0, but
Chrome does not carry the permission over: settings open once after the update
so you can allow it again.

### Optional native helper: macOS

```bash
brew tap aiden1020/localsubs
brew trust aiden1020/localsubs
brew install localsubs

localsubs setup            # install Chrome integration; choose models in Options
```

> `brew trust` is required because LocalSubs is distributed via a third-party tap.
> It authorizes Homebrew to install formulas from this tap on your machine.

In extension settings, open **Use the desktop component (advanced)**, choose
**Desktop component**, and allow the permission when Chrome asks.

### Optional native helper: Windows

Install the portable release ZIP from the WinGet Community repository, without
an independent installer or paid code-signing certificate:

```powershell
winget install --id Aiden1020.LocalSubs --exact
localsubs setup --backend auto
```

Without WinGet, download `localsubs_windows_amd64.zip` from the
[latest GitHub release](https://github.com/aiden1020/localsubs/releases/latest),
extract it to a stable directory such as `%LOCALAPPDATA%\Programs\LocalSubs`,
and run:

```powershell
.\localsubs.exe setup --backend auto
```

`auto` downloads the pinned CUDA 12.4 runtime when an NVIDIA GPU is available,
and otherwise downloads the pure CPU runtime. You can force either path with
`--backend cuda` or `--backend cpu`. The downloaded llama.cpp runtime and any
models you choose in Options are checksum-verified and stored under
`%LOCALAPPDATA%\LocalSubs`.

For a manually extracted ZIP, do not move `localsubs.exe` after setup. The
Chrome/Edge Native Messaging registration points to its absolute path. Re-run
`localsubs install` after moving or upgrading it. WinGet manages the executable
location and command alias for WinGet installations.

In extension settings, open **Use the desktop component (advanced)**, choose
**Desktop component**, and allow the permission when Chrome asks.

## Extension development

Install JavaScript dependencies and run the unit test suite:

```bash
npm ci
npm test
```

Build the production extension, package its reproducible file set, and verify
the ZIP contents:

```bash
npm run build:extension
npm run package:extension
npm run smoke:extension
npm run check:extension-reproducibility
```

The unpacked production build is written to `dist/extension`, and the Chrome
Web Store archive is written to
`dist/localsubs-chrome-extension-v<version>.zip`. The production build excludes
all experiment pages, benchmark datasets, wllama runtimes, and localhost
permissions.

Run the real extension lifecycle test in Chrome or Edge:

```bash
npm run test:webllm:extension
npm run test:webllm:extension -- --warmup --remote
```

The first command checks backend selection and capability reporting without
downloading a model. The second downloads the published Hugging Face artifacts,
then verifies model storage, engine initialization, and a translation request.
Omit `--remote` to serve pre-converted artifacts from
`dist/LocalSubs-EN-ZH-TW-0.6B-q4f16_1-current-MLC` instead. Add `--headed` to
keep the browser UI visible while the test runs.

### Adding a site

Each streaming site has an adapter in `extension/src/content/` that finds the
player and reports the caption on screen; translation, rendering and the
in-player panel are shared. To add a site:

1. Write an adapter that follows the contract in
   `extension/src/content/platform.js`. A site that delivers whole caption
   tracks can reuse `track-cues.js`, as the YouTube adapter does.
2. Add the site's name, home page and domains to
   `extension/src/core/supported-sites.js`, and its adapter to
   `extension/src/content/platforms.js`.
3. Add its domains to `host_permissions` and `content_scripts` in
   `manifest.json`, and name it in the manifest `name` and `description`, which
   are the store listing's title and summary.
4. Add it to [Supported sites](#supported-sites) above and to `supportedSites`
   in `website/app/site.ts`, and set `siteUpdated` in that file to today's
   date; it's the sitemap's `lastmod`.

`npm test` checks that the adapters, the site list and the manifest agree, and
`npm run check` fails if the README, the website or the manifest name or
description misses a site, or if the name or description is longer than the
store accepts (75 and 132 characters). It also fails when a branch changes the
website's landing page without updating `siteUpdated`.

Experiment bundles are built separately and never enter the production ZIP:

```bash
npm run build:extension:experiments
npm run test:webllm:benchmark -- --headed
npm run test:wllama:standalone -- --headed
```

### Releases

The extension and the native helper are released separately, each with its own
version. Extension releases are tagged `extension-vX.Y.Z` and publish the Chrome
Web Store ZIP as a GitHub release; helper releases are tagged `vX.Y.Z` and
publish the archives, the Homebrew formula and the WinGet manifests. The
**Latest** GitHub release is therefore always a helper release. The two stay
compatible through the helper API version, not through matching version
numbers. See [RELEASING.md](./RELEASING.md), [CONTRIBUTING.md](./CONTRIBUTING.md)
and [CHANGELOG.md](./CHANGELOG.md).

## Commands

| Command | Description |
|---------|-------------|
| `localsubs setup` | Install the runtime and browser integration; choose models in Options |
| `localsubs runtime download --backend cpu\|cuda` | Download a checksum-verified Windows llama.cpp runtime |
| `localsubs runtime status [--json]` | Inspect the installed CPU and CUDA runtimes |
| `localsubs model download [--channel ID]` | Download an official catalog model |
| `localsubs install` | Install the Chrome Native Messaging integration |
| `localsubs uninstall [--browser all]` | Remove browser integrations but preserve downloaded data |
| `localsubs uninstall --purge --yes` | Remove integrations, models, runtimes, logs, and settings |
| `localsubs status` | Check the integration, installed helper, runtime, and model |
| `localsubs doctor` | Diagnose the manifest, launcher, helper, runtime, and model |
| `localsubs logs` | Print log file paths |
| `localsubs version` | Print version |
| `localsubs benchmark --backend cpu\|cuda\|metal` | Benchmark llama.cpp with a subtitle JSONL set |

The native helper starts on demand when Chrome connects to it; it is not a
persistent background service. Use `localsubs status` to validate the installed
helper, runtime, and model, or `localsubs doctor` for detailed diagnostics and
suggested fixes. Both commands support `--json` for scripts and bug reports.
`localsubs doctor` exits with a nonzero status when a required component fails.
Use `localsubs doctor --deep` to temporarily start `llama-server`, load the
installed model, and run a test inference. The deep check can take up to 90
seconds and always stops the temporary process before exiting.

To configure Chromium or Microsoft Edge instead of Chrome, run
`localsubs setup --browser chromium` or `localsubs setup --browser edge`.

Before removing the Windows package, disconnect browser integrations. Add
`--purge --yes` only when you also want to delete the downloaded model and
runtime:

```powershell
localsubs uninstall
winget uninstall --id Aiden1020.LocalSubs --exact
```

## Model

LocalSubs uses [Sotto-EN-ZH-TW-0.6B](https://huggingface.co/Aiden1020/Sotto-EN-ZH-TW-0.6B), a fine-tuned model optimized for subtitle-length English → Traditional Chinese translation. Choose between two models in Options:

| Choice | Model | Best for |
| --- | --- | --- |
| Speed first (default) | [Sotto-EN-ZH-TW-0.6B](https://huggingface.co/Aiden1020/Sotto-EN-ZH-TW-0.6B) | Quick responses on most devices |
| Quality first | [Sotto-EN-ZH-TW-1.7B](https://huggingface.co/Aiden1020/Sotto-EN-ZH-TW-1.7B) | More natural translations on a capable GPU or Apple Silicon Mac |

Either model runs in the browser through WebGPU or in the optional desktop
component.

WebLLM uses the browser-optimized `q4f16_1` MLC artifacts, which can be
downloaded and uninstalled from each model's card in Options. The optional
native helper offers official GGUF models that can be downloaded, selected, and
removed from Options:

```text
Sotto-EN-ZH-TW-0.6B-Q5_K_M.gguf   (speed first, default, about 381 MB)
Sotto-EN-ZH-TW-1.7B-Q5_K_M.gguf   (quality first, `1.7b` channel, about 1.13 GB)
```

If you previously installed an older helper, upgrade it and refresh the Native
Messaging registration. Choose a model to download from Options:

```bash
brew update
brew upgrade localsubs
localsubs install
```

After the selected Sotto model is verified and responding, the helper removes
the superseded `LocalSubs-EN-ZH-TW-0.6B-Q5_K_M.gguf` file it downloaded
earlier. Other files in
`~/Library/Application Support/LocalSubs/models/` are never touched.

On Windows, models are stored in `%LOCALAPPDATA%\LocalSubs\models`.

## Latency benchmark

The CLI includes a built-in 100-case subtitle workload, so installed releases
do not need a separate dataset file. Run the CPU, macOS Metal, and NVIDIA CUDA
paths independently so the report records startup time, per-case latency,
P50/P90/P95/P99, throughput, output, and exact match:

```bash
localsubs benchmark --backend cpu --output benchmark-results/macos-cpu.json
localsubs benchmark --backend metal --output benchmark-results/macos-metal.json
```

```powershell
localsubs benchmark --backend cpu --output benchmark-results\windows-cpu.json
localsubs benchmark --backend cuda --output benchmark-results\windows-cuda.json
```

The JSON report includes the pinned llama.cpp build, model and dataset SHA-256,
hardware information, GPU offload layer count, and every measured sample.
Pass `--dataset <path>` to benchmark a custom JSONL workload instead.

Windows browser E2E results for Chrome and Edge, including CPU, CUDA, automatic
fallback, and process cleanup, are recorded in
[`e2e-results/README.md`](./e2e-results/README.md).

## Technical Report

The model design, subtitle-domain tokenizer, training procedure, and evaluation are described in [*Workload-Driven Optimization for On-Device Real-Time Subtitle Translation*](https://arxiv.org/abs/2607.09957).

If you use LocalSubs in research, please cite:

```bibtex
@misc{wong2026localsubs,
  title         = {Workload-Driven Optimization for On-Device Real-Time Subtitle Translation},
  author        = {Tsz-To Wong},
  year          = {2026},
  eprint        = {2607.09957},
  archivePrefix = {arXiv},
  primaryClass  = {cs.CL},
  doi           = {10.48550/arXiv.2607.09957},
  url           = {https://arxiv.org/abs/2607.09957}
}
```

## License

Apache 2.0 — see [LICENSE](./LICENSE).

See also the [privacy statement](./PRIVACY.md) and [security policy](./SECURITY.md).
