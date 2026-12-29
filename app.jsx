// Main app — iOS frame + routing

function spotifyTokenValid() {
  const token = localStorage.getItem("spotify_token");
  const expires = localStorage.getItem("spotify_expires");
  if (token && expires && Date.now() < parseInt(expires)) return true;
  // Expired but has a refresh token — getValidToken() will renew silently on next API call
  return !!localStorage.getItem("spotify_refresh_token");
}

const ONBOARD_VERSION = "v1";

// First-launch flow — three quick steps that surface features users would
// otherwise have to discover by browsing into Me / Music. Each step can be
// skipped, but doing them once sets up the most valuable hooks (Spotify
// matching, push reminders, name personalisation) before the festival.
// Stage-coloured particle atmosphere. Lifted out of the step-1 hero so the
// onboarding backdrop and the hero share one definition and cannot drift.
// STAGES is the ACTIVE festival's stage list, so the particles are that
// festival's palette — see CLAUDE.md §5 on window-resolved bare names.
function VfxParticleField({ count = 14, scale = 1 }) {
  const colors = (typeof STAGES !== "undefined" ? STAGES : []).slice(0, 5).map(s => s.color);
  if (!colors.length) return null;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      {Array.from({ length: count }, (_, i) => {
        const c = colors[i % colors.length];
        const size = (i % 3 === 2 ? 10 + (i % 3) * 6 : 3 + (i % 3) * 2) * scale;
        return React.createElement("div", { key: i, style: {
          position: "absolute",
          left: `${(i * 37 + 13) % 100}%`,
          bottom: i % 3 === 0 ? 0 : undefined,
          top: i % 3 !== 0 ? `${(i * 53 + 7) % 100}%` : undefined,
          width: size, height: size,
          borderRadius: "50%", background: c,
          filter: i % 3 === 2 ? "blur(6px)" : "none",
          opacity: 0,
          animation: `${i % 3 === 0 ? "vfx-rise" : i % 3 === 2 ? "vfx-drift" : "vfx-fall"} ${3 + (i % 4)}s ease-in-out ${(i * 0.4) % 4}s infinite`,
        }});
      })}
    </div>
  );
}

// ── Field Mode onboarding ─────────────────────────────────────────
// Three pages that show the product with the festival's REAL lineup (no
// invented stats or placeholder art), then the festival list. No permission
// prompts here: name, Spotify and reminders are asked when the user opens
// Personalize (Home's setup notice, Me), each with one sentence of why.
// Acts with a reviewed portrait in the ledger come first, so the story shows
// faces, not initials (Jake, Nov 13: "need photos ... not initials"); then the
// top of the bill, then the running order. One act per name. `keep` filters the
// pool first, and acts with no day sort after timed ones.
function _onbHeadliners(n, keep = () => true) {
  const lineup = (typeof activeLineup === "function" ? activeLineup() : ARTISTS) || [];
  const face = a => (typeof getPermanentArtistImage === "function" && getPermanentArtistImage(a.name)) ? 1 : 0;
  const seen = new Set();
  return lineup.filter(keep)
    .sort((a, b) => ((a.day == null) - (b.day == null)) || (face(b) - face(a)) || (b.tier || 0) - (a.tier || 0) || (a.day - b.day) || (toNightMin(a.start) - toNightMin(b.start)))
    .filter(a => { const k = String(a.name || "").toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, n);
}

function OnbSchedulePreview() {
  // A schedule row needs a day to sort and print. A billed act the official
  // schedule never placed (CRSSD's day-null acts) is not an example of one.
  const rows = _onbHeadliners(4, a => a.day != null)
    .sort((a, b) => (a.day - b.day) || (toNightMin(a.start) - toNightMin(b.start)))
    .slice(0, 3);
  // The Lineup list row as it now looks: mono time, face, name over stage,
  // the circled add (filled on the first: on your plan).
  return (
    <div className="duo-card" style={{ padding: "6px 12px" }}>
      {rows.map((a, i) => {
        const st = STAGES.find(s => s.id === a.stage);
        const on = i === 0;
        return (
          <div key={a.id} className={`duo-lrow${on ? " plan" : ""}`} style={{ margin: "2px -4px", paddingLeft: 8 }}>
            <div className={`duo-data${on ? "" : " duo-ink2"}`} style={{ width: 72, flexShrink: 0, whiteSpace: "nowrap", fontSize: 13 }}>{fmt12(a.start)}</div>
            <DuoAvatar name={a.name} size={42} ring={on ? "on" : ""} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="duo-headline duo-name" style={{ fontWeight: 700 }}>{a.name}</div>
              <div style={{ font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)" }}>{FESTIVAL_CONFIG.dayDates?.[a.day]?.name || ""}{st ? ` · ${st.name}` : ""}</div>
            </div>
            <span className="duo-add" aria-hidden="true" {...(on ? { "aria-pressed": "true" } : {})} style={{ color: on ? "var(--on-acc)" : "var(--ink-2)" }}>
              <span style={on ? { background: "var(--acc)", boxShadow: "0 6px 16px -8px var(--acc-55)" } : undefined}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  {on ? <path d="M5 12.5 L10 17.5 L19 7"/> : <path d="M12 5 V19 M5 12 H19"/>}
                </svg>
              </span>
            </span>
          </div>
        );
      })}
      <PhotoCreditLink style={{ padding: 0 }} />
    </div>
  );
}

// The real hero-card renderer, so onboarding shows the card a user keeps. With
// none of their own photos yet, the act's ledger portrait stands in, on screen
// only (_renderHeroPreview), so the story never shows an empty black card. Its
// photographer is named on photo-credits.html.
function OnbCardPreview({ artists, count = 1 }) {
  const [cards, setCards] = React.useState({});
  React.useEffect(() => {
    let live = true; const made = [];
    (async () => {
      for (const [i, a] of artists.slice(0, count).entries()) {
        let c = null;
        try { c = typeof _renderHeroPreview === "function" ? await _renderHeroPreview(a) : typeof _renderHeroCard === "function" ? await _renderHeroCard(a) : null; } catch {}
        if (!live || !c) continue;
        const blob = await new Promise(r => c.toBlob(r, "image/png"));
        if (!live || !blob) continue;
        const u = URL.createObjectURL(blob);
        made.push(u);
        setCards(prev => ({ ...prev, [i]: { url: u } }));
      }
    })();
    return () => { live = false; made.forEach(u => { try { URL.revokeObjectURL(u); } catch {} }); };
  }, []);
  return (
    <div>
      <div className={count === 1 ? "onb-card" : "onb-fan"}>
      {artists.slice(0, count).map((a, i) => (
        <div key={a.id}>
          <div style={{ aspectRatio: "4 / 5", borderRadius: 14, overflow: "hidden", background: "var(--paper-2)" }}>
            {cards[i] && <img src={cards[i].url} alt={`${a.name} set card`} style={{ width: "100%", height: "100%", display: "block" }} />}
          </div>
        </div>
      ))}
      </div>
      <PhotoCreditLink />
    </div>
  );
}

// Editorial first page. The licensed crowd photograph supplies atmosphere;
// the artwork tile is non-personal so no artist likeness implies endorsement.
function OnbEditorialPlan({ heads }) {
  const lineup = (typeof activeLineup === "function" ? activeLineup() : ARTISTS) || [];
  const isCrssd = FESTIVAL_CONFIG.id === "crssd-fall-2026";
  const featured = isCrssd && lineup.find(a => a.id === "crssd-chris-lake-b2b-disclosure" && a.day === 2 && a.start === "20:30");
  const other = heads.find(a => a.day != null && a.start);
  const act = featured || other;
  const st = act && STAGES.find(s => s.id === act.stage);
  const day = act && FESTIVAL_CONFIG.dayDates?.[act.day]?.name;
  return (
    <div className="onb-editorial">
      <div className="onb-editorial-content">
        <div className="onb-editorial-kicker">01 / THE PLAN</div>
        <h1>Your night.<br/>Already<br/>taking shape.</h1>
        <p className="onb-editorial-sub">Find the set. Save it. Know exactly where to be.</p>
        {act && <div className="onb-editorial-hero">
          <div className="onb-editorial-art" aria-hidden="true"><span>LIVE<br/>SETS</span></div>
          <div className="onb-editorial-detail">
            <span className="onb-editorial-label">{day?.toUpperCase()}{st ? ` · ${st.name.toUpperCase()}` : ""}</span>
            <strong>{act.name}</strong>
            <span className="onb-editorial-time">{fmt12(act.start)}{act.end ? `–${fmt12(act.end)}` : ""}<br/>{FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name}</span>
            <span className="onb-editorial-save">+ SAVE SET</span>
          </div>
        </div>}
        <OnbSchedulePreview />
      </div>
    </div>
  );
}

// ── First-run scan (2026-11-11) ─────────────────────────────────────
// Jake: "The landing page for a new user should direct them directly to scan
// as 1st thing they do", photos and videos both. The first screen a new user
// sees offers to look through their library for every festival they have
// been to since 2010 (the same finder as Memories' "Scan past festivals").
// iOS asks for photo access only once, so one line of why comes first, and
// there is always a way past it. What happens next:
//   found                          → a count by festival year; "Add them to
//                                    Memories" imports on Memories' own card
//   none, denied, failed, skipped  → straight to "Where are you raving next?"
// The web has no library to read, so there the screen points to the iPhone
// app and goes on to the story.
const PLURSKY_APP_STORE_URL = "https://apps.apple.com/us/app/plursky-live/id6768888507";
function onbScanAvailable() {
  return !!(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.PhotoScan?.scan);
}
function _onbCount(n, one, many) { return `${n.toLocaleString()} ${n === 1 ? one : many}`; }
function _onbFoundLine(sum) {
  return [sum.photos ? _onbCount(sum.photos, "photo", "photos") : null,
          sum.videos ? _onbCount(sum.videos, "video", "videos") : null].filter(Boolean).join(" and ");
}

// The first screen's hero: the sun-over-the-crowd print Jacob picked from the
// Nano Banana concepts (2026-12-09, first-visit-A; generated for Plursky with
// Gemini, no festival's marks or photos). Decoration only (aria-hidden); the
// words below carry the meaning. The box keeps the art's 638:768 shape so
// nothing shifts when it loads.
function OnbScanArt() {
  return (
    <div aria-hidden="true" className="onb-sun">
      <img src="./first-visit-sun.webp" alt="" width="638" height="768" decoding="async" fetchpriority="high" />
    </div>
  );
}

// native: true runs the scan here; false (web) points to the app.
//   onFound(result)  something to import; Memories takes it from there
//   onNext()         nothing to show: go on (festival list; the story on web)
function OnbScanStep({ native, onFound, onNext }) {
  const [st, setSt] = React.useState(null); // null | { phase: "scanning", checked?, years? } | { phase: "found", result, sum }
  const stopped = React.useRef(false);
  React.useEffect(() => () => { stopped.current = true; }, []);
  const run = async () => {
    const PS = window.Capacitor?.Plugins?.PhotoScan;
    if (!PS?.scan || st) return;
    setSt({ phase: "scanning" });
    try {
      const access = await PS.requestAccess();
      if (stopped.current) return;
      const limited = access?.status === "limited";
      if (access?.status !== "authorized" && !limited) {
        window.plurskyToast?.("Photo access is off. You can scan any time from Memories.");
        onNext();
        return;
      }
      const res = await _pastScanFind(PS, (checked, years) => {
        if (stopped.current) throw new Error("skipped");
        setSt({ phase: "scanning", checked, years });
      });
      if (stopped.current) return;
      const sum = _pastScanSummary(res.found);
      if (!sum.total) { onNext(); return; }
      setSt({ phase: "found", result: { ...res, limited }, sum });
    } catch (err) {
      if (stopped.current) return;
      console.warn("[onboarding] past scan failed", err);
      onNext();
    }
  };
  const skip = () => { stopped.current = true; onNext(); };
  const found = st?.phase === "found" ? st : null;
  const scanning = st?.phase === "scanning";
  const shown = found ? found.sum.years.slice(0, 5) : [];
  const more = found ? found.sum.years.length - shown.length : 0;
  return (
    <div data-onb-scan={found ? "found" : scanning ? "scanning" : "ask"} style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      <div style={{ flex: 1, minHeight: 0, overflowY: found ? "auto" : "hidden", padding: found ? "8px 20px 0" : 0, display: "flex", flexDirection: "column", justifyContent: "center", animation: "fadeIn .2s" }}>
        {found ? (
          <div className="duo-card" style={{ padding: "6px 16px" }}>
            {shown.map((y, i) => (
              <div key={y.id} data-onb-scan-year={y.id} style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 52, borderTop: i ? "1px solid var(--line)" : "none" }}>
                <span className="duo-headline" style={{ flex: 1, minWidth: 0 }}>{y.name}</span>
                <span className="duo-data-s duo-ink2">{y.count.toLocaleString()}</span>
              </div>
            ))}
            {more > 0 && (
              <div style={{ minHeight: 44, display: "flex", alignItems: "center", borderTop: "1px solid var(--line)", font: "400 15px/1.33 var(--f-ui)", color: "var(--ink-2)" }}>
                {`and ${_onbCount(more, "more festival", "more festivals")}`}
              </div>
            )}
          </div>
        ) : <OnbScanArt />}
      </div>
      <div style={{ padding: "24px 20px 16px" }}>
        {found ? (
          <>
            <h1 style={{ margin: 0, font: "800 34px/1.15 var(--f-display)", letterSpacing: "-0.02em" }}>
              {found.sum.years.length > 1 ? `You were there ${found.sum.years.length} times.` : "You were there."}
            </h1>
            <p className="duo-body duo-ink2" style={{ margin: "10px 0 24px" }}>
              {`Found ${_onbFoundLine(found.sum)}. Plursky files each one under its festival and set.`}
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <FieldButton data-onb-scan-add onClick={() => onFound(found.result)}>Add them to Memories</FieldButton>
              <FieldButton data-onb-scan-skip kind="secondary" onClick={skip}>Not now</FieldButton>
            </div>
          </>
        ) : (
          <>
            <h1 style={{ margin: 0, font: "800 34px/1.15 var(--f-display)", letterSpacing: "-0.02em" }}>Find your festival memories.</h1>
            <p className="duo-body duo-ink2" style={{ margin: "10px 0 12px" }}>
              {native
                ? "Plursky looks through your photos and videos for every festival you’ve been to since 2010, and sorts them by set."
                : "The Plursky iPhone app looks through your photos and videos for every festival you’ve been to since 2010, and sorts them by set."}
            </p>
            {/* The one line of why, before iOS's one-time access prompt. */}
            <p role={scanning ? "status" : undefined} style={{ margin: "0 0 24px", fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>
              {scanning
                ? (st.years ? `Checked ${st.checked} of ${st.years} festival years…` : "Looking through your library…")
                : native
                  ? "Your iPhone will ask once for photo access. Only shots taken at a festival while it was on are added."
                  : "Scanning needs the app. The web keeps your plan and lineup."}
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {native ? (
                <FieldButton data-onb-scan-start onClick={run} disabled={scanning}>{scanning ? "Scanning…" : "Scan my photos and videos"}</FieldButton>
              ) : (
                <a data-onb-scan-app href={PLURSKY_APP_STORE_URL} target="_blank" rel="noopener" style={{
                  width: "100%", minHeight: 52, padding: "0 20px", boxSizing: "border-box",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: "var(--acc)", color: "var(--on-acc)", borderRadius: "var(--rad-sm)", textDecoration: "none",
                  boxShadow: "0 10px 28px -12px var(--acc-55)", font: "650 17px/1.3 var(--f-ui)", letterSpacing: "-0.01em",
                }}>Get the iPhone app</a>
              )}
              <FieldButton data-onb-scan-skip kind="secondary" onClick={skip}>{native ? "Skip for now" : "Continue on the web"}</FieldButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function OnboardingModal({ onDone, setState, state }) {
  // "scan" is the first screen (OnbScanStep), 0-2 are the story, 3 is the
  // festival list. Clamped: a double tap must never run past the last page
  // (the old wizard blanked that way).
  const native = React.useMemo(() => onbScanAvailable(), []);
  const [page, setPage] = React.useState("scan");
  const [q, setQ] = React.useState("");
  const heads = React.useMemo(() => _onbHeadliners(3), []);
  // Picking a festival here IS entering it. Both halves of that were broken:
  // a DIFFERENT festival reloaded without the landing sentinel, so the boot
  // after the reload saw a bare URL and routed to the chooser; and the SAME
  // festival called onDone() over a state whose tab was already "landing"
  // (a first launch has no deep link), so dismissing the modal revealed the
  // chooser too. Either way the user picked a festival and got asked again.
  // A visitor who arrived on a deep link (a /past/ page's "Open in Plursky",
  // a lineup or crew link) goes on to the screen the link named once they
  // finish, not to Today: finishing used to drop ?tab=past on the floor.
  // The past edition rides along even into another festival, since the Past
  // library is the same whichever festival is open. A shared artist stays
  // open only on the festival it was shared from: artist ids are per lineup.
  const arrivedAt = React.useRef(state && !["home", "landing"].includes(state.tab) ? state.tab : null);
  const arrivedEdition = React.useRef(state && state.tab === "past" ? state.pastEdition || null : null);
  const arrivedArtist = React.useRef(state ? state.artist || null : null);
  const finish = (festId, tab = arrivedAt.current || "home") => {
    try { localStorage.setItem("onboarded", ONBOARD_VERSION); } catch {}
    const asArrived = tab === (arrivedAt.current || "home");
    if (festId && festId !== FESTIVAL_CONFIG.id) {
      try { sessionStorage.setItem("plursky_landing_entered", festId); } catch {}
      setActiveFestivalAndReload(festId, { tab, edition: asArrived ? arrivedEdition.current : null });
      return;
    }
    setState(s => ({ ...s, tab, artist: asArrived ? arrivedArtist.current : null }));
    onDone();
  };
  // The scan found past festivals: Memories imports them (it takes the
  // result from the handoff on mount), staying on the festival already open.
  const addFound = (result) => {
    _pastScanHandoffSet(result);
    finish(null, "memories");
  };
  const PAGES = [
    { title: "Plan the night.", body: "Save the sets you want and see what’s on now, next and at every stage.", preview: <OnbSchedulePreview /> },
    { title: "Know what you caught.", body: "Your photos and clips land on the artist, stage and time they happened.", preview: <OnbCardPreview artists={heads} count={1} /> },
    { title: "Keep the weekend.", body: "Every set you catch becomes a card for your recap.", preview: <OnbCardPreview artists={heads} count={3} />,
      plus: "keeps the full weekend in 1080p — no watermark, cloud backup, offline maps." },
  ];
  const scanFirst = page === "scan";
  const story = typeof page === "number" && page < 3;
  const cur = PAGES[story ? page : 2];
  const term = q.trim();
  const now = Date.now();
  const upcoming = FESTIVALS_REGISTRY
    .filter(f => (f.config.endMs || 0) >= now)
    .sort((a, b) => (a.config.startMs || 0) - (b.config.startMs || 0));
  const list = upcoming.filter(f => !term || billedNameMatches(`${f.config.name} ${f.config.location}`, term));
  // The bottom button never offers a festival that has already ended (a
  // fresh install opens on the bundled default, which can be past): it
  // offers the soonest festival the list itself would let you enter.
  const openNow = !FESTIVAL_CONFIG.endMs || FESTIVAL_CONFIG.endMs >= now;
  const fallback = openNow ? null : upcoming.find(f => typeof landingCanEnter === "function"
    ? landingCanEnter(f, now, !!window._isPlusSub?.()) : f.available) || null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Welcome to Plursky" style={{
      position: "absolute", inset: 0, zIndex: 100, background: "var(--paper)", color: "var(--ink)",
      display: "flex", flexDirection: "column",
      paddingTop: "var(--top-pad, 0px)", paddingBottom: "env(safe-area-inset-bottom, 0px)",
      animation: "fadeIn .25s",
    }} className={page === 0 ? "onb-editorial-modal media-scope" : story ? `onb-story onb-story-${page} media-scope` : ""}>
      <div className={page === 0 ? "onb-editorial-top" : ""} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 52, padding: "0 8px 0 20px" }}>
        <span className={story ? "duo-data-s duo-ink2" : "duo-label duo-ink3"}>{scanFirst ? "Welcome" : story ? (page === 0 ? "PLURSKY / FIELD MODE" : `${page + 1} / 3`) : "Almost there"}</span>
        {story && <button onClick={() => setPage(3)} style={{ ...fieldIconBtn, width: "auto", padding: "0 12px", color: "var(--text-2)", fontSize: 15, fontWeight: 500 }}>Skip</button>}
      </div>
      {scanFirst ? (
        <OnbScanStep native={native} onFound={addFound} onNext={() => setPage(native ? 3 : 0)} />
      ) : story ? page === 0 ? (
        <div className="onb-editorial-page">
          <OnbEditorialPlan heads={heads} />
          <div className="onb-editorial-bottom">
            <div className="onb-editorial-rule" />
            <p>Build your own route through the weekend.</p>
            <button onClick={() => setPage(1)} className="onb-editorial-continue">Continue <span aria-hidden="true">→</span></button>
            <div className="onb-editorial-dots" aria-label="Page 1 of 3"><i/><i/><i/></div>
          </div>
        </div>
      ) : (
        <>
          <div key={page} style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "8px 20px 0", display: "flex", flexDirection: "column", justifyContent: "center", animation: "fadeIn .2s" }}>
            {cur.preview}
          </div>
          <div style={{ padding: "24px 20px 16px" }}>
            <h1 style={{ margin: 0, font: "800 34px/1.15 var(--f-display)", letterSpacing: "-0.02em" }}>{cur.title}</h1>
            <p className="duo-body duo-ink2" style={{ margin: cur.plus ? "10px 0 12px" : "10px 0 24px" }}>{cur.body}</p>
            {/* One line, no price and no button: the free app is complete, this
                only says what Plursky+ adds. */}
            {cur.plus && (
              <p style={{ margin: "0 0 24px", fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>
                <span style={{ color: "var(--acc-ink)", fontWeight: 650 }}>Plursky+</span> {cur.plus}
              </p>
            )}
            <FieldButton onClick={() => setPage(p => Math.min(p + 1, 3))}>{page < 2 ? "Continue" : "Choose your festival"}</FieldButton>
          </div>
        </>
      ) : (
        <>
          <div style={{ padding: "0 20px 8px" }}>
            <h1 className="duo-title" style={{ margin: "0 0 12px" }}>Where are you raving next?</h1>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search festivals" aria-label="Search festivals" className="duo-input" style={{ padding: "0 16px" }} />
          </div>
          <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "0 20px" }}>
            {list.map(f => {
              const isActive = f.config.id === FESTIVAL_CONFIG.id;
              // Same entitlement policy as the landing and the switcher: a
              // Plus subscriber reinstalling the app can still pick the
              // early-access festival they paid for. It does NOT open the
              // offer sheet for everyone else — a paywall inside first-run is
              // a product call Jake has not made, and the free app is meant to
              // feel complete. The row says what it needs instead.
              const locked = typeof landingCanEnter === "function"
                ? !landingCanEnter(f, Date.now(), !!window._isPlusSub?.())
                : !f.available;
              return (
                <button key={f.config.id} disabled={locked} onClick={() => finish(f.config.id)} style={{
                  width: "100%", display: "flex", alignItems: "center", gap: 12, minHeight: 72, padding: "8px 0",
                  background: "transparent", border: "none", borderBottom: "1px solid var(--line)",
                  color: "var(--ink)", textAlign: "left", fontFamily: "inherit",
                  cursor: locked ? "default" : "pointer", opacity: locked ? 0.55 : 1,
                }}>
                  <FestivalThumb entry={f} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="duo-headline">{f.config.name}</div>
                    <div style={{ font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)" }}>{f.config.location} · {f.config.dates}</div>
                    {(isActive || locked) && (
                      <div style={{ marginTop: 2, font: "650 13px/1.385 var(--f-ui)", color: isActive ? "var(--acc-ink)" : "var(--ink-2)" }}>
                        {isActive ? "Selected" : f.previewOnly ? (locked ? "Early access · Plursky+" : "Early access") : "Soon"}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
            {!list.length && <p style={{ padding: "24px 0", fontSize: 15, lineHeight: "21px", color: "var(--text-2)" }}>No festival by that name yet.</p>}
          </div>
          <div style={{ padding: "12px 20px 16px" }}>
            <FieldButton onClick={() => finish(fallback ? fallback.config.id : null)}>Continue with {fallback ? (fallback.config.shortName || fallback.config.name) : (FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name)}</FieldButton>
          </div>
        </>
      )}
    </div>
  );
}

// Quick name: "What should Plursky call you?", asked once, on the first
// thing that needs who you are (a first crew join), never in onboarding and
// never just for opening a tab. Me's "Add your name" opens the same sheet as
// an edit. It writes the same local name every other door reads
// (plurskySetLocalName); no account, no server. Closing the unasked-for ask
// is a skip, remembered (plurskySkipQuickName) so it never nags; closing an
// edit just closes.
function QuickNameSheet({ onDone, edit = false }) {
  const [name, setName] = React.useState(() => (edit && plurskyLocalName()) || "");
  const ok = !!name.trim();
  const save = () => { if (!ok) return; onDone(plurskySetLocalName(name.trim().slice(0, 20))); };
  const skip = () => { if (!edit) plurskySkipQuickName(); onDone(null); };
  return (
    <FieldSheet title="What should Plursky call you?" onClose={skip}>
      <div data-quick-name>
        <p style={{ margin: "2px 0 14px", fontSize: 15, lineHeight: "21px", color: "var(--text-2)" }}>
          Your crew sees this name next to your picks. No account needed.
        </p>
        <input data-quick-name-input value={name} onChange={e => setName(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") save(); }}
          aria-label="Your name" placeholder="First name" autoComplete="given-name" autoFocus maxLength={20} style={{
            width: "100%", height: 48, borderRadius: 14, border: "none", background: "var(--paper-2)",
            color: "var(--ink)", padding: "0 16px", fontSize: 17, outline: "none", fontFamily: "inherit",
          }} />
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
          <FieldButton data-quick-name-save onClick={save} disabled={!ok}>Save</FieldButton>
          <FieldButton data-quick-name-skip kind="secondary" onClick={skip}>Not now</FieldButton>
        </div>
      </div>
    </FieldSheet>
  );
}

// Personalize: name, Spotify and reminders, each asked with one sentence of
// why, only when the user opens it. Closing saves the name.
function PersonalizeSheet({ state, onClose }) {
  const [name, setName] = React.useState(plurskyLocalName);
  const { supported: notifSupported, perm: notifPerm, enable: enableNotifs } = useNotifications();
  const save = () => {
    try {
      if (name.trim()) {
        localStorage.setItem("user_name", name.trim());
        localStorage.setItem("plursky_display_name", name.trim());
      }
    } catch {}
    // Screens that are already mounted (Me) hold the name in state; tell them.
    if (name.trim()) window.dispatchEvent(new CustomEvent("plursky:display-name", { detail: name.trim() }));
    onClose();
  };
  const title = { fontSize: 17, lineHeight: "22px", fontWeight: 600 };
  const why = { margin: "2px 0 12px", fontSize: 15, lineHeight: "21px", color: "var(--text-2)" };
  const rule = <div style={{ height: 1, background: "var(--line)", margin: "20px 0" }} />;
  const done = (text) => <div style={{ fontSize: 15, lineHeight: "20px", fontWeight: 600, color: "var(--signal-ink)" }}>✓ {text}</div>;
  return (
    <FieldSheet title="Personalize Plursky" onClose={save}>
      <label htmlFor="plursky-name" style={{ display: "block", ...title }}>Your name</label>
      <p style={why}>Shown on your Me tab.</p>
      <input id="plursky-name" value={name} onChange={e => setName(e.target.value)} placeholder="What should we call you?" autoComplete="nickname" style={{
        width: "100%", height: 44, borderRadius: 14, border: "none", background: "var(--paper-2)",
        color: "var(--ink)", padding: "0 16px", fontSize: 16, outline: "none", fontFamily: "inherit",
      }} />
      {rule}
      <div style={title}>Set reminders</div>
      <p style={why}>{notifSupported ? "A heads-up 15 minutes before each saved set starts." : "This browser can’t send notifications. You can still set alarms from the Lineup."}</p>
      {notifSupported && (notifPerm === "granted" ? done("On") : <FieldButton kind="secondary" onClick={() => enableNotifs()}>Turn on reminders</FieldButton>)}
      <FieldButton onClick={save} style={{ marginTop: 24 }}>Done</FieldButton>
    </FieldSheet>
  );
}

const _FID = FESTIVAL_CONFIG.id;
const _SAVED_KEY = `${_FID}_saved_v1`;

// ── Global command-palette search ────────────────────────────
// Searches all ~200 artists by name, stage, genre, or day keyword.
// Lives in App so it overlays any tab without prop-drilling.
// `saved` is a REQUIRED prop, not an optional nicety. The empty-query branch
// below renders the user's lineup, and it read a bare `state` that has never
// existed in this scope — so opening search threw "ReferenceError: state is
// not defined" and blanked the whole app, every time, for every user.
// Defaulted to [] so a future call site that forgets it degrades to "no
// lineup yet" instead of taking the app down again.
function SearchModal({ onClose, onSelectArtist, saved = [] }) {
  const [q, setQ] = React.useState("");
  const inputRef = React.useRef(null);

  React.useEffect(() => { setTimeout(() => inputRef.current?.focus(), 60); }, []);

  // Global Escape — previously only the input's onKeyDown listened, so once
  // focus left the input (e.g. user scrolled the result list or tapped a
  // chip) Escape became a dead key and the modal got stuck open. Listening
  // on document fixes that.
  useEscapeToClose(onClose);

  const query = q.trim().toLowerCase();
  // This festival's own days: Lost Lands runs Wednesday to Sunday, so its day 1
  // is not a Friday. Two weekends share a weekday, so one word can mean both.
  const dayName = n => String(FESTIVAL_CONFIG.dayDates?.[n]?.name || "").split(/[ ,]/)[0];
  const weekdays = DAYS.map(d => ({ n: d.n, name: dayName(d.n) })).filter(d => /day$/i.test(d.name));
  const dayHits = weekdays.filter(d => [d.name.toLowerCase(), d.name.slice(0, 3).toLowerCase(), `day ${d.n}`].includes(query)).map(d => d.n);

  const results = query.length === 0 ? [] : activeLineup().filter(a => {
    if (dayHits.length) return dayHits.includes(a.day);
    const stage = STAGES.find(s => s.id === a.stage);
    return (
      billedNameMatches(a.name, query) ||
      billedNameMatches(a.genre, query) ||
      billedNameMatches(stage?.name, query) ||
      (stage?.short || "").toLowerCase().includes(query) || (stage?.code || "").toLowerCase().includes(query) ||
      (stage?.vibe || "").toLowerCase().includes(query) ||
      (["legend","legendary","sunrise","b2b"].includes(query) && isLegendary(a))
    );
  }).sort((a, b) => {
    const aStart = billedNameRank(a.name, query) >= 80;
    const bStart = billedNameRank(b.name, query) >= 80;
    if (aStart !== bStart) return aStart ? -1 : 1;
    if (a.day !== b.day) return a.day - b.day;
    return toNightMin(a.start) - toNightMin(b.start);
  });

  const QUICK = [
    { label: "★ Legendary / B2B", q: "legendary" },
    { label: "Sunrise sets",       q: "sunrise"   },
    ...STAGES.filter(s => s.id === FESTIVAL_CONFIG.mainStageId).map(s => ({ label: s.name, q: s.name.toLowerCase() })),
    { label: "Tech House",         q: "tech house"},
    { label: "Techno",             q: "techno"    },
    { label: "Trance",             q: "trance"    },
    ...[...new Set(weekdays.map(d => d.name))].map(name => ({ label: name, q: name.toLowerCase() })),
  ];

  // Big names with a reviewed photo, for a search that has not started yet.
  const faces = useBigNames(6) || [];

  return (
    <div data-search style={{
      position: "fixed", inset: 0, zIndex: 80, background: "var(--paper)",
      display: "flex", flexDirection: "column",
      animation: "slideUp 0.2s ease-out",
    }}>
      {/* Input row */}
      <div style={{
        display: "flex", alignItems: "center", gap: 10,
        padding: "14px 16px 12px",
        borderBottom: "1px solid var(--line)",
        paddingTop: "calc(14px + env(safe-area-inset-top, 0px))",
      }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="2.2" strokeLinecap="round">
          <circle cx="11" cy="11" r="7"/><path d="M21 21 L16.65 16.65"/>
        </svg>
        <input
          ref={inputRef}
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Artist, stage, genre, day…"
          style={{
            flex: 1, background: "transparent", border: "none", outline: "none",
            fontFamily: "Geist, sans-serif", fontSize: 18, color: "var(--ink)",
          }}
          onKeyDown={e => {
            if (e.key === "Escape") onClose();
            if (e.key === "Enter" && results[0]) { onSelectArtist(results[0].id); onClose(); }
          }}
        />
        {q && (
          <button onClick={() => setQ("")} className="hit" style={{
            background: "var(--paper-2)", border: "none", borderRadius: 99,
            width: 20, height: 20, color: "var(--muted)", fontSize: 13,
            cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
          }} aria-label="Clear">×</button>
        )}
        <button onClick={onClose} className="hit" style={{
          background: "transparent", border: "none", color: "var(--ember-ink)",
          fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.1, fontWeight: 700,
          cursor: "pointer", whiteSpace: "nowrap",
        }}>CLOSE</button>
      </div>

      {/* Results / suggestions */}
      <div style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
        {query.length === 0 ? (
          <div style={{ padding: "14px 16px" }}>
            <div className="mono" style={{ fontSize: 9, letterSpacing: 1.5, color: "var(--muted)", marginBottom: 10 }}>QUICK SEARCH</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 18 }}>
              {QUICK.map((t, qi) => (
                <button key={t.label} onClick={() => setQ(t.q)} style={{
                  background: "var(--paper-2)", border: "1px solid var(--line-2)",
                  borderRadius: 999, minHeight: 36, padding: "6px 14px", cursor: "pointer",
                  fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1, color: "var(--ink)",
                  fontWeight: 600, transition: "background 0.12s, border-color 0.12s",
                  animation: `springIn 0.3s ease-out ${qi * 25}ms both`,
                }}>{t.label}</button>
              ))}
            </div>
            {saved.length > 0 && (
              <>
                <div className="mono" style={{ fontSize: 9, letterSpacing: 1.5, color: "var(--muted)", marginBottom: 8 }}>
                  YOUR LINEUP · {saved.length} SETS
                </div>
                {saved.slice(0, 6).map(id => {
                  const a = ARTISTS.find(x => x.id === id);
                  if (!a) return null;
                  const st = STAGES.find(s => s.id === a.stage);
                  return (
                    <button key={a.id} onClick={() => { onSelectArtist(a.id); onClose(); }} style={{
                      display: "flex", gap: 12, padding: "9px 0", width: "100%", minHeight: 60,
                      border: "none", borderBottom: "1px solid var(--line)", background: "transparent",
                      cursor: "pointer", textAlign: "left", alignItems: "center",
                    }}>
                      <DuoAvatar name={a.name} size={42} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="serif" style={{ fontSize: 16, lineHeight: 1.1, color: "var(--ink)" }}>{a.name}</div>
                        <div className="mono" style={{ fontSize: 9, letterSpacing: 0.8, color: "var(--muted)", marginTop: 2 }}>
                          {st?.short} · DAY {a.day} · {setTimeLabel(a)}
                        </div>
                      </div>
                      <span style={{ fontSize: 10, color: "var(--ember-ink)" }}>★</span>
                    </button>
                  );
                })}
                {saved.length > 6 && (
                  <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--muted)", padding: "8px 0", textAlign: "center" }}>
                    +{saved.length - 6} MORE
                  </div>
                )}
              </>
            )}
            {faces.length >= 3 && (
              <section data-search-faces aria-labelledby="search-faces-h" style={{ marginTop: saved.length ? 22 : 0 }}>
                <h2 id="search-faces-h" className="duo-title" style={{ margin: "0 0 10px", fontSize: 20 }}>Big names here</h2>
                <div className="vx-grid3">
                  {faces.slice(0, faces.length - faces.length % 3).map(a => <VxFaceTile key={a.id} name={a.name} sub={bigNameGenre(a)} onClick={() => { onSelectArtist(a.id); onClose(); }} />)}
                </div>
              </section>
            )}
          </div>
        ) : results.length === 0 ? (
          <div style={{ padding: 48, textAlign: "center" }}>
            <div style={{ fontSize: 32, opacity: 0.3, marginBottom: 8 }}>🔍</div>
            <div className="serif" style={{ fontSize: 22, color: "var(--muted)", fontStyle: "italic" }}>No results</div>
            <div className="mono" style={{ fontSize: 10, letterSpacing: 1.2, color: "var(--muted)", marginTop: 6 }}>TRY A STAGE NAME, GENRE, OR DAY</div>
          </div>
        ) : (
          <>
            <div className="mono" style={{ padding: "10px 16px 4px", fontSize: 9, letterSpacing: 1.5, color: "var(--muted)" }}>
              {results.length} RESULT{results.length !== 1 ? "S" : ""}
            </div>
            {results.map((a, ri) => {
              // stage is null when a lineup is published before stage assignments
              // (Escape Halloween 2026, III Points 2026). See UNPLACED_STAGE in data.jsx.
              const stage = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE);
              const leg = isLegendary(a);
              return (
                <button key={a.id} onClick={() => { onSelectArtist(a.id); onClose(); }} style={{
                  display: "flex", gap: 12, padding: "10px 16px",
                  width: "100%",
                  background: "transparent", cursor: "pointer", textAlign: "left",
                  alignItems: "center", border: "none", borderBottom: "1px solid var(--line)",
                  animation: ri < 12 ? `springIn 0.3s ease-out ${ri * 30}ms both` : undefined,
                }}>
                  <DuoAvatar name={a.name} size={44} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
                      <span className="serif" style={{ fontSize: 20, lineHeight: 1.05, letterSpacing: -0.2 }}>{a.name}</span>
                      {leg && <span className="mono" style={{ fontSize: 8, letterSpacing: 1, color: "var(--signal-ink)", fontWeight: 800 }}>★ DON'T MISS</span>}
                    </div>
                    <div style={{ display: "flex", gap: 5, marginTop: 2, alignItems: "center" }}>
                      <span style={{ width: 6, height: 6, borderRadius: 6, background: "var(--text-3)", flexShrink: 0 }}/>
                      <span className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--text-2)", fontWeight: 600, textTransform: "uppercase" }}>{stage.short}</span>
                      <span style={{ color: "var(--muted)" }}>·</span>
                      <span className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--muted)" }}>{dayName(a.day).slice(0, 3).toUpperCase()} {setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : <>{fmt12(a.start)}–{fmt12(a.end)}</>}</span>
                      <span style={{ color: "var(--muted)" }}>·</span>
                      <span className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--muted)", textTransform: "uppercase" }}>{a.genre}</span>
                    </div>
                  </div>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 18 L15 12 L9 6"/>
                  </svg>
                </button>
              );
            })}
          </>
        )}
        <PhotoCreditLink />
      </div>
    </div>
  );
}

// ── Lightweight global toast (anyone can call window.plurskyToast) ──
// Used by save/unsave heart-tap and other quick confirmations.
// The toast sits above EVERY layer: a share failure is reported while the
// MomentLightbox (zIndex 200) is open, and at 95 the message was drawn behind
// it, so the person saw "Preparing…" end with nothing. The highest modal
// layer is the 10000 scrim; scripts/test-toast-over-modals.mjs fails if any
// fixed layer in the .jsx sources reaches this value.
const TOAST_LAYER_Z = 10100;
// An error toast stays long enough to read. The 1600 ms default suits a
// quick "Saved"; a two-line failure ("The share card took too long to make.
// Try again.") at 320 px was gone before it could be read. Callers mark a
// failure with { error: true }; an explicit duration still wins.
const TOAST_ERROR_MS = 6000;
function ToastHost() {
  const [msg, setMsg] = React.useState(null);
  // Deferred toasts (nudges, not results) wait here while another toast is on
  // screen instead of replacing it. Every toast used to replace the current
  // one at once, and the one-time cloud nudge landed ~80 ms after an import
  // result ("Imported 1 · 1 failed"), wiping it before anyone could read it.
  const queue = React.useRef([]), showing = React.useRef(false);
  React.useEffect(() => {
    // window.plurskyToast(text, opts?) — opts: { actionLabel, onAction, duration, defer, error }.
    // Text-only calls keep the old 1600ms quick-confirm behaviour; passing an
    // action turns it into an actionable toast (e.g. a 3s UNDO). `defer`
    // queues the toast behind whatever is showing.
    window.plurskyToast = (text, opts = {}) => {
      if (opts.defer && showing.current) { queue.current.push({ text, ...opts }); return; }
      showing.current = true;
      // A fresh id re-keys the pill, which restarts its fade-in.
      setMsg({ text, id: Date.now() + Math.random(), ...opts });
      try { navigator.vibrate?.(15); } catch {}
    };
    return () => { delete window.plurskyToast; };
  }, []);
  React.useEffect(() => {
    if (!msg) {
      const next = queue.current.shift();
      if (next) { showing.current = true; setMsg({ ...next, id: Date.now() + Math.random() }); }
      else showing.current = false;
      return;
    }
    const t = setTimeout(() => setMsg(null), msg.duration || (msg.error ? TOAST_ERROR_MS : 1600));
    return () => clearTimeout(t);
  }, [msg?.id]);
  if (!msg) return null;
  const hasAction = msg.actionLabel && typeof msg.onAction === "function";
  return (
    <div style={{
      position: "absolute", left: 0, right: 0, bottom: "calc(70px + max(10px, env(safe-area-inset-bottom, 0px)))", zIndex: TOAST_LAYER_Z,
      display: "flex", justifyContent: "center", pointerEvents: "none", padding: "0 16px",
    }}>
      {/* Board toast: an elevated card in SF that WRAPS. The old one-line
          pill ellipsised every long message ("No photos received — pick a
          few at a time; if they're in iCloud…" lost its instruction). */}
      <div key={msg.id} role="status" aria-live="polite" style={{
        background: "var(--s1)", color: "var(--ink)",
        padding: hasAction ? "6px 6px 6px 16px" : "11px 16px", borderRadius: "var(--rad-md)",
        font: "500 14px/1.36 var(--f-ui)",
        boxShadow: "var(--e2)",
        animation: "fadeIn .15s", display: "flex", alignItems: "center", gap: 12, maxWidth: 440,
        pointerEvents: hasAction ? "auto" : "none",
      }}>
        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{msg.text}</span>
        {hasAction && (
          <button onClick={() => { try { msg.onAction(); } catch {} setMsg(null); }} className="duo-link" style={{
            flexShrink: 0, padding: "0 10px",
          }}>{msg.actionLabel}</button>
        )}
      </div>
    </div>
  );
}

// ── "Starts in 5 min" (board M35) ────────────────────────────────────────
// While Plursky is open on the night, a saved set about to start says so on
// whatever screen you are on. No permission needed, unlike the push reminder.
const SET_SOON_MIN = 5;
const _setSoonSaid = new Set();
// The saved sets starting within SET_SOON_MIN, not said yet. Same rules as
// scheduleReminders: the weekend you are on, and your arrival time on a split.
function savedSetsStartingSoon(savedIds, now = Date.now()) {
  // A 5-minute push reminder already says exactly this.
  let pushed = [];
  try { pushed = JSON.parse(localStorage.getItem(_REMINDERS_KEY) || "[]").filter(p => p?.leadMin === SET_SOON_MIN).map(p => p.id); } catch {}
  return activeLineup(savedIds).filter(a => savedIds.includes(a.id) && !_setSoonSaid.has(a.id) && !pushed.includes(a.id)).map(a => {
    if (setTimeStatus(a) !== "confirmed") return null;
    const w = attendWindow(a, undefined, savedIds), late = !!w?.partial;
    const at = _artistStartMs(late ? { ...a, start: w.start } : a), min = at ? Math.ceil((at - now) / 60000) : 0;
    return min > 0 && min <= SET_SOON_MIN ? { a, min, late } : null;
  }).filter(Boolean);
}
function useSetSoonNotice(state, setState) {
  const saved = state.saved.join(",");
  React.useEffect(() => {
    // Today's own card is already counting down to it.
    if ((state.tab === "home" || state.tab === "landing") && !state.artist) return;
    const tick = () => {
      if (document.visibilityState === "hidden" || typeof window.plurskyToast !== "function") return;
      const soon = savedSetsStartingSoon(saved ? saved.split(",") : []);
      if (!soon.length) return;
      soon.forEach(x => _setSoonSaid.add(x.a.id));
      const { a, min, late } = soon[0], stage = STAGES.find(s => s.id === a.stage)?.name;
      window.plurskyToast(soon.length > 1
        ? `${soon.map(x => x.a.name).join(" and ")} start within ${Math.max(...soon.map(x => x.min))} min`
        : `${a.name} ${late ? "is your next stop" : "starts"} in ${min} min${stage ? ` · ${stage}` : ""}`, {
        duration: 12000, defer: true, actionLabel: soon.length > 1 ? "My plan" : "View",
        onAction: () => soon.length > 1
          ? setState(s => ({ ...s, tab: "home", artist: null }))
          : setState(s => ({ ...s, artist: a.id })),
      });
    };
    tick();
    const t = setInterval(tick, 20000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [saved, state.tab, state.artist, setState]);
}

// ── Screen links (v687) ──────────────────────────────────────────────────
// Every screen has its own address, so Back, refresh and a copied link all
// land where you were. The URL is written FROM state (App's effect below),
// never the other way round, so the 58 places that call setState({ tab })
// need no change.
//
// Address shape: General Home is the bare path; anything inside a festival is
// ?f=<festival>&tab=<tab>[&artist=<id>][&edition=<id>]. ?f= is always there
// inside a festival because an address without it is ambiguous once you have
// switched festivals: the boot would open it in whichever festival is active.
//
// Our own entries carry { plk: n } in history.state, and the addresses we
// wrote are kept per browser tab in sessionStorage, so an in-app "back" (the
// lineup/map back pills, closing an artist) can step BACK through history
// rather than stacking a new entry on top of the one it came from.
const _PLK_NAV_KEY = "plursky_nav_v1";
// Params the router owns. Anything else in the address (a survey code, utm
// tags) is carried through untouched.
const _PLK_ROUTE_PARAMS = ["f", "festival", "tab", "artist", "edition", "stage", "day", "lineup", "from", "crew"];
// Tabs that may be named in an address: the boot parser's list.
const _PLK_LINK_TABS = ["home","map","lineup","spotify","me","memories","past","artists","recap"];
function _plkNavRead() {
  try { const a = JSON.parse(sessionStorage.getItem(_PLK_NAV_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch { return []; }
}
function _plkNavWrite(a) {
  try { sessionStorage.setItem(_PLK_NAV_KEY, JSON.stringify(a.slice(-60))); } catch {}
}
function _plkNavIdx() {
  const n = window.history.state && window.history.state.plk;
  return Number.isInteger(n) && n >= 0 ? n : null;
}
function _plkHere() {
  return window.location.pathname + window.location.search;
}
// The address for a state. `keep` is the current query, so params the router
// does not own survive.
function plurskyScreenUrl(s, keep) {
  const q = new URLSearchParams(keep != null ? keep : window.location.search);
  for (const k of _PLK_ROUTE_PARAMS) q.delete(k);
  if (s && s.tab && s.tab !== "landing") {
    const fid = (typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG && FESTIVAL_CONFIG.id) || "";
    if (fid) q.set("f", fid);
    // A tab the boot cannot reopen is written as the festival's Today, so a
    // refresh lands somewhere real. Every tab is on the list today: one left off
    // shares Today's address, so opening it can read as a step back to Today.
    const tab = _PLK_LINK_TABS.includes(s.tab) ? s.tab : "home";
    if (tab !== "home") q.set("tab", tab);
    if (tab === "past" && s.pastEdition) q.set("edition", s.pastEdition);
    if (s.artist) q.set("artist", s.artist);
  }
  const qs = q.toString();
  return window.location.pathname + (qs ? "?" + qs : "");
}
function _plkNavReplace(url) {
  if (window.__plkReloading) return;
  let idx = _plkNavIdx();
  let a = _plkNavRead();
  // An entry we did not write (a typed address, a link from another site)
  // starts a fresh list: what sessionStorage remembers from earlier in this
  // tab is not what sits behind this entry, and stepping "back" on its word
  // could leave Plursky.
  if (idx == null) { a = []; idx = 0; }
  a.length = Math.min(a.length, idx + 1);
  a[idx] = url;
  _plkNavWrite(a);
  try { window.history.replaceState({ ...(window.history.state || {}), plk: idx }, "", url); } catch {}
}
function _plkNavPush(url) {
  if (window.__plkReloading) return;
  let idx = _plkNavIdx();
  let a = _plkNavRead();
  if (idx == null) {
    // Same as a replace: this entry starts the list, and is marked as ours.
    a = [_plkHere()]; idx = 0;
    try { window.history.replaceState({ ...(window.history.state || {}), plk: 0 }, "", _plkHere()); } catch {}
  }
  const next = idx + 1;
  a.length = next;
  a[next] = url;
  _plkNavWrite(a);
  try { window.history.pushState({ plk: next }, "", url); } catch {}
}
// Used by setActiveFestivalAndReload (data.jsx) so a festival switch leaves
// the screen you came from one Back away.
window.plurskyNavPush = _plkNavPush;
window.plurskyScreenUrl = plurskyScreenUrl;
// Moves the address to `url`: a step back when `url` is the entry right
// behind this one (so in-app back and browser Back agree), a replace when
// `replace` is set, otherwise a new entry.
function plurskyNavTo(url, replace) {
  if (window.__plkReloading || url === _plkHere()) return;
  const idx = _plkNavIdx();
  const a = _plkNavRead();
  if (idx != null && idx > 0 && a[idx - 1] === url && a[idx] === _plkHere()) {
    try { window.history.back(); return; } catch {}
  }
  if (replace) _plkNavReplace(url); else _plkNavPush(url);
}

// The in-app Back list after the browser moved to a screen: a step back uses up
// its last entry, any other jump starts it over.
function _navStackAfter(stack, tab, artist) {
  const last = stack[stack.length - 1];
  return last && last.tab === tab && (last.artist || null) === artist ? stack.slice(0, -1) : [];
}

function App() {
  // First-time visitors get the welcome wizard auto-fired (hybrid C):
  // the wizard collects name + offers Spotify/notifications, but every
  // step is skippable and the empty-state nudges on Home pick up the rest
  // for anyone who skips through.
  const [showOnboarding, setShowOnboarding] = React.useState(() => {
    try {
      return localStorage.getItem("onboarded") !== ONBOARD_VERSION;
    }
    catch { return false; }
  });
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [personalizeOpen, setPersonalizeOpen] = React.useState(false);
  // The quick-name ask. Callers await window.plurskyAskQuickName(), which
  // resolves with the saved name or null on a skip. A layout effect, so it is
  // in place before any screen's mount effect (Me asks on mount).
  const [quickNameOpen, setQuickNameOpen] = React.useState(false);
  // "edit": opened from a tap on Add your name, so closing it is not a skip
  // and the field starts with the current name.
  const [quickNameEdit, setQuickNameEdit] = React.useState(false);
  const quickNameWaiters = React.useRef([]);
  React.useLayoutEffect(() => {
    window.plurskyAskQuickName = () => {
      if (!plurskyQuickNameDue()) return Promise.resolve(plurskyLocalName() || null);
      return new Promise(resolve => { quickNameWaiters.current.push(resolve); setQuickNameEdit(false); setQuickNameOpen(true); });
    };
    window.plurskyEditName = () => new Promise(resolve => { quickNameWaiters.current.push(resolve); setQuickNameEdit(true); setQuickNameOpen(true); });
    return () => { delete window.plurskyAskQuickName; delete window.plurskyEditName; };
  }, []);
  const quickNameDone = (name) => {
    setQuickNameOpen(false);
    quickNameWaiters.current.splice(0).forEach(resolve => resolve(name));
  };
  // True while any full-screen overlay is mounted. The search FAB below hides
  // rather than trying to out-stack it — see useDeclareModal in chrome.jsx.
  const modalOpen = useModalOpen();
  React.useEffect(() => {
    window.plurskyOpenOnboarding = () => setShowOnboarding(true);
    window.plurskyOpenPersonalize = () => setPersonalizeOpen(true);
    window.plurskyOpenSearch = () => setSearchOpen(true);
    return () => { delete window.plurskyOpenOnboarding; delete window.plurskyOpenPersonalize; delete window.plurskyOpenSearch; };
  }, []);
  // Drain the outbox (queued crew messages from offline moments) on mount,
  // on reconnect, and every 30s. Idempotent — safe to call once at startup.
  React.useEffect(() => {
    try { sbOutboxInit?.(); } catch {}
  }, []);
  // Native Spotify OAuth handoff (v196). When the user finishes the
  // SafariViewController flow, the appUrlOpen listener in spotify.jsx
  // exchanges the code for a token and dispatches this event. Mirror it
  // into React state so the UI flips from "Connect Spotify" to "Connected"
  // without requiring a page reload.
  React.useEffect(() => {
    const onConnect = (e) => {
      if (e?.detail?.ok) {
        setState(s => ({
          ...s,
          spotifyConnected: true,
          spotifyProfile: (typeof getSpotifyProfileSync === "function" ? getSpotifyProfileSync() : null),
        }));
      }
    };
    window.addEventListener("plursky-spotify-connect", onConnect);
    return () => window.removeEventListener("plursky-spotify-connect", onConnect);
  }, []);
  const { perm: notifPerm, showLocal } = useNotifications();
  const [state, setStateRaw] = React.useState(() => {
    let saved;
    try {
      const raw = localStorage.getItem(_SAVED_KEY);
      saved = raw ? JSON.parse(raw) : null;
    } catch {}

    // Parse deep-link params: ?artist=ID, ?tab=map, ?stage=kinetic, ?day=1, ?lineup=k9,k11,c5
    const rawSearch = window.location.search || (window.location.hash?.startsWith("#?") ? window.location.hash.slice(1) : "");
    const params = new URLSearchParams(rawSearch);

    // ?f=<festival-id> (alias ?festival=) — the crawlable /f/<id>/ stubs link
    // here so a visitor lands on the festival they were just reading about.
    //
    // Guarded deliberately, because the naive version RELOADS FOREVER:
    // getActiveFestivalId() only honours a stored id when that festival is
    // `available`, so writing a GATED id and reloading leaves the active
    // festival unchanged while ?f= is still in the URL — and the next boot
    // switches again, forever. Four of seven registry entries are gated, so
    // this is the common case, not the edge case. Hence:
    //   1. only switch when the festival would actually stick — the same rule
    //      FestivalSwitcher applies (available, or previewOnly for Plus),
    //   2. only when it differs from the festival already active,
    //   3. strip the param BEFORE reloading, so even if 1 or 2 ever regress a
    //      reload cannot re-trigger this.
    const dlFest = params.get("f") || params.get("festival");
    // Set when this load is on its way OUT via a festival switch. location
    // .reload() does NOT stop execution — the rest of this initializer still
    // runs — so anything that CONSUMES one-shot state has to skip itself here
    // or the reload arrives to find it already spent.
    let switchingFestival = false;
    // Whether ?f= named a festival this load can actually show. A gated or
    // unknown id is not a destination: it must not route to the PREVIOUS
    // festival's Home, which is what counting the raw param did.
    let dlFestOk = false;
    if (dlFest && typeof FESTIVALS_REGISTRY !== "undefined") {
      const fEntry = FESTIVALS_REGISTRY.find(f => f.config.id === dlFest);
      // The resolver's own predicate: a switch it would throw away on reload
      // is exactly the "lands on an unrelated festival" bug.
      const canSwitch = !!fEntry && festivalCanBeActive(fEntry);
      dlFestOk = canSwitch;
      if (canSwitch && dlFest !== FESTIVAL_CONFIG.id) {
        try {
          const u = new URL(window.location.href);
          u.searchParams.delete("f");
          u.searchParams.delete("festival");
          if (u.hash.startsWith("#?")) {
            const h = new URLSearchParams(u.hash.slice(2));
            h.delete("f"); h.delete("festival");
            u.hash = h.toString() ? "#?" + h.toString() : "";
          }
          window.history.replaceState(window.history.state, "", u.toString());
        } catch {}
        // The reload that follows has no ?f= left in the URL, so without this
        // the next boot would see "no deep link" and show General Home — the
        // user asked for a named festival and would land on the chooser.
        // Same sentinel the General Landing uses when you tap a festival.
        try { sessionStorage.setItem("plursky_landing_entered", dlFest); } catch {}
        switchingFestival = true;
        setActiveFestivalAndReload(dlFest, { push: false });
      }
    }

    const dlArtist = params.get("artist");
    const dlTab    = params.get("tab");
    const dlStage  = params.get("stage");
    const dlDay    = params.get("day");
    const dlLineup = params.get("lineup");
    const dlFrom   = params.get("from"); // optional friend name
    const dlCrew   = params.get("crew"); // crew code from a shared invite link
    const validArtist = dlArtist && ARTISTS.find(a => a.id === dlArtist) ? dlArtist : null;
    const validTab    = _PLK_LINK_TABS.includes(dlTab) ? dlTab : null;
    // ?tab=past&edition=<id>: a festival page's "Look back" link. Only the
    // shape is checked here; HistoricalEditionView opens an id only if the
    // library index lists it, so a bad id reads "not in the library".
    const dlEdition   = params.get("edition");
    const validEdition = validTab === "past" && /^[a-z0-9-]+-\d{4}$/.test(dlEdition || "") ? dlEdition : null;
    const validStage  = dlStage && STAGES.find(s => s.id === dlStage || (s.code || s.short || "").toLowerCase() === dlStage.toLowerCase()) ? dlStage : null;
    const validDay    = dlDay && festivalDayNums().includes(+dlDay) ? +dlDay : null;
    // Decode shared lineup: comma-joined IDs validated against the local lineup so
    // a stale or malicious URL can't inject phantom artists.
    const validFriendIds = dlLineup
      ? dlLineup.split(",").map(s => s.trim()).filter(id => ARTISTS.find(a => a.id === id))
      : [];
    const validFrom = (dlFrom || "").slice(0, 24).replace(/[^a-zA-Z0-9 _.-]/g, "") || null;
    // Crew codes are short alphanumerics — sanitise hard. A link only asks: the
    // CrewCard shows the invitation, and nothing about this person is shared
    // with that crew until they press Join.
    const validCrew = (dlCrew || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) || null;
    if (validCrew) try { localStorage.setItem("plursky_crew_invite_v1", validCrew); } catch {}

    // Clean the URL without reloading (so back button / sharing still works)
    if (dlArtist || dlTab || dlStage || dlDay || dlLineup || dlFrom || dlCrew) {
      try { history.replaceState(history.state, "", window.location.pathname); } catch {}
    }

    // ── Root routing (v341) ────────────────────────────────────────────────
    // A plain launch lands on General Home. A deep link that NAMES a
    // destination still goes straight there — the crawlable /f/<id>/ stubs,
    // share links and invite links all keep working unchanged.
    //
    // The stored active festival is deliberately NOT consulted: treating it as
    // a destination is the behaviour this wave exists to remove, and it is
    // also how a returning user ended up on a finished festival's wrap page.
    // It stays in place as continuity INPUT — the scoped screens still read
    // it — but it no longer chooses the landing state.
    try { if (typeof runLandingMigration === "function") runLandingMigration(); } catch {}
    // Set by the landing right before setActiveFestivalAndReload, so the boot
    // that the reload produces lands INSIDE the festival the user just tapped
    // instead of bouncing back to General Home. Session-scoped and read once.
    let enteredFromLanding = null;
    try {
      enteredFromLanding = sessionStorage.getItem("plursky_landing_entered");
      // Do NOT consume it on a load that is itself about to reload into the
      // festival — that read-and-remove is what made a ?f= deep link land on
      // General Home: the sentinel was written and spent in the same tick,
      // and the boot after the reload saw a bare URL and no sentinel.
      if (enteredFromLanding && !switchingFestival) sessionStorage.removeItem("plursky_landing_entered");
    } catch {}
    // Decided on the VALIDATED values, never the raw ones: a stale share link
    // (?artist=removed-id, ?tab=bogus, ?f=<gated>) names nothing this load
    // can open, and treating it as a destination silently opened whichever
    // festival happened to be active instead of the chooser.
    const validParams = new URLSearchParams();
    if (dlFestOk)              validParams.set("f", dlFest);
    if (validArtist)           validParams.set("artist", validArtist);
    if (validTab)              validParams.set("tab", validTab);
    if (validStage)            validParams.set("stage", validStage);
    if (validDay)              validParams.set("day", String(validDay));
    if (validFriendIds.length) validParams.set("lineup", validFriendIds.join(","));
    if (validCrew)             validParams.set("crew", validCrew);
    const deepLinked = typeof landingShouldOpenGeneral === "function"
      ? !landingShouldOpenGeneral(validParams)
      : true;
    const bootTab = (validStage ? "lineup" : validTab) || (validCrew ? "me" : null);
    return {
      // Crew deep-link without an explicit tab routes to Me so CrewCard mounts
      // and shows the invitation.
      tab:             bootTab || (deepLinked || enteredFromLanding ? "home" : "landing"),
      saved:           saved ?? [],
      spotifyConnected: spotifyTokenValid(),
      artist:          validArtist,
      focusStage:      validStage || null,
      lineupDay:       validDay || NOW.day,
      friendLineup:    validFriendIds.length ? validFriendIds : null,
      friendName:      validFriendIds.length ? validFrom : null,
      pastEdition:     validEdition,
      _navStack:       [],
    };
  });

  // Screens spread `state` from the render they were drawn in, and some write it
  // back after a wait. The saved list they carry along may be older than a cloud
  // merge, and is never what they meant to change: keep today's.
  const pastSaved = React.useRef(new WeakSet()).current;
  const setState = React.useCallback((next) => setStateRaw(cur => {
    const out = typeof next === "function" ? next(cur) : next;
    pastSaved.add(cur.saved);
    return out.saved !== cur.saved && pastSaved.has(out.saved) ? { ...out, saved: cur.saved } : out;
  }), []);

  // Every screen's save and un-save passes through here, so the cloud merge
  // knows when each one happened.
  const savedBefore = React.useRef(state.saved);
  React.useEffect(() => {
    try { window.sbNoteSavedChange?.(savedBefore.current, state.saved); } catch {}
    savedBefore.current = state.saved;
    try { localStorage.setItem(_SAVED_KEY, JSON.stringify(state.saved)); } catch {}
  }, [state.saved]);
  useCrewMembership(state.saved);

  React.useEffect(() => {
    const applyUrlParams = (rawUrl) => {
      try {
        const u = new URL(rawUrl || "", "capacitor://localhost");
        const raw = u.search || (u.hash?.startsWith("#?") ? u.hash.slice(1) : "");
        const params = new URLSearchParams(raw);
        const tab = params.get("tab");
        if (_PLK_LINK_TABS.includes(tab)) {
          const edition = params.get("edition");
          const pastEdition = tab === "past" && /^[a-z0-9-]+-\d{4}$/.test(edition || "") ? edition : null;
          setState(prev => ({ ...prev, tab, ...(tab === "past" ? { pastEdition } : {}) }));
          setShowOnboarding(false);
        }
        // ?artist=ID opens that artist, checked against the active lineup like
        // the boot parser does. Before this, a link opened while the app was
        // running (appUrlOpen) dropped the artist and showed only the tab.
        const artist = params.get("artist");
        if (artist && ARTISTS.find(a => a.id === artist)) {
          setState(prev => ({ ...prev, artist }));
          setShowOnboarding(false);
        }
      } catch {}
    };
    window.plurskyApplyUrlParams = applyUrlParams;
    let sub = null;
    try {
      const capApp = window.Capacitor?.Plugins?.App;
      if (capApp?.addListener) {
        Promise.resolve(capApp.addListener("appUrlOpen", ({ url }) => applyUrlParams(url))).then(s => { sub = s; }).catch(() => {});
      }
    } catch {}
    return () => { try { sub?.remove?.(); } catch {}; delete window.plurskyApplyUrlParams; };
  }, []);

  const _pushNav = React.useCallback((next) => {
    setState(prev => ({
      ...prev,
      ...next,
      _navStack: [...(prev._navStack || []).slice(-4), { tab: prev.tab, artist: prev.artist, focusStage: prev.focusStage }],
    }));
  }, []);

  // With nothing behind it (the screen was opened from a link or a refresh),
  // Back closes the artist, or goes up to the tab the screen lives under. It
  // used to change nothing on Artists, Past festivals and Recap.
  const _popNav = React.useCallback(() => {
    setState(prev => {
      const stack = [...(prev._navStack || [])];
      const entry = stack.pop();
      if (!entry) return prev.artist ? { ...prev, artist: null }
        : { ...prev, tab: ["home", "lineup", "map", "me"].includes(prev.tab) ? "home" : "me", pastEdition: null };
      return { ...prev, ...entry, _navStack: stack };
    });
  }, []);

  React.useEffect(() => {
    window._pushNav = _pushNav;
    window._popNav = _popNav;
    window._navReplaceNext = () => { _navFollowRef.current = true; };
  }, [_pushNav, _popNav]);

  // Screen links: the address follows the screen, and browser Back follows
  // the address. See plurskyScreenUrl above for the shape.
  const _navStateRef = React.useRef(state);
  _navStateRef.current = state;
  const _navPrevRef = React.useRef(null);
  // Set when a Back moved the screen: that change is already in the address,
  // so it is written as a replace (normalising it), never a new entry.
  const _navFollowRef = React.useRef(false);
  React.useEffect(() => {
    const url = plurskyScreenUrl(state);
    const prev = _navPrevRef.current;
    _navPrevRef.current = { tab: state.tab, artist: state.artist, pastEdition: state.pastEdition };
    if (!prev || _navFollowRef.current) {
      _navFollowRef.current = false;
      _plkNavReplace(url);
      return;
    }
    // Closing the artist sheet over the same screen is not a new place to go
    // back to: it steps back when the screen under it is the entry behind,
    // and otherwise (the sheet was opened by a link) replaces.
    const closingSheet = !!prev.artist && !state.artist
      && prev.tab === state.tab && prev.pastEdition === state.pastEdition;
    plurskyNavTo(url, closingSheet);
  }, [state.tab, state.artist, state.pastEdition]);

  React.useEffect(() => {
    const onPop = () => {
      const q = new URLSearchParams(window.location.search);
      const f = q.get("f") || q.get("festival");
      // Another festival's address: its scoped data needs a fresh boot, and
      // the boot's ?f= handling already switches safely (no reload loop).
      if (f && typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG && f !== FESTIVAL_CONFIG.id) {
        window.__plkReloading = true;
        window.location.reload();
        return;
      }
      const tab = q.get("tab");
      const artist = q.get("artist");
      const inFestival = !!(f || tab || artist);
      const nextTab = !inFestival ? "landing" : (_PLK_LINK_TABS.includes(tab) ? tab : "home");
      const nextArtist = artist && ARTISTS.find(a => a.id === artist) ? artist : null;
      const edition = q.get("edition");
      const nextEdition = nextTab === "past" && /^[a-z0-9-]+-\d{4}$/.test(edition || "") ? edition : null;
      const cur = _navStateRef.current;
      const same = cur.tab === nextTab && (cur.artist || null) === nextArtist
        && (nextTab !== "past" || (cur.pastEdition || null) === nextEdition);
      if (same) return;
      _navFollowRef.current = true;
      setState(p => ({
        ...p, tab: nextTab, artist: nextArtist,
        _navStack: _navStackAfter(p._navStack || [], nextTab, nextArtist),
        // A look-back's cap holds while Back/Forward stays on that festival.
        ...(nextTab === "past" ? { pastEdition: nextEdition, pastBefore: nextEdition && p.pastEdition
          && nextEdition.replace(/-\d{4}$/, "") === p.pastEdition.replace(/-\d{4}$/, "") ? p.pastBefore : null } : {}),
      }));
    };
    // A page restored from the back/forward cache after a festival switch is
    // still the OLD festival's page, frozen with __plkReloading set. When the
    // stored festival has moved on, reload so the boot reads this entry's ?f=
    // and switches properly; otherwise just let it write addresses again.
    const onShow = (e) => {
      if (!e.persisted) return;
      let stored = null;
      try { stored = localStorage.getItem("active_festival_id"); } catch {}
      if (stored && typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG && stored !== FESTIVAL_CONFIG.id) {
        window.location.reload();
        return;
      }
      window.__plkReloading = false;
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  // The browser tab and a shared link's preview name the screen.
  const _baseTitleRef = React.useRef(null);
  React.useEffect(() => {
    if (_baseTitleRef.current == null) _baseTitleRef.current = document.title || "Plursky";
    if (state.tab === "landing") { document.title = _baseTitleRef.current; return; }
    const fest = (typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG && (FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name)) || "";
    const labels = { home: "Today", lineup: "Lineup", map: "Map", spotify: "Music", me: "Me", memories: "Memories", past: "Past festivals", artists: "Artists", recap: "Recap" };
    const a = state.artist ? ARTISTS.find(x => x.id === state.artist) : null;
    const lead = a ? a.name : (labels[state.tab] || "");
    document.title = [lead, fest, "Plursky"].filter(Boolean).join(" · ");
  }, [state.tab, state.artist]);

  // Auto-schedule push reminders whenever saves change (if permission already
  // granted), and when a split moves an arrival time (L3).
  const attendV = useAttendVersion();
  React.useEffect(() => {
    // L5: a set saved again leaves the alerts-only list (its pruning fires
    // attend-change, which re-runs this effect).
    pruneAlertsKept(state.saved);
    if (notifPerm === "granted") scheduleReminders(state, showLocal);
  }, [state.saved.join(","), notifPerm, attendV]);

  useSetSoonNotice(state, setState);

  // Read this account's cloud row once per open, before anything is pushed, so a
  // new phone or browser gets the backup instead of overwriting it.
  React.useEffect(() => {
    if (!window.sbUseCloudState) return;
    window.sbUseCloudState(setState);
    const merge = () => window.sbGetUser().then(u => u && window.sbMergeCloud(u)).catch(() => {});
    merge();
    // Back online: merge, and send what was saved while offline.
    const send = () => window.sbPushMoments?.()?.catch?.(() => {});
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, []);

  // Cloud-backup auto-push: when the user is signed in to Supabase, push their
  // saved lineup + notes 1s after the most recent change. Silent — the cloud
  // card already shows sync status. When NOT signed in, fire a one-time toast
  // after the first save so users know cloud backup exists.
  React.useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      if (cancelled) return;
      try {
        const user = window.sbGetUser ? await window.sbGetUser() : null;
        if (cancelled) return; // the list changed while we waited; its own timer pushes it
        // The `!state.saved.length` early-return that used to sit here blocked
        // the PUSH as well as the nudge. Two things broke: a note-only or
        // moment-only user never synced at all, and un-saving your LAST artist
        // never propagated — the server kept the stale artist_ids forever. The
        // nudge toast still waits for a real save; the push no longer does.
        if (user && window.sbPush) {
          await window.sbPush(state.saved);
        } else if (state.saved.length) {
          const seen = (() => { try { return localStorage.getItem("cloud_nudge_seen") === "1"; } catch { return false; } })();
          if (!seen && typeof window.plurskyToast === "function") {
            try { localStorage.setItem("cloud_nudge_seen", "1"); } catch {}
            // A nudge, not a result: it waits for any toast already showing.
            window.plurskyToast("Saved. Sign in on Me tab to back up.", { defer: true });
          }
        }
      } catch {}
    }, 1000);
    return () => { cancelled = true; clearTimeout(t); };
  }, [state.saved.join(",")]);

  // Web analytics (analytics.js; a no-op in the iOS app). festival_opened once
  // per load of a festival-scoped screen: "switch" when the festival switcher
  // reloaded into it, "link" for a ?f= link, otherwise "app_open".
  React.useEffect(() => {
    if (state.tab === "landing") return;
    const id = window.FESTIVAL_CONFIG?.id || null;
    if (!id || window.__plkFestivalOpenedSent) return;
    window.__plkFestivalOpenedSent = true;
    let source = "app_open";
    try {
      if (sessionStorage.getItem("plk_festival_switch") === id) source = "switch";
      else if (new URLSearchParams(window.location.search).has("f")) source = "link";
      sessionStorage.removeItem("plk_festival_switch");
    } catch {}
    window.plurskyTrack?.("festival_opened", { festival_id: id, source });
  }, [state.tab]);
  React.useEffect(() => {
    if (state.tab !== "lineup" || state.artist) return;
    window.plurskyTrack?.("lineup_viewed", { festival_id: window.FESTIVAL_CONFIG?.id || null });
  }, [state.tab, state.artist]);

  let body;
  // General Home is checked BEFORE state.artist: it is the one surface that is
  // not scoped to a festival, so no festival-scoped screen may mount under it
  // as a fallback (the landing gate asserts exactly this).
  if (state.tab === "landing") body = <GeneralLandingScreen state={state} setState={setState} />;
  else if (state.artist) body = <ArtistScreen state={state} setState={setState} />;
  else if (state.tab === "home")     body = <HomeScreen     state={state} setState={setState} />;
  else if (state.tab === "map")      body = <MapScreen      state={state} setState={setState} />;
  else if (state.tab === "lineup")   body = <LineupScreen   state={state} setState={setState} />;
  else if (state.tab === "spotify")  body = <SpotifyScreen  state={state} setState={setState} />;
  else if (state.tab === "memories") body = <MemoriesScreen state={state} setState={setState} />;
  else if (state.tab === "recap")    body = <RecapScreen    state={state} setState={setState} />;
  else if (state.tab === "me")       body = <MeScreen       state={state} setState={setState} />;
  else if (state.tab === "past")     body = <PastFestivalsScreen state={state} setState={setState} />;
  else if (state.tab === "artists")  body = <ArtistsDirectoryScreen state={state} setState={setState} />;

  // status bar tint — dark pane on map, light elsewhere
  const statusBarStyle = state.tab === "map" && !state.artist ? "light" : "dark";
  // Every festival screen but Today (which has its own print) wears the
  // festival's sky across the top: the clock line and the title.
  const skyTop = !state.artist && state.tab !== "home" && state.tab !== "landing";
  const skyNow = useSky(FESTIVAL_CONFIG);
  const sky = !skyTop ? null : state.tab === "past" ? "night" : skyNow;
  useNativeClockColor(sky, `${state.tab}|${state.artist || ""}`);

  return (
    <IOSDevice dark={statusBarStyle === "light"}>
      {/* Field Mode Home runs its hero under the safe area and carries its
          own live/offline status, so it skips the top inset and the strip. */}
      {/* On Today the frame carries the print scope, so the tab bar takes the sheet
          (cream / ink, an ink rule and indicator) instead of the board's chrome. */}
      <div className={[(state.tab === "home" && !state.artist) || state.tab === "landing" ? "np" : "", "ps-frame", state.tab !== "landing" ? "ps-has-rail" : "", skyTop ? "pk-frame" : ""].filter(Boolean).join(" ")} data-sky={sky || undefined} data-top={state.tab === "map" ? "wide" : undefined} style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", paddingTop: (state.tab === "home" && !state.artist) || state.tab === "landing" ? 0 : "var(--top-pad, 54px)" }}>
        {/* StatusStrip reads the ACTIVE festival's live/offline state, so it
            is festival-scoped chrome and stays off General Home. */}
        {!(state.tab === "home" && !state.artist) && state.tab !== "landing" && <StatusStrip />}
        <div style={{ flex: 1, position: "relative" }}>
          {/* Each tab arrives with a short fade (index.html .ps-view), so a
              switch reads as one surface replacing another, not a flash. An
              artist page slides in from the right, the way a pushed page
              does on iOS. The key is the tab, so moving between artists
              does not replay it. */}
          <div key={state.artist ? "artist" : state.tab} className={state.artist ? "ps-view ps-view-push" : "ps-view"} data-wide={state.tab === "map" && !state.artist ? "full" : undefined} style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column" }}>
            {body}
          </div>
          {/* Search FAB — floats above TabBar, accessible from any screen.
              Labeled pill so first-time users actually notice it. */}
          {/* No floating Search pill on any tab. It covered a control wherever
              it sat: Share on Home, the bookmark column on Lineup (#116), the
              Festival row on Me. Search lives in the page instead: the hero's
              top bar on Today, the search field on Lineup, the sheet on Map. */}
          <ToastHost />
        </div>
        {/* No bottom nav on General Home. The bar is festival-scoped chrome —
            Today / Lineup / Map all mean "of the active festival" — and
            showing it on a screen with no festival chosen would be the same
            implicit selection this wave removes. */}
        {/* On a phone an artist page has no bar; on a computer the side
            rail stays (railOnly hides it below 1024px). */}
        {state.tab !== "landing" && (() => {
          const postFest = (() => { try { return Date.now() > (FESTIVAL_CONFIG?.endMs || Infinity); } catch { return false; } })();
          // Post-festival the Memories tab is in the bar, so "memories" maps
          // to itself; pre-festival it folds into Me (where its card lives).
          // The Artists directory is entered from Me, so Me stays lit on it.
          const meFold = postFest ? ["spotify", "recap", "past", "artists"] : ["spotify", "memories", "recap", "past", "artists"];
          return (
            <TabBar
              active={meFold.includes(state.tab) ? "me" : state.tab}
              current={state.artist ? null : state.tab}
              railOnly={!!state.artist}
              onChange={t => setState({ ...state, tab: t, artist: null, _navStack: [] })}
            />
          );
        })()}
      </div>
      {typeof ScheduleWatch === "function" && <ScheduleWatch saved={state.saved} />}
      {searchOpen && (
        <SearchModal
          onClose={() => setSearchOpen(false)}
          onSelectArtist={(id) => setState({ ...state, artist: id })}
          saved={savedInLineup(state.saved)}
        />
      )}
      {showOnboarding && (
        <OnboardingModal
          state={state}
          setState={setState}
          onDone={() => setShowOnboarding(false)}
        />
      )}
      {personalizeOpen && <PersonalizeSheet state={state} onClose={() => setPersonalizeOpen(false)} />}
      {quickNameOpen && !showOnboarding && <QuickNameSheet edit={quickNameEdit} onDone={quickNameDone} />}
      {/* Festival-scoped like the status strip and tab bar: it reads the ACTIVE
          festival and starts its geolocation flow, so General Home, which is
          before any festival is chosen, never mounts it. */}
      {state.tab !== "landing" && window.NowPlayingBar && React.createElement(window.NowPlayingBar)}
      <BatterySaverToast />
      {/* Opt-in set tracking (off until accepted in Me). General Home mounts it
          only for a phone that already said yes for the active festival. */}
      <SetTrackingMount landing={state.tab === "landing"} />
    </IOSDevice>
  );
}

// Keyframes
const styleTag = document.createElement("style");
styleTag.textContent = `
  @keyframes pulse  { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.6; transform: scale(1.1); } }
  @keyframes spin   { to { transform: rotate(360deg); } }
  @keyframes tdot   { 0%,60%,100% { transform: translateY(0); opacity: 0.4 } 30% { transform: translateY(-5px); opacity: 1 } }
  @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
  /* Lineup highlight-on-arrival — flashes the card/grid block the user
     just navigated to from the ArtistScreen "SCHEDULE" handoff. */
  @keyframes lineupFlash {
    0%   { box-shadow: 0 0 0 0   rgba(232,93,46,0.55), inset 0 0 0 2px var(--ember); background-color: rgba(232,93,46,0.16); }
    60%  { box-shadow: 0 0 0 10px rgba(232,93,46,0),    inset 0 0 0 2px var(--ember); background-color: rgba(232,93,46,0.10); }
    100% { box-shadow: 0 0 0 0   rgba(232,93,46,0),    inset 0 0 0 0 rgba(232,93,46,0); background-color: transparent; }
  }
  /* Iso-mode sprite bob — bounces along the post-rotation Y axis so the
     character feels alive when standing on the tilted ground plane. */
  @keyframes isoBob { 0%,100% { translate: 0 0; } 50% { translate: 0 -6px; } }
  @keyframes isoShadowPulse { 0%,100% { transform: translate(-50%, -50%) scale(1); opacity: 0.55; } 50% { transform: translate(-50%, -50%) scale(0.82); opacity: 0.35; } }
  @keyframes slideUp { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes sheetUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
  button:active { opacity: 0.75; }
  /* A small button with a full 44px finger target: looks the same, taps easier. */
  /* The map's credits button sits above the search sheet, not under it. */
  [data-wide="full"] .maplibregl-ctrl-bottom-right { bottom: 128px; }
  .hit { position: relative; }
  .hit::after { content: ""; position: absolute; top: 50%; left: 50%; width: max(100%, 44px); height: max(100%, 44px); transform: translate(-50%, -50%); }
  @keyframes confetti-fall { 0% { transform: translateY(-10px) rotate(0deg); opacity: 1; } 100% { transform: translateY(100vh) rotate(720deg); opacity: 0; } }
`;
document.head.appendChild(styleTag);

function CelebrationOverlay() {
  const [particles, setParticles] = React.useState([]);
  React.useEffect(() => {
    window._plurskyCelebrate = () => {
      const colors = ["#e85d2e", "#f59a36", "#fbbf24", "#7b3d9a", "#38bdf8", "#22c55e", "#ec4899", "#fff"];
      const p = Array.from({ length: 36 }, (_, i) => ({
        id: Date.now() + i,
        x: 10 + Math.random() * 80,
        size: 4 + Math.random() * 6,
        color: colors[i % colors.length],
        dur: 1.2 + Math.random() * 1.5,
        delay: Math.random() * 0.4,
        shape: i % 3,
      }));
      setParticles(p);
      navigator.vibrate?.([15, 50, 15, 50, 30]);
      setTimeout(() => setParticles([]), 3000);
    };
    return () => { delete window._plurskyCelebrate; };
  }, []);
  if (!particles.length) return null;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, pointerEvents: "none", overflow: "hidden" }}>
      {particles.map(p => (
        <div key={p.id} style={{
          position: "absolute", left: `${p.x}%`, top: -10,
          width: p.size, height: p.shape === 2 ? p.size * 1.6 : p.size,
          borderRadius: p.shape === 0 ? "50%" : p.shape === 1 ? "2px" : 0,
          background: p.color,
          transform: p.shape === 2 ? "rotate(45deg)" : undefined,
          animation: `confetti-fall ${p.dur}s ease-in ${p.delay}s forwards`,
        }}/>
      ))}
    </div>
  );
}

// Top-level error boundary. Without one, a single component throw blanks the
// whole app — at a festival with bad LTE that's a user we never get back.
// We show a recovery card with a "Reload" button (clears caches first so a
// hot-fixed deploy actually replaces the bad version on next boot).
class RootErrorBoundary extends React.Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) {
    // No analytics endpoint to phone home to; persist the last crash locally
    // so we can read it out of the user's tab via DevTools if they report it.
    try {
      localStorage.setItem("plursky_last_crash", JSON.stringify({
        message: err?.message || String(err),
        stack:   err?.stack?.slice(0, 4000) || null,
        compStack: info?.componentStack?.slice(0, 2000) || null,
        ts: new Date().toISOString(),
        version: "v0000000000",
      }));
    } catch {}
  }
  reload = () => {
    // Drop SW caches before reload so the user always gets the freshest deploy
    // — if the crash was caused by a stale chunk the cache-bust unsticks them.
    const go = () => { try { window.location.reload(); } catch {} };
    if ("caches" in window) {
      caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).then(go, go);
    } else go();
  };
  render() {
    if (!this.state.err) return this.props.children;
    return (
      // The page's own background and ink. The old screen painted --ink with
      // body copy in the SHADE colour, which in Light is dark on dark.
      <div style={{
        minHeight: "100vh", display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center", padding: "40px 24px",
        background: "var(--bg)", color: "var(--ink)", fontFamily: "var(--f-ui)",
        textAlign: "center",
      }}>
        <div className="duo-title" style={{ marginBottom: 8 }}>
          Something glitched.
        </div>
        <div className="duo-body" style={{ color: "var(--ink-2)", marginBottom: 22, maxWidth: 340 }}>
          Plursky hit an unexpected error. Your saved lineup is safe — reloading should fix it.
        </div>
        <button onClick={this.reload} className="duo-btn pri" style={{ minWidth: 160 }}>Reload</button>
        <div className="duo-label duo-ink3" style={{ marginTop: 22 }}>
          Plursky · v0000000000
        </div>
      </div>
    );
  }
}

function SetStartingCinematic() {
  const [show, setShow] = React.useState(null);
  const shownRef = React.useRef(new Set());
  React.useEffect(() => {
    const check = () => {
      try {
        const saved = JSON.parse(localStorage.getItem(`${FESTIVAL_CONFIG.id}_saved_v1`) || "[]");
        // Only on a real festival night: NOW.day names a day before the
        // festival too, and fired this a week early at the matching clock time.
        if (!saved.length || !NOW.time || NOW.night == null) return;
        const nowMin = toNightMin(NOW.time);
        for (const id of saved) {
          const a = activeLineup().find(x => x.id === id);
          if (!a || a.day !== NOW.night) continue;
          const startMin = toNightMin(a.start);
          const diff = startMin - nowMin;
          if (diff > 0 && diff <= 3 && !shownRef.current.has(a.id)) {
            shownRef.current.add(a.id);
            const stage = STAGES.find(s => s.id === a.stage);
            setShow({ artist: a, stage, minsLeft: diff });
            navigator.vibrate?.([30, 50, 30, 50, 60]);
            setTimeout(() => setShow(null), 6000);
            return;
          }
        }
      } catch {}
    };
    const id = setInterval(check, 30000);
    check();
    return () => clearInterval(id);
  }, []);
  if (!show) return null;
  const { artist: a, stage, minsLeft } = show;
  const vfx = _genreToVfx(a.genre);
  return (
    <div className="media-scope" style={{
      position: "fixed", inset: 0, zIndex: 9998,
      background: "rgba(var(--shade-rgb),0.92)", color: "var(--media-ink)",
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      animation: "fadeIn 0.5s ease-out",
      backdropFilter: "blur(12px)",
    }} onClick={() => setShow(null)}>
      <div style={{
        position: "absolute", inset: 0, opacity: 0.15,
        background: `radial-gradient(ellipse at 50% 40%, var(--signal), transparent 70%)`,
        animation: "vfx-pulse 2s ease-in-out infinite",
      }}/>
      <div style={{ position: "relative", textAlign: "center", padding: "0 32px" }}>
        <div className="mono" style={{
          fontSize: 10, letterSpacing: 3, color: "var(--media-ink)", fontWeight: 800, marginBottom: 12,
          animation: "vfx-pulse 1.5s ease-in-out infinite",
        }}>SET STARTING</div>
        <div className="serif" style={{
          fontSize: 42, lineHeight: 0.95, letterSpacing: -1, marginBottom: 8,
          textShadow: "0 0 40px rgba(var(--signal-rgb),0.33)",
        }}>{a.name}</div>
        <div className="mono" style={{ fontSize: 10, letterSpacing: 1.4, color: "var(--text-2)", marginBottom: 24 }}>
          {stage?.name?.toUpperCase() || ""} · {fmt12(a.start)}
        </div>
        <div style={{
          fontFamily: "Geist Mono, monospace", fontSize: 52, fontWeight: 200,
          letterSpacing: 2, fontVariantNumeric: "tabular-nums",
          color: "var(--ink)", textShadow: "0 0 30px rgba(var(--signal-rgb),0.8)",
        }}>{minsLeft} MIN</div>
        <div className="mono" style={{ fontSize: 9, letterSpacing: 1.6, color: "var(--text-3)", marginTop: 20 }}>
          TAP TO DISMISS
        </div>
      </div>
    </div>
  );
}

// #116: pin the document (index.html .app-live) and put back a page the iOS
// keyboard left panned after it closes — the app never scrolls the document
// itself, so any offset left behind is a gap below the tab bar.
document.documentElement.classList.add("app-live");
document.addEventListener("focusout", () => {
  setTimeout(() => { if (window.scrollY || document.documentElement.scrollTop) window.scrollTo(0, 0); }, 60);
});
ReactDOM.createRoot(document.getElementById("root")).render(
  <RootErrorBoundary><App /><CelebrationOverlay /><SetStartingCinematic /></RootErrorBoundary>
);
