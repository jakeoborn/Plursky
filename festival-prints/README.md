# Block prints

The skyline or landmark of the place a festival happens, made for Plursky with an
image model (GPT Image through ElevenLabs, and Gemini Nano Banana 3), from text prompts with
our own prints as the style reference. No festival photo, logo or stage design went in.

Each file is named after its festival, without the year, and listed under its sky in
`PRINTS_BY_SKY` in chrome.jsx as `name:width/height`. A name with no number has no print:
none was good enough, and the festival's real photo stands alone.

The pictures were first drawn as whole festival scenes. The same crowd, stage and props
kept coming back from one festival to the next, so on 2026-12-29 each was cut down
to its real place, and 31 that had no recognisable one were dropped.

**What passes:** a real landmark drawn right, that you could name without the title.
**What does not:** crowds, stages, light beams, props on poles, words, invented
buildings, blurred or repaired patches, a scene another festival already has.

The sky is transparent, so the page's own colour is the sky (`.pk` in
index.html, `festivalPrint` and `printHour` in chrome.jsx). One file serves day,
night and sunrise.

To add one: draw the place on a single flat sky, cut the sky out, crop to the
skyline (at least 2.1 times as wide as tall, up to 1200 px wide, under 200 KB), look at it at full size
on its own sky and on night ink, then list it. It is kept for offline once shown.
`node scripts/test-block-prints.mjs` checks the rest.
