// Ambient types for `npm run typecheck` (tsconfig.json). Nothing here ships.
//
// The app has no bundler: every .jsx is a classic script and its top-level
// names are global (CLAUDE.md §5). TypeScript reads non-module files the same
// way, so it can check that a bare name used in one file is really declared in
// another. This file declares only what is NOT defined by a script in the repo:
// the CDN libraries, the inline <script> values in index.html, and native
// bridges. Never add an app function here to silence "Cannot find name": that
// error means the function does not exist at runtime.

// ── Festival data (data.jsx, data/festivals/*.js) ──
// A field is optional here when at least one real festival leaves it out, and
// null when a real lineup has not published it. That is the point: code that
// forgets those cases does not type-check.
interface FestivalArtist {
  id: string; name: string; genre: string; country: string;
  day: number | null;          // null until the day split is published
  stage: string | null;        // null until stages are published
  start: string; end: string;  // "HH:MM", or "" until set times are published
  tier: number; img: string; bio: string;
  weekend?: string; provisional?: boolean;
  [more: string]: any;
}
interface FestivalStage {
  id: string; name: string; short: string; color: string; size: number;
  x?: number; y?: number;      // absent when the festival has no drawn map
  desc?: string; vibe?: string; vibeNote?: string; peak?: string; code?: string;
  [more: string]: any;
}
interface FestivalDay { n: number; label: string; date: string; [more: string]: any }
interface DayDate { y: number; m: number; d: number; name: string; short: string; midnightUtc: number }
// `src` says where an anchor came from, strongest first (gate in verify.mjs):
//   osm      real-world geometry: evidence
//   crowd    measured from users' GPS pings: evidence
//   poster   read off the official map art: not a survey
//   prov     placeholder: not evidence
//   derived  computed from the other anchors: never evidence, and never one of
//            the three the map is solved from, since it cannot disagree
interface GpsAnchor { stageId: string; lat: number; lng: number; src?: string; [more: string]: any }
interface FestivalConfig {
  id: string; name: string; shortName: string; brand: string; tagline: string;
  location: string; dates: string; year: number;
  // Everything below is missing on a dates-only festival.
  locationShort?: string;
  startMs?: number; endMs?: number;
  tz?: string; tzAbbr?: string; utcOffsetHours?: number;
  dayDates?: { [day: string]: DayDate | undefined };
  sunTimes?: { [day: string]: { rise: string; set: string } | undefined };
  lastShuttleHHMM?: string;
  gps?: { lat: number; lng: number; onSiteRadiusMi: number };
  rideshareGps?: { lat: number; lng: number; label: string; note: string };
  venue?: any; gpsAnchors?: GpsAnchor[];
  mainStageId?: string | null; weatherEndpoint?: string | null;
  mapImage?: string; mapStyle?: string; mapMode?: string;
  // A new field goes here first: reading one that is not listed is an error,
  // which is how a misspelled field is caught.
  crowdAnchors?: any; gates?: any; guide?: any; hours?: any; landmarks?: any; lineupAnnouncedMs?: any;
  lineupSource?: any; mapArtIsGeoregistered?: any; mapArtYear?: any; 
  /** The official map fitted to the ground (scripts/build-geo-plate.py); `stages` = where it draws each stage, [lat, lng]. */
  mapGeoref?: { image: string; bounds: [number, number, number, number]; model: string; ties: string; rmsM: number; looRmsM: number;
    approximate?: boolean; stages?: Record<string, [number, number]> };
 
  mapPrintsStageNames?: any; mapSource?: any; mapTheme?: any; officialEvent?: any; officialStages?: any;
  placeLabel?: any; policies?: any; posterBilling?: any; print?: any; scheduleSource?: any; setClocks?: any;
  setTimesProvisional?: any; stageScope?: any; untimedShortlist?: any; venueSource?: any;
  weekendStartMs?: any;
}
interface FestivalEntry { config: FestivalConfig; available: boolean; scheduleTBA?: boolean; [more: string]: any }
interface FestivalDataSet { config: FestivalConfig; stages: FestivalStage[]; artists: FestivalArtist[]; amenities?: any[]; [more: string]: any }
interface FestivalNow { day: number; night: number | null; time: string; currentArtistId: string | null; nextArtistId: string | null; elapsedMin: number; liveIds: string[] }

// ── React, as the UMD global index.html loads. Deliberately loose: the point
// is which names, props and nullable lookups exist, not React's own API. ──
declare namespace React {
  type Setter = (next: any) => void;
  function useState(initial?: any): [any, Setter];
  function useReducer(...args: any[]): [any, (action?: any) => void];
  function useRef(initial?: any): { current: any };
  function useMemo<T>(fn: () => T, deps: readonly any[] | undefined): T;
  function useCallback<T extends (...args: any[]) => any>(fn: T, deps: readonly any[]): T;
  // An effect returns nothing or a cleanup function. `async () => …` returns a
  // promise, which React ignores as a cleanup, so it does not type-check.
  function useEffect(fn: () => void | undefined | null | false | (() => any), deps?: readonly any[]): void;
  function useLayoutEffect(fn: () => void | undefined | null | false | (() => any), deps?: readonly any[]): void;
  function useSyncExternalStore(...args: any[]): any;
  function useContext(ctx: any): any;
  function useId(): string;
  function createContext(value?: any): any;
  function createElement(type: any, props?: any, ...children: any[]): any;
  function cloneElement(el: any, props?: any, ...children: any[]): any;
  function isValidElement(el: any): boolean;
  function forwardRef(render: (props: any, ref: any) => any): (props: any) => any;
  function memo<T>(component: T, equal?: (a: any, b: any) => boolean): T;
  function lazy(load: () => Promise<any>): any;
  function startTransition(fn: () => void): void;
  const Fragment: any;
  const Suspense: any;
  const StrictMode: any;
  const Children: any;
  class Component {
    constructor(props?: any);
    props: any; state: any; context: any;
    setState(next: any, done?: () => void): void;
    forceUpdate(): void;
    render(): any;
  }
}
declare const ReactDOM: any;

declare namespace JSX {
  type Element = any;
  interface ElementClass { render(): any }
  interface ElementAttributesProperty { props: {} }
  interface ElementChildrenAttribute { children: {} }
  interface IntrinsicAttributes { key?: any; ref?: any }
  interface IntrinsicElements { [tag: string]: any }
}

// ── Libraries loaded on demand from a <script> tag ──
declare const GIF: any;          // gif.js, _loadGifJs (recap-engine.jsx)
declare const MusicKit: any;     // Apple MusicKit JS (spotify-api.jsx)

// ── Values set by an inline <script> in index.html or by a data file ──
declare const APP_VERSION: string;
declare const AVATAR_START: any;         // window export at the end of data.jsx
declare const PLURSKY_WORLD_DOTS: any;   // data/world-dots.js, lazy
declare const DEV: any;                  // only ever read behind typeof

// ── The browser, as this app uses it ──
interface Window { [name: string]: any }
interface Navigator { [name: string]: any }
interface Element { [name: string]: any }
interface EventTarget { [name: string]: any }
// getContext("2d") is null only when the canvas already holds another context,
// which this app never does, so a created canvas is typed without the null.
interface AppCanvas extends HTMLCanvasElement { getContext(kind: any, options?: any): any }
interface Document { createElement(tag: "canvas"): AppCanvas }
interface CanvasRenderingContext2D { [name: string]: any }
interface DateConstructor { new (value: any): Date }
