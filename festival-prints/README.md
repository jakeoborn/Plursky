# Block prints

Pictures of the places festivals happen, made for Plursky with an image model
(text prompts, with two of our own prints as the style reference; no
festival photo, logo or stage design went in). They show the place, not an
event: the stages, crowds and totems are invented.

| File | Place | Used by |
|---|---|---|
| fairpark.webp, fairpark-wide.webp | Fair Park, Dallas | Lights All Night |
| speedway.webp | Las Vegas Motor Speedway | EDC Las Vegas |
| bay.webp | Biscayne Bay, Miami | Ultra Miami |
| desert.webp | Indio, California | Coachella |
| `<festival>`.webp (73 files) | the festival's own town or grounds | the festival it is named after (`PRINTS_BY_SKY` in chrome.jsx) |
| crowd.webp | nowhere: the crowd cut from speedway.webp | a festival whose own pictures cannot load |

The first six were drawn with ElevenLabs (GPT Image), the 73 from 2026-12-29 with
Gemini Nano Banana 3, both from text prompts. A festival's real photo leads on Home and
Today (`festivalPhotos`); the print stands under it.

The sky is transparent, so the page's own colour is the sky (`.pk` in
index.html, `festivalPrint` and `printHour` in chrome.jsx). One file serves day,
night and sunrise.

To add one: draw the scene on a single flat sky, cut the sky out, save about
900 px wide under 200 KB, name it after the festival's id without the year, and add that
name under its sky in `PRINTS_BY_SKY` in chrome.jsx. It is kept for offline once shown. No words, logos, real stage designs or recognisable
people in the picture. `node scripts/test-block-prints.mjs` checks the rest.
