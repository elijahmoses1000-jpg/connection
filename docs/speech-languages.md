# Speech in Nigerian languages: AfriSpeech repositories

Reviewed 12 December 2026, against the latest commit of each repository. Neither is installed in this project. This note records how they could fit and why nothing was built yet.

## Summary

| Repository | What it is | Fit for Connection Matters | Decision |
|---|---|---|---|
| [AfriSpeech/africa-tts](https://github.com/AfriSpeech/africa-tts) | Text-to-speech for 92 African languages and English, including Yoruba (`yor`), Hausa (`hau`) and Igbo (`ibo`). Python and PyTorch, runs on a CPU. Also a CLI, an HTTP server and on-device bundles. | Good fit for **accessibility**: let a visitor hear the welcome and consent text in their language. | Plan it after demo day, as pre-recorded audio (below). |
| [AfriSpeech/afrispeech-selector](https://github.com/AfriSpeech/afrispeech-selector) | A tool that selects and exports African speech datasets (about 7,854 hours, 308 languages) to train speech models. Python, PyTorch and Hugging Face datasets. | No direct fit. It builds training data; it does nothing for visitors or volunteers. | Reference only. Useful only if the church later trains its own voice or speech-to-text model. |

Neither runs inside the Cloudflare Worker, which cannot run Python or PyTorch. Both would live outside the app.

## How africa-tts could fit, without a new server

1. Pick a few fixed phrases from the welcome card: the greeting, what we store and why, the two consent choices, and the thank-you.
2. A native speaker writes each phrase in Yoruba, Hausa and Igbo.
3. On a laptop, generate audio once with the CLI, for example `africa-tts "<phrase>" --lang yor -o welcome-yor.wav`. Convert it to a small `.mp3` or `.ogg`.
4. The same speaker listens and approves each file.
5. Put the files in `public/audio/` and add a **Listen** button for each language on `/connect`. The service worker caches them, so they also play on a weak signal.

This needs no hosting, no API key and no running cost. It adds no visitor data to any system.

**Not recommended:** speaking personalised messages (names, AI drafts) live. That needs a hosted Python server, which is a billable resource needing approval. The text would also need a native speaker's check every time.

## Points to check first

- **Licence.** The code is MIT, but the **model and default voices are CC-BY-NC-4.0 (non-commercial)**. A church welcome tool is probably non-commercial use. Confirm this with the organisers before using it in anything public. Credit AfriSpeech next to the Listen button.
- **Quality.** Training data per language: Yoruba about 15 hours, Hausa about 20 and Igbo about 20, against about 323 for English. Per the model's notes, its tone marking for Igbo is incomplete. Numbers must be spelled out. It was trained mostly on read religious text, which suits a church welcome. Label the audio as computer-generated.
- **Written English stays the record.** Audio helps people understand. The consent itself is the ticked boxes on the form.
- **No voice cloning.** The model can clone a voice from a short clip. Do not use it to copy a pastor's or member's voice.
- **Nigerian Pidgin** is not among the supported languages.
- **afrispeech-selector data.** Its README advises against redistributing the audio it downloads. Its code is CC-BY-4.0, and each corpus has its own terms.
