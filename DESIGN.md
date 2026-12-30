# Plursky design guide

The one guide for how a Plursky screen looks and behaves. Read it before adding
or restyling a screen. `npm run check` compares the values below with
`index.html`, so a number here that stops being true fails the build
(`scripts/test-design-guide.mjs`).

**What we follow.** The look is Plursky's own: charcoal and chalk, one teal
accent, heavy Chivo titles, photos in front. The rules for comfort and
legibility are Apple's [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines),
because Plursky ships as an iPhone app. We do not mix in Material, Fluent,
Carbon, Atlassian or Ant Design: their spacing and component rules disagree with
each other and with an iPhone.

When two rules pull apart: Apple's legibility and touch rules win over looks,
and this file wins over older notes.

## 1. Rules every screen meets

| Rule | Plursky's number | Apple's |
|---|---|---|
| Smallest text | 11px; anything people read in a sentence is 14px or more | [11 pt minimum, 17 pt default](https://developer.apple.com/design/human-interface-guidelines/typography) |
| Finger target | 44 by 44px, even when the button looks smaller | [44 pt by default, 28 pt at the least](https://developer.apple.com/design/human-interface-guidelines/accessibility) |
| Text contrast | 4.5:1 in Dark and in Light, at every size | [4.5:1 up to 17 pt](https://developer.apple.com/design/human-interface-guidelines/accessibility) |
| Main buttons | One filled button in a view. The next choice is outlined, at the same size | [One or two; style, not size, marks the preferred one](https://developer.apple.com/design/human-interface-guidelines/buttons) |
| Color | Never the only signal: add a word, a check or a shape | [Same](https://developer.apple.com/design/human-interface-guidelines/accessibility) |
| Gestures | Anything a swipe does, a visible button does too | [Same](https://developer.apple.com/design/human-interface-guidelines/accessibility) |
| Text size | Follows the iPhone setting to 135%. Text wraps, it is not cut off | [Support Dynamic Type, keep truncation low](https://developer.apple.com/design/human-interface-guidelines/typography) |
| Motion | Stops with Reduce Motion | [Same](https://developer.apple.com/design/human-interface-guidelines/accessibility) |
| Tab bar | The same four tabs on every screen, Home included, and their labels stay put. An empty tab says why | [Same](https://developer.apple.com/design/human-interface-guidelines/tab-bars) |

Text boxes are 16px or larger, or an iPhone browser zooms in on them.

**Exceptions, on purpose.** The Lineup stage chart's rows and the A to Z strip are
shorter than 28px: they are dense indexes, and Filters and search do the same
job at full size. Text drawn as part of a picture (map lettering, avatar
initials, passport stamps) may go under 11px.

## 2. Color

Use the token, never the hex. Every token has a Dark and a Light value.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--paper` (`--bg`) | `#151C1D` | `#F5F3ED` | screen ground |
| `--paper-2` (`--s2`) | `#1E2829` | `#EDEAE3` | cards, inputs |
| `--paper-3` (`--s3`) | `#273334` | `#E7E4DC` | wells, tracks |
| `--ink` | `#F2F3EB` | `#202323` | main text |
| `--text-2` (`--ink-2`) | `#B9C4BE` | `#535B58` | second line |
| `--text-3` (`--ink-3`) | `#A6B4AF` | `#5F6764` | small details |
| `--signal` (`--acc`) | `#88D7C8` | `#14685F` | your plan, what is selected, the main button |
| `--on-signal` (`--on-acc`) | `#152624` | `#FFFFFF` | text on the accent |
| `--success` (`--live`) | `#3DF5A0` | `#00734E` | live now, and nothing else |
| `--alert` (`--clash`) | `#FF7896` | `#C4174F` | clashes and errors |
| `--warn` (`--sun`) | `#FFC545` | `#A84300` | sunrise and caution |

- Lines are `--line`, stronger ones `--line-2`.
- Words on a photo use `--media-ink` and `--media-ink-2` over a dark fade, in both modes.
- Stage colors come from `stageLaneHue`. A festival's own accent is a thin rule, not a fill.
- A festival's own page and the past-festival pages print in ink on paper (the `.np` block): the
  same tokens, with square corners and no accent fill.
- Old names (`--ember`, `--dune`, `--flare`, `--horizon`) still work. Don't use them in new code.

## 3. Type

Two families, self-hosted in `fonts/`:

- **Chivo 800** for titles only: screen titles, heroes, festival and artist names. 17px and up.
- **Geologica 400 to 700** for everything people read.

Use a class before writing a size:

| Class | Size | Use |
|---|---|---|
| `duo-hero` | 36px | hero |
| `duo-title` | 28px | screen title |
| `duo-headline` | 17px | card title, row name |
| `duo-body` | 16px | sentences |
| `duo-body-s` | 14px | second line |
| `duo-data` | 14px | times and counts |
| `duo-data-s` | 12px | small times and counts |
| `duo-label` | 11px | short caps label, never a sentence |

Don't name Geist, Geist Mono or Instrument Serif in new code. The app no longer
has the Geist faces and swaps them out. Roman numerals (`.roman`) and the shared poster
(`poster.jsx`) are the exceptions.

## 4. Space and shape

- Space in steps of 4: **4, 8, 12, 16, 20, 24**. Screen edge 20, inside a card 16, between cards 12.
- Corners: `--rad-xs` 6px, `--rad-sm` 12px (buttons, inputs), `--rad-md` 20px (cards, photo tiles), `--rad-lg` 28px (sheets), `--rad-pill` (chips).

## 5. Use the part that exists

| Need | Use |
|---|---|
| Main or second button | `FieldButton`, `kind="secondary"` for the outlined one; `.duo-btn pri` / `sec` inline |
| Text button | `.duo-link` |
| Filter or view switch | `.duo-chip` (selected is filled with ink) |
| Two or three options | `.duo-seg` |
| Day or section tabs | `.duo-tab` |
| Save to plan | `.duo-add` |
| Text box | `.duo-input` |
| Card, well | `.duo-card`, `.duo-well` |
| Sheet | `FieldSheet`, with `useEscapeToClose` |
| Message | `plurskyToast` |
| Photo tile, face tile | `.vx-tile`, `VxFaceTile` |
| A small button that needs a 44px target | add class `hit` |

A button that can't do its job says why. Photos carry words only when their
licence allows it: `VxFaceTile` and `festivalPhotoFor` handle that.

**Home and Find** (`home-hub.jsx`, styles `.hh-*`) are the way in to everything.

- Home is about one screen: the row of your festivals, one of them open on a real
  photo with one filled button, four shortcuts, then Coming up. Anything longer
  gets its own screen. Find holds the whole list.
- Two marks, made only by the person. **Going** is teal, **Been** is gold, each
  with a check and a word, never color alone. Use `HomeTile` wherever a festival
  can be marked, and `readSavedFestivals` / `readBeenFestivals` to read them.
- Looking at a festival on Home does not open it. `homeOpen` is the one door in.
- While a festival you are going to is on, its own page is Home.
- A screen that shows one festival names it over the title with `<FestivalTitle tab>`.
  The name is the switcher: your festivals first, then Find.
- Me is about you: your name, then `MePassport`, a stamp per marked festival. A stamp
  opens that festival on Home.
- The sets are what Lineup is for: the first rows show without a scroll on a phone.

**The block print** opens every festival's own page (`.pk` in `index.html`,
`festivalPrint`, `printHour` and `PrintScene` in `chrome.jsx`): one flat sky, a real
photo of the festival, then its print, a picture of the place with its sky cut out.

- **The photo leads.** Every listed festival has a real photo (`festivalPhotos`). A print
  is the extra touch under it: there the days to go stand in the sky above it.
- **A print is a real place and nothing else**: its landmark or skyline, recognisable at a
  glance. No crowds, stages, props, words or invented buildings, and no scene shared
  by two festivals. If a print falls short, leave it out; the photo stands alone.

- The sky is a colour, never a gradient or a photo: red, pink, orange or teal by
  festival, ink at night, gold at sunrise, on the festival's own clock.
- Words sit on the flat sky or the ink band, never on the picture.
- It looks the same in Light and Dark. Titles keep their capitals ("Lights All Night").
- A picture that cannot load gives way to the festival's next one, or to flat sky.
- Every other festival screen wears the same sky on its clock line and title:
  class `pk-top` on the header block, inside the frame's `.pk-frame[data-sky]`.
  Tools under it (lists, charts, the map) stay on paper. Past festivals is always night.
- A card that opens a screen (a passport stamp on Me, an empty Memories
  or Recap) is `.pk`: words on the sky, `<PrintScene>`, then an ink band for the button.
- Artists keep photos. Adding a print: `festival-prints/README.md`.

### The logo

"plursky" in lowercase with a sun in the p. In the app use
`<PlurskyLogo height={24} />`; web pages use `.wordmark`, which draws
`logo-word.svg`. Never type the name in a font in its place.

- The letters take the text color around them. The sun is `#EE5430`, or
  `#F6B53C` (pass `sun`, or set `--logo-sun`) on a red, orange or pink sky.
- One logo per screen, top left, 20px tall or more. No shadow, outline or tilt.
- `logo-mark.svg` is the app icon: the p alone, on cream.

## 6. Motion

Taps `--t-tap` (140ms), moves `--t-move` (280ms), easing `--ease-decay`. Changing
tab is instant. Nothing bounces.

## 7. Before calling a screen done

1. Look at it at 393px and 320px wide, in Dark and in Light.
2. Find the one main button. If two are filled, outline one.
3. Tap every control. Read every line without leaning in.
4. Run `npm run check`.

Asking an AI for a screen? Point it at this file and name the parts from section 5.
"Make it premium" gives it nothing to follow.

---

How the look got here: [`docs/design/duo-rollout-ledger.md`](docs/design/duo-rollout-ledger.md)
(history; its purple palette is retired).
