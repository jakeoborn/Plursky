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
| crowd.webp | nowhere: the crowd cut from speedway.webp | any festival with no print and no photo |

The sky is transparent, so the page's own colour is the sky (`.pk` in
index.html, `festivalPrint` and `printHour` in chrome.jsx). One file serves day,
night and sunrise.

To add one: draw the scene on a single flat sky, cut the sky out, save about
1100 px wide under 200 KB, add it to `FESTIVAL_PRINTS` in chrome.jsx and to the
precache list in sw.js. No words, logos, real stage designs or recognisable
people in the picture. `node scripts/test-block-prints.mjs` checks the rest.
