# Pitch pack: deck, demo video and the scripts that build them

Everything here is outside the app: it is not built, deployed or tested with it, and it is not part of the AppDeploy source. All people and records shown are fictional sample data.

## Deliverables (`deliverables/`)

| File | What it is |
|---|---|
| `connection-pitch-deck.pdf` | The 5-slide pitch deck, simplified after mentor feedback: three colours, icons, plain words. Slide 5 has the QR code and https://twbconnect.vercel.app. |
| `connection-pitch-deck.pptx` | The same deck for PowerPoint: one full-slide image per slide, with speaker notes. |
| `connection-demo-1080x1080.mp4` | The 3:37 demo video (1080 × 1080, H.264 with an AAC voice-over). |
| `connection-demo-landscape-1920x1080.mp4` | The 2:00 landscape demo video (1920 × 1080, 30 fps, H.264 with an AAC voice-over and burned-in captions). |
| `narration-script.md` | The voice-over lines with time codes, and every source cited. |
| `qr-twbconnect.png`, `qr-twbconnect.svg` | The QR code for https://twbconnect.vercel.app. |

## Rebuild

Run `npm install` at the repo root first: the deck and video load the app's fonts from `node_modules`, and `pptx.cjs` uses the `pptxgenjs` dev dependency. You also need Python 3, ffmpeg and Playwright's Chromium.

- **Deck** (`deck-and-video/`): `python3 deck.py`, then `node render.cjs 2 pdf` (slide PNGs and `out/deck.pdf`), then `node pptx.cjs` (`out/deck.pptx`). `icons.cjs` regenerates `icons.json` from `@phosphor-icons/react`.
- **Voice** (`voice/`): `pip install kokoro-onnx soundfile`, download `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the kokoro-onnx GitHub releases (model-files-v1.0) into `voice/`, then `python3 gen2.py`. The lines are in `lines.py`; a few names are spelled phonetically so the voice says them right (Ee-kay-jah for Ikeja, Adah-ora for Adaora). Kokoro is open source and runs locally, with no paid service.
- **Video** (`deck-and-video/`): `python3 video.py` and `node vrender.cjs` render the title cards; `python3 build_video.py` cuts them together with the screen recordings in `recording/clips/`, places each voice line at the start of its scene, and writes `out/connection-demo-1080x1080.mp4` and `timeline.json`. `python3 mkscript.py` then rewrites `out/narration-script.md` from the timeline.
- **Recordings** (`recording/`): Playwright scripts that recorded the app (`rec.cjs`, `reccircle.cjs`, `stills*.cjs`) against a local in-memory copy of the backend (`sdk.mjs` stands in for `@appdeploy/sdk`, `server.mjs` serves it, `synth.py` adds fictional history). `audit.cjs` is the overlap and overflow check run on every route. The scripts read a demo sign-in token from a local `tok` file that is not committed.

- **Landscape video** (`landscape-video/`): `tts.py` speaks the lines (same Kokoro voice files), `cap.js` photographs each scene from a local copy of the app (run `guests.mjs` and `synth.py` first for fictional history), and `node render.cjs <work dir>` composes `film.html` frame by frame into `connection-landscape-2min.mp4`. `node render.cjs <work dir> stills` makes three test frames a scene. The work dir holds the voice files, `durs.json` and the captured frames; it is not committed. It uses the local backend described under Recordings.

Copy anything you rebuild from `out/` into `deliverables/` and commit it.
