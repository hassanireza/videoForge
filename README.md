# VideoForge

Mobile-first, on-device video toolkit. Installable PWA. Your files never leave the phone.

Convert · Speed · Pan & Crop · Add Music · Mute · Extract Audio

## How it works on a phone

| Engine | Used for | Speed |
|---|---|---|
| **Hardware** (WebCodecs via [mediabunny](https://mediabunny.dev)) | Convert (H.264, H.265, VP9, AV1 where the device supports it) and Mute | Very fast, low battery use |
| **Compatible** ([ffmpeg.wasm](https://ffmpegwasm.netlify.app), single-thread) | Everything else, and automatic fallback if hardware can't do the job | Slower, works on any modern phone |

The ffmpeg core (~31 MB) is served from this site and cached for offline use after first use.
Jobs run one at a time. Each wasm job uses a fresh worker that is discarded afterwards so memory is returned to the phone.

Differences from the desktop app: AVIF became **Animated WebP** (no AV1 encoder in wasm), Pan & Crop defaults to 1080p / fast preset, Convert presets use faster x264/x265 speeds.

## Develop

```bash
npm install      # also copies the ffmpeg core into public/ffmpeg
npm run dev      # open on your phone via the LAN URL (HTTPS needed for install/WebCodecs off-localhost)
npm run build
```

Deploy: push to `main`; `.github/workflows/deploy.yml` publishes to GitHub Pages (Settings → Pages → Source: GitHub Actions).
