// Spotify / Music + Me screens


// ── SPOTIFY SCREEN ────────────────────────────────────────────
function SpotifyScreen({ state, setState }) {
  const connected = state.spotifyConnected;
  const [spotifyArtists,  setSpotifyArtists]  = React.useState(null);
  const [saveFlash,         setSaveFlash]         = React.useState(false);
  const [playlistCount,     setPlaylistCount]     = React.useState(null);
  const [showAllArtists,  setShowAllArtists]  = React.useState(false);
  const [scanProgress,    setScanProgress]    = React.useState("");

  // Apple Music state
  const [amConnected, setAmConnected] = React.useState(() => !!localStorage.getItem("am_user_token"));
  const [amArtists,   setAmArtists]   = React.useState(null);
  const [amLoading,   setAmLoading]   = React.useState(false);
  const [amError,     setAmError]     = React.useState("");

  React.useEffect(() => {
    if (!connected) { setSpotifyArtists([]); setPlaylistCount(null); setScanProgress(""); return; }
    fetchSpotifyTopArtists((msg) => setScanProgress(msg)).then(artists => {
      setScanProgress("");
      if (artists === null) { setState({ ...state, spotifyConnected: false }); }
      else {
        setSpotifyArtists(artists);
        setPlaylistCount(artists._playlistCount ?? null);
        try {
          const ids = matchLineupArtists(artists).map(a => a._realId || a.id);
          localStorage.setItem('spotify_matched_ids_v1', JSON.stringify(ids));
        } catch {}
      }
    });
  }, [connected]);

  // The playlist button can connect too, and can find the sign-in expired.
  React.useEffect(() => {
    const sync = (e) => {
      try { setAmConnected(!!localStorage.getItem("am_user_token")); } catch {}
      setAmError(e.detail?.problem || "");
    };
    window.addEventListener("plursky:applemusic", sync);
    return () => window.removeEventListener("plursky:applemusic", sync);
  }, []);

  React.useEffect(() => {
    if (!amConnected) { setAmArtists(null); return; }
    fetchAppleMusicArtists().then(artists => {
      if (artists === null) { setAmConnected(false); }
      else setAmArtists(artists);
    });
  }, [amConnected]);

  // v226: pre-warm MusicKit (CDN script + configure) on screen mount so a
  // CONNECT tap calls authorize() directly inside the user gesture. Safari
  // blocks the authorize popup when the gesture is spent awaiting the
  // script load — this was the Apple Music "can't connect" bug.
  React.useEffect(() => {
    // The iPhone app signs in natively (AppleMusicNative), so the web
    // MusicKit script is never needed there.
    if (APPLE_DEV_TOKEN && !amConnected && !_amNative()) { _ensureMusicKitConfigured().catch(() => {}); }
  }, []);

  const handleAmConnect = async () => {
    if (!APPLE_DEV_TOKEN) return;
    setAmLoading(true); setAmError("");
    const result = await connectAppleMusic();
    setAmLoading(false);
    // Connected, but Apple will refuse a playlist until Sync Library is on.
    if (result.ok) { setAmConnected(true); setAmError(result.warning || ""); }
    else setAmError(result.error || "Connection failed");
  };

  const handleAmDisconnect = () => {
    disconnectAppleMusic();
    setAmError("");
    setAmConnected(false);
    setAmArtists(null);
  };

  const amMatched = amArtists ? matchLineupArtists(amArtists) : [];

  const matched  = matchLineupArtists(spotifyArtists);
  const { topGenres, stageRecs } = spotifyArtists?.length
    ? analyzeGenres(spotifyArtists)
    : { topGenres: [], stageRecs: [] };
  const maxCount    = topGenres[0]?.count || 1;
  const discoveries = spotifyArtists?.length
    ? getDiscoveries(spotifyArtists, matched, state.saved, 8)
    : [];
  const fallback    = ARTISTS.filter(a => a.tier === 3).slice(0, 8);
  // No matches yet: the bill's big names, as photos. The plain rows stay for a
  // lineup with too few reviewed photos to fill the tiles.
  const bigNames    = useBigNames(6);
  const faces       = matched.length || (connected && spotifyArtists === null) ? [] : bigNames || [];
  const tiles       = faces.length === 6 ? faces : faces.slice(0, 3);
  const showTiles   = tiles.length >= 3;
  const recs        = matched.length ? matched : showTiles || !bigNames ? [] : fallback;

  const handleSaveAll = () => {
    setState(s => ({ ...s, saved: [...new Set([...s.saved, ...matched.map(a => a._realId || a.id)])] }));
    setSaveFlash(true);
    setTimeout(() => setSaveFlash(false), 2200);
  };

  return (
    <ScreenFrame bg="var(--paper)">
      {/* TopBar brings its own 20px side padding: a second 20 here set the
          title 20px in from everything under it. */}
      <div style={{ padding: "8px 0" }}>
        <TopBar title="Music" sub="SOUNDTRACK" tight />
      </div>

      <ScrollBody data-duo-music style={{ padding: "10px 20px 94px" }}>

        {/* ── Soundtrack card ─────────────────────────────── */}
        {/* Spotify is no longer offered as a connection. A listener who
            linked it before keeps their matches and can disconnect here;
            everyone else sees this card only when there is a playlist to
            build from saved sets or from songs found in their moments. */}
        {(connected || savedInLineup(state.saved).length > 0 || (window._collectMomentSongs?.() || []).length > 0) && <div style={{
          borderRadius: 20, padding: 20,
          background: "var(--paper-2)",
          color: "var(--ink)", marginBottom: 20,
          position: "relative", overflow: "hidden",
        }}>
          <SoundtrackBand saved={state.saved} />
          {connected && <svg width="36" height="36" viewBox="0 0 24 24" style={{ position: "absolute", top: 16, right: 16 }}>
            <circle cx="12" cy="12" r="11" fill="var(--spotify)"/>
            <path d="M6 10 Q12 8 18 11" stroke="var(--paper)" strokeWidth="1.6" strokeLinecap="round" fill="none"/>
            <path d="M7 13 Q12 11.5 17 14" stroke="var(--paper)" strokeWidth="1.4" strokeLinecap="round" fill="none"/>
            <path d="M8 15.8 Q12 14.5 16 16.5" stroke="var(--paper)" strokeWidth="1.2" strokeLinecap="round" fill="none"/>
          </svg>}

          <div className="duo-label duo-ink2" style={{ marginBottom: 8, maxWidth: "calc(100% - 48px)" }}>
            {connected ? "SPOTIFY CONNECTED" : "YOUR SOUNDTRACK"}
          </div>
          <div className="serif" style={{ fontSize: 24, lineHeight: 1.05, letterSpacing: -0.3, marginBottom: 10, maxWidth: "78%" }}>
            {connected
              ? <>Your lineup is <span style={{ fontStyle: "italic" }}>personalised</span></>
              : <>Your saved sets, as a <span style={{ fontStyle: "italic" }}>playlist</span></>}
          </div>
          <div style={{ fontSize: 14, opacity: 0.75, lineHeight: 1.5, marginBottom: 16 }}>
            {connected
              ? matched.length
                ? `${matched.length} artists match · scanned top, recent, liked songs${playlistCount > 0 ? ` + ${playlistCount} playlist${playlistCount === 1 ? "" : "s"}` : ""}.`
                : spotifyArtists === null ? "Loading your taste…" : "No direct matches — showing genre-based picks below."
              : "Turn the sets you saved, and the songs found in your moments, into an Apple Music playlist."}
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {connected && matched.length > 0 && (
              <button onClick={handleSaveAll} style={{
                background: saveFlash ? "var(--signal)" : "var(--spotify)",
                color: saveFlash ? "var(--on-signal)" : "var(--on-spotify)", border: "none",
                borderRadius: 999, padding: "10px 16px", cursor: "pointer",
                fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 600,
                transition: "background 0.3s",
              }}>
                {saveFlash ? `Saved ${matched.length} artists` : `Save all ${matched.length} artists`}
              </button>
            )}
            {savedInLineup(state.saved).length > 0 && <AppleMusicPlaylistButton state={state} />}
            {/* "Your Weekend Soundtrack" — appears once Shazam has confirmed
                songs in your moments: the real tracks you were there for,
                built as an Apple Music playlist. */}
            {(window._collectMomentSongs?.() || []).length > 0 && (
              <AppleMusicPlaylistButton state={state} soundtrack />
            )}
            {connected && <button
              onClick={() => disconnectSpotify(setState, state)}
              style={{
                background: "rgba(var(--spotify-rgb),0.2)",
                color: "var(--ink)",
                border: "1px solid rgba(var(--spotify-rgb),0.5)",
                borderRadius: 999, padding: "10px 16px", cursor: "pointer",
                fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 500,
                transition: "all 0.3s var(--ease-spring)",
                animation: spotifyArtists === null ? "savePop 1.2s ease-in-out infinite" : undefined,
              }}>
              {spotifyArtists === null ? "Loading…" : "Disconnect Spotify"}
            </button>}
          </div>
        </div>}

        {/* ── Followed artists nudge ────────────────────── */}
        {connected && <FollowedNudge state={state} setState={setState} />}

        {/* ── Apple Music card ──────────────────────────── */}
        {/* Hidden entirely until a dev token is wired — the previous
            "add your token" copy was a developer reminder that nagged every
            end user without offering them any action. */}
        {APPLE_DEV_TOKEN && <div style={{
          borderRadius: 20, padding: 20,
          background: amConnected ? "var(--paper)" : "var(--paper-2)",
          border: `1px solid ${amConnected ? "rgba(var(--alert-rgb),0.25)" : "var(--line)"}`,
          color: "var(--ink)",   // was var(--paper) when connected: paper on paper, invisible
          marginBottom: 14, position: "relative", overflow: "hidden",
        }}>
          {/* Apple Music logo */}
          <svg width="36" height="36" viewBox="0 0 24 24" style={{ position: "absolute", top: 16, right: 16 }}>
            <rect width="24" height="24" rx="6" fill="var(--apple-music)"/>
            <path d="M16.5 7.5 L10 9 L10 15" stroke="var(--on-apple-music)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
            <circle cx="8.5" cy="15" r="1.5" fill="var(--on-apple-music)"/>
            <circle cx="15" cy="13" r="1.5" fill="var(--on-apple-music)"/>
          </svg>

          <div className="duo-label duo-ink2" style={{ marginBottom: 8, maxWidth: "calc(100% - 48px)" }}>
            {amConnected ? "APPLE MUSIC CONNECTED" : "CONNECT APPLE MUSIC"}
          </div>
          <div className="serif" style={{ fontSize: 22, lineHeight: 1.05, letterSpacing: -0.3, marginBottom: 8, maxWidth: "78%" }}>
            {amConnected
              ? <>{amMatched.length} festival <span style={{ fontStyle: "italic" }}>{amMatched.length === 1 ? "match" : "matches"}</span> found</>
              : <>Match the lineup to <span style={{ fontStyle: "italic" }}>Apple Music</span></>}
          </div>

          {!amConnected && (
            <>
              <div style={{ fontSize: 14, color: "var(--text-2)", lineHeight: 1.5, marginBottom: 14 }}>
                Scan your Apple Music library to find which artists you already know and love.
              </div>
              {amError && (
                <div style={{ fontSize: 13, color: "var(--alert)", marginBottom: 8 }}>{amError}</div>
              )}
              <button onClick={handleAmConnect} disabled={amLoading} style={{
                background: "var(--apple-music)", color: "var(--on-apple-music)", border: "none",
                borderRadius: 999, padding: "10px 18px", cursor: "pointer",
                fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 600,
              }}>
                {amLoading ? "Connecting…" : "Connect Apple Music"}
              </button>
            </>
          )}

          {amConnected && amError && (
            <div style={{ fontSize: 13, color: "var(--text-2)", lineHeight: 1.5, marginBottom: 12 }}>{amError}</div>
          )}
          {amConnected && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {amMatched.length > 0 && (
                <button onClick={() => {
                  setState(s => ({ ...s, saved: [...new Set([...s.saved, ...amMatched.map(a => a.id)])] }));
                }} style={{
                  background: "var(--apple-music)", color: "var(--on-apple-music)", border: "none",
                  borderRadius: 999, padding: "10px 16px", cursor: "pointer",
                  fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 600,
                }}>
                  {amMatched.length === 1 ? "Save 1 artist" : `Save all ${amMatched.length} artists`}
                </button>
              )}
              <button onClick={handleAmDisconnect} style={{
                background: "rgba(var(--ink-rgb),0.12)", color: "var(--ink)",
                border: "1px solid rgba(var(--ink-rgb),0.28)",
                borderRadius: 999, padding: "10px 16px", cursor: "pointer",
                fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2,
              }}>Disconnect</button>
            </div>
          )}

          {amConnected && amArtists === null && (
            <div className="mono" style={{ fontSize: 10, letterSpacing: 1.2, opacity: 0.6 }}>LOADING LIBRARY…</div>
          )}
        </div>}

        {/* ── Harmony score ──────────────────────────────── */}
        {connected && spotifyArtists !== null && (
          <div style={{
            borderRadius: 16, padding: "14px 16px", marginBottom: 20,
            background: "var(--paper-2)", border: "1px solid var(--line)",
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <div>
                <div className="serif" style={{ fontSize: 20, lineHeight: 1, letterSpacing: -0.3 }}>Harmony score</div>
                <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", marginTop: 3 }}>
                  YOUR SPOTIFY VS THE LINEUP
                </div>
              </div>
              <div className="serif" style={{ fontSize: 42, lineHeight: 1, letterSpacing: -1.5 }}>
                {Math.round(matched.length / ARTISTS.length * 100)}<span style={{ fontSize: 22, opacity: 0.45 }}>%</span>
              </div>
            </div>
            <div style={{ height: 6, background: "var(--line)", borderRadius: 6, overflow: "hidden", marginBottom: 8 }}>
              <div style={{
                width: `${Math.round(matched.length / ARTISTS.length * 100)}%`, height: "100%",
                background: "var(--signal)",
                borderRadius: 6, transition: "width 0.8s ease",
              }} />
            </div>
            <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>
              {matched.length} of {ARTISTS.length} artists match your Spotify — scanned across top, recent, liked &amp; playlists.
            </div>
          </div>
        )}

        {/* ── Genre DNA chart ────────────────────────────── */}
        {connected && topGenres.length > 0 && (
          <div style={{ marginBottom: 22 }}>
            <div className="serif" style={{ fontSize: 22, letterSpacing: -0.3, marginBottom: 3 }}>Your music DNA</div>
            <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", marginBottom: 14 }}>
              FROM YOUR SPOTIFY TOP 50 ARTISTS
            </div>
            {topGenres.map(({ genre, count }) => {
              const pct = Math.round((count / maxCount) * 100);
              // Find matching stage color
              let barColor = "var(--ember)";
              for (const [sid, keywords] of Object.entries(STAGE_GENRES)) {
                if (keywords.some(k => genre.includes(k))) {
                  barColor = STAGES.find(s => s.id === sid)?.color || barColor;
                  break;
                }
              }
              return (
                <div key={genre} style={{ marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                    <span style={{ fontSize: 13, textTransform: "capitalize", color: "var(--ink)" }}>{genre}</span>
                    <span className="mono" style={{ fontSize: 10, letterSpacing: 0.8, color: "var(--muted)" }}>{pct}%</span>
                  </div>
                  <div style={{ height: 5, background: "var(--line)", borderRadius: 5, overflow: "hidden" }}>
                    <div style={{
                      width: `${pct}%`, height: "100%",
                      background: barColor, borderRadius: 5,
                      transition: "width 0.7s ease",
                    }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── Best stages for you ───────────────────────── */}
        {connected && stageRecs.length > 0 && (
          <div style={{ marginBottom: 22 }}>
            <div className="serif" style={{ fontSize: 22, letterSpacing: -0.3, marginBottom: 3 }}>Best stages for you</div>
            <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", marginBottom: 14 }}>
              BASED ON YOUR GENRE TASTE
            </div>
            {stageRecs.map(({ stage, pct }) => (
              <div key={stage.id} style={{
                padding: "12px 14px", borderRadius: 12, marginBottom: 8,
                background: "var(--paper-2)",
                borderLeft: "3px solid var(--line-2)",
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <div className="serif" style={{ fontSize: 18, lineHeight: 1 }}>{stage.name}</div>
                  <div className="mono" style={{ fontSize: 10, letterSpacing: 1.2, color: "var(--signal-ink)", fontWeight: 700 }}>
                    {pct}% MATCH
                  </div>
                </div>
                <div style={{ height: 3, background: "var(--line)", borderRadius: 3, overflow: "hidden", marginBottom: 6 }}>
                  <div style={{ width: `${pct}%`, height: "100%", background: "var(--signal)", borderRadius: 3 }} />
                </div>
                {/* Guarded like lineup.jsx:1115. `desc` is optional on a
                    stage — a gated scaffold can ship stages before their
                    programming is published, and this unguarded dereference
                    would crash the whole match panel. */}
                {stage.desc && (
                  <div className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--muted)" }}>
                    {stage.desc.toUpperCase()}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* ── Artist picks ──────────────────────────────── */}
        {showTiles ? (
          <section data-music-faces aria-labelledby="music-faces-h">
            <h2 id="music-faces-h" className="duo-title" style={{ margin: "0 0 10px", fontSize: 22 }}>Big names here</h2>
            <div className={tiles.length === 6 ? "vx-mosaic" : "vx-grid3"}>
              {tiles.map((a, i) => <VxFaceTile key={a.id} big={i === 0 && tiles.length === 6} name={a.name} sub={bigNameGenre(a)} onClick={() => setState(s => ({ ...s, artist: a.id }))} />)}
            </div>
          </section>
        ) : (recs.length > 0 || (connected && spotifyArtists === null)) && (<>
        <div className="serif" style={{ fontSize: 22, letterSpacing: -0.3, marginBottom: 3 }}>
          {connected && matched.length ? "Your matches" : connected && spotifyArtists === null ? "Loading your matches" : "Top picks for you"}
        </div>
        <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", marginBottom: 14 }}>
          {connected && matched.length ? "FROM YOUR SPOTIFY · TAP TO VIEW" : connected && spotifyArtists === null ? (scanProgress ? `SCANNING · ${scanProgress}` : "SCANNING YOUR LIBRARY…") : "HEADLINERS · TAP + TO SAVE"}
        </div>
        </>)}

        {connected && spotifyArtists === null && (
          <div style={{ marginBottom: 14 }}>
            {[1,2,3,4].map(i => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
                <div className="skel" style={{ width: 48, height: 48, borderRadius: 48, flexShrink: 0 }}/>
                <div style={{ flex: 1 }}>
                  <div className="skel" style={{ width: `${50 + i * 10}%`, height: 14, marginBottom: 6 }}/>
                  <div className="skel" style={{ width: "40%", height: 9 }}/>
                </div>
                <div className="skel" style={{ width: 34, height: 34, borderRadius: 34, flexShrink: 0 }}/>
              </div>
            ))}
          </div>
        )}

        {recs.map(a => {
          const realId  = a._realId || a.id;
          const stg     = STAGES.find(s => s.id === a.stage);
          const isSaved = state.saved.includes(realId);
          return (
            <div key={a.id} style={{
              display: "flex", alignItems: "center", gap: 12,
              padding: "10px 0", borderBottom: "1px solid var(--line)",
            }}>
              <ArtistSwatch artist={a} size={48} />
              <div role="button" tabIndex={0} aria-label={a.name} style={{ flex: 1, minWidth: 0, cursor: "pointer" }}
                   onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
                   onClick={() => setState({ ...state, artist: realId })}>
                <div className="serif" style={{ fontSize: 18, lineHeight: 1.1 }}>{a.name}</div>
                <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--muted)", marginTop: 2, textTransform: "uppercase" }}>
                  {stg?.name || "Stage TBA"} · DAY {a.day} · {setTimeLabel(a)}
                </div>
              </div>
              <button onClick={() => toggleSave(state, setState, realId)} className="hit" aria-pressed={isSaved} aria-label={isSaved ? `Remove ${a.name} from your lineup` : `Save ${a.name}`} style={{
                width: 34, height: 34, borderRadius: 34,
                background: isSaved ? "var(--ember)" : "transparent",
                color: isSaved ? "var(--ink)" : "var(--ink)",
                border: isSaved ? "none" : "1px solid var(--line-2)",
                cursor: "pointer", fontSize: 18, fontWeight: 300,
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>{isSaved ? "✓" : "+"}</button>
            </div>
          );
        })}

        {/* ── Discoveries: EDC artists you don't listen to yet, but should ── */}
        {connected && discoveries.length > 0 && (
          <>
            <div className="serif" style={{ fontSize: 22, letterSpacing: -0.3, marginTop: 24, marginBottom: 3 }}>
              Recommended for you
            </div>
            <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", marginBottom: 14 }}>
              ARTISTS THAT MATCH YOUR TASTE · NOT IN YOUR TOP YET
            </div>
            {discoveries.map(a => {
              const stg     = STAGES.find(s => s.id === a.stage);
              const isSaved = state.saved.includes(a.id);
              return (
                <div key={a.id} style={{
                  display: "flex", alignItems: "center", gap: 12,
                  padding: "10px 0", borderBottom: "1px solid var(--line)",
                }}>
                  <ArtistSwatch artist={a} size={48} />
                  <div role="button" tabIndex={0} aria-label={a.name} style={{ flex: 1, minWidth: 0, cursor: "pointer" }}
                       onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
                       onClick={() => setState({ ...state, artist: a.id })}>
                    <div className="serif" style={{ fontSize: 18, lineHeight: 1.1 }}>{a.name}</div>
                    <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--muted)", marginTop: 2, textTransform: "uppercase" }}>
                      {stg?.name || "Stage TBA"} · DAY {a.day} · {setTimeLabel(a)}
                    </div>
                    {a._reason && (
                      <div style={{ fontSize: 10, fontStyle: "italic", color: "var(--horizon)", marginTop: 3, lineHeight: 1.3 }}>
                        {a._reason}
                      </div>
                    )}
                  </div>
                  <button onClick={() => toggleSave(state, setState, a.id)} className="hit" aria-pressed={isSaved} aria-label={isSaved ? `Remove ${a.name} from your lineup` : `Save ${a.name}`} style={{
                    width: 34, height: 34, borderRadius: 34,
                    background: isSaved ? "var(--ember)" : "transparent",
                    color: isSaved ? "var(--ink)" : "var(--ink)",
                    border: isSaved ? "none" : "1px solid var(--line-2)",
                    cursor: "pointer", fontSize: 18, fontWeight: 300,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>{isSaved ? "✓" : "+"}</button>
                </div>
              );
            })}
          </>
        )}

        {/* ── All scanned artists ─────────────────────────── */}
        {connected && spotifyArtists !== null && spotifyArtists.length > 0 && (
          <div style={{ marginTop: 28, marginBottom: 8 }}>
            <button
              onClick={() => setShowAllArtists(v => !v)}
              style={{
                width: "100%", textAlign: "left", background: "none", border: "none",
                padding: 0, cursor: "pointer", display: "flex", alignItems: "center",
                justifyContent: "space-between",
              }}>
              <div>
                <div className="serif" style={{ fontSize: 22, letterSpacing: -0.3 }}>
                  Your scanned artists
                </div>
                <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", marginTop: 3 }}>
                  {spotifyArtists.length} ARTISTS FROM YOUR SPOTIFY
                </div>
              </div>
              <div className="mono" style={{ fontSize: 10, color: "var(--muted)", letterSpacing: 1 }}>
                {showAllArtists ? "▲ HIDE" : "▼ SHOW"}
              </div>
            </button>

            {showAllArtists && (
              <div style={{ marginTop: 14 }}>
                {[...spotifyArtists]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((a, i) => {
                    const srcLabel = a._source === "top" ? "TOP" : a._source === "recent" ? "RECENT" : a._source === "saved" ? "LIKED" : "PLAYLIST";
                    const srcColor = a._source === "top" ? "var(--ember)" : a._source === "recent" ? "var(--horizon)" : a._source === "saved" ? "#34d399" : "var(--muted)";
                    const isEdc = ARTISTS.some(e => e.name.toLowerCase() === a.name.toLowerCase());
                    return (
                      <div key={a.id || i} style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        padding: "7px 0", borderBottom: "1px solid var(--line)",
                      }}>
                        <div style={{ fontSize: 14, color: isEdc ? "var(--ink)" : "var(--muted)", fontWeight: isEdc ? 500 : 400 }}>
                          {a.name}{isEdc && <span style={{ fontSize: 10, color: "var(--ember-ink)", marginLeft: 6 }}>· ✓</span>}
                        </div>
                        <div className="mono" style={{ fontSize: 9, letterSpacing: 1, color: srcColor }}>{srcLabel}</div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}
        <PhotoCreditLink style={{ paddingTop: 20 }} />
      </ScrollBody>
    </ScreenFrame>
  );
}

// ── ME SCREEN ─────────────────────────────────────────────────
// ── Safety & care ─────────────────────────────────────────────
// The first row opens the ACTIVE festival's own page (data/festival-safety.js),
// never another festival's. Until 2026-12-26 every Insomniac festival opened one
// EDC Las Vegas page that had gone 404, and rows for Amnesty Boxes and a consent
// line had no source. A row shows only when its claim holds here: Ground Control
// where the festival's page names the team, Medical where the map has a medical
// pin. DanceSafe is read-up, not a claim of on-site drug checking.
// Gate: scripts/test-safety-links.mjs.
function safetyLinks() {
  const c = window.FESTIVAL_CONFIG || {};
  const own = (window.PLURSKY_FESTIVAL_SAFETY || {})[String(c.id || "").replace(/-\d{4}$/, "")] || { kind: "none" };
  const site = (c.officialEvent || {}).website;
  const rows = [];
  if (own.kind === "safety") {
    rows.push({ id: "guide", icon: "shield", title: "Health & safety", sub: "Medical help and staying safe, from the festival itself.", href: own.url });
  } else if (own.kind === "guide") {
    rows.push({ id: "guide", icon: "shield", title: "Festival guide", sub: "Entry and visitor information, from the festival itself.", href: own.url });
  } else if (site) {
    rows.push({ id: "guide", icon: "shield", title: "Official site", sub: "Check here for entry and safety details before you go.", href: site });
  }
  if (own.ground) {
    rows.push({ id: "ground", icon: "people", title: "Ground Control", sub: "The team in purple shirts. Flag them down if you or a friend needs a hand.", href: "https://www.insomniac.com/ground-control-and-hx/" });
  }
  if ((window.AMENITIES || []).some(a => a.type === "med")) {
    rows.push({ id: "medical", icon: "med", title: "Medical", sub: "Find the medical tents on the festival map.", tab: "map" });
  }
  rows.push({ id: "dancesafe", icon: "info", title: "DanceSafe", sub: "Drug information and harm reduction. Independent nonprofit.", href: "https://dancesafe.org/" });
  return rows;
}

function SafetyIcon({ kind, color }) {
  const stroke = color || "currentColor";
  if (kind === "shield") return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 L20 6 V12 C20 17 16 20.5 12 22 C8 20.5 4 17 4 12 V6 Z"/><path d="M9 12 L11 14 L15 10"/></svg>;
  if (kind === "info") return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11 V16"/><circle cx="12" cy="8" r="0.7" fill={stroke}/></svg>;
  if (kind === "people") return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20 a6.5 6.5 0 0 1 13 0"/><path d="M16 4.8 a3.5 3.5 0 0 1 0 6.4"/><path d="M18 14 a6.5 6.5 0 0 1 3.5 6"/></svg>;
  if (kind === "med") return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round"><rect x="4" y="6" width="16" height="14" rx="2"/><path d="M12 10 V16"/><path d="M9 13 H15"/></svg>;
  return null;
}

// The faces of the saved sets across the top of the soundtrack card: reviewed
// photos only, no words on them. With fewer than three, the site's own scene.
function SoundtrackBand({ saved }) {
  const mine = new Set(savedInLineup(saved));
  const faces = ARTISTS.flatMap(a => { const rec = mine.has(a.id) && getPermanentArtistImage(a.name); return rec ? [{ id: a.id, rec }] : []; }).slice(0, 5);
  return (
    <div className="vx-band" data-soundtrack-band={faces.length >= 3 ? faces.length : 0} aria-hidden="true">
      {faces.length >= 3
        ? faces.map(({ id, rec }) => <span key={id}><img src={rec.url} alt="" loading="lazy" decoding="async" style={artistFaceStyle(rec)} /></span>)
        : <span><img src="./night-speakers.webp" alt="" loading="lazy" decoding="async" /></span>}
    </div>
  );
}

function SafetyCards({ state, setState }) {
  // Medical opens the map tab; after a festival the tab bar swaps Map for
  // Memories, so the row only shows while there is a map to open.
  const links = safetyLinks().filter(it => it.id !== "medical" || (state && setState));
  return (
    <div className="vx-safety">
      {links.map(item => {
        const onClick = item.href
          ? () => window.open(item.href, "_blank", "noopener")
          : () => setState({ ...state, tab: item.tab });
        return (
          // Board card: one icon well, the accent for every team and the
          // clash red only for Medical, so the colour still means "urgent".
          <button key={item.id} onClick={onClick} className="duo-card" style={{
            position: "relative", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10,
            padding: 14, border: "none",
            cursor: "pointer", textAlign: "left", color: "var(--ink)",
            fontFamily: "inherit",
          }}>
            <div className="duo-well" style={{
              width: 36, height: 36,
              display: "flex", alignItems: "center", justifyContent: "center",
              flexShrink: 0,
            }}>
              <SafetyIcon kind={item.icon} color={item.id === "medical" ? "var(--clash)" : "var(--acc-ink)"} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="duo-headline">{item.title}</div>
              <div className="duo-body-s duo-ink2" style={{ marginTop: 2, fontWeight: 400 }}>{item.sub}</div>
            </div>
            {item.href && (
              <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="2" style={{ position: "absolute", top: 16, right: 14 }}>
                <path d="M7 17 L17 7"/><path d="M9 7 H17 V15"/>
              </svg>
            )}
          </button>
        );
      })}
    </div>
  );
}

// Essentials checklist — persisted to localStorage so users can tick items
// off as they pack at home and the state is still there at the venue.
const PACK_ITEMS = [
  { id: "hydra",  label: "Hydration pack / Camelbak", emoji: "💧" },
  { id: "ear",    label: "Earplugs", emoji: "🎧" },
  { id: "sun",    label: "Sunscreen + lip balm", emoji: "☀️" },
  { id: "boots",  label: "Comfortable boots / sneakers", emoji: "👟" },
  { id: "jacket", label: "Light jacket (60°F at sunrise)", emoji: "🧥" },
  { id: "power",  label: "Phone charger / battery pack", emoji: "🔋" },
  { id: "cash",   label: "Cash + ID + bank card", emoji: "💳" },
  { id: "bandana",label: "Bandana / dust mask", emoji: "🌪️" },
  { id: "kandi",  label: "Kandi + totem (foldable)", emoji: "🌈" },
  { id: "snacks", label: "Snacks + gum", emoji: "🍭" },
];

function PackListCard() {
  const [checked, setChecked] = React.useState(() => {
    try { return JSON.parse(localStorage.getItem(`${FESTIVAL_CONFIG.id}_pack_v1`) || "{}"); }
    catch { return {}; }
  });
  const [custom, setCustom] = React.useState(() => {
    try { return JSON.parse(localStorage.getItem("pack_custom_v1") || "[]"); }
    catch { return []; }
  });
  const [draft, setDraft] = React.useState("");

  const saveChecked = (next) => {
    setChecked(next);
    try { localStorage.setItem(`${FESTIVAL_CONFIG.id}_pack_v1`, JSON.stringify(next)); } catch {}
  };
  const saveCustom = (next) => {
    setCustom(next);
    try { localStorage.setItem("pack_custom_v1", JSON.stringify(next)); } catch {}
  };

  const toggle = (id) => saveChecked({ ...checked, [id]: !checked[id] });

  const addItem = () => {
    const label = draft.trim();
    if (!label) return;
    const id = "c_" + Date.now();
    saveCustom([...custom, { id, label, emoji: "📝" }]);
    setDraft("");
  };
  const removeCustom = (id) => {
    saveCustom(custom.filter(it => it.id !== id));
    const next = { ...checked };
    delete next[id];
    saveChecked(next);
  };

  const allItems = [...PACK_ITEMS, ...custom];
  const done = allItems.filter(i => checked[i.id]).length;

  const itemRow = (it, isLast, isCustom) => (
    <div key={it.id} style={{
      display: "flex", alignItems: "center", gap: 12,
      padding: "0 4px", minHeight: 48,
      borderBottom: isLast ? "none" : "1px solid var(--line)",
    }}>
      <button onClick={() => toggle(it.id)} role="checkbox" aria-checked={!!checked[it.id]} style={{
        display: "flex", alignItems: "center", gap: 12, flex: 1, minHeight: 48,
        background: "transparent", border: "none", cursor: "pointer", textAlign: "left", padding: 0,
      }}>
        <span style={{
          width: 22, height: 22, borderRadius: "var(--rad-xs)",
          background: checked[it.id] ? "var(--acc)" : "transparent",
          border: `1.5px solid ${checked[it.id] ? "var(--acc)" : "var(--line-2)"}`,
          display: "flex", alignItems: "center", justifyContent: "center",
          color: "var(--on-acc)", fontSize: 12, fontWeight: 700,
          flexShrink: 0, transition: "all .15s",
        }}>{checked[it.id] ? "✓" : ""}</span>
        <span style={{ fontSize: 14, opacity: 0.7, width: 22, textAlign: "center" }}>{it.emoji}</span>
        <span className="duo-body-s" style={{
          flex: 1, fontWeight: 400, fontSize: 15,
          color: checked[it.id] ? "var(--ink-2)" : "var(--ink)",
          textDecoration: checked[it.id] ? "line-through" : "none",
          transition: "color .15s",
        }}>{it.label}</span>
      </button>
      {isCustom && (
        <button onClick={() => removeCustom(it.id)} aria-label="Remove item" style={{
          background: "transparent", border: "none", cursor: "pointer",
          color: "var(--ink-2)", fontSize: 18, lineHeight: 1, minWidth: 44, minHeight: 44, flexShrink: 0,
        }}>×</button>
      )}
    </div>
  );

  return (
    <div className="duo-card" style={{ marginTop: 20, padding: 16 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 6 }}>
        <div className="duo-headline">Pack list</div>
        <div className="duo-data-s" style={{ color: done === allItems.length ? "var(--acc-ink)" : "var(--ink-2)" }}>
          {done}/{allItems.length} {done === allItems.length && "✓"}
        </div>
      </div>
      {PACK_ITEMS.map((it, i) => itemRow(it, i === allItems.length - 1 && custom.length === 0, false))}
      {custom.map((it, i) => itemRow(it, i === custom.length - 1, true))}
      {/* Add custom item */}
      <div style={{ display: "flex", gap: 8, marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
        <input
          type="text"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => e.key === "Enter" && addItem()}
          placeholder="Add an item…"
          aria-label="Add an item"
          className="duo-input"
          style={{ flex: 1, padding: "0 14px", background: "var(--s3)", boxShadow: "none" }}
        />
        <button onClick={addItem} className="duo-btn" style={{
          background: draft.trim() ? "var(--acc)" : "var(--s3)",
          color: draft.trim() ? "var(--on-acc)" : "var(--ink-2)",
          minHeight: 44, padding: "0 16px",
          cursor: draft.trim() ? "pointer" : "default",
        }}>Add</button>
      </div>
    </div>
  );
}

// Me+ / Plenty of Fish-modeled badges section. Festival milestones
// derived from state.saved + the ACTIVE festival's ARTISTS/STAGES data.
// Earned badges render full-color; locked stay greyed out with their
// unlock criteria visible so users know what to chase.
//
// v227: badge defs are festival-aware. Core badges derive their numbers
// from the active festival's data ("All N Stages"); flavored stage /
// special badges come from a per-festival pack below — ACL was showing
// EDC content (Quantum Valley, Sunrise Survivor, 30 Years Crew) because
// the old list hardcoded EDC stage ids + lore.
/* eslint-disable plursky/no-festival-literal -- one pack per festival, looked up by its id */
const _FESTIVAL_BADGE_PACKS = {
  "edc-lv-2026": (ctx) => [
    { id: "sunrise",       icon: "☀", name: "Sunrise Survivor", desc: "Save a set running past 2 AM",
      earned: ctx.savedArtists.some(a => (window.toNightMin?.(a.start) || 0) >= 18 * 60) },
    { id: "trance-fam",    icon: "△", name: "Trance Family",    desc: "Save 3+ Quantum Valley sets",        earned: ctx.byStage("quantum") >= 3 },
    { id: "house-heads",   icon: "⬡", name: "House Heads HQ",   desc: "Save 3+ Neon Garden sets",           earned: ctx.byStage("neon") >= 3 },
    { id: "techno-vault",  icon: "▣", name: "Techno Vault",     desc: "Save 3+ Circuit Grounds sets",       earned: ctx.byStage("circuit") >= 3 },
    { id: "bass-faithful", icon: "◆", name: "Bass Faithful",    desc: "Save 3+ Basspod or Wasteland sets",  earned: (ctx.byStage("basspod") + ctx.byStage("waste")) >= 3 },
    { id: "thirty-years",  icon: "✺", name: "30 Years Crew",    desc: "Part of EDC's 30th year",            earned: true },
  ],
  "acl-2026": (ctx) => [
    { id: "closing-time",   icon: "☾", name: "Closing Time",     desc: "Save a headline-hour set (8 PM+)",
      earned: ctx.savedArtists.some(a => (window.toNightMin?.(a.start) || 0) >= 12 * 60) },
    { id: "amex-front",     icon: "△", name: "Amex Front Row",   desc: "Save 3+ American Express sets",     earned: ctx.byStage("amex") >= 3 },
    // Re-keyed 2026-09-04 with the official grid. These two pointed at stages
    // that do not exist in 2026 — `honda` and `barton` were app inventions
    // (not on the official patron map) and are now deleted, and `bonus` has
    // ZERO 2026 programming. byStage() on any of them is permanently 0, so
    // both badges were unearnable by construction: visible, described, and
    // impossible. Re-pointed at stages the official grid actually programs,
    // keeping the same shape — one headline-stage badge, one digging badge.
    { id: "tmobile-faithful", icon: "⬡", name: "West Side Regular", desc: "Save 3+ T-Mobile Stage sets",
      earned: ctx.byStage("tmobile") >= 3 },
    { id: "crate-digger",   icon: "▣", name: "Crate Digger",     desc: "Save 3+ BMI or Tito's sets",
      earned: (ctx.byStage("bmi") + ctx.byStage("titos")) >= 3 },
    { id: "three-day",      icon: "◆", name: "Three-Day Texan",  desc: "Save a set on all 3 days",
      earned: new Set(ctx.savedArtists.map(a => a.day)).size >= 3 },
    { id: "zilker-crew",    icon: "✺", name: "Zilker Crew",      desc: "Two weekends in the park",           earned: true },
  ],
  // Re-keyed 2026-08-27 with the festival roll. These badges are NOT
  // 2026-lineup data — Ranch Arena / Sherwood Court / Tripolee / Honeybee
  // Hideout / Carousel Club are Electric Forest's recurring stages, so they
  // carry forward. Left keyed and ready for the 2027 flip session to fill in
  // the data layer; inert until then, since a gated festival can't be active.
  "electric-forest-2027": (ctx) => [
    { id: "canopy-after-dark", icon: "☾", name: "Canopy After Dark",  desc: "Save a set running past midnight",
      earned: ctx.savedArtists.some(a => (window.toNightMin?.(a.start) || 0) >= 24 * 60) },
    { id: "ranch-hand",        icon: "△", name: "Ranch Hand",         desc: "Save 3+ Ranch Arena sets",          earned: ctx.byStage("ranch") >= 3 },
    { id: "sherwood-spirit",   icon: "⬡", name: "Sherwood Spirit",    desc: "Save 3+ Sherwood Court sets",       earned: ctx.byStage("sherwood") >= 3 },
    { id: "tripolee-tribe",    icon: "▣", name: "Tripolee Tribe",     desc: "Save 3+ Tripolee sets",             earned: ctx.byStage("tripolee") >= 3 },
    { id: "hideout-regular",   icon: "◆", name: "Hideout Regular",    desc: "Save 3+ Honeybee Hideout or Carousel Club sets",
      earned: (ctx.byStage("honeybee") + ctx.byStage("carousel")) >= 3 },
    { id: "four-day-forester", icon: "✦", name: "Four-Day Forester",  desc: "Save a set on all 4 days",
      earned: new Set(ctx.savedArtists.map(a => a.day)).size >= 4 },
    { id: "forest-family",     icon: "✺", name: "Forest Family",      desc: "Part of Forest Family 2027",        earned: true },
  ],
};
/* eslint-enable plursky/no-festival-literal */

// Single source of truth for badge defs + earned state. BadgesSection AND
// the Me-grid earned count both call this — the old separate mirror in
// MeScreen desynced whenever the defs changed.
function _computeBadges(saved) {
  const ARTISTS = window.ARTISTS || [];
  const STAGES  = window.STAGES || [];
  const savedArtists = (saved || [])
    .map(id => ARTISTS.find(a => a.id === id))
    .filter(Boolean);
  const stageCount = new Set(savedArtists.map(a => a.stage)).size;
  const headlinerCount = savedArtists.filter(a => a.tier === 3).length;
  const byStage = (stageId) => savedArtists.filter(a => a.stage === stageId).length;
  // Hours of music saved across the run
  const totalMin = savedArtists.reduce((acc, a) => {
    const s = window.toNightMin?.(a.start) || 0;
    const e = window.toNightMin?.(a.end) || 0;
    return acc + Math.max(0, e - s);
  }, 0);
  const nStages = STAGES.length || 9;

  const core = [
    { id: "first-save",  icon: "✦", name: "First Save",            desc: "Save your first set",           earned: savedArtists.length >= 1 },
    { id: "all-stages",  icon: "◉", name: `All ${nStages} Stages`, desc: "Save a set from every stage",   earned: stageCount >= nStages },
    { id: "five-stages", icon: "◍", name: "Five Stages",           desc: "Save sets across 5+ stages",    earned: stageCount >= 5 },
    { id: "headliner",   icon: "★", name: "Headliner Hunter",      desc: "Save 3+ headliner sets",        earned: headlinerCount >= 3 },
    { id: "ten-deep",    icon: "▤", name: "Ten Deep",              desc: "10+ saved sets across the run", earned: savedArtists.length >= 10 },
    { id: "twenty-deep", icon: "▥", name: "Twenty Deep",           desc: "20+ saved sets across the run", earned: savedArtists.length >= 20 },
    { id: "marathon",    icon: "⌬", name: "Marathon",              desc: "6+ hours of saved music",       earned: totalMin >= 360 },
  ];
  const ctx = { savedArtists, byStage, stageCount, headlinerCount, totalMin };
  const pack = _FESTIVAL_BADGE_PACKS[window.FESTIVAL_CONFIG?.id];
  // Future festival without a curated pack → core + a main-stage badge
  const flavored = pack ? pack(ctx)
    : (window.FESTIVAL_CONFIG?.mainStageId ? [{
        id: "main-stage", icon: "◆", name: "Main Stage Regular",
        desc: "Save 3+ main-stage sets",
        earned: byStage(window.FESTIVAL_CONFIG.mainStageId) >= 3,
      }] : []);
  return [...core, ...flavored];
}

function BadgesSection({ state }) {
  const BADGES = _computeBadges(state.saved);
  const earned = BADGES.filter(b => b.earned);
  const locked = BADGES.filter(b => !b.earned);

  // Locked reads quieter through a flat well and ink-2 copy, never opacity
  // (opacity took the old locked rows under AA).
  const row = (b, on) => (
    <div key={b.id} className={on ? "duo-card" : "duo-well"} style={{
      display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", minHeight: 60,
    }}>
      <div aria-hidden="true" style={{
        width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
        background: on ? "var(--acc)" : "transparent",
        color: on ? "var(--on-acc)" : "var(--ink-2)",
        boxShadow: on ? "none" : "inset 0 0 0 1.5px var(--line-2)",
        display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17,
      }}>{b.icon}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="duo-headline" style={{ color: on ? "var(--ink)" : "var(--ink-2)" }}>{b.name}</div>
        <div className="duo-body-s duo-ink2" style={{ marginTop: 2, fontWeight: 400 }}>
          {on ? "Earned" : "Locked"} · {b.desc}
        </div>
      </div>
    </div>
  );

  return (
    <div style={{ marginBottom: 14 }}>
      <div className="duo-data-s duo-ink2" style={{ marginBottom: 8 }}>
        {earned.length} of {BADGES.length} earned
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {earned.map(b => row(b, true))}
        {locked.map(b => row(b, false))}
      </div>
    </div>
  );
}

// Runbuds-modeled History/Records section. Lives on the Me page below
// the 4-card grid. History rows = per-night recap (sets caught, total
// minutes, top stage color stripe). Records = derived superlatives
// (most saved on one night, top stage, longest single set, etc.).
function HistoryRecordsSection({ state, setState }) {
  const [view, setView] = React.useState("history"); // "history" | "records"

  const days = Object.keys(window.FESTIVAL_CONFIG?.dayDates || {})
    .map(Number).sort((a, b) => a - b);

  // Per-night stats — for HISTORY rows.
  const nights = days.map((n) => {
    const dayDate = window.FESTIVAL_CONFIG.dayDates[n] || {};
    const savedThisDay = (state.saved || [])
      .map((id) => window.ARTISTS.find((a) => a.id === id))
      .filter((a) => a && a.day === n);
    const totalMin = savedThisDay.reduce((acc, a) => {
      const s = window.toNightMin?.(a.start) || 0;
      const e = window.toNightMin?.(a.end) || 0;
      return acc + Math.max(0, e - s);
    }, 0);
    // Top stage = stage with the most saved sets on this night
    const stageCounts = {};
    savedThisDay.forEach((a) => { stageCounts[a.stage] = (stageCounts[a.stage] || 0) + 1; });
    const topStageId = Object.keys(stageCounts).sort((x, y) => stageCounts[y] - stageCounts[x])[0];
    const topStage = topStageId ? window.STAGES.find((s) => s.id === topStageId) : null;
    return {
      n,
      label: dayDate.short || `DAY ${n}`,
      name:  dayDate.name  || "",
      count: savedThisDay.length,
      totalMin,
      topStage,
      // Night n runs 08:00 on its date to 08:00 the next morning (toNightMin's
      // convention). Read off the real date: NOW.day falls back to the NEXT
      // set's day, so it called night 1 live before the festival and nothing
      // past after it.
      ..._nightWindowFlags(n),
    };
  });

  // Records — superlatives derived from the saved set
  const records = (() => {
    const out = [];
    const allSaved = (state.saved || [])
      .map((id) => window.ARTISTS.find((a) => a.id === id))
      .filter(Boolean);
    if (allSaved.length === 0) return out;
    // Most saved on one night
    const peakNight = nights.slice().sort((a, b) => b.count - a.count)[0];
    if (peakNight && peakNight.count > 0) {
      out.push({
        label: "BUSIEST NIGHT",
        value: `${peakNight.label} · ${peakNight.count}`,
        accent: peakNight.topStage?.color || "var(--ember)",
      });
    }
    // Top stage across the run
    const stageAll = {};
    allSaved.forEach((a) => { stageAll[a.stage] = (stageAll[a.stage] || 0) + 1; });
    const topId = Object.keys(stageAll).sort((x, y) => stageAll[y] - stageAll[x])[0];
    const topStage = topId ? window.STAGES.find((s) => s.id === topId) : null;
    if (topStage) {
      out.push({
        label: "TOP STAGE",
        value: `${topStage.name} · ${stageAll[topId]}×`,
        accent: topStage.color,
      });
    }
    // Longest single set
    const longest = allSaved.slice().sort((x, y) => {
      const xLen = (window.toNightMin?.(y.end) || 0) - (window.toNightMin?.(y.start) || 0);
      const yLen = (window.toNightMin?.(x.end) || 0) - (window.toNightMin?.(x.start) || 0);
      return xLen - yLen;
    })[0];
    if (longest) {
      const len = (window.toNightMin?.(longest.end) || 0) - (window.toNightMin?.(longest.start) || 0);
      if (len > 0) {
        out.push({
          label: "LONGEST SET",
          value: `${actDisplayName(longest.name)} · ${Math.floor(len / 60) ? `${Math.floor(len / 60)}h ` : ""}${len % 60}m`,
          accent: window.STAGES.find((s) => s.id === longest.stage)?.color || "var(--horizon)",
        });
      }
    }
    return out;
  })();

  return (
    <div style={{ marginBottom: 14 }}>
      <div className="duo-seg" role="radiogroup" aria-label="History or records" style={{ display: "inline-flex", marginBottom: 10 }}>
        {["history", "records"].map((k) => {
          const on = view === k;
          return (
            <button key={k} role="radio" aria-checked={on} onClick={() => setView(k)} className="duo-body-s" style={{
              minHeight: 36, padding: "0 14px", borderRadius: "var(--rad-pill)", border: "none",
              background: on ? "var(--s1)" : "transparent", boxShadow: on ? "var(--e1)" : "none",
              color: on ? "var(--ink)" : "var(--ink-2)", fontWeight: 650, cursor: "pointer",
            }}>{k === "history" ? "History" : "Records"}</button>
          );
        })}
      </div>

      {view === "history" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {nights.map((n) => (
            <button key={n.n}
              onClick={() => setState && setState(s => ({ ...s, tab: "memories", memoriesNight: n.n }))}
              className={"duo-card" + (n.isLive ? " duo-lift" : "")}
              style={{
                display: "flex", alignItems: "center", gap: 12,
                padding: "12px 12px 12px 16px", minHeight: 60,
                border: "none", cursor: "pointer", textAlign: "left",
                width: "100%", color: "var(--ink)",
              }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  {/* An empty night reads quieter through its title colour, not
                      opacity: opacity took every label on the row below AA. */}
                  <span className="duo-headline" style={{ color: n.count === 0 && !n.isLive ? "var(--ink-2)" : "var(--ink)" }}>
                    {n.name || `Night ${n.n}`}
                  </span>
                  {n.isLive && typeof DuoLive === "function" && <DuoLive />}
                </div>
                {n.count === 0 ? (
                  <div className="duo-body-s duo-ink2" style={{ marginTop: 2 }}>No sets saved yet</div>
                ) : <div className="duo-data-s duo-ink2" style={{ marginTop: 3, display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span>{n.count} {n.count === 1 ? "set" : "sets"}</span>
                  {n.totalMin > 0 && (
                    <span>· {Math.floor(n.totalMin / 60) ? `${Math.floor(n.totalMin / 60)}h ` : ""}{n.totalMin % 60}m</span>
                  )}
                </div>}
                {n.topStage && <div className="duo-body-s duo-ink2" style={{ marginTop: 1, fontWeight: 400 }}>Mostly {n.topStage.name}</div>}
              </div>
              <span className="duo-label" style={{
                flexShrink: 0,
                color: n.isPast ? "var(--ink-3)" : "var(--acc-ink)",
              }}>{n.isPast ? "Done" : n.isLive ? "Tonight" : "Upcoming"}</span>
              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M9 18 L15 12 L9 6"/></svg>
            </button>
          ))}
        </div>
      )}

      {view === "records" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {records.length === 0 ? (
            <div className="duo-card" style={{ padding: "18px 16px", textAlign: "center" }}>
              <div className="duo-headline" style={{ marginBottom: 4 }}>No records yet</div>
              <div className="duo-body-s duo-ink2">Save sets to unlock superlatives.</div>
            </div>
          ) : records.map((r, i) => (
            <div key={i} className="duo-card" style={{
              display: "flex", alignItems: "center", gap: 12,
              padding: "12px 16px", minHeight: 52,
            }}>
              <div className="duo-label duo-ink3" style={{ width: 118, flexShrink: 0 }}>{r.label}</div>
              <div className="duo-body-s duo-name" style={{ flex: 1, minWidth: 0, color: "var(--ink)" }}>
                {r.value}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Memories: photos + moments per night ──────────────────────────
// Metadata in localStorage (small JSON, sync access for MEMORIES count).
// Photos in IndexedDB (Blob-native, big quota on iOS Safari ~hundreds of MB).
// Zero backend cost — everything stays on-device.

const MOMENTS_KEY = "plursky_moments_v1";

function _readMoments() {
  try { return JSON.parse(localStorage.getItem(MOMENTS_KEY) || "{}"); }
  catch { return {}; }
}
let _momentSyncTimer = null;
function _writeMoments(all) {
  localStorage.setItem(MOMENTS_KEY, JSON.stringify(all));
  // Build 39 scan diagnostic: record which caller changed which records.
  // Read-only bookkeeping; it never alters what was just written.
  try { if (typeof _scanDiagLog === "function") _scanDiagLog("write", all, new Error().stack); } catch {}
  // Fire so cross-screen consumers (per-artist strip on Artist screen,
  // Recap counts, etc.) re-read without prop-drilling.
  try { window.dispatchEvent(new CustomEvent("plursky-moments-change")); } catch {}
  // Cloud-back the tags. Every moment write funnels through here — import,
  // retag, favorite, delete, Shazam write-back — so this one hook is the whole
  // sync trigger. Trailing debounce because import persists after EVERY file:
  // a 300-file batch pushes once when it settles, not 300 times. Silent and
  // best-effort — sbPushMoments no-ops when signed out or unconfigured.
  try {
    clearTimeout(_momentSyncTimer);
    _momentSyncTimer = setTimeout(() => {
      try { window.sbPushMoments?.()?.catch?.(() => {}); } catch {}
    }, 2500);
  } catch {}
}
// The count behind the Me-tab MEMORIES card. It has to be the ACTIVE
// festival's count, because tapping the card opens the Memories screen and
// that screen renders _activeMoments(). Measured 2026-09-07 on a seeded
// library of 42 moments with 3 on the active festival: the card said 42 and
// the screen it opened showed 3.
function _countMoments() {
  const all = _activeMoments(_readMoments());
  return Object.values(all).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
}


// Multi-festival scoping (v204). Moments share ONE localStorage key keyed by
// night, not festival — so without this filter EDC moments bleed onto the ACL
// page (both use nights 1/2/3). New moments are stamped with `festivalId` at
// creation; legacy moments (pre-v204, no festivalId) are backfilled by
// _maybeAutoArchive to the festival that was active when last seen. Here we
// keep a moment if it belongs to the ACTIVE festival; a legacy un-stamped
// moment is only shown when we haven't switched festivals (last seen === cur),
// so switching to a new festival hides the prior one's un-migrated moments too.
function _activeMoments(all) {
  const cur = window.FESTIVAL_CONFIG?.id;
  if (!cur) return all || {};
  let last = null;
  try { last = localStorage.getItem("plursky_last_festival_id"); } catch {}
  const out = {};
  for (const night of Object.keys(all || {})) {
    const arr = all[night];
    if (!Array.isArray(arr)) continue;
    const kept = arr.filter(m => m && (m.festivalId ? m.festivalId === cur : (!last || last === cur)));
    if (kept.length) out[night] = kept;
  }
  return out;
}

let _memDbP = null;
function _openMemDB() {
  if (_memDbP) return _memDbP;
  _memDbP = new Promise((resolve, reject) => {
    const req = indexedDB.open("plursky_memories", 1);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains("photos")) {
        db.createObjectStore("photos", { keyPath: "id" });
      }
    };
    req.onsuccess = e => resolve(e.target.result);
    req.onerror   = e => reject(e.target.error);
  });
  return _memDbP;
}
async function _putPhoto(id, blob) {
  const db = await _openMemDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("photos", "readwrite");
    tx.objectStore("photos").put({ id, blob, createdAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror    = e => reject(e.target.error);
  });
}
async function _getPhoto(id) {
  const db = await _openMemDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("photos", "readonly");
    const r  = tx.objectStore("photos").get(id);
    r.onsuccess = () => resolve(r.result?.blob || null);
    r.onerror   = e => reject(e.target.error);
  });
}
// Every key in the blob store. Only ever used to find ORPHANED POSTER
// FRAMES, which is why the caller filters to the `ps_` prefix before
// deleting anything — a sweep that could reach a real media blob would be a
// data-loss bug waiting for its first off-by-one.
async function _allPhotoKeys() {
  const db = await _openMemDB();
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("photos", "readonly");
      const r = tx.objectStore("photos").getAllKeys();
      r.onsuccess = () => resolve(Array.isArray(r.result) ? r.result : []);
      r.onerror = () => resolve([]);
    } catch { resolve([]); }
  });
}
async function _deletePhoto(id) {
  const db = await _openMemDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("photos", "readwrite");
    tx.objectStore("photos").delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror    = e => reject(e.target.error);
  });
}

// Compress on pick: 720px max edge, JPEG q0.78 → typical 80-150KB.
function _compressMomentImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const maxEdge = 720;
        const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        canvas.toBlob(blob => {
          if (blob) resolve(blob); else reject(new Error("blob conversion failed"));
        }, "image/jpeg", 0.78);
      };
      img.onerror = () => reject(new Error("image load failed"));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error("file read failed"));
    reader.readAsDataURL(file);
  });
}

// v135: videos go in as-is — no transcoding in-browser (would need FFmpeg
// WASM, way too heavy). Cap at 200 MB per clip so a stray 4K Cinematic
// can't blow out the IndexedDB quota in a single import.
const _MAX_VIDEO_BYTES = 200 * 1024 * 1024;
// Read a video's duration (seconds) by loading just its metadata. Used to
// stamp moments so tiles can show a 0:48-style badge like Photos/Facebook.
function _videoDuration(blob) {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(blob);
      const v = document.createElement("video");
      v.preload = "metadata";
      const done = (d) => { try { URL.revokeObjectURL(url); } catch {} resolve(Number.isFinite(d) && d > 0 ? d : null); };
      v.onloadedmetadata = () => done(v.duration);
      v.onerror = () => done(null);
      v.src = url;
      // iOS can stay silent on a clip it will not decode; no length badge
      // beats an import that never finishes.
      setTimeout(() => done(null), 8000);
    } catch { resolve(null); }
  });
}

// A still frame from a video, as a small image blob.
//
// Thumbnails used to render the clip ITSELF, in a <video preload="metadata">
// with a #t=0.1 fragment, and hope the browser painted that frame. iOS
// routinely does not — that is the black rectangle. It is also why a night of
// forty clips scrolled badly: forty live media elements, each holding a
// decoder, in one list.
//
// Best-effort by design. A codec the browser cannot decode, or a clip that is
// black at every sampled point, resolves null and the tile shows the quiet
// placeholder (_ThumbMedia), never a live <video>.
const _POSTER_MAX_EDGE = 640;
const _POSTER_TIMEOUT_MS = 8000;
// A frame is a black void when NOTHING in it is brighter than this: a shutter
// lead-in, a pocket, a lens cap. A dark night-set clip still has stage lights
// in it and passes, so only a frame with no highlights at all is skipped.
const _BLACK_MAX_LUMA = 40;
// "ok" | "black" | "unpainted". A frame read right after `seeked` can come
// back with nothing drawn (every pixel alpha 0) before the decoder has
// presented it (seen on CI Chromium as 19/20 posters). That is not a black
// frame: it is re-read, not skipped.
function _frameState(v) {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 24;
    const g = c.getContext("2d");
    g.drawImage(v, 0, 0, 24, 24);
    const d = g.getImageData(0, 0, 24, 24).data;
    let painted = false;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      painted = true;
      if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] > _BLACK_MAX_LUMA) return "ok";
    }
    return painted ? "black" : "unpainted";
  } catch { return "ok"; }
}
const _POSTER_PAINT_RETRIES = 6, _POSTER_PAINT_WAIT_MS = 50;
function _videoPosterBlob(blob) {
  return new Promise((resolve) => {
    let url = null, v = null, settled = false, timer = null;
    const done = (out) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      // Detach the source explicitly. Leaving a blob URL attached to a
      // detached <video> keeps the decoder alive on iOS, and a 40-clip
      // backfill would then hold 40 of them.
      try { if (v) { v.removeAttribute("src"); v.load(); } } catch {}
      try { if (url) URL.revokeObjectURL(url); } catch {}
      resolve(out);
    };
    timer = setTimeout(() => done(null), _POSTER_TIMEOUT_MS);
    try {
      url = URL.createObjectURL(blob);
      v = document.createElement("video");
      v.preload = "auto";
      v.muted = true; v.setAttribute("muted", "");
      v.playsInline = true; v.setAttribute("playsinline", "");
      const draw = () => {
        try {
          const w0 = v.videoWidth, h0 = v.videoHeight;
          if (!w0 || !h0) return done(null);
          const scale = Math.min(1, _POSTER_MAX_EDGE / Math.max(w0, h0));
          const c = document.createElement("canvas");
          c.width = Math.round(w0 * scale);
          c.height = Math.round(h0 * scale);
          c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
          c.toBlob(b => done(b || null), "image/jpeg", 0.75);
        } catch { done(null); }
      };
      // A hair in, not frame zero — the first frame of a phone clip is often
      // the shutter still opening. If that frame is still black, walk further
      // in; if every candidate is black, resolve null and the tile shows the
      // placeholder rather than a black poster.
      let times = [], at = 0;
      const seek = () => { try { v.currentTime = times[at]; } catch { draw(); } };
      v.onloadedmetadata = () => {
        // WebM from MediaRecorder (and some Android clips) reports Infinity
        // until fully read; sample a 4s window then, and seeks past the real
        // end clamp to the last frame.
        const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 4;
        times = [Math.min(0.6, Math.max(0.05, dur * 0.1)), dur * 0.25, dur * 0.5, dur * 0.75]
          .filter((t, i, a) => t < dur && (i === 0 || t > a[i - 1] + 0.05));
        if (v.readyState >= 2) seek(); else v.onloadeddata = seek;
      };
      const judge = (tries) => {
        if (settled) return;
        const st = _frameState(v);
        if (st === "unpainted" && tries < _POSTER_PAINT_RETRIES) return setTimeout(() => judge(tries + 1), _POSTER_PAINT_WAIT_MS);
        if (st === "ok") return draw();
        if (++at < times.length) return seek();
        done(null);
      };
      v.onseeked = () => judge(0);
      v.onerror = () => done(null);
      v.src = url;
    } catch { done(null); }
  });
}

async function _processMomentMedia(file) {
  if (/^image\//.test(file.type)) {
    return { blob: await _compressMomentImage(file), kind: "image" };
  }
  if (/^video\//.test(file.type)) {
    if (file.size > _MAX_VIDEO_BYTES) {
      throw new Error(`Video too large (${Math.round(file.size / 1048576)} MB > 200 MB cap)`);
    }
    // Store raw — modern iOS records H.265/HEVC which Safari plays natively.
    const duration = await _videoDuration(file);
    // The poster is generated ONCE, here, while the file is already in hand.
    // Null is fine and expected for a codec this browser cannot decode.
    const poster = await _videoPosterBlob(file);
    return { blob: file, kind: "video", duration, poster };
  }
  throw new Error("Unsupported file type: " + file.type);
}

// Fallback ladder when EXIF is missing:
//   1. XMP date (handled in _parseExifMeta — it scans XMP segments too now)
//   2. Filename pattern (iOS "Screenshot ..." / "Photo on ..." / Android
//      IMG_YYYYMMDD_HHMMSS)
//   3. file.lastModified — BUT only if it's clearly the original capture
//      time, not the WebKit conversion timestamp. iOS WKWebView's
//      HEIC→JPEG conversion sets lastModified to "now"; trusting that
//      would dump every photo into the current festival night fallback.
//      The heuristic: lastModified within 30s of now ⇒ conversion stamp,
//      skip it.
function _metaFromFile(file, exifMeta) {
  const out = {
    date: exifMeta?.date || null,
    lat: exifMeta?.lat ?? null,
    lng: exifMeta?.lng ?? null,
    takenAtSource: exifMeta?.timestampSource || (exifMeta?.date ? (/^video\//.test(file?.type || "") ? "video" : "exif") : "none"),
    locationSource: exifMeta?.locationSource || ((exifMeta?.lat != null && exifMeta?.lng != null) ? (/^video\//.test(file?.type || "") ? "video-gps" : "exif-gps") : "none"),
  };
  if (!out.date) {
    const fileDate = _parseFilenameDate(file?.name);
    if (fileDate) { out.date = fileDate; out.takenAtSource = "filename"; }
  }
  if (!out.date && file?.lastModified) {
    const ageMs = Date.now() - file.lastModified;
    // <30s old = almost certainly WebKit's conversion timestamp, not the
    // photo's real capture time. Skip in that case so the moment lands
    // as fallback (truthfully no-date) rather than tagged to today's
    // night using a manufactured timestamp.
    if (ageMs >= 30 * 1000) {
      const d = new Date(file.lastModified);
      const fileDate = {
        yr: d.getFullYear(), mo: d.getMonth() + 1, dy: d.getDate(),
        hh: d.getHours(), mm: d.getMinutes(), ss: d.getSeconds(),
      };
      // v235: was _photoFestivalNight(fileDate) — the ACTIVE festival only, so
      // a real EDC capture time was rejected as junk whenever ACL happened to
      // be selected, and the photo imported as no-date/fallback. Any festival
      // we know about claiming the timestamp is enough to trust it.
      if (_someFestivalClaimsCaptureTime(fileDate)) { out.date = fileDate; out.takenAtSource = "file-lastModified"; }
    }
  }
  // ── 0.4: is this capture time actually the capture time? ──────────────
  // iMessage and most social re-encodes REWRITE the capture time to the
  // moment of export and strip GPS with it. Measured on a real batch: 10 of
  // 19 videos arrived re-stamped. The tell is that the "capture" time and the
  // file's own mtime agree almost exactly, because both were written by the
  // same re-encode — a genuine capture is minutes to months older than the
  // file that carries it.
  //
  // Deliberately NOT silent: the old behaviour stamped a manufactured
  // timestamp into a real festival night, which is the worst outcome — wrong
  // AND confident. A moment flagged here still imports and still gets its best
  // guess; it just says out loud that the date is unproven.
  //
  // False positive: a photo taken and imported within two minutes. It costs a
  // confirm chip, and the asymmetry is the point — a visible ask beats a
  // silent mis-file. (Both sides are read in device-local time, which is the
  // same clock the re-encode wrote, so the comparison holds.)
  if (out.date && file?.lastModified) {
    const capMs = new Date(out.date.yr, out.date.mo - 1, out.date.dy,
                           out.date.hh, out.date.mm, out.date.ss || 0).getTime();
    const deltaMs = Math.abs(capMs - file.lastModified);
    if (isFinite(deltaMs) && deltaMs <= _DATE_UNVERIFIED_WINDOW_MS) {
      out.dateUnverified = true;
      out.dateUnverifiedDeltaS = Math.round(deltaMs / 1000);
    }
  }
  return out;
}

function _momentTakenAtToDateParts(takenAt) {
  const m = String(takenAt || "").match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return { yr: +m[1], mo: +m[2], dy: +m[3], hh: +m[4], mm: +m[5], ss: +(m[6] || 0) };
}

function _momentDatePartsToTakenAt(date) {
  if (!date) return null;
  return `${date.yr}-${String(date.mo).padStart(2,"0")}-${String(date.dy).padStart(2,"0")} ${String(date.hh).padStart(2,"0")}:${String(date.mm).padStart(2,"0")}`;
}

function _mediaFingerprintParts(fp) {
  const parts = String(fp || "").split("_");
  if (parts.length < 3) return null;
  const size = parts[1];
  const basename = parts.slice(2).join("_").toLowerCase();
  if (!/^\d+$/.test(size) || !basename) return null;
  return { size, basename };
}

// The same photo arriving by two doors (Pick, then Scan) gets two export
// names, so the full fingerprint (hash_size_name) differs and the name-bound
// check imported it twice (#384 review: 25 → 26). The content key drops the
// name: FNV-1a of the first 2 KB plus the byte size. A JPEG/HEIC's first 2 KB
// carry its EXIF block (capture time, camera), so two different shots that
// share both are not a realistic collision. Stored fingerprints are NOT
// rewritten; the key is derived from them on read.
function _fingerprintContentKey(fp) {
  const m = /^([0-9a-z]+)_(\d+)_/.exec(String(fp || ""));
  return m ? `${m[1]}_${m[2]}` : null;
}

// The content key only FINDS a candidate; it never decides. Two different
// shots can share a size and their first 2 KB (#384 review: 25 → 24, a photo
// silently lost), so a candidate is skipped only after a full-content check:
//   - an image imported since build 39 carries _contentSha256, the SHA-256 of
//     its whole original file, compared against the incoming file's;
//   - otherwise the stored copy is compared byte for byte: a video is stored
//     raw, so against the file itself; an older image was stored recompressed,
//     so against the incoming file run through the same compressor.
// Any doubt (no stored copy, no WebCrypto, a read error) imports the file:
// a possible duplicate the person can delete beats a photo that never lands.
// Videos are never hashed whole (up to 200 MB); the byte compare reads 4 MB
// slices, and only for a candidate.
async function _blobSha256Hex(blob) {
  const subtle = typeof crypto !== "undefined" ? crypto.subtle : null;
  if (!subtle || !blob) return null;
  const d = await subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, "0")).join("");
}
async function _blobsEqual(a, b) {
  if (!a || !b || a.size !== b.size) return false;
  const step = 4 * 1048576;
  for (let o = 0; o < a.size; o += step) {
    const [x, y] = await Promise.all([a.slice(o, o + step).arrayBuffer(), b.slice(o, o + step).arrayBuffer()]);
    const u = new Uint8Array(x), v = new Uint8Array(y);
    if (u.length !== v.length) return false;
    for (let i = 0; i < u.length; i++) if (u[i] !== v[i]) return false;
  }
  return true;
}
async function _confirmSameMedia(m, file, fileSha) {
  try {
    if (m?._contentSha256 && fileSha) return m._contentSha256 === fileSha;
    const stored = m?.photoId ? await _getPhoto(m.photoId) : null;
    if (!stored) return false;
    if (await _blobsEqual(stored, file)) return true;
    if (!/^image\//.test(file?.type || "")) return false;
    return await _blobsEqual(stored, await _compressMomentImage(file));
  } catch { return false; }
}

function _findArchivedVideoMomentForFingerprint(fp) {
  const cur = window.FESTIVAL_CONFIG?.id;
  if (!cur || !fp) return null;
  const target = _mediaFingerprintParts(fp);
  if (!target) return null;
  try {
    const archive = JSON.parse(localStorage.getItem("plursky_festival_archive_v1") || "{}");
    const archivedMoments = archive?.[cur]?.moments || {};
    const matches = [];
    for (const arr of Object.values(archivedMoments)) {
      if (!Array.isArray(arr)) continue;
      for (const m of arr) {
        if (!m || m.kind !== "video" || !m.takenAt) continue;
        const parts = _mediaFingerprintParts(m._fingerprint);
        if (parts && parts.size === target.size && parts.basename === target.basename) matches.push(m);
      }
    }
    return matches.length === 1 ? matches[0] : null;
  } catch { return null; }
}

function _recoverVideoMetaFromArchive(file, fp, meta) {
  if (!/^video\//.test(file?.type || "")) return null;
  const archiveMoment = _findArchivedVideoMomentForFingerprint(fp);
  const recoveredDate = _momentTakenAtToDateParts(archiveMoment?.takenAt);
  if (!archiveMoment || !recoveredDate) return null;
  // v235: any known festival, not just the active one — otherwise a video
  // whose own metadata is already good gets needlessly overwritten from the
  // archive purely because a different festival is on screen.
  // Named for the question actually being asked. This was `parsedNight`, read
  // off a {festivalId, night} record — but the ordinal was never used as a
  // number, only compared to null, so the name promised a precision the value
  // never had and the festivalId beside it was an ordering accident nobody
  // consumed. Same behaviour, no invented facts in the return.
  const captureTimeIsClaimed = (meta?.date || meta?.rawUtcMs != null)
    ? _someFestivalClaimsCaptureTime(meta.date, meta.rawUtcMs) : false;
  if (captureTimeIsClaimed && meta?.takenAtSource !== "file-lastModified" && meta?.takenAtSource !== "none") return null;
  return {
    meta: { ...(meta || {}), date: recoveredDate, takenAtSource: "archive-recovered" },
    moment: archiveMoment,
  };
}

function _fmtMomentTime(ts) {
  const d = new Date(ts);
  let h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m.toString().padStart(2, "0")} ${ampm}`;
}

// `enabled` gates the IndexedDB read + object-URL creation. Passing it false
// (e.g. for an off-screen MomentCard) keeps the URL unallocated and revokes
// any existing one — bounding decoded-image memory in long lists WITHOUT
// unmounting the card (so in-progress edit state survives). Defaults true so
// the many call sites that always want the photo are unchanged.
// Poster keys are derived from the moment id and always carry this prefix.
// The prefix is load-bearing: the orphan sweep below only ever considers
// keys that start with it.
const _POSTER_PREFIX = "ps_";
function _posterKey(momentId) { return _POSTER_PREFIX + momentId; }

// Writing `posterId` back onto a moment is a localStorage write, a global
// event and a debounced cloud push. Backfilling forty clips one at a time
// would fire forty of those DURING A SCROLL — the exact stall this whole
// change exists to remove. So the patches coalesce into one write.
const _posterTried = new Set();
let _posterPatchQueue = new Map();
let _posterPatchTimer = null;
function _queuePosterPatch(momentId, posterId) {
  _posterPatchQueue.set(momentId, posterId);
  clearTimeout(_posterPatchTimer);
  _posterPatchTimer = setTimeout(() => {
    const q = _posterPatchQueue;
    _posterPatchQueue = new Map();
    try {
      const all = _readMoments();
      let changed = false;
      for (const night of Object.keys(all)) {
        const arr = Array.isArray(all[night]) ? all[night] : [];
        all[night] = arr.map(m => {
          const pid = m && q.get(m.id);
          if (!pid || m.posterId === pid) return m;
          changed = true;
          return { ...m, posterId: pid };
        });
      }
      if (changed) _writeMoments(all);
    } catch {}
  }, 1500);
}

// Poster blobs are derived data with no owner once their moment is gone, and
// every delete path (single delete, night purge, clear-all) drops the moment
// without knowing posters exist. Rather than teach each of them, sweep: any
// `ps_` key with no live moment claiming it is garbage. Runs once per session.
let _posterSweepDone = false;
async function _sweepOrphanPosters() {
  if (_posterSweepDone) return 0;
  _posterSweepDone = true;
  try {
    const keys = (await _allPhotoKeys()).filter(k => typeof k === "string" && k.startsWith(_POSTER_PREFIX));
    if (!keys.length) return 0;
    // Another account's moments, set aside on this device, still use theirs.
    for (let i = 0; i < localStorage.length; i++) if (/^plursky_aside_v1~.*~plursky_moments_v1~$/.test(localStorage.key(i))) return 0;
    const live = new Set();
    const all = _readMoments();
    for (const night of Object.keys(all)) {
      for (const m of all[night] || []) if (m && m.id) live.add(_posterKey(m.id));
    }
    let freed = 0;
    for (const k of keys) {
      if (live.has(k)) continue;
      try { await _deletePhoto(k); freed++; } catch {}
    }
    return freed;
  } catch { return 0; }
}

// ── Media state machine (v341) ─────────────────────────────────────────────
// THE BUG THIS REPLACES: the old hook held `url = null` forever when the local
// lookup AND the cloud restore both came back empty. Every surface reads "no
// url yet" as "still loading", so a photo this device will never have shimmers
// until the user gives up. There was no state that meant "this is not coming".
//
// Five states, and four of them are terminal-or-actionable:
//   loading      — a lookup is in flight
//   ready        — `url` is an object URL
//   unavailable  — the blob is not local and the cloud backup does not hold it
//   offline      — the cloud lookup was REJECTED; retryable, auto on reconnect
//   error        — the local store itself threw
// plus `none` for a moment that has no media at all (text-only).
//
// `offline` is decided by the cloud call REJECTING, not by `navigator.onLine`.
// A device can be nominally online and still fail the request (captive portal,
// dead DNS, Supabase down), and calling that "unavailable" would tell the user
// their photo is gone when it is one retry away. Conversely `navigator.onLine`
// is only consulted when there is no cloud path to try at all.
const _MEDIA_NONE = "none", _MEDIA_LOADING = "loading", _MEDIA_READY = "ready";
const _MEDIA_UNAVAILABLE = "unavailable", _MEDIA_OFFLINE = "offline", _MEDIA_ERROR = "error";

function useMomentMedia(photoId, enabled = true) {
  const [st, setSt] = React.useState(() => ({ url: null, status: photoId && enabled ? _MEDIA_LOADING : _MEDIA_NONE }));
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    if (!photoId || !enabled) { setSt({ url: null, status: _MEDIA_NONE }); return; }
    let cancelled = false;
    let objectUrl = null;
    setSt(s => (s.status === _MEDIA_LOADING && !s.url ? s : { url: null, status: _MEDIA_LOADING }));
    const settle = (next) => { if (!cancelled) setSt(next); };
    _getPhoto(photoId).then(async blob => {
      if (cancelled) return;
      // Restore-on-view: this device doesn't have the blob locally (fresh
      // install / cleared cache) — pull it from the cloud backup if present,
      // re-cache to IndexedDB, then show it. No-ops for never-backed-up photos.
      if (!blob) {
        const announceOffline = () => { try { window.dispatchEvent(new CustomEvent("plursky-media-offline")); } catch {} };
        if (typeof window.sbDownloadMomentMedia !== "function") {
          // No cloud path to try. Only HERE does connectivity decide the
          // state, because there is no request whose outcome could.
          const st = (typeof navigator !== "undefined" && navigator.onLine === false) ? _MEDIA_OFFLINE : _MEDIA_UNAVAILABLE;
          if (st === _MEDIA_OFFLINE) announceOffline();
          settle({ url: null, status: st });
          return;
        }
        let cloud = null;
        try {
          cloud = await window.sbDownloadMomentMedia(photoId);
        } catch {
          // REJECTED — the backup may well hold it; we could not ask.
          announceOffline();
          settle({ url: null, status: _MEDIA_OFFLINE });
          return;
        }
        if (cancelled) return;
        if (!cloud) {
          // Answered, and the answer is no. This one is genuinely gone.
          settle({ url: null, status: _MEDIA_UNAVAILABLE });
          return;
        }
        try { await _putPhoto(photoId, cloud); } catch {}
        blob = cloud;
      }
      if (cancelled) return;
      objectUrl = URL.createObjectURL(blob);
      settle({ url: objectUrl, status: _MEDIA_READY });
    }).catch(() => settle({ url: null, status: _MEDIA_ERROR }));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoId, enabled, attempt]);
  // Explicit retry, and an automatic one when the browser reports it is back.
  // Only `offline` auto-retries: re-running an `unavailable` on every network
  // blip would hammer the backup for an object it has already said it lacks.
  const retry = React.useCallback(() => setAttempt(a => a + 1), []);
  const offline = st.status === _MEDIA_OFFLINE;
  React.useEffect(() => {
    if (!offline) return;
    const back = () => setAttempt(a => a + 1);
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [offline]);
  return { url: st.url, status: st.status, retry };
}

// Back-compat: the ten call sites that only ever wanted the URL keep working
// unchanged. Surfaces that show a designed terminal state use useMomentMedia
// (or useMomentThumb, which now forwards the status).
function useMomentPhoto(photoId, enabled = true) {
  return useMomentMedia(photoId, enabled).url;
}

// Resolve (and if necessary create) a video's poster frame. Module-level and
// promise-deduped, so ten tiles mounting the same clip decode it once, and a
// tile that scrolls away mid-decode still finishes its write instead of
// leaving the work to be redone.
const _posterInflight = new Map();

// Poster EXTRACTION never runs inside a scroll. Reading a stored poster (the
// common case) is immediate; a clip with none — imported before posters
// existed — queues here: one clip at a time, each started from an idle
// callback and pushed back while the page is still scrolling. Before this the
// backfill ran on tile mount, so scrolling an old library read and decoded
// clips mid-fling.
const _posterQueue = [];
let _posterBusy = false, _lastScrollAt = 0;
try { window.addEventListener("scroll", () => { _lastScrollAt = Date.now(); }, { capture: true, passive: true }); } catch {}
function _posterIdle(fn) {
  return new Promise((resolve, reject) => { _posterQueue.push({ fn, resolve, reject }); _posterPump(); });
}
function _posterPump() {
  if (_posterBusy || !_posterQueue.length) return;
  _posterBusy = true;
  const later = () => (typeof requestIdleCallback === "function" ? requestIdleCallback(go, { timeout: 3000 }) : setTimeout(go, 250));
  function go() {
    if (Date.now() - _lastScrollAt < 400) { later(); return; }
    const job = _posterQueue.shift();
    Promise.resolve().then(job.fn).then(job.resolve, job.reject)
      .finally(() => { _posterBusy = false; _posterPump(); });
  }
  later();
}

function _ensurePoster(moment) {
  const id = moment && moment.id;
  if (!id) return Promise.resolve(null);
  if (_posterInflight.has(id)) return _posterInflight.get(id);
  const key = _posterKey(id);
  const job = (async () => {
    let blob = await _getPhoto(key).catch(() => null);
    if (blob) return blob;
    // No stored poster: either a clip imported before posters existed, or one
    // whose codec we could not decode last time. `_posterTried` makes the
    // second case cost one attempt per session rather than one per scroll.
    if (_posterTried.has(id)) return null;
    // Reading the whole clip and decoding a frame waits for _posterIdle.
    blob = await _posterIdle(async () => {
      const media = moment.photoId ? await _getPhoto(moment.photoId).catch(() => null) : null;
      return media ? _videoPosterBlob(media) : null;
    });
    if (!blob) { _posterTried.add(id); return null; }
    try { await _putPhoto(key, blob); _queuePosterPatch(id, key); } catch { return blob; }
    return blob;
  })();
  _posterInflight.set(id, job);
  job.catch(() => {}).then(() => _posterInflight.delete(id));
  return job;
}

// What a THUMBNAIL should show for a moment. Images are unchanged. Videos
// resolve to their poster frame, so a night of forty clips is forty <img>
// tags instead of forty live decoders — and the tile actually has a picture
// on it, which <video preload="metadata"> could never be relied on for.
//
// The clip itself is NEVER fetched for a thumbnail. No poster means the
// placeholder; the clip is read only when the user asks to play it.
//
// Posters deliberately do NOT go through useMomentPhoto — that hook's
// restore-on-view would fire a cloud request per tile for a key that is
// derived data and was never uploaded.
function useMomentThumb(moment, enabled = true) {
  const isVideo = moment && moment.kind === "video";
  const id = (moment && moment.id) || null;
  const [posterUrl, setPosterUrl] = React.useState(null);
  const [noPoster, setNoPoster] = React.useState(false);
  React.useEffect(() => {
    if (!enabled || !isVideo || !id) { setPosterUrl(null); setNoPoster(false); return; }
    let dead = false, objUrl = null;
    _ensurePoster(moment).then(blob => {
      if (dead) return;
      if (!blob) { setNoPoster(true); return; }
      objUrl = URL.createObjectURL(blob);
      setPosterUrl(objUrl);
    }).catch(() => { if (!dead) setNoPoster(true); });
    return () => { dead = true; if (objUrl) URL.revokeObjectURL(objUrl); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, isVideo, id]);
  // A video WITHOUT a poster never falls back to loading the clip: that put a
  // live <video> in every such tile and painted a black box on iOS. It reports
  // noPoster instead and _ThumbMedia draws the placeholder.
  const photo = useMomentMedia(!isVideo ? ((moment && moment.photoId) || null) : null, enabled);
  // One status for whichever path this moment actually uses. A video's poster
  // pipeline already terminates honestly (noPoster -> designed placeholder),
  // so it maps onto the same five names rather than growing a sixth.
  const status = !enabled || !moment || !moment.photoId
    ? _MEDIA_NONE
    : isVideo
      ? (posterUrl ? _MEDIA_READY : (noPoster ? _MEDIA_UNAVAILABLE : _MEDIA_LOADING))
      : photo.status;
  return {
    url: posterUrl || photo.url,
    isPoster: !!posterUrl,
    noPoster: isVideo && noPoster && !posterUrl,
    status,
    retry: photo.retry,
  };
}

// The one way a thumbnail shows a moment's media. Videos show their poster
// frame as an <img>; when no poster could be made they show a quiet placeholder
// with the clip length. A thumbnail NEVER mounts a <video> (verify.mjs "video
// thumbnail" gate), so an idle library holds zero decoders. `showLength` is off
// where the tile already carries a _VideoBadge.
function _ThumbMedia({ moment, thumb, showLength = true }) {
  const fill = { width: "100%", height: "100%", display: "block" };
  // The terminal-state word ("Missing", "Offline", "Error") is shown only
  // when it fits the tile whole: first as set, then with no letter-spacing,
  // else not at all (the glyph stays, and the aria-label always carries the
  // full meaning). A clipped half-word is never drawn. It re-fits when the
  // type size changes (iOS text size, 200% text), not only on mount.
  const termBox = React.useRef(null), termWord = React.useRef(null);
  const termStatus = thumb && !thumb.url ? thumb.status : null;
  React.useLayoutEffect(() => {
    const box = termBox.current, word = termWord.current;
    if (!box || !word) return;
    const glyph = box.firstChild;
    const fit = () => {
      word.style.letterSpacing = "";
      word.style.display = "";
      const bs = getComputedStyle(box);
      const roomW = box.clientWidth - (parseFloat(bs.paddingLeft) || 0) - (parseFloat(bs.paddingRight) || 0);
      const roomH = box.clientHeight - (parseFloat(bs.paddingTop) || 0) - (parseFloat(bs.paddingBottom) || 0);
      const fits = () => word.scrollWidth <= roomW && (glyph ? glyph.offsetHeight : 0) + 2 + word.offsetHeight <= roomH;
      if (fits()) return;
      word.style.letterSpacing = "0";
      if (fits()) return;
      word.style.display = "none";
    };
    fit();
    if (typeof ResizeObserver !== "function") return;
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    if (glyph) ro.observe(glyph);
    return () => ro.disconnect();
  }, [termStatus]);
  const label = _momentMediaLabel(moment);
  if (thumb && thumb.url) return <img src={thumb.url} alt={label} loading="lazy" decoding="async" style={{ ...fill, objectFit: "cover" }}/>;
  if (moment && moment.kind === "video" && thumb && thumb.noPoster) {
    return (
      <div role="img" aria-label={label} style={{
        ...fill, display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 6, boxSizing: "border-box",
        background: "var(--paper-3)", color: "var(--text-2)",
      }}>
        {showLength && (
          <span className="mono" style={{ fontSize: 9, letterSpacing: 0.8, fontWeight: 700 }}>
            {moment.duration ? _fmtClock(moment.duration) : "VIDEO"}
          </span>
        )}
      </div>
    );
  }
  // The terminal states. Before v341 every one of these fell through to the
  // skeleton below and shimmered forever; the skeleton is now reserved for a
  // lookup that is genuinely still in flight.
  const st = thumb && thumb.status;
  if (st === _MEDIA_UNAVAILABLE || st === _MEDIA_OFFLINE || st === _MEDIA_ERROR) {
    const copy = st === _MEDIA_OFFLINE ? { glyph: "☁", line: "Offline" }
               : st === _MEDIA_ERROR   ? { glyph: "!", line: "Error" }
               :                         { glyph: "✕", line: "Missing" };
    // The tile never grows (overflow hidden on the box). The word is fitted
    // by the layout effect at the top of _ThumbMedia: whole, tighter, or not
    // at all. It used to clip instead, and at 200% text the a11y gate caught
    // "Missing" squeezed to 20 of 28 px (#475 CI run 43968972833).
    return (
      <div ref={termBox} role="img" aria-label={`${label} — ${st === _MEDIA_OFFLINE ? "unavailable offline, retry when connected" : st === _MEDIA_ERROR ? "could not be read" : "media unavailable"}`} style={{
        ...fill, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        gap: 2, boxSizing: "border-box", padding: "4px 2px", overflow: "hidden",
        background: "var(--paper-3)", color: "var(--text-2)", textAlign: "center",
      }}>
        <span aria-hidden="true" style={{ fontSize: 13, lineHeight: 1 }}>{copy.glyph}</span>
        {/* The word is NOT gated on showLength: showLength suppresses a clip's
            DURATION on tiles that already carry a badge, and "Missing" is not
            a duration. Gating it hid the state on covers and peak thumbs and
            left a glyph the user has to guess at. */}
        <span ref={termWord} className="mono" style={{ fontSize: 8, lineHeight: 1.2, letterSpacing: 0.6, fontWeight: 700, whiteSpace: "nowrap" }}>{copy.line}</span>
      </div>
    );
  }
  return <div className="skel" style={fill}/>;
}

// What a screen reader hears for a moment's media: "Video, 0:48, Rezz,
// Saturday" — kind, length, the set it is tagged to (or Untagged), and the
// night. Resolved against the MOMENT's festival, not the active one.
function _momentMediaLabel(m) {
  if (!m) return "";
  const fid = m.festivalId || (window.FESTIVAL_CONFIG && window.FESTIVAL_CONFIG.id);
  const a = m.artistId ? _artistsForFestival(fid).find(x => x.id === m.artistId) : null;
  const reg = (window.FESTIVALS_REGISTRY || []).find(e => e.config && e.config.id === fid);
  const d = reg && reg.config.dayDates && reg.config.dayDates[m.night];
  return [m.kind === "video" ? "Video" : "Photo", m.kind === "video" && m.duration ? _fmtClock(m.duration) : null,
          a ? a.name : "Untagged", d ? d.name : (m.night ? `Night ${m.night}` : null)].filter(Boolean).join(", ");
}

// One clip plays at a time, app-wide: a player going live stops whichever one
// was playing (feed card, lightbox or reel). Two feed cards could each be
// playing before this, two decoders and two soundtracks at once.
let _stopLivePlayer = null;
function useSolePlayer(live, stop) {
  const stopRef = React.useRef(stop);
  stopRef.current = stop;
  React.useEffect(() => {
    if (!live) return;
    const mine = () => stopRef.current();
    if (_stopLivePlayer) { try { _stopLivePlayer(); } catch {} }
    _stopLivePlayer = mine;
    return () => { if (_stopLivePlayer === mine) _stopLivePlayer = null; };
  }, [live]);
}

// A feed card's video: its poster until tapped, then a real player. The player
// is torn down when the clip ends or the card leaves the screen, and the clip's
// blob is only read once playback is asked for. The box is capped at 40% of the
// viewport so one portrait clip cannot fill a 375×667 screen.
function _TapToPlayVideo({ moment, height = "min(300px, 40vh)", style }) {
  const [playing, setPlaying] = React.useState(false);
  const [ref, onScreen] = useNearViewport("0px");
  React.useEffect(() => { if (!onScreen) setPlaying(false); }, [onScreen]);
  useSolePlayer(playing, () => setPlaying(false));
  const thumb = useMomentThumb(moment, !playing);
  const src = useMomentPhoto(playing ? moment.photoId : null);
  return (
    <div ref={ref} style={{ position: "relative", width: "100%", height, borderRadius: 10, overflow: "hidden", background: "var(--paper)", ...style }}>
      {playing && src ? (
        <video src={src} controls autoPlay playsInline onEnded={() => setPlaying(false)}
          style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}/>
      ) : (
        <button onClick={() => setPlaying(true)} aria-label={`Play ${_momentMediaLabel(moment).replace(/^Video/, "video")}`} style={{
          width: "100%", height: "100%", padding: 0, border: "none", background: "none", cursor: "pointer", position: "relative", display: "block",
        }}>
          <_ThumbMedia moment={moment} thumb={thumb} showLength={false}/>
          <span aria-hidden="true" style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
            <span style={{
              width: 52, height: 52, borderRadius: 52, background: "rgba(var(--shade-rgb),0.5)", color: "var(--media-ink)",
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: 19, paddingLeft: 3,
            }}>▶</span>
          </span>
          <_VideoBadge seconds={moment.duration} style={{ position: "absolute", bottom: 8, right: 8 }}/>
        </button>
      )}
    </div>
  );
}

// Returns [ref, near] — attach ref to an element; `near` flips true while it
// is within rootMargin of the viewport and false when it scrolls far away.
// Used to defer heavy work (photo loads) to on-screen rows without unmounting.
function useNearViewport(rootMargin = "600px 0px") {
  const ref = React.useRef(null);
  const [near, setNear] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!window.IntersectionObserver) { setNear(true); return; }
    const obs = new IntersectionObserver((entries) => {
      setNear(entries[entries.length - 1].isIntersecting);
    }, { rootMargin });
    obs.observe(el);
    return () => obs.disconnect();
  }, [rootMargin]);
  return [ref, near];
}

// ── Cloud media backup (Plursky+) ─────────────────────────────────
// P1: manual + wifi-only. P2: auto-backup (opt-in toggle) + a per-user storage
// cap so a phone full of 200MB videos can't run up the bill.
// Best-effort wifi gate: block only on a KNOWN cellular connection; allow when
// the type is unavailable (iOS WKWebView usually doesn't expose it).
function _onWifi() {
  try {
    const c = navigator.connection;
    if (c && c.type && !["wifi", "ethernet", "unknown"].includes(c.type)) return false;
  } catch {}
  return true;
}
const _BACKUP_SOFT_CAP = 1024 * 1024 * 1024;     // 1 GB — warn
const _BACKUP_HARD_CAP = 2 * 1024 * 1024 * 1024; // 2 GB — stop uploading
function _autoBackupOn() { try { return localStorage.getItem("plursky_autobackup") !== "0"; } catch { return true; } } // default on (Plus)
function _setAutoBackup(v) { try { localStorage.setItem("plursky_autobackup", v ? "1" : "0"); } catch {} }
function _fmtSize(b) { if (!b) return "0 MB"; const mb = b / 1048576; return mb >= 1024 ? (mb / 1024).toFixed(1) + " GB" : Math.max(1, Math.round(mb)) + " MB"; }
// Cloud bytes used = sum of per-moment backedUpBytes (accurate across deletes
// + re-uploads, unlike a running counter).
function _backedUpBytes(all) {
  let b = 0;
  for (const n of Object.keys(all)) for (const m of (all[n] || [])) if (m.backedUp) b += (m.backedUpBytes || 0);
  return b;
}

// Mirror every not-yet-backed-up moment photo/video to Supabase Storage, then
// stamp `backedUp` + `backedUpBytes` on the moment (one batched write at the
// end so we don't fire N re-renders). Stops at the hard cap. Returns
// {done, failed, total, capped, usedBytes, gpsHeld} or {error}; gpsHeld
// counts videos kept back because their GPS could not be proven stripped.
async function _backupMyWeekend(onProgress) {
  if (typeof window.sbUploadMomentMedia !== "function") return { error: "offline" };
  const user = window.sbGetUser ? await window.sbGetUser() : null;
  if (!user) return { error: "signin" };
  const all = _accountMoments(_readMoments());
  let usedBytes = _backedUpBytes(all);
  const pending = [];
  for (const n of Object.keys(all)) for (const m of (all[n] || [])) {
    if (m.photoId && !m.backedUp) pending.push(m);
  }
  let done = 0, failed = 0, capped = false;
  const succeeded = {}; // id -> bytes
  let gpsHeld = 0;
  for (const m of pending) {
    if (!_stillTheirs(user.id)) return { error: "signin" }; // another account's photos now
    let blob = await _getPhoto(m.photoId).catch(() => null);
    if (!blob) { failed++; onProgress?.({ done, failed, total: pending.length }); continue; }
    if (usedBytes + blob.size > _BACKUP_HARD_CAP) { capped = true; break; }
    // A stored video is the raw file, capture GPS included; only a copy with
    // the phone's own location metadata removed may leave the device (see
    // _stripVideoGps for what is and is not vetted). If the strip refuses
    // (null), the clip is held back, never sent as-is.
    if (m.kind === "video" || /^video\//.test(blob.type || "")) {
      const clean = await _stripVideoGps(blob);
      if (!clean) { gpsHeld++; onProgress?.({ done, failed, total: pending.length }); continue; }
      blob = clean.blob;
    }
    const ok = await window.sbUploadMomentMedia(m.photoId, blob);
    if (ok) { succeeded[m.id] = blob.size; usedBytes += blob.size; done++; } else failed++;
    onProgress?.({ done, failed, total: pending.length });
  }
  const ids = Object.keys(succeeded);
  if (ids.length) {
    const cur = _readMoments();
    for (const n of Object.keys(cur)) cur[n] = (cur[n] || []).map(x => succeeded[x.id] != null ? { ...x, backedUp: true, backedUpBytes: succeeded[x.id] } : x);
    _writeMoments(cur);
  }
  return { done, failed, total: pending.length, capped, usedBytes, gpsHeld };
}

// Single memory thumbnail for the home strip — loads its photo blob lazily.
function _HomeMemoryThumb({ moment, onClick }) {
  const thumb = useMomentThumb(moment), { url } = thumb;
  const artist = moment.artistId ? ARTISTS.find(a => a.id === moment.artistId) : null;
  return (
    <button onClick={onClick} style={{
      flexShrink: 0, width: 96, height: 128, borderRadius: 14,
      border: "1px solid var(--line)", overflow: "hidden", position: "relative",
      background: url ? "var(--paper)" : "var(--paper-2)", cursor: "pointer", padding: 0,
    }}>
      <_ThumbMedia moment={moment} thumb={thumb} showLength={false}/>
      {moment.kind === "video" && (
        <_VideoBadge seconds={moment.duration} style={{ position: "absolute", top: 6, right: 6 }}/>
      )}
      <div style={{
        position: "absolute", bottom: 0, left: 0, right: 0,
        background: "var(--media-scrim)",
        padding: "20px 8px 8px",
      }}>
        <div style={{ fontSize: 12, lineHeight: "16px", color: "var(--media-ink)", fontWeight: 600, textAlign: "left", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {artist ? artist.name : `Night ${moment.night}`}
        </div>
      </div>
    </button>
  );
}

// Tracks how many moments a night had the last time its recap was played or
// dismissed, so the "recap ready" nudge only re-appears when there are NEW
// moments since — never nags about a recap you've already seen.
function _readRecapSeen() {
  try { return JSON.parse(localStorage.getItem("plursky_recap_seen_v1") || "{}"); } catch { return {}; }
}
function _markRecapSeen(night, count) {
  try {
    const m = _readRecapSeen();
    m[night] = count;
    localStorage.setItem("plursky_recap_seen_v1", JSON.stringify(m));
  } catch {}
}

// Home-screen "Your Memories" strip (B) — horizontal scroll of the most
// recent captured photos/videos. Grows as the festival progresses; the
// retention loop's front door so the rewatch surface isn't buried in Me.
function HomeMemoriesStrip({ state, setState }) {
  const [rawAll, setAll] = React.useState(() => { try { return _readMoments(); } catch { return {}; } });
  // Scope to the active festival so EDC moments don't bleed onto the ACL home.
  const all = React.useMemo(() => _activeMoments(rawAll), [rawAll]);
  const [reel, setReel] = React.useState(null);
  React.useEffect(() => {
    const refresh = () => { try { setAll(_readMoments()); } catch {} };
    window.addEventListener("plursky-moments-change", refresh);
    return () => window.removeEventListener("plursky-moments-change", refresh);
  }, []);

  const recent = React.useMemo(() => {
    const flat = [];
    Object.values(all).forEach(arr => { if (Array.isArray(arr)) flat.push(...arr); });
    return flat
      .filter(m => m.photoId)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 10);
  }, [all]);

  // One-tap recap from Home plays the most-recent night chronologically —
  // same reel as Story's PLAY button, but a single tap from the front door.
  const reelData = React.useMemo(() => {
    if (!recent.length) return null;
    const night = recent[0].night || NOW.day || 1;
    const ms = (all[night] || []).filter(m => m.photoId).sort((a, b) => {
      const ta = a.takenAt || "", tb = b.takenAt || "";
      if (ta && tb) return ta.localeCompare(tb);
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    const DAYS = window.DAYS || [];
    const dm = DAYS.find(d => d.n === night);
    const label = dm ? (dm.label.charAt(0) + dm.label.slice(1).toLowerCase()) + " night" : `Night ${night}`;
    return { moments: ms, label, night };
  }, [all, recent]);

  // Proactive resurfacing: a recap is "ready" when the most-recent night has
  // enough moments to feel like a story (≥3) AND has new moments since the
  // user last played/dismissed it. This is the retention pull from the front
  // door — turns passive capture into an active rewatch prompt.
  const [seen, setSeen] = React.useState(_readRecapSeen);
  const recapReady = React.useMemo(() => {
    if (!reelData || reelData.moments.length < 3) return null;
    if (reelData.moments.length <= (seen[reelData.night] || 0)) return null;
    return reelData;
  }, [reelData, seen]);

  // Playing or dismissing both record the current count so the nudge won't
  // re-appear until there are genuinely new moments.
  const playRecap = (data) => { _markRecapSeen(data.night, data.moments.length); setSeen(_readRecapSeen()); setReel(data); };
  const dismissRecap = () => { if (recapReady) { _markRecapSeen(recapReady.night, recapReady.moments.length); setSeen(_readRecapSeen()); } };

  // #8 — "Last night in 15s." When a recap is ready, play a tight hero-ranked
  // highlight (best ~6, videos/peak shots first) instead of the full roll, and
  // frame it as a morning-after nudge when the app is opened the next day. We
  // don't force-autoplay (browsers block it + it's intrusive) — the auto-
  // surfaced nudge IS the trigger; one tap plays.
  const HIGHLIGHT_CAP = 6;
  const highlightReel = React.useMemo(() => {
    if (!recapReady) return null;
    const best = recapReady.moments.slice()
      .sort((a, b) => _heroScore(b) - _heroScore(a))
      .slice(0, HIGHLIGHT_CAP)
      .sort((a, b) => { const ta = a.takenAt || "", tb = b.takenAt || ""; return (ta && tb) ? ta.localeCompare(tb) : (a.createdAt || 0) - (b.createdAt || 0); });
    return { ...recapReady, moments: best };
  }, [recapReady]);
  const morningAfter = (() => {
    try {
      const h = parseInt((window.NOW?.time || "").split(":")[0], 10);
      const tonight = window.NOW?.night || window.NOW?.day || 0;
      return h >= 4 && h <= 15 && !!recapReady && recapReady.night < tonight;
    } catch { return false; }
  })();
  // SPEC-212 W4 retention hooks on the recap moment. Plus active and the
  // festival over: the card says the weekend is ready. Plus not active: ask the
  // store for the Monthly win-back offer; only a live offer (its words from
  // winBackCopy, so the store's own prices) adds a flat row under the card.
  const plusActive = _isPlusSub();
  const weekendReady = plusActive && !!recapReady && recapHookFestivalOver(window.FESTIVAL_CONFIG, Date.now());
  const [winBack, setWinBack] = React.useState(null);
  const [plusOpen, setPlusOpen] = React.useState(false);
  const recapNight = recapReady ? recapReady.night : null;
  React.useEffect(() => {
    if (recapNight == null || plusActive) { setWinBack(null); return; }
    let alive = true;
    _winBackOffer().then(o => {
      const copy = o ? winBackCopy(o) : null;
      if (!alive) return;
      setWinBack(copy);
      if (copy) _plusEvent("plus_winback_view", { product_id: o.productId, displayed_price: o.offerPrice, trigger: "recap" });
    }).catch(() => {});
    return () => { alive = false; };
  }, [recapNight, plusActive]);
  const playHighlights = () => {
    if (!recapReady || !highlightReel) return;
    _markRecapSeen(recapReady.night, recapReady.moments.length);
    setSeen(_readRecapSeen());
    setReel(highlightReel);
  };

  if (recent.length === 0) return null;
  const total = recent.length;
  const go = (night) => (window._pushNav || ((n) => setState({ ...state, ...n })))({ tab: "memories", memoriesNight: night, artist: null });
  const canRecap = reelData && reelData.moments.length >= 2;

  // Field Mode: one section header, one flat media row, and at most one
  // recap row on a raised surface. The accent is only the play control.
  return (
    <section data-animate style={{ margin: "0 -20px 24px" }}>
      {reel && (
        <MemoryReel
          moments={reel.moments}
          nightLabel={reel.label}
          night={reel.night}
          festival={window.FESTIVAL_CONFIG?.shortName || window.FESTIVAL_CONFIG?.name || ""}
          onClose={() => setReel(null)}
          onOpenArtist={(id) => setState({ ...state, tab: "lineup", artist: id })}
          onMakeVideo={() => setState({ ...state, tab: "recap", artist: null })}
        />
      )}
      <FieldSectionHeader title="Your memories" action={
        <div style={{ display: "flex", alignItems: "center" }}>
          {canRecap && !recapReady && (
            <button onClick={() => playRecap(reelData)} style={{ ...fieldIconBtn, width: "auto", gap: 6, padding: "0 10px", color: "var(--signal-ink)", fontSize: 15, fontWeight: 600 }}>
              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4 L20 12 L6 20 Z"/></svg>
              Play
            </button>
          )}
          <button onClick={() => go(NOW.day)} style={{ ...fieldIconBtn, width: "auto", padding: "0 4px", color: "var(--text-2)", fontSize: 15, fontWeight: 500 }}>See all</button>
        </div>
      } />
      {recapReady && (() => {
        const clips = (highlightReel || recapReady).moments;
        const vids = clips.filter(m => m.kind === "video").length;
        return (
          <div style={{ padding: "4px 20px 12px" }}>
            <button onClick={playHighlights} style={{
              width: "100%", display: "flex", alignItems: "center", gap: 12,
              padding: "12px 0 12px 12px", borderRadius: 14, cursor: "pointer",
              border: "none", textAlign: "left", background: "var(--paper-2)", color: "var(--ink)",
            }}>
              <span aria-hidden="true" style={{
                width: 44, height: 44, flexShrink: 0, borderRadius: 22,
                background: "var(--signal)", color: "var(--on-signal)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5 L19 12 L8 19 Z"/></svg>
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 11, lineHeight: "14px", fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--text-2)" }}>
                  {weekendReady ? "Your weekend is ready" : morningAfter ? "Last night in 15s" : "Recap ready"}
                </span>
                <span style={{ display: "block", fontSize: 17, lineHeight: "22px", fontWeight: 600, marginTop: 2 }}>
                  {morningAfter ? `Your ${recapReady.label}, recapped` : `Your ${recapReady.label}`}
                </span>
                <span style={{ display: "block", fontSize: 13, lineHeight: "18px", color: "var(--text-2)", marginTop: 2 }}>
                  {clips.length} best {clips.length === 1 ? "clip" : "clips"}{vids ? ` · ${vids} ${vids === 1 ? "video" : "videos"}` : ""}
                </span>
              </span>
              <span onClick={(e) => { e.stopPropagation(); dismissRecap(); }} role="button" aria-label="Dismiss" style={{
                width: 44, height: 44, flexShrink: 0, color: "var(--text-2)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6 L18 18 M18 6 L6 18"/></svg>
              </span>
            </button>
            {winBack && (
              <button data-recap-winback onClick={() => setPlusOpen(true)} style={{
                width: "100%", display: "flex", alignItems: "center", gap: 8, minHeight: 44,
                padding: "8px 0 0", border: "none", background: "none", cursor: "pointer",
                textAlign: "left", color: "var(--ink)",
              }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 15, lineHeight: "20px", fontWeight: 600 }}>{winBack.headline}</span>
                  <span style={{ display: "block", fontSize: 13, lineHeight: "18px", color: "var(--text-2)", marginTop: 2 }}>{winBack.line}</span>
                </span>
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ flexShrink: 0, color: "var(--text-2)" }}><path d="M9 6 L15 12 L9 18"/></svg>
              </button>
            )}
          </div>
        );
      })()}
      {plusOpen && <PlusSheet feature="everything in Plursky+" onClose={() => setPlusOpen(false)} />}
      <FieldMediaRow>
        {recent.map(m => (
          <_HomeMemoryThumb key={m.id} moment={m} onClick={() => go(m.night || NOW.day)} />
        ))}
      </FieldMediaRow>
    </section>
  );
}

// Short label for how a moment got its tag. Shown as a small chip so the
// user can tell at a glance whether the auto-tagger was confident or
// dropped this one into a fallback bucket they should retag.
// ── Setlist-to-photo song matching ──────────────────────────────
// Two sources: 1001tracklists (has timestamps, best for DJs) and
// setlist.fm (has API, best for live acts). Try 1001tl first.
// Everything resolves against the MOMENT's festival, not the active one: an
// EDC moment viewed while ACL is active reads EDC's tracklists, day dates and
// time zone. The cache is keyed by festival too, so an artist who played two
// festivals gets each festival's set.
const _setlistCache = {};
const _tracklistKey = (artistName, festId) =>
  `${festId || window.FESTIVAL_CONFIG?.id || "edc-lv-2026"}:${String(artistName || "").toLowerCase().replace(/\W+/g, "_")}`;
function _songFestivalCfg(festId) {
  const cur = window.FESTIVAL_CONFIG || {};
  if (!festId || cur.id === festId) return cur;
  const ds = (window._DATA_SETS || {})[festId];
  return (ds && ds.config) || cur;
}
// A takenAt string is the festival's wall clock ("YYYY-MM-DD HH:MM[:SS]"), so
// its instant comes from the festival's zone, not the viewer's. A number is
// already an instant.
function _festWallClockMs(takenAt, cfg) {
  if (typeof takenAt === "number") return takenAt;
  const t = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(takenAt || "");
  if (!t) return NaN;
  const naive = Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4], +t[5], +(t[6] || 0));
  if (cfg && cfg.tz && typeof _utcOffsetMs === "function") {
    try { let ms = naive; for (let i = 0; i < 2; i++) ms = naive - _utcOffsetMs(cfg.tz, ms); return ms; } catch {}
  }
  if (cfg && typeof cfg.utcOffsetHours === "number") return naive - cfg.utcOffsetHours * 3600000;
  return Date.parse(String(takenAt).replace(" ", "T"));
}
// What a song estimate says about itself. Only an audio match or the user's
// own pick is EXACT; a tracklist cue against the scheduled start is LIKELY.
// SYNCED: the set's real clock was measured from crowd clips (setClocks), so the
// cue is placed against when the set actually played, not when it was scheduled.
const _songConfidenceLabel = c => c === "exact" ? "EXACT" : c === "synced" ? "SYNCED" : c === "likely" ? "LIKELY" : "~EST";

async function _getSupabaseTracklist(artistName, festId) {
  try {
    festId = festId || window.FESTIVAL_CONFIG?.id || "edc-lv-2026";
    const url = `https://pzoijbqsbbwyuyjinjtj.supabase.co/rest/v1/tracklists?artist_name=eq.${encodeURIComponent(artistName)}&festival_id=eq.${encodeURIComponent(festId)}&select=tracks,source,source_url`;
    const res = await fetch(url, {
      headers: {
        "apikey": window.SUPABASE_ANON || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB6b2lqYnFzYmJ3eXV5amluanRqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MTU3NzkwNDUsImV4cCI6MjAzMTM1NTA0NX0.aYMVriNmLAlkCN4DI1HGrj7VH9MNUxbYg8I1kpGl3Ow",
        "Accept": "application/json",
      },
    });
    if (!res.ok) return null;
    const rows = await res.json();
    if (!rows?.length || !rows[0].tracks?.length) return null;
    return { source: rows[0].source || "1001tracklists", tracks: rows[0].tracks, url: rows[0].source_url };
  } catch { return null; }
}

// setlist.fm has no festival field, so a row counts for a festival only when
// it is affirmatively that edition: played on one of the festival's own day
// dates, at a venue the festival's own metadata names. Another festival's
// venue never matches and there is no first-row default: no song estimate
// beats a song from an unrelated show.
// Dates are the festival's own dayDates only. A multi-weekend festival (ACL)
// lists weekend one there; the lookup, its cache and the song timing carry no
// weekend, so a weekend-two setlist could feed a weekend-one photo and a
// weekend-two photo would be timed against weekend one. Until the weekend is
// threaded through all three, weekend two fails closed: no estimate.
function _festivalLocalities(cfg) {
  const out = new Set();
  const loc = String(cfg.location || "");
  if (loc.includes("·")) out.add(loc.split("·").pop().split(",")[0].trim().toLowerCase());
  String(cfg.venue?.address || "").split(",").slice(1)
    .map(x => x.trim().toLowerCase()).filter(x => x && !/\d/.test(x)).forEach(x => out.add(x));
  out.delete("");
  return out;
}
function _setlistIsEdition(sl, cfg) {
  const d = /^(\d{2})-(\d{2})-(\d{4})$/.exec(sl?.eventDate || "");
  if (!d || !Object.values(cfg.dayDates || {}).some(x => x.y === +d[3] && x.m === +d[2] - 1 && x.d === +d[1])) return false;
  // Physical venue aliases only: a brand or display name ("HARD", "Austin
  // City Limits") also names unrelated rooms (HARD Rock Live, ACL Live at
  // The Moody Theater).
  const word = (hay, n) => new RegExp(`(^|\\W)${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|\\W)`).test(hay);
  const venue = (sl.venue?.name || "").toLowerCase();
  const named = [cfg.locationShort, cfg.venue?.name]
    .map(s => String(s || "").trim().toLowerCase()).filter(s => s.length >= 3)
    .some(n => word(venue, n));
  // Venue names repeat across cities (Grant Park is in Chicago and Atlanta),
  // so the setlist's city must EQUAL one of the festival's locality fields:
  // the city after "·" in location, or an address segment after the street.
  // Never a substring of the venue part ("Hollywood" in Hollywood Park).
  const city = String(sl.venue?.city?.name || "").trim().toLowerCase();
  return named && city.length >= 3 && _festivalLocalities(cfg).has(city);
}

async function _getSetlistFmData(artistName, festId) {
  try {
    const cfg = _songFestivalCfg(festId);
    // An id with no loaded config falls back to the active festival; never match against that.
    if (!cfg || (festId && cfg.id !== festId)) return null;
    const setlists = await window.fetchSetlists?.(artistName);
    if (!setlists?.length) return null;
    const target = setlists.find(sl => _setlistIsEdition(sl, cfg));
    if (!target) return null;
    const songs = (target.sets?.set || []).flatMap(s => (s.song || []).map(song => song.name)).filter(Boolean);
    if (!songs.length) return null;
    return { source: "setlist.fm", songs, venue: target.venue?.name };
  } catch { return null; }
}

async function _getTracklistForArtist(artistName, festId) {
  const fid = festId || window.FESTIVAL_CONFIG?.id || "edc-lv-2026";
  const key = _tracklistKey(artistName, fid);
  if (_setlistCache[key]) return _setlistCache[key];
  const tl = await _getSupabaseTracklist(artistName, fid);
  if (tl) { _setlistCache[key] = tl; return tl; }
  const sl = await _getSetlistFmData(artistName, fid);
  if (sl) { _setlistCache[key] = sl; return sl; }
  _setlistCache[key] = null;
  return null;
}

function _matchSongAtTime(artist, trackData, photoTakenAt, festId) {
  if (!photoTakenAt || !artist || !trackData) return null;
  const CFG = _songFestivalCfg(festId);
  const dm = CFG.dayDates?.[artist.day];
  if (!dm) return null;
  const setStartMs = _wallMs(dm, artist.start, CFG.tz);
  if (setStartMs == null) return null;
  const photoMs = _festWallClockMs(photoTakenAt, CFG);
  if (isNaN(photoMs)) return null;
  const elapsedMs = photoMs - setStartMs;
  // Before the SCHEDULED start there is nothing to estimate, unless a measured
  // clock says the set had already begun (sets do start early): that case is
  // decided inside the tracklist branch, so the guard waits for it.
  const clockApplies = !!(CFG.setClocks?.[artist.id] && CFG.setClocks[artist.id].tracklistUrl === trackData.url);
  if (elapsedMs < 0 && !clockApplies) return null;

  if (trackData.source === "1001tracklists" && trackData.tracks?.length) {
    const tracks = trackData.tracks;
    const cueAt = ms => {
      let i = 0;
      for (let k = 0; k < tracks.length; k++) { if (tracks[k].timeMs <= ms) i = k; else break; }
      return i;
    };
    const show = t => t.artist ? `${t.artist} — ${t.title}` : t.title;
    // SET CLOCK: crowd clips aligned to this set's recording measured the wall
    // time of the recording's 0:00 (offline engine, see the clock's `method`).
    // Cues are positions in THAT recording, so a clock counts only when it was
    // measured against the same tracklist page; anything else falls through.
    const clock = CFG.setClocks?.[artist.id];
    if (clock && clock.tracklistUrl && clock.tracklistUrl === trackData.url && typeof clock.wallZeroMs === "number") {
      const pos = photoMs - clock.wallZeroMs;
      const last = tracks[tracks.length - 1].timeMs;
      // SYNCED needs a DOCUMENTED cue at or before the photo: a tracklist whose
      // first cue is 0:45 says nothing about 0:20 (an undocumented intro), so
      // that photo falls through to the schedule estimate, LIKELY.
      // The last cue has no next cue to end it: allow 8 minutes, but never past
      // the recording's own end, after which nothing documents the song.
      const end = Math.min(last + 8 * 60000, clock.recordingMs || Infinity);
      if (pos >= 0 && pos >= tracks[0].timeMs && pos < end) {
        const i = cueAt(pos);
        // Cues are hand-placed and a DJ blends for 10-30 s, so within 15 s of a
        // cue the song is genuinely ambiguous: the clock is right, the label
        // is not certain. Say LIKELY there, SYNCED everywhere else.
        const nearCue = [tracks[i], tracks[i + 1]].some(t => t && Math.abs(t.timeMs - pos) < 15000);
        return { song: show(tracks[i]), source: "1001tracklists", confidence: nearCue ? "likely" : "synced",
                 url: trackData.url, posMs: pos };
      }
    }
    if (elapsedMs < 0) return null;
    // A cue position measured from the SCHEDULED start: sets run late, so this
    // is a good guess, never a confirmed song.
    return { song: show(tracks[cueAt(elapsedMs)]), source: "1001tracklists", confidence: "likely", url: trackData.url };
  }

  if (elapsedMs < 0) return null;
  if (trackData.source === "setlist.fm" && trackData.songs?.length) {
    const setEndMs = _wallMs(dm, artist.end, CFG.tz);
    if (setEndMs == null) return null;
    const setDuration = setEndMs - setStartMs;
    if (setDuration <= 0 || elapsedMs > setDuration) return null;
    const idx = Math.min(Math.floor((elapsedMs / setDuration) * trackData.songs.length), trackData.songs.length - 1);
    return { song: trackData.songs[idx], source: "setlist.fm", confidence: "estimated" };
  }
  return null;
}

function useSetlistSong(artist, takenAt, festId) {
  const [result, setResult] = React.useState(null);
  React.useEffect(() => {
    if (!artist || !takenAt) return;
    let cancelled = false;
    _getTracklistForArtist(artist.name, festId).then(data => {
      if (cancelled || !data) return;
      const r = _matchSongAtTime(artist, data, takenAt, festId);
      if (r) setResult(r);
    });
    return () => { cancelled = true; };
  }, [artist?.id, takenAt, festId]);
  return result;
}

// A capture time this close to the file's own mtime was almost certainly
// written by the same re-encode that produced the file.
const _DATE_UNVERIFIED_WINDOW_MS = 2 * 60 * 1000;

const _TAG_SOURCE_LABEL = {
  exif:                 { text: "AUTO · EXIF",       tone: "ok" },
  filetime:             { text: "AUTO · FILE TIME",  tone: "ok" },
  "exif-night-only":    { text: "EXIF NIGHT · PICK A SET", tone: "warn" },
  "filetime-night-only":{ text: "FILE TIME · PICK A SET",  tone: "warn" },
  off_stage:            { text: "📍 BETWEEN SETS",    tone: "info" },
  // Build 39: usable GPS put the photo clearly outside the festival's own
  // footprint during a set, so no set is claimed. An answer, not a gap.
  off_venue:            { text: "📍 AWAY FROM THE FESTIVAL", tone: "info" },
  "stage-neighbor":     { text: "NEARBY SET · VERIFY", tone: "warn" },
  fallback:             { text: "FALLBACK · RETAG",  tone: "warn" },
  "song-recovered":     { text: "RECOVERED · SONG",  tone: "ok" },
  manual:               { text: "MANUAL",            tone: "ok" },
  // Video sources had no entry, so MomentCard's tag chip rendered nothing at
  // all for a clip tagged from its own metadata — the most trustworthy source
  // there is, showing as blank.
  "video-metadata":     { text: "AUTO · VIDEO TIME", tone: "ok" },
  "video-night-only":   { text: "VIDEO NIGHT · PICK A SET", tone: "warn" },
  "archive-recovered":  { text: "RECOVERED · ARCHIVE", tone: "ok" },
  // Scan my weekend: time and place read from the photo library itself.
  photokit:             { text: "AUTO · PHOTO LIBRARY", tone: "ok" },
  "photokit-night-only":{ text: "LIBRARY NIGHT · PICK A SET", tone: "warn" },
  // The user said they don't know. A choice, not a gap: it leaves the review
  // list and the archive-recovery pass never re-guesses it.
  unknown:              { text: "MARKED UNKNOWN",    tone: "info" },
  // Live Set Check-in: how the set was reached.
  "live-gps-schedule":  { text: "LIVE · GPS + SCHEDULE", tone: "ok" },
  "live-schedule-only": { text: "LIVE · SCHEDULE ONLY",  tone: "ok" },
  "live-manual":        { text: "LIVE · YOU PICKED",     tone: "ok" },
  "live-manual-or-unresolved": { text: "LIVE · PICK A SET", tone: "warn" },
};

// Best-available capture time for a moment. handleBatchPick stores both
// `createdAt` (import wall-clock, same for every photo in a batch) and
// `takenAt` (the actual EXIF / lastModified capture moment, formatted as
// "YYYY-MM-DD HH:MM"). Manually-added moments have no takenAt; their
// createdAt IS the capture moment. Prefer takenAt when present.
function _momentCaptureMs(m) {
  if (m.takenAt) {
    const t = Date.parse(m.takenAt.replace(" ", "T"));
    if (!isNaN(t)) return t;
  }
  return m.createdAt || 0;
}

// Free-tier "AI workaround": find other moments tagged within ±30 min of
// THIS moment's CAPTURE time (not import time) on the same night and
// suggest the most-common artist. If the user has already tagged any
// moment near this photo's time, we have strong signal without calling a
// vision model. Returns null when there's nothing to suggest.
function _siblingSuggestionFor(moment, allMoments) {
  if (moment.artistId) return null;
  const nightMoments = allMoments[moment.night] || [];
  const myTime = _momentCaptureMs(moment);
  if (!myTime) return null;
  const WINDOW_MS = 30 * 60 * 1000;
  const counts = new Map();
  for (const m of nightMoments) {
    if (!m.artistId || m.id === moment.id) continue;
    const theirTime = _momentCaptureMs(m);
    if (!theirTime) continue;
    if (Math.abs(theirTime - myTime) > WINDOW_MS) continue;
    counts.set(m.artistId, (counts.get(m.artistId) || 0) + 1);
  }
  if (counts.size === 0) return null;
  let bestId = null, bestCount = 0;
  for (const [id, n] of counts) {
    if (n > bestCount) { bestId = id; bestCount = n; }
  }
  return { artistId: bestId, count: bestCount };
}

// One-tap bulk retag for a stuck untagged batch. Appears above the TO
// RETAG group when 3+ moments are sitting untagged and the user has
// saved artists for that night. Tap a chip → all moments in the group
// get that artistId at once. Confirms before applying since this is a
// destructive-ish action (it overwrites any partial tags).
function BulkRetagRow({ moments, savedNightArtists, onUpdate }) {
  const [confirmId, setConfirmId] = React.useState(null);
  const apply = (artistId) => {
    try { window.plurskyHaptic?.("MEDIUM"); } catch {}
    for (const m of moments) {
      onUpdate?.(m, { artistId, tagSource: "manual", autoTagged: false });
    }
    setConfirmId(null);
  };
  return (
    <div style={{
      margin: "8px 0 10px", padding: "9px 10px",
      background: "var(--paper-2)", border: "1px dashed var(--line-2)", borderRadius: "var(--rad-sm)",
    }}>
      <div className="mono" style={{
        fontSize: 9, letterSpacing: 1.2, color: "var(--ink-2)", fontWeight: 700,
        marginBottom: 6,
      }}>
        ⚡ BULK · TAG ALL {moments.length} AS
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {savedNightArtists
          .slice()
          .sort((a, b) => (a.start || "").localeCompare(b.start || ""))
          .map(a => {
            const stage = STAGES.find(s => s.id === a.stage);
            const isConfirming = confirmId === a.id;
            return (
              <button key={a.id}
                onClick={() => isConfirming ? apply(a.id) : setConfirmId(a.id)}
                className="mono" style={{
                  padding: "5px 10px", borderRadius: 999,
                  background: isConfirming ? "var(--signal)" : "var(--paper-2)",
                  color:      isConfirming ? "var(--on-signal)" : "var(--ink)",
                  border:     isConfirming ? "none" : "1px solid var(--line-2)",
                  fontSize: 9, letterSpacing: 1, fontWeight: 700, cursor: "pointer",
                  whiteSpace: "nowrap",
                }}>
                {isConfirming ? `TAP AGAIN TO TAG ${moments.length}` : a.name.toUpperCase()}
              </button>
            );
          })}
        {confirmId && (
          <button onClick={() => setConfirmId(null)} className="mono" style={{
            background: "transparent", border: "none", color: "var(--ink-2)",
            cursor: "pointer", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
            padding: "5px 8px",
          }}>CANCEL</button>
        )}
      </div>
    </div>
  );
}

// ── Retroactive song ID from a video's own audio ─────────────────
// The unlock: the music in a video you already shot IS the recognition
// sample. Identifying it turns the song tag from a tracklist *estimate*
// into ground truth — and if the matched artist contradicts the photo's
// auto-tag, that's a signal to fix the tag (and therefore the location).
// Native iOS uses ShazamPlugin.identifyFile (exact, on-device). There is
// no deployed web recognizer today, so browser/PWA video recognition returns
// null instead of calling the known-404 recognize-song endpoint.
function _blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => { const s = String(fr.result); const i = s.indexOf(","); resolve(i >= 0 ? s.slice(i + 1) : s); };
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
}

// Build 39: why a song ID failed, in words the user can act on. "no-match"
// means ShazamKit heard the clip and found nothing, and ONLY the native codes
// that say exactly that may produce it. Anything the bridge sends that is
// unknown, empty or malformed is "recognizer-error": telling someone to try a
// louder clip when the recognizer itself misbehaved is a false instruction.
const _SONG_FAIL_TEXT = {
  "no-match":      "No match — try a louder clip",
  "missing-file":  "This clip’s file isn’t on this phone",
  "unavailable":   "Song ID isn’t available here",
  "no-audio":      "This clip has no sound to match",
  "audio-failed":  "Couldn’t read this clip’s sound",
  "service-error": "Shazam couldn’t be reached — try again",
  "timeout":       "Shazam took too long — try again",
  "too-large":     "This clip is too long to check here",
  "recognizer-error": "Song ID hit an unexpected error — try again later",
};
// The native bridge's own reasons → the ones above. Older native builds sent
// "no-audio-track-or-reader" / "no-pcm-appended" / "match-timeout" /
// "did-not-find"; they still map.
const _SONG_NATIVE_REASON = {
  "missing-file": "missing-file", "no-audio": "no-audio", "audio-failed": "audio-failed",
  "service-error": "service-error", "timeout": "timeout", "no-match": "no-match",
  "busy": "service-error",
  "no-audio-track-or-reader": "no-audio", "no-pcm-appended": "audio-failed",
  "match-timeout": "timeout", "did-not-find": "no-match", "empty-match": "no-match",
};
// base64 is 4/3 of the clip and the bridge copies the string again, so a
// stored clip over this is refused instead of risking a memory kill.
const _SONG_BLOB_MAX_BYTES = 60 * 1024 * 1024;
const _SONG_CALL_TIMEOUT_MS = 30000;
// Only a reason leaves here: never the path, the native debug payload, or
// anything about the clip.
function _songFail(reason) { return { matched: false, reason: _SONG_FAIL_TEXT[reason] ? reason : "recognizer-error" }; }
async function _songCall(run, rejectReason) {
  let timer;
  try {
    const r = await Promise.race([
      Promise.resolve().then(run),
      new Promise(res => { timer = setTimeout(() => res({ __timeout: true }), _SONG_CALL_TIMEOUT_MS); }),
    ]);
    if (r?.__timeout) return _songFail("timeout");
    if (r?.matched && r.title) return { matched: true, title: r.title, artist: r.artist || "", source: "video-shazam" };
    // A known native code maps; anything else (an unknown code, no debug,
    // null, a non-object, matched:true with no title) is a recognizer error.
    const code = r && typeof r === "object" && r.matched === false && r.debug && typeof r.debug.reason === "string" ? r.debug.reason : null;
    return _songFail((code && Object.prototype.hasOwnProperty.call(_SONG_NATIVE_REASON, code) && _SONG_NATIVE_REASON[code]) || "recognizer-error");
  } catch (e) {
    const msg = String(e?.message || e || "");
    return _songFail(/missing file path|no such file|not found|doesn.t exist/i.test(msg) ? "missing-file" : rejectReason);
  } finally { clearTimeout(timer); }
}

async function identifySongFromVideo(moment, onProgress) {
  if (!moment?.photoId || moment.kind !== "video") return _songFail("missing-file");
  const SP = window.ShazamPlugin;
  // Library recognition reads the clip's own audio. It never calls the
  // live-mic identify(), so it can never prompt for the microphone. The web
  // recognizer is not deployed, so a browser/PWA says "unavailable".
  if (!(window.Capacitor?.isNativePlatform?.() && SP && (SP.identifyFile || SP.identifyBase64))) return _songFail("unavailable");
  onProgress?.("listening");
  if (moment.nativePath && SP.identifyFile) {
    onProgress?.("matching");
    const r = await _songCall(() => SP.identifyFile({ path: moment.nativePath }), "missing-file");
    // A stale cache path (export file cleaned up, app reinstalled) falls
    // through to the copy kept in IndexedDB.
    if (r.reason !== "missing-file") return r;
  }
  if (!SP.identifyBase64) return _songFail("missing-file");
  const blob = await _getPhoto(moment.photoId).catch(() => null);
  if (!blob || !blob.size) return _songFail("missing-file");
  if (blob.size > _SONG_BLOB_MAX_BYTES) return _songFail("too-large");
  let base64;
  try { base64 = await _blobToBase64(blob); } catch { return _songFail("audio-failed"); }
  const ext = (blob.type || "").includes("quicktime") ? "mov" : "mp4";
  onProgress?.("matching");
  return _songCall(() => SP.identifyBase64({ data: base64, ext }), "audio-failed");
}

// ── 0.4 recovery: the song is the evidence the metadata lost ─────────────
// An EXIF-stripped clip has a manufactured date, so its night is a guess. But
// a song identified from its own audio places it at a SET, and a set has a
// night and a stage. Measured on the real batch: this recovered night/stage
// for 5 of 13 transit-damaged videos.
//
// GATED ON EXACTLY ONE SLOT. If the artist plays twice in the festival the
// song says who, not when, and picking either slot would be inventing
// precision. Returns null rather than guessing.
function _soleSlotForArtist(artistId) {
  if (!artistId) return null;
  const all = (typeof ARTISTS !== "undefined" ? ARTISTS : window.ARTISTS || []);
  const slots = all.filter(a => a.id === artistId);
  return slots.length === 1 ? slots[0] : null;
}
// EVERY lineup artist a Shazam artist string could be referring to. A collab
// credit names several: "Meet Again - Kaskade, Layton Giordani & Natalie Jane"
// contains two acts who both played, on DIFFERENT NIGHTS.
// _lineupArtistFromShazam returns .find() — the first in array order, which is
// arbitrary with respect to correctness. It picked Kaskade (Saturday, one
// slot) for a clip that was Layton Giordani (Sunday), and because Kaskade has
// exactly one slot the single-slot check passed and recovery filed the moment
// into the wrong night with full confidence.
function _lineupArtistsFromShazam(shazamArtist) {
  if (!shazamArtist) return [];
  const norm = String(shazamArtist).toLowerCase().trim();
  const all = (typeof ARTISTS !== "undefined" ? ARTISTS : window.ARTISTS || []);
  const seen = new Set(), out = [];
  for (const a of all) {
    const an = String(a.name || "").toLowerCase();
    if (!an) continue;
    if (an === norm || an.includes(norm) || norm.includes((_b2bParts(an)[0] || an))) {
      if (seen.has(a.id)) continue;
      seen.add(a.id); out.push(a);
    }
  }
  return out;
}
// The single rule both refusals collapse into: every slot the song could be
// pointing at, across every artist its credit names. Recovery is only safe
// when that set has exactly ONE member — one act, playing once. Two acts on
// different nights is the collab case; one act playing twice is the
// double-booking case; both mean the song says WHO, not WHEN.
function _slotsForShazamArtist(shazamArtist) {
  const out = [];
  for (const a of _lineupArtistsFromShazam(shazamArtist)) {
    const all = (typeof ARTISTS !== "undefined" ? ARTISTS : window.ARTISTS || []);
    for (const slot of all.filter(x => x.id === a.id)) out.push(slot);
  }
  return out;
}
// Can this moment's night be recovered from its identified song? Only worth
// offering when the night is actually in doubt — a moment with a trustworthy
// EXIF date does not need rescuing, and overriding one would be a regression.
function _songRecoveryFor(moment, matchedArtist, shazamArtistRaw) {
  if (!moment || !matchedArtist) return null;
  if (!moment.dateUnverified && moment.tagSource !== "fallback") return null;
  // Resolve against the RAW credit when we have it, not just the one artist
  // .find() happened to return — that is where the collab hazard lives.
  const slots = shazamArtistRaw ? _slotsForShazamArtist(shazamArtistRaw)
                                : (_soleSlotForArtist(matchedArtist.id) ? [_soleSlotForArtist(matchedArtist.id)] : []);
  if (slots.length !== 1) return null;
  const slot = slots[0];
  if (!slot || slot.day == null) return null;
  if (String(slot.day) === String(moment.night) && moment.artistId === slot.id) return null;
  const name = (typeof ARTISTS !== "undefined" ? ARTISTS : window.ARTISTS || [])
    .find(a => a.id === slot.id)?.name || matchedArtist.name;
  return { artistId: slot.id, night: slot.day, stage: slot.stage, name };
}

// Given a Shazam-matched artist name, find the lineup artist it best
// corresponds to — used to detect when a video's true audio disagrees
// with the photo's auto-tag (proves the user was at a different stage).
function _lineupArtistFromShazam(shazamArtist) {
  if (!shazamArtist) return null;
  const norm = shazamArtist.toLowerCase().trim();
  return ARTISTS.find(a => {
    const an = a.name.toLowerCase();
    return an === norm || an.includes(norm) || norm.includes((_b2bParts(an)[0] || an));
  }) || null;
}

// ── Full-screen photo lightbox — the rewatch surface ─────────────
// Tap any memory to open it full-bleed on black: the photo, the artist,
// and — the Plursky signature — the song that was playing the moment you
// took it. Swipe or tap edges to move through the group. Modeled on
// Careem/NAVER photo viewers (close top-left, counter top-right, caption
// + filmstrip at the bottom) per the Mobbin design pass.
// ⭐ Favorite — _heroScore already weights `m.favorite` at +1000, so starring a
// shot promotes it to the group/night cover. `_FavStar` is the tappable toggle
// (lightbox top bar + each MomentCard); `_FavBadge` is a display-only gold pip
// that marks favorited tiles in the grid/story so they read at a glance.
function _FavStar({ favorite, onToggle, tone }) {
  const dark = tone === "dark";
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        try { window.plurskyHaptic?.(favorite ? "LIGHT" : "MEDIUM"); } catch {}
        onToggle?.(!favorite);
      }}
      aria-label={favorite ? "Remove from favorites" : "Mark as favorite"}
      aria-pressed={favorite}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        border: "none", cursor: "pointer", lineHeight: 1,
        background: dark ? "rgba(var(--ink-rgb),0.14)" : "transparent",
        width: dark ? 36 : "auto", height: dark ? 36 : "auto",
        borderRadius: dark ? 36 : 999, padding: dark ? 0 : "3px 5px",
        fontSize: dark ? 17 : 13,
        color: favorite ? "var(--signal-ink)" : (dark ? "rgba(var(--ink-rgb),0.7)" : "var(--muted)"),
        transition: "color .15s ease, transform .15s ease",
        transform: favorite ? "scale(1.06)" : "scale(1)",
      }}
    >{favorite ? "★" : "☆"}</button>
  );
}
function _FavBadge({ style }) {
  return (
    <span aria-hidden="true" style={{
      position: "absolute", display: "flex", alignItems: "center", justifyContent: "center",
      width: 20, height: 20, borderRadius: 20, fontSize: 11, lineHeight: 1,
      background: "rgba(var(--shade-rgb),0.5)", color: "var(--signal-ink)",
      textShadow: "0 1px 2px rgba(var(--shade-rgb),0.5)", pointerEvents: "none",
      ...style,
    }}>★</span>
  );
}

function MomentLightbox({ moments, index, onClose, onIndexChange, onArtistClick, onUpdate, onRecoverNight, onDelete, showNight = false }) {
  const m = moments[index];
  const photoUrl = useMomentPhoto(m?.photoId);
  // SPEC-179: the clip's OWN festival names its act and stage. A III Points
  // clip opened while ACL is active looked its artistId up in ACL's lineup,
  // so a fresh pick showed no act and no stage.
  const mf = _momentFestival(m);
  const artist = m?.artistId ? mf.artists.find(a => a.id === m.artistId) || null : null;
  const stage  = artist ? mf.stages.find(s => s.id === artist.stage) || null : null;
  const estimatedSong = useSetlistSong(artist, m?.takenAt);
  // Prefer a Shazam-confirmed song over the tracklist estimate.
  const song   = m?.confirmedSong ? { song: m.confirmedSong } : estimatedSong;
  const touch  = React.useRef({ x: 0 });
  const [idState, setIdState] = React.useState("idle"); // idle|listening|matching|done|fail
  const [idFail, setIdFail] = React.useState(null); // build 39: why the last song ID failed (a _SONG_FAIL_TEXT key)
  const [mismatch, setMismatch] = React.useState(null);  // suggested artist if audio disagrees with tag
  const [recovery, setRecovery] = React.useState(null);  // 0.4: song can rescue an unverified night
  const [sharing, setSharing] = React.useState(false);
  const [retagging, setRetagging] = React.useState(false); // inline "fix the artist" picker
  const [retagQuery, setRetagQuery] = React.useState("");
  // Two taps, in the page: window.confirm is not reliable in every WebView
  // this ships in, and a delete that asks nothing is one stray tap from loss.
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  React.useEffect(() => { setIdState("idle"); setMismatch(null); setRecovery(null); setRetagging(false); setRetagQuery(""); setConfirmDelete(false); }, [index]);

  // Auto-tag guesses a stage by time (usually the mainstage) and gets the
  // night/stage wrong when there's no GPS. So the fix must search the WHOLE
  // lineup, not just this moment's guessed night. Quick-picks = acts playing
  // at this time across stages; the search box reaches every artist/day.
  // Quick-picks come from the weekend the moment was CAPTURED in, not the
  // session's: from Oct 9 the session is W2 for good, and a Weekend 1 photo
  // was offered only Weekend 2's acts (round 5).
  // SPEC-179: both lists read the clip's OWN festival and weekend, never the
  // active one (a III Points clip opened while ACL is active searched ACL),
  // and the search folds stylized billing, so "Yukimatsu" finds
  // "¥ØU$UK€ ¥UK1MAT$U". Acts the matcher offered come first.
  const retagOptions = React.useMemo(() => _retagOptionsFor(m, retagQuery), [m, retagQuery]);

  const runIdentify = async () => {
    setIdState("listening");
    const result = await identifySongFromVideo(m, (p) => setIdState(p));
    if (!result?.matched) {
      setIdFail(result?.reason || "no-match"); setIdState("fail");
      setTimeout(() => setIdState("idle"), 4000); return;
    }
    setIdState("done");
    const confirmed = result.artist ? `${result.artist} — ${result.title}` : result.title;
    // Keep the raw title/artist (not just the display string) so the Weekend
    // Soundtrack can search the exact track on Spotify/Apple Music.
    onUpdate?.(m, { confirmedSong: confirmed, confirmedTitle: result.title, confirmedArtist: result.artist || "", songSource: "video-shazam" });
    // Cross-check: does the recognized artist contradict the photo's tag?
    const matchedArtist = _lineupArtistFromShazam(result.artist);
    // A credit naming more than one lineup act cannot single anyone out, so
    // neither prompt below may act on it. Same reason for both: .find() would
    // be choosing by array order, not by evidence.
    const creditIsAmbiguous = _lineupArtistsFromShazam(result.artist).length > 1;
    // _lineupArtistFromShazam searches the WHOLE lineup, every night. Offering
    // an artist who does not play on this moment's night would mint an
    // impossible artistId+night pair — and handleUpdate merges a patch inside
    // the moment's existing night bucket (the store is keyed by night), so
    // accepting could not move it even if we set `night`. Recovering a wrong
    // night from the song is real and worth doing, but it needs to move the
    // moment between buckets; that belongs with 0.4's date-unverified work.
    // Until then, only offer a swap that is actually possible.
    if (matchedArtist && !creditIsAmbiguous && matchedArtist.id !== m.artistId && matchedArtist.day === m.night) {
      setMismatch(matchedArtist);
    } else if (matchedArtist && onRecoverNight) {
      // Different night. Normally that pairing is impossible and 0.1 gates the
      // swap — but when the night itself is the untrustworthy part, the song is
      // better evidence than the timestamp that produced it. Only offered when
      // the artist has exactly one slot, so "who" implies "when".
      const rec = _songRecoveryFor(m, matchedArtist, result.artist);
      if (rec) setRecovery(rec);
    }
    // #7 proof-of-attendance: a song recognized from your OWN video is proof
    // you were at that set — auto-confirm attendance (feeds Recap "sets
    // caught" + the playlist "attended" source). Prefer the Shazam-matched
    // lineup artist; fall back to the moment's tag.
    const heardId = matchedArtist?.id || m.artistId;
    if (heardId && m.night != null && typeof markAttended === "function") {
      try { markAttended(m.night, heardId, "shazam"); } catch {}
    }
    try { window.plurskyHaptic?.("MEDIUM"); } catch {}
  };

  useEscapeToClose(onClose);
  React.useEffect(() => {
    const onKey = (e) => {
      if (e.key === "ArrowRight" && index < moments.length - 1) onIndexChange(index + 1);
      if (e.key === "ArrowLeft" && index > 0) onIndexChange(index - 1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, moments.length]);

  if (!m) return null;
  const prettyTime = (() => {
    if (!m.takenAt) return null;
    // takenAt is a local wall clock, "YYYY-MM-DD HH:MM[:SS]". Anything else
    // (an ISO instant from an old import or a fixture) has no wall clock to
    // print, so the line drops instead of reading "12:undefined AM".
    const hit = /^\d{4}-\d{2}-\d{2} (\d{1,2}):(\d{2})/.exec(String(m.takenAt));
    if (!hit) return null;
    const h = +hit[1], mm = +hit[2];
    const ap = h >= 12 ? "PM" : "AM"; const h12 = h % 12 || 12;
    return `${h12}:${String(mm).padStart(2, "0")} ${ap}`;
  })();

  const onTouchStart = (e) => { touch.current.x = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    const dx = e.changedTouches[0].clientX - touch.current.x;
    if (dx < -50 && index < moments.length - 1) onIndexChange(index + 1);
    if (dx >  50 && index > 0) onIndexChange(index - 1);
  };

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 200, background: "var(--paper)",
      display: "flex", flexDirection: "column", animation: "fadeIn .2s",
      paddingTop: "env(safe-area-inset-top, 0px)",
    }}>
      {/* Top bar */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", flexShrink: 0 }}>
        <button onClick={onClose} aria-label="Close" style={{
          width: 36, height: 36, borderRadius: 36, border: "none",
          background: "rgba(var(--ink-rgb),0.14)", color: "var(--ink)", fontSize: 18, cursor: "pointer",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>✕</button>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span className="duo-label" style={{ color: "var(--text-2)" }}>
            {index + 1} / {moments.length}
          </span>
          {onUpdate && (
            <_FavStar favorite={!!m.favorite} tone="dark"
              onToggle={(v) => onUpdate(m, { favorite: v })} />
          )}
        </div>
      </div>

      {/* Photo — tap left/right thirds to navigate */}
      <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} style={{
        flex: 1, position: "relative", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden",
      }}>
        {photoUrl ? (
          m.kind === "video"
            ? <_LightboxVideo key={m.id} src={photoUrl}/>
            : <img src={photoUrl} alt="" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}/>
        ) : (
          <div className="skel-dark" style={{ width: "80%", height: "60%", borderRadius: 12 }}/>
        )}
        {/* Visible chevrons — vertically centered at the edges so they read
            as navigation and clear the video's center play + bottom scrubber.
            (Replaced invisible full-height tap-zones that hid the controls.) */}
        {index > 0 && (
          <button onClick={() => onIndexChange(index - 1)} aria-label="Previous" style={{
            position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)",
            width: 40, height: 40, borderRadius: 40, zIndex: 3,
            background: "rgba(var(--ink-rgb),0.16)", backdropFilter: "blur(6px)",
            WebkitBackdropFilter: "blur(6px)", border: "none", cursor: "pointer",
            color: "var(--ink)", fontSize: 22, lineHeight: 1, paddingBottom: 3,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>‹</button>
        )}
        {index < moments.length - 1 && (
          <button onClick={() => onIndexChange(index + 1)} aria-label="Next" style={{
            position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)",
            width: 40, height: 40, borderRadius: 40, zIndex: 3,
            background: "rgba(var(--ink-rgb),0.16)", backdropFilter: "blur(6px)",
            WebkitBackdropFilter: "blur(6px)", border: "none", cursor: "pointer",
            color: "var(--ink)", fontSize: 22, lineHeight: 1, paddingBottom: 3,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>›</button>
        )}
      </div>

      {/* Caption — artist · song that was playing · stage · time */}
      <div style={{ padding: "16px 20px calc(20px + env(safe-area-inset-bottom, 0px))", flexShrink: 0 }}>
        {artist ? (
          <button onClick={() => { onArtistClick?.(artist.id); onClose(); }} style={{
            background: "transparent", border: "none", padding: 0, textAlign: "left", cursor: "pointer", display: "block",
          }}>
            <div className="duo-title duo-name" style={{ color: "var(--ink)", marginBottom: 4 }}>
              {artist.name}
            </div>
          </button>
        ) : (
          <div className="duo-headline" style={{ color: "var(--text-3)", fontStyle: "italic", marginBottom: 6 }}>
            Untagged moment
          </div>
        )}
        {song?.song && (
          <div className="duo-body-s" style={{ color: "var(--acc-ink)", fontWeight: 650, marginBottom: 4 }}>
            ♫ {song.song}
            {m.confirmedSong && <span style={{ color: "var(--ink-2)", fontWeight: 400, marginLeft: 6 }}>· Shazamed</span>}
          </div>
        )}
        <div className="duo-body-s duo-ink2" style={{ fontWeight: 400 }}>
          {[showNight ? _momentNightName(m, mf.cfg) : null, stage?.name, prettyTime, m.location?.label].filter(Boolean).join(" · ")}
        </div>

        {/* Prominent video-song proof: this is the P0 Shazam verification
            route for real clips. It uses the video's own audio through the
            native ShazamPlugin on iOS, then stores the exact song result. */}
        {m.kind === "video" && !m.confirmedSong && (
          <button onClick={runIdentify} disabled={idState !== "idle" && idState !== "fail"} style={{
            marginTop: 12, padding: "12px 16px", borderRadius: "var(--rad-md)", width: "100%", minHeight: 56,
            background: idState === "fail" ? "var(--s3)" : "var(--acc)",
            border: "none", color: idState === "fail" ? "var(--ink)" : "var(--on-acc)",
            boxShadow: idState === "fail" ? "none" : "var(--glow)",
            font: "650 15px/1.3 var(--f-ui)", textAlign: "left", cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
            opacity: (idState !== "idle" && idState !== "fail") ? 0.85 : 1,
          }}>
            <span style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <span style={{ fontSize: 18, lineHeight: 1 }}>{idState === "listening" ? "●" : "🎵"}</span>
              <span style={{ textAlign: "left" }}>
                <span style={{ display: "block" }}>
                  {idState === "idle"      ? "Shazam this video"
                   : idState === "listening" ? "Listening to your video…"
                   : idState === "matching"  ? "Matching with Shazam…"
                   : idState === "fail"      ? (_SONG_FAIL_TEXT[idFail] || _SONG_FAIL_TEXT["no-match"])
                   : "Identified"}
                </span>
                <span style={{ display: "block", marginTop: 2, fontSize: 13, fontWeight: 400, opacity: 1 }}>
                  Proves the song from the clip’s audio
                </span>
              </span>
            </span>
            <span style={{ fontSize: 18 }}>→</span>
          </button>
        )}

        {/* Wrong artist? Auto-tag guesses by stage+time and is often wrong when
            you roam (e.g. tagged Martin Garrix but you were at John Summit).
            Fix it inline to whoever was actually playing at this time. */}
        <button onClick={() => setRetagging(r => !r)} className="duo-link" style={{
          marginTop: 2, padding: 0, textAlign: "left", fontSize: 15,
        }}>{retagging ? "Cancel" : (artist ? "Wrong act? Fix it" : "Tag this moment")}</button>
        {retagging && (
          <input type="search" value={retagQuery} onChange={e => setRetagQuery(e.target.value)}
            placeholder={`Search ${mf.cfg?.shortName || mf.cfg?.name || "this festival"}'s lineup`}
            aria-label={`Search ${mf.cfg?.shortName || mf.cfg?.name || "this festival"}'s lineup`}
            autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} data-retag-search=""
            style={{
              marginTop: 8, width: "100%", boxSizing: "border-box", minHeight: 44, padding: "0 12px",
              borderRadius: "var(--rad-sm)", border: "1px solid rgba(var(--ink-rgb),0.24)",
              background: "rgba(var(--ink-rgb),0.06)", color: "var(--ink)", fontSize: 16, fontFamily: "inherit",
            }}/>
        )}
        {retagging && retagQuery.trim() && !retagOptions.length && (
          <div style={{ marginTop: 6, fontSize: 13, color: "var(--text-2)" }}>No act matches “{retagQuery.trim()}”.</div>
        )}
        {retagging && (
          <div className="no-scrollbar" style={{ marginTop: 8, maxHeight: 176, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
            {retagOptions.map(a => {
              const st = mf.stages.find(s => s.id === a.stage);
              const on = a.id === m.artistId;
              return (
                <button key={a.id} onClick={() => { onUpdate?.(m, _retagPatch({ artistId: a.id })); setRetagging(false); try { window.plurskyHaptic?.("LIGHT"); } catch {} }} style={{
                  display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: "var(--rad-sm)",
                  background: on ? "rgba(var(--ink-rgb),0.18)" : "rgba(var(--ink-rgb),0.06)",
                  border: `1px solid ${on ? "var(--ink)" : "rgba(var(--ink-rgb),0.14)"}`, cursor: "pointer", textAlign: "left",
                }}>
                  <span style={{ width: 8, height: 8, borderRadius: 8, background: st?.color || "var(--paper-3)", flexShrink: 0 }}/>
                  <span style={{ flex: 1, minWidth: 0, color: "var(--ink)", fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.name}</span>
                  <span className="mono" style={{ fontSize: 8, letterSpacing: 0.6, color: "var(--text-3)", flexShrink: 0 }}>{st?.short || ""} · {window.fmt12?.(a.start) || a.start}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Share — renders a branded story card with the photo + the song
            that was playing, and opens the OS share sheet. */}
        <button onClick={async () => {
          if (sharing) return;
          setSharing(true);
          try { window.plurskyHaptic?.("LIGHT"); } catch {}
          const fcfg = _momentFestival(m).cfg || {};
          const res = await _shareMoment(m, {
            artistName: artist?.name,
            songLabel: song?.song || null,
            stageColor: stage?.color,
            subLabel: [stage?.name, prettyTime].filter(Boolean).join(" · "),
            timeLabel: prettyTime,
            // The clip's own festival, not whichever one is active now.
            festival: fcfg.shortName || fcfg.name,
          }).catch(() => ({ ok: false, reason: "encode_fail" }));
          setSharing(false);
          const why = _shareMomentFailText(res);
          if (why) window.plurskyToast?.(why, { error: true });
        }} disabled={sharing} style={{
          marginTop: 14, minHeight: 48, padding: "0 16px", borderRadius: "var(--rad-md)", width: "100%",
          background: "var(--signal)", color: "var(--on-signal)", border: "none",
          fontSize: 15, lineHeight: "20px", fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
          opacity: sharing ? 0.6 : 1,
        }}>{sharing ? "Preparing…" : "Share this moment"}</button>

        {/* The ONE per-moment delete. Every Library/Wall entry point opens this
            lightbox, so a delete that lived only on the old per-record card
            became unreachable once the library stopped rendering that card —
            Manage offered only whole-night and clear-all. */}
        {onDelete && (
          <button onClick={() => {
            if (!confirmDelete) { setConfirmDelete(true); return; }
            setConfirmDelete(false);
            onDelete(m);
          }} style={{
            marginTop: 8, minHeight: 44, padding: "0 16px", borderRadius: "var(--rad-md)", width: "100%",
            background: confirmDelete ? "rgba(var(--warn-rgb, 220,38,38),0.16)" : "transparent",
            color: confirmDelete ? "var(--warn)" : "rgba(var(--ink-rgb),0.7)",
            border: "none", fontSize: 15, lineHeight: "20px", fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
          }}>{confirmDelete ? "Tap again to delete from Plursky" : "Delete this moment"}</button>
        )}

        {/* Audio disagrees with the auto-tag → offer the correction */}
        {mismatch && (
          <button onClick={() => { onUpdate?.(m, { artistId: mismatch.id, tagSource: "video-shazam", autoTagged: false }); setMismatch(null); }} style={{
            marginTop: 8, padding: "10px 12px", borderRadius: "var(--rad-sm)", width: "100%",
            background: "rgba(var(--signal-rgb),0.15)", border: "1px solid rgba(var(--signal-rgb),0.45)",
            color: "var(--signal-ink)", cursor: "pointer", textAlign: "left",
          }}>
            <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, fontWeight: 700, marginBottom: 2 }}>
              AUDIO SAYS {mismatch.name.toUpperCase()}
            </div>
            <div style={{ fontSize: 12, lineHeight: 1.4 }}>
              This video's song is {mismatch.name}'s — retag this moment to them? (You were probably at {STAGES.find(s => s.id === mismatch.stage)?.name || "their stage"}.)
            </div>
          </button>
        )}

        {/* 0.4: the song rescued a night the metadata could not vouch for.
            Distinct from the mismatch prompt above — that one corrects WHO
            within a night we trust; this one corrects WHEN, and has to move the
            moment between night buckets. */}
        {recovery && (
          <button onClick={() => { onRecoverNight?.(m, recovery); setRecovery(null); }} style={{
            marginTop: 8, padding: "10px 12px", borderRadius: "var(--rad-sm)", width: "100%",
            background: "rgba(var(--signal-rgb),0.15)", border: "1px solid rgba(var(--signal-rgb),0.45)",
            color: "var(--ink)", cursor: "pointer", textAlign: "left",
          }}>
            <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, fontWeight: 700, marginBottom: 2 }}>
              RECOVER FROM SONG · NIGHT {recovery.night}
            </div>
            <div style={{ fontSize: 12, lineHeight: 1.4 }}>
              This clip's date was unverified, but its song is {recovery.name}'s and they played once —
              night {recovery.night}{STAGES.find(s => s.id === recovery.stage)?.name ? ` at ${STAGES.find(s => s.id === recovery.stage)?.name}` : ""}. File it there?
            </div>
          </button>
        )}

        {/* Filmstrip — quick-jump within the group */}
        {moments.length > 1 && (
          <div className="no-scrollbar" style={{ display: "flex", gap: 5, overflowX: "auto", marginTop: 14, scrollbarWidth: "none" }}>
            {moments.map((mm, i) => (
              <_LightboxThumb key={mm.id} moment={mm} active={i === index} onClick={() => onIndexChange(i)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// mm:ss clock formatter shared by the player + duration badges.
function _fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// A small "▶ 0:48" pill for video tiles — matches Photos/Facebook/Instagram.
// Falls back to a bare ▶ when duration is unknown (older imports).
function _VideoBadge({ seconds, style }) {
  return (
    <span className="mono" style={{
      display: "inline-flex", alignItems: "center", gap: 3,
      background: "var(--media-badge)", color: "var(--media-ink)",
      fontSize: 11, lineHeight: "14px", fontWeight: 600,
      padding: "2px 7px", borderRadius: 999, pointerEvents: "none",
      ...style,
    }}>
      <span style={{ fontSize: 8 }}>▶</span>{seconds ? _fmtClock(seconds) : "VIDEO"}
    </span>
  );
}

// Custom full-screen video player for the lightbox. Replaces the bare
// <video controls> (whose native chrome fought the edge tap-zones, making
// scrubbing impossible). Modeled on Netflix/HBO: tap-to-toggle, a clean
// scrubber with time, persistent mute. Scrubber/mute stopPropagation so
// they don't trigger the lightbox's swipe-to-next.
function _LightboxVideo({ src }) {
  const ref = React.useRef(null);
  const [playing, setPlaying] = React.useState(false);
  const [cur, setCur] = React.useState(0);
  const [dur, setDur] = React.useState(0);
  const [muted, setMuted] = React.useState(() => {
    try { return localStorage.getItem("plursky_lb_muted_v1") === "1"; } catch { return false; }
  });
  const [flash, setFlash] = React.useState(false);

  React.useEffect(() => { if (ref.current) ref.current.muted = muted; }, [muted]);
  useSolePlayer(playing, () => { try { ref.current && ref.current.pause(); } catch {} });

  const toggle = () => {
    const v = ref.current; if (!v) return;
    if (v.paused) v.play().catch(() => {}); else v.pause();
    setFlash(true); setTimeout(() => setFlash(false), 450);
    try { window.plurskyHaptic?.("LIGHT"); } catch {}
  };
  const seek = (e) => {
    const v = ref.current; if (!v || !dur) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = e.touches ? e.touches[0].clientX : e.clientX;
    v.currentTime = Math.max(0, Math.min(1, (cx - rect.left) / rect.width)) * dur;
  };
  const pct = dur ? (cur / dur) * 100 : 0;
  const stop = (e) => e.stopPropagation();

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <video ref={ref} src={src} autoPlay playsInline muted={muted}
        onClick={toggle}
        onTimeUpdate={() => { const v = ref.current; if (v) setCur(v.currentTime); }}
        onLoadedMetadata={() => { const v = ref.current; if (v) setDur(v.duration || 0); }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        style={{ maxWidth: "100%", maxHeight: "100%", display: "block" }}/>
      {/* Center play/pause — persistent ▶ when paused, brief flash otherwise */}
      {(!playing || flash) && (
        <div style={{
          position: "absolute", pointerEvents: "none",
          width: 66, height: 66, borderRadius: 66,
          background: "rgba(var(--shade-rgb),0.5)", display: "flex",
          alignItems: "center", justifyContent: "center",
          color: "var(--media-ink)", fontSize: 26, paddingLeft: playing ? 0 : 4,
          transition: "opacity .2s", opacity: 1,
        }}>{playing ? "❚❚" : "▶"}</div>
      )}
      {/* Mute toggle */}
      <button onClick={(e) => { stop(e); setMuted(mm => { const nx = !mm; try { localStorage.setItem("plursky_lb_muted_v1", nx ? "1" : "0"); } catch {} return nx; }); }}
        aria-label={muted ? "Unmute" : "Mute"} style={{
          position: "absolute", top: 12, right: 12, width: 38, height: 38, borderRadius: 38,
          background: "rgba(var(--shade-rgb),0.5)", border: "none", color: "var(--media-ink)", fontSize: 15, cursor: "pointer",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>{muted ? "🔇" : "🔊"}</button>
      {/* Scrubber */}
      <div onClick={stop} onTouchStart={stop} onTouchEnd={stop} style={{ position: "absolute", left: 14, right: 14, bottom: 12 }}>
        <div onClick={seek} onTouchMove={seek} onTouchStart={seek} style={{
          height: 5, borderRadius: 5, background: "rgba(var(--ink-rgb),0.28)", position: "relative", cursor: "pointer",
        }}>
          <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${pct}%`, background: "var(--ink)", borderRadius: 5 }}/>
          <div style={{ position: "absolute", left: `${pct}%`, top: "50%", transform: "translate(-50%,-50%)", width: 12, height: 12, borderRadius: 12, background: "var(--ink)", boxShadow: "0 1px 3px rgba(var(--shade-rgb),0.5)" }}/>
        </div>
        <div className="mono" style={{ display: "flex", justifyContent: "space-between", marginTop: 5, fontSize: 8, letterSpacing: 1, color: "var(--text-2)", fontWeight: 700 }}>
          <span>{_fmtClock(cur)}</span><span>{_fmtClock(dur)}</span>
        </div>
      </div>
    </div>
  );
}

// ── Share a moment ───────────────────────────────────────────────
// Renders a 1080×1920 story card: the photo (or video's first frame) as a
// full-bleed hero, the artist + the song that was playing + stage/time, and
// the Plursky wordmark watermark in the footer. The watermark is the
// free-tier differentiator (it's branding, not a feature gate), so every
// share carries it. Shares the PNG via the OS sheet, falling back to download.
function _imgFromBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve({ img, revoke: () => { try { URL.revokeObjectURL(url); } catch {} } });
    img.onerror = () => { try { URL.revokeObjectURL(url); } catch {} reject(new Error("img")); };
    img.src = url;
  });
}
function _drawCover(ctx, src, dx, dy, dw, dh, face = null) {
  const sW = src.width || src.videoWidth, sH = src.height || src.videoHeight;
  if (!sW || !sH) return;
  const ir = sW / sH, r = dw / dh;
  let sw, sh, sx, sy;
  if (ir > r) { sh = sH; sw = sh * r; sx = (sW - sw) / 2; sy = 0; }
  else { sw = sW; sh = sw / r; sx = 0; sy = (sH - sh) / 2; }
  // A ledger portrait knows where its face is: slide the crop onto it.
  if (face) {
    sx = Math.min(sW - sw, Math.max(0, (face[0] + face[2] / 2) * sW - sw / 2));
    sy = Math.min(sH - sh, Math.max(0, (face[1] + face[3] / 2) * sH - sh * 0.38));
  }
  ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
}
// The whole moment share — reading the media, drawing the card, encoding the
// PNG, reading it into the native sheet's data URL — gets this long before the person sees an answer. Before v520 a video
// whose frame never decoded left the button on "Preparing…" forever.
const _SHARE_PREP_MS = 8000;
// What the card's hero is drawn from. A video uses its stored poster frame (the
// same one its thumbnail shows), and only when it has none is a frame grabbed
// from the clip, through the poster grabber that already has a timeout.
async function _shareMomentSource(moment) {
  if (moment.kind === "video") {
    let frame = await _getPhoto(_posterKey(moment.id)).catch(() => null);
    if (!frame) {
      const clip = moment.photoId ? await _getPhoto(moment.photoId).catch(() => null) : null;
      if (!clip) return { reason: "no_photo" };
      frame = await _videoPosterBlob(clip);
    }
    // A clip no frame could be read from still shares, on the plain hero.
    if (!frame) return { source: null };
    try { const r = await _imgFromBlob(frame); return { source: r.img, revoke: r.revoke }; } catch { return { source: null }; }
  }
  const blob = moment.photoId ? await _getPhoto(moment.photoId).catch(() => null) : null;
  if (!blob) return { reason: "no_photo" };
  try { const r = await _imgFromBlob(blob); return { source: r.img, revoke: r.revoke }; } catch { return { source: null }; }
}
// Returns { ok, mode } or { ok: false, reason }: "no_photo" (the media is not
// on this device), "encode_fail" (the card could not be made into a PNG) or
// "timeout" (preparing took longer than _SHARE_PREP_MS). The share sheet's own
// time is not capped; only the wait before it is.
async function _shareMoment(moment, meta, { prepMs = _SHARE_PREP_MS } = {}) {
  const fname = `plursky-${(meta.artistName || "moment").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
  let timer = null;
  const deadline = Date.now() + prepMs;
  const timeout = new Promise(res => { timer = setTimeout(() => res({ reason: "timeout" }), prepMs); });
  const prep = _renderMomentShareCard(moment, meta).catch(() => ({ reason: "encode_fail" }));
  const ready = await Promise.race([prep, timeout]);
  clearTimeout(timer);
  if (!ready || ready.reason) return { ok: false, reason: (ready && ready.reason) || "encode_fail" };
  // The cap runs on through the PNG → data URL read inside the tail.
  return _shareBlobAsImage(ready.png, { filename: fname, title: meta.artistName ? `${meta.artistName} — Plursky` : "Plursky", deadline });
}
// What the person is told when a moment share does not reach a share sheet.
// null = nothing to say (shared, or they closed the sheet). On iOS the
// download fallback does nothing inside the app, so it counts as a failure.
function _shareMomentFailText(res) {
  if (!res) return "Couldn't share this moment. Try again.";
  if (res.ok) {
    const native = !!window.Capacitor?.isNativePlatform?.();
    return res.mode === "download" && native ? "Couldn't open the share sheet. Try again." : null;
  }
  if (res.reason === "no_photo") return "This moment's photo or clip isn't on this phone.";
  if (res.reason === "timeout") return "The share card took too long to make. Try again.";
  return "Couldn't make the share card. Try again.";
}
async function _renderMomentShareCard(moment, meta) {
  const got = await _shareMomentSource(moment);
  if (got.reason) return got;
  const source = got.source, revoke = got.revoke || null;
  try { await (document.fonts?.ready || Promise.resolve()); } catch {}

  const W = 1080, H = 1920, HERO = 1320;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#0d0a08"; ctx.fillRect(0, 0, W, H);
  if (source) _drawCover(ctx, source, 0, 0, W, HERO);
  else { ctx.fillStyle = "#1a120d"; ctx.fillRect(0, 0, W, HERO); }
  if (revoke) revoke();

  // Fade the hero into the text panel
  const g = ctx.createLinearGradient(0, HERO - 360, 0, HERO);
  g.addColorStop(0, "rgba(13,10,8,0)"); g.addColorStop(1, "#0d0a08");
  ctx.fillStyle = g; ctx.fillRect(0, HERO - 360, W, 360);

  const accent = meta.stageColor || "#e85d2e";
  let y = HERO + 30;
  ctx.textAlign = "left";
  if (meta.timeLabel) {
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = '700 30px "Geist Mono", monospace';
    ctx.fillText(meta.timeLabel.toUpperCase(), 80, y); y += 70;
  }
  ctx.fillStyle = "#fff";
  ctx.font = '92px "Instrument Serif", serif';
  let name = meta.artistName || "A moment";
  if (ctx.measureText(name).width > W - 160) {
    while (ctx.measureText(name + "…").width > W - 160 && name.length) name = name.slice(0, -1);
    name += "…";
  }
  ctx.fillText(name, 80, y + 70); y += 130;
  if (meta.songLabel) {
    ctx.fillStyle = accent;
    ctx.font = '700 34px "Geist Mono", monospace';
    let s = "♫ " + meta.songLabel;
    if (ctx.measureText(s).width > W - 160) {
      while (ctx.measureText(s + "…").width > W - 160 && s.length) s = s.slice(0, -1);
      s += "…";
    }
    ctx.fillText(s, 80, y); y += 56;
  }
  if (meta.subLabel) {
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = '600 26px "Geist Mono", monospace';
    ctx.fillText(meta.subLabel.toUpperCase(), 80, y);
  }

  // Footer watermark
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff";
  ctx.font = '800 40px "Geist Mono", monospace';
  ctx.fillText("PLURSKY", 80, H - 70);
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.font = '600 26px "Geist Mono", monospace';
  ctx.textAlign = "right";
  ctx.fillText((meta.festival || "").toUpperCase() + "  ·  PLURSKY.COM", W - 80, H - 72);

  const png = await new Promise((res) => cv.toBlob(res, "image/png", 0.92));
  if (!png) return { reason: "encode_fail" };
  return { png };
}

function _LightboxThumb({ moment, active, onClick }) {
  const thumb = useMomentThumb(moment), { url } = thumb;
  return (
    <button onClick={onClick} aria-label="View moment" style={{
      flexShrink: 0, width: 44, height: 44, borderRadius: 8, padding: 0, cursor: "pointer",
      border: active ? "2px solid var(--ink)" : "2px solid transparent",
      opacity: active ? 1 : 0.5, overflow: "hidden", background: "var(--paper)",
      transition: "opacity 0.15s", position: "relative",
    }}>
      <_ThumbMedia moment={moment} thumb={thumb} showLength={false}/>
      {moment.kind === "video" && (
        <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink)", fontSize: 10, textShadow: "0 1px 2px rgba(var(--shade-rgb),0.6)", pointerEvents: "none" }}>▶</span>
      )}
    </button>
  );
}

function MomentCard({ moment, idx, total, onDelete, onArtistClick, onUpdate, savedArtistIds, groupMoments, onOpenLightbox }) {
  // Defer the photo load until the card is near the viewport — the card stays
  // mounted (edit state intact), but off-screen cards in long night/group
  // lists don't each hold a decoded image + live blob URL.
  const [cardRef, near] = useNearViewport();
  const photoUrl = useMomentPhoto(moment.photoId, near && moment.kind !== "video");
  const artist = moment.artistId ? ARTISTS.find(a => a.id === moment.artistId) : null;
  const stage  = artist ? STAGES.find(s => s.id === artist.stage) : null;
  const nowPlaying = useSetlistSong(artist, moment.takenAt, moment.festivalId);
  const [editing, setEditing] = React.useState(false);
  const tagInfo = (() => {
    const base = _TAG_SOURCE_LABEL[moment.tagSource] || null;
    if (moment.tagSource === "off_stage" && moment.location) {
      return { text: `${moment.location.icon} ${moment.location.label.toUpperCase()}`, tone: "info" };
    }
    return base;
  })();
  // Sibling-suggestion: cheap "AI workaround" for untagged moments. Reads
  // localStorage moments (~hundreds of bytes) on each render — and on the
  // "plursky-moments-change" event so cascading retags update siblings.
  const [allMoments, setAllMoments] = React.useState(() => {
    try { return _readMoments(); } catch { return {}; }
  });
  React.useEffect(() => {
    const refresh = () => { try { setAllMoments(_readMoments()); } catch {} };
    window.addEventListener("plursky-moments-change", refresh);
    return () => window.removeEventListener("plursky-moments-change", refresh);
  }, []);
  const suggestion = React.useMemo(
    () => _siblingSuggestionFor(moment, allMoments),
    [moment.id, moment.artistId, moment.night, moment.createdAt, allMoments]
  );
  const suggestedArtist = suggestion ? ARTISTS.find(a => a.id === suggestion.artistId) : null;
  const suggestedStage  = suggestedArtist ? STAGES.find(s => s.id === suggestedArtist.stage) : null;
  // Prefer the saved-on-this-night sets as the picker options (most likely
  // intent), with an "all sets" expand for the rare case the user took a
  // photo at a set they hadn't saved.
  const [showAll, setShowAll] = React.useState(false);
  // Recompute on every render so a night-change inside the editor swaps in
  // the new night's lineup without needing a parent re-key. The weekend is the
  // one the moment was captured in (momentLineup), for the same reason as the
  // retag quick-picks.
  const nightArtists = momentLineup(moment).filter(a => a.day === moment.night);
  const savedNightArtists = nightArtists.filter(a => (savedArtistIds || []).includes(a.id));
  const pickerArtists = showAll
    ? nightArtists
    : (savedNightArtists.length ? savedNightArtists : nightArtists);
  const setArtist = (id) => {
    try { window.plurskyHaptic?.("LIGHT"); } catch {}
    onUpdate?.(moment, { artistId: id, tagSource: "manual", autoTagged: false });
    setEditing(false);
  };
  const moveToNight = (n) => {
    if (n === moment.night) return;
    try { window.plurskyHaptic?.("LIGHT"); } catch {}
    // Drop artist when moving nights — old artist almost certainly belonged
    // to the wrong night's lineup. User picks a new one from the new night.
    onUpdate?.(moment, { night: n, artistId: null, tagSource: "manual", autoTagged: false });
  };
  return (
    <div ref={cardRef} data-moment-card="" style={{
      background: "var(--s2)", boxShadow: "var(--e1)", border: "none",
      borderRadius: "var(--rad-md)", padding: 12, marginBottom: 10,
    }}>
      {moment.photoId && (
        moment.kind === "video" ? (
          // Poster until tapped; the player exists only while playing.
          <_TapToPlayVideo moment={moment} style={{ marginBottom: moment.text ? 10 : 8 }}/>
        ) : photoUrl ? ((
            <img src={photoUrl} alt="" onClick={() => onOpenLightbox?.(groupMoments || [moment], idx || 0)} style={{
              width: "100%", borderRadius: "var(--rad-sm)", display: "block",
              marginBottom: moment.text ? 10 : 8,
              cursor: "pointer",
            }}/>
          )
        ) : (
          <div style={{
            width: "100%", aspectRatio: "4/3", borderRadius: "var(--rad-sm)",
            background: "var(--s2)", boxShadow: "var(--e1)", border: "none",
            display: "flex", alignItems: "center", justifyContent: "center",
            marginBottom: moment.text ? 10 : 8,
          }}>
            <span className="duo-label" style={{ color: "var(--ink-3)", }}>
              LOADING…
            </span>
          </div>
        )
      )}
      {moment.text && (
        <div className="duo-headline" style={{ color: "var(--ink)", overflowWrap: "anywhere" }}>
          {moment.text}
        </div>
      )}
      {/* A Live Set Check-in has no photo: the card is the stage + the song. */}
      {moment.kind === "checkin" && (() => {
        const st = stage || (moment.stageId ? STAGES.find(s => s.id === moment.stageId) : null);
        const sc = moment.songCapture;
        const none = { offline: "Song match unavailable", "mic-denied": "No song · microphone off" }[moment.shazamOutcome] || "No song match";
        return (
          <div data-checkin-card style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, fontWeight: 700, color: st ? st.color : "var(--ink-2)" }}>
              ✓ CHECKED IN{st ? ` · ${st.name.toUpperCase()}` : ""}
            </div>
            <div style={{ fontSize: 13, color: "var(--ink)", opacity: sc ? 1 : 0.55, overflowWrap: "anywhere" }}>
              {sc ? `♫ ${sc.title || sc.song}${sc.title && sc.artist ? ` — ${sc.artist}` : ""}` : none}
            </div>
          </div>
        );
      })()}
      {/* PRIMARY row — the artist/tag chip + capture time read first. Edit and
          delete are demoted to a muted, right-aligned cluster so the card has
          a clear hierarchy instead of one crammed wrapping line. */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", flex: 1, minWidth: 0 }}>
          {artist ? (
            <button onClick={() => onArtistClick(artist.id)} className="mono" style={{
              background: "var(--paper-2)",
              color:      stage ? "var(--ink)" : "var(--ink-2)",
              border:     "1px solid var(--line-2)",
              borderRadius: 999, padding: "3px 9px",
              fontSize: 9, letterSpacing: 1, fontWeight: 700, cursor: "pointer",
            }}>♬ {artist.name.toUpperCase()}</button>
          ) : suggestion ? (
            <button onClick={() => setArtist(suggestion.artistId)} className="mono" title={`${suggestion.count} other moment${suggestion.count === 1 ? "" : "s"} in the same 30-min window tagged to this artist`} style={{
              background: suggestedStage ? `${suggestedStage.color}18` : "var(--paper-2)",
              color:      suggestedStage ? suggestedStage.color       : "var(--ink)",
              border:     suggestedStage ? `1px dashed ${suggestedStage.color}66` : "1px dashed var(--line-2)",
              borderRadius: 999, padding: "3px 9px",
              fontSize: 9, letterSpacing: 1, fontWeight: 700, cursor: "pointer",
              whiteSpace: "nowrap",
            }}>
              + TAG AS {suggestedArtist?.name.toUpperCase() || "—"} ({suggestion.count})
            </button>
          ) : (
            <button onClick={() => setEditing(true)} className="mono" style={{
              background: "rgba(var(--signal-rgb),0.12)", color: "var(--ember-ink)",
              border: "1px dashed rgba(var(--signal-rgb),0.5)",
              borderRadius: 999, padding: "3px 9px",
              fontSize: 9, letterSpacing: 1, fontWeight: 700, cursor: "pointer",
            }}>+ TAG A SET</button>
          )}
          {/* Low-confidence auto-tag (2+ overlapping sets): invite a fix
              prominently rather than letting a possibly-wrong tag look sure. */}
          {artist && (moment.tagAmbiguous || moment.tagSuggested) && onUpdate && !editing && (
            <button onClick={() => setEditing(true)} className="mono" title="More than one set overlapped this time — tap to confirm or fix the tag" style={{
              background: "rgba(var(--signal-rgb),0.12)", color: "var(--ember-ink)",
              border: "1px dashed rgba(var(--signal-rgb),0.5)",
              borderRadius: 999, padding: "3px 9px",
              fontSize: 9, letterSpacing: 1, fontWeight: 700, cursor: "pointer",
              whiteSpace: "nowrap",
            }}>✎ FIX TAG?</button>
          )}
          {/* 0.4: says out loud that this night is a guess. Shown whether or
              not a song ever identifies — roughly half of real clips never do,
              so the flag cannot depend on the remedy. */}
          {moment.dateUnverified && !editing && (
            <span className="mono" title="The capture time matched the file's own timestamp, so it was probably rewritten when the file was shared. This night is a guess." style={{
              background: "rgba(var(--signal-rgb),0.12)", color: "var(--signal-ink)",
              border: "1px dashed rgba(var(--signal-rgb),0.5)",
              borderRadius: 999, padding: "3px 9px",
              fontSize: 9, letterSpacing: 1, fontWeight: 700, whiteSpace: "nowrap",
            }}>◷ DATE UNVERIFIED</span>
          )}
          {/* Escape hatch when a sibling-suggestion is showing but wrong. */}
          {!artist && suggestion && onUpdate && (
            <button onClick={() => setEditing(true)} className="mono" style={{
              background: "transparent", border: "none", color: "var(--ink-2)",
              cursor: "pointer", fontSize: 9, letterSpacing: 1.1, fontWeight: 700,
              padding: "3px 5px",
            }}>OTHER</button>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
          <span className="mono" style={{ fontSize: 9, letterSpacing: 1.1, color: "var(--ink-2)", fontWeight: 600 }}>
            {/* When you FILMED it (takenAt), not when you imported it (createdAt). */}
            {_fmtMomentTime(_momentTime(moment))}
          </span>
          {onUpdate && (
            <_FavStar favorite={!!moment.favorite} tone="light"
              onToggle={(v) => onUpdate(moment, { favorite: v })} />
          )}
          {artist && onUpdate && (
            <button onClick={() => setEditing(e => !e)} aria-label={editing ? "Done editing" : "Edit tag"} className="mono" style={{
              background: editing ? "var(--ink)" : "transparent",
              color: editing ? "var(--paper)" : "var(--ink-2)",
              border: "none", borderRadius: 999, cursor: "pointer",
              fontSize: editing ? 9 : 12, letterSpacing: 1.1, fontWeight: 700,
              padding: editing ? "3px 8px" : "3px 5px",
            }}>{editing ? "DONE" : "✎"}</button>
          )}
          <button onClick={() => onDelete(moment)} aria-label="Delete moment" style={{
            background: "transparent", border: "none",
            color: "var(--ink-2)", cursor: "pointer",
            fontSize: 14, lineHeight: 1, opacity: 0.55, padding: "3px 4px",
          }}>×</button>
        </div>
      </div>
      {/* SECONDARY — tag provenance + GPS note, muted and small so it sits
          clearly below the primary line. */}
      {(tagInfo || (moment.hasGps === false && moment.autoTagged && moment.kind !== "checkin")) && (
        <div className="mono" title={moment.takenAt ? `Photo time: ${moment.takenAt}` : undefined}
          style={{
            marginTop: 6, fontSize: 8.5, letterSpacing: 1, fontWeight: 600,
            color: tagInfo?.tone === "warn" ? "var(--ember-ink)" : "var(--ink-2)",
            opacity: tagInfo?.tone === "warn" ? 1 : 0.85,
          }}>
          {tagInfo ? `${tagInfo.text}${moment.takenAt ? ` · ${moment.takenAt.slice(11)}` : ""}` : ""}
          {moment.hasGps === false && moment.autoTagged && moment.kind !== "checkin" ? `${tagInfo ? "  ·  " : ""}📡 NO GPS` : ""}
        </div>
      )}
      {nowPlaying && (
        <div style={{
          marginTop: 5, animation: "song-fade-in 0.5s ease-out",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{
              width: 22, height: 22, borderRadius: 22, flexShrink: 0,
              display: "flex", alignItems: "center", justifyContent: "center",
              background: "rgba(var(--signal-rgb),0.14)",
              animation: "song-ripple 1.5s ease-out",
            }}>
              <span style={{ fontSize: 10, color: "var(--signal-ink)" }}>♫</span>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="mono" style={{
                fontSize: 8, letterSpacing: 0.8, fontWeight: 700,
                color: "var(--signal-ink)",
                overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
              }}>
                {nowPlaying.song?.toUpperCase()}
              </div>
              {nowPlaying.source === "1001tracklists" && artist && (() => {
                const CFG = _songFestivalCfg(moment.festivalId);
                const dm = CFG.dayDates?.[artist.day];
                if (!dm) return null;
                const setStartMs = _wallMs(dm, artist.start, CFG.tz);
                const setEndMs = _wallMs(dm, artist.end, CFG.tz);
                if (setStartMs == null || setEndMs == null) return null;
                const photoMs = _festWallClockMs(moment.takenAt, CFG);
                if (isNaN(photoMs)) return null;
                const elapsed = photoMs - setStartMs;
                const duration = setEndMs - setStartMs;
                if (duration <= 0 || elapsed < 0) return null;
                const pct = Math.min(elapsed / duration, 1);
                const mins = Math.round(elapsed / 60000);
                const totalMins = Math.round(duration / 60000);
                return (
                  <div className="mono" style={{
                    fontSize: 8, letterSpacing: 0.8, color: "var(--ink-2)",
                    marginTop: 1, display: "flex", alignItems: "center", gap: 4,
                  }}>
                    <span>{mins}min into {totalMins}min set</span>
                    <div style={{
                      width: 30, height: 3, borderRadius: 2,
                      background: "rgba(var(--ink-rgb),0.1)",
                    }}>
                      <div style={{
                        width: `${pct * 100}%`, height: "100%", borderRadius: 2,
                        background: "var(--signal)",
                      }} />
                    </div>
                  </div>
                );
              })()}
            </div>
            <span className="mono" style={{
              fontSize: 8, letterSpacing: 0.8, padding: "2px 5px", borderRadius: 4, flexShrink: 0,
              background: nowPlaying.confidence === "exact" ? "rgba(var(--signal-rgb),0.15)" : "rgba(var(--signal-rgb),0.1)",
              color: nowPlaying.confidence === "exact" ? "var(--acc-ink)" : "var(--ember-ink)",
              fontWeight: 700,
            }}>{_songConfidenceLabel(nowPlaying.confidence)}</span>
          </div>
        </div>
      )}
      {editing && onUpdate && (
        <div style={{
          marginTop: 10, paddingTop: 10,
          borderTop: "1px solid var(--line)",
        }}>
          <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--ink-2)", marginBottom: 6, fontWeight: 700 }}>
            NIGHT
          </div>
          <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
            {(window.DAYS || []).map(d => {
              const on = moment.night === d.n;
              return (
                <button key={d.n} onClick={() => moveToNight(d.n)} className="mono" style={{
                  flex: 1, padding: "6px 0", borderRadius: 8,
                  background: on ? "var(--ink)"   : "var(--paper)",
                  color:      on ? "var(--paper)" : "var(--ink)",
                  border:     on ? "none"          : "1px solid var(--line-2)",
                  fontSize: 9, letterSpacing: 1, fontWeight: 700, cursor: "pointer",
                }}>{(d.label || `DAY ${d.n}`).toString().toUpperCase()}</button>
              );
            })}
          </div>
          <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--ink-2)", marginBottom: 6, fontWeight: 700 }}>
            {showAll ? "ALL SETS THIS NIGHT" : (savedNightArtists?.length ? "YOUR SAVED SETS THIS NIGHT" : "SETS THIS NIGHT")}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            {pickerArtists
              .slice()
              .sort((a, b) => a.start.localeCompare(b.start))
              .map(a => {
                const on = moment.artistId === a.id;
                return (
                  <button key={a.id} onClick={() => setArtist(on ? null : a.id)} className="mono" style={{
                    padding: "5px 10px", borderRadius: 999,
                    background: on ? "var(--ink)"   : "var(--paper)",
                    color:      on ? "var(--paper)" : "var(--ink)",
                    border:     on ? "none"          : "1px solid var(--line-2)",
                    fontSize: 9, letterSpacing: 1, fontWeight: 700, cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}>{a.name.toUpperCase()}</button>
                );
              })}
            {pickerArtists.length === 0 && (
              <span className="mono" style={{ fontSize: 9, letterSpacing: 1.1, color: "var(--ink-2)", fontWeight: 600 }}>
                NO SETS LISTED FOR THIS NIGHT
              </span>
            )}
          </div>
          {savedNightArtists?.length > 0 && (nightArtists?.length || 0) > savedNightArtists.length && (
            <button onClick={() => setShowAll(s => !s)} className="mono" style={{
              background: "transparent", border: "none", color: "var(--ink-2)",
              cursor: "pointer", fontSize: 9, letterSpacing: 1.1, fontWeight: 700,
              padding: 0,
            }}>{showAll ? "← BACK TO SAVED ONLY" : "SHOW ALL SETS THIS NIGHT →"}</button>
          )}
        </div>
      )}
    </div>
  );
}

// Shared renderer for the ARTIST / STAGE views in MemoriesScreen.
// Takes a flat moment list and a key extractor, builds groups, sorts,
// and renders each group as a stage-colored header + the MomentCards
// under it. Untagged moments float to the bottom via the sortKeys hook.
// ── Hero pick (v205) ──────────────────────────────────────────────
// Score a moment for "best shot of this group" so night/artist/stage groups
// can lead with their strongest photo instead of just newest-first. Pure
// function over data we already capture — no new permissions. Higher = better.
//   • favorite (#7 hook)         — a human star always wins
//   • peak proximity             — shots near the set's climax (~75% through)
//                                  are the drops/sing-alongs you remember
//   • confirmedSong / video / GPS / caption — secondary "this was a real
//                                  moment" signals
function _heroScore(m) {
  if (!m || !m.photoId) return -Infinity;     // text-only can't be a cover
  let score = 0;
  if (m.favorite) score += 1000;
  const a = m.artistId ? (window.ARTISTS || []).find(x => x.id === m.artistId) : null;
  const cap = _momentCaptureMs(m);
  if (a && cap) {
    const dm = window.FESTIVAL_CONFIG?.dayDates?.[a.day];
    if (dm && a.start && a.end) {
      const [sh, sm] = a.start.split(":").map(Number);
      const [eh, em] = a.end.split(":").map(Number);
      const s = dm.midnightUtc + ((sh < 8 ? sh + 24 : sh) * 60 + sm) * 60000;
      const e = dm.midnightUtc + ((eh < 8 ? eh + 24 : eh) * 60 + em) * 60000;
      const dur = e - s;
      if (dur > 0) {
        const peak = s + dur * 0.75;           // climax sits in the last third
        score += Math.max(0, 1 - Math.abs(cap - peak) / dur) * 60;
      }
    }
  }
  if (m.confirmedSong) score += 25;
  if (m.kind === "video") score += 20;
  if (m.hasGps)         score += 10;
  if (m.text)           score += 6;
  return score;
}
function _pickHeroMoment(items) {
  let best = null, bestScore = -Infinity;
  for (const m of (items || [])) {
    const s = _heroScore(m);
    if (s > bestScore) { bestScore = s; best = m; }
  }
  return (best && best.photoId) ? best : ((items || []).find(m => m.photoId) || null);
}

// Small rounded cover thumb for a group header — deferred photo load like the
// cards. Lives outside the header <button> (no nested buttons) as its own tap
// target that opens the group's lightbox at the hero.
function _GroupHeroThumb({ moment, accent, onClick }) {
  const thumb = useMomentThumb(moment), { url } = thumb;
  if (!moment?.photoId) return null;
  return (
    <button onClick={onClick} aria-label="Open best shot" style={{
      flexShrink: 0, width: 46, height: 46, borderRadius: 10, padding: 0, cursor: "pointer",
      overflow: "hidden", border: `1.5px solid ${accent || "var(--line-2)"}`,
      background: "var(--paper)", position: "relative",
    }}>
      <_ThumbMedia moment={moment} thumb={thumb} showLength={false}/>
      {moment.kind === "video" && (
        <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink)", fontSize: 11, textShadow: "0 1px 2px rgba(var(--shade-rgb),0.6)", pointerEvents: "none" }}>▶</span>
      )}
    </button>
  );
}

// "Your peak · 20 min" — the densest 20-minute window of the night, the
// stretch where you shot the most. A sliding window over capture times
// (EXIF, falling back to import time) picks the start that captures the most
// moments. Only a "peak" if it clusters 3+ — a sparse night has no peak.
// ── Stable media identity (v341) ───────────────────────────────────────────
// Two RECORDS can point at one piece of MEDIA: the same file imported twice,
// a moment recovered from the archive beside the live one it was recovered
// for. Counting or rendering both says the night was busier than it was and
// shows the user the same photo twice in one stack.
//
// `_fingerprint` is the app's own duplicate key — import already refuses a
// second file that matches one (see existingFingerprints in handleBatchPick),
// so it is the identity the rest of the app already agrees on. photoId is the
// blob key and is the next best thing; a text-only moment has neither and is
// only ever itself.
//
// This is deliberately NOT a merge: the record identities survive, so review
// and retag still reach every row. It picks one canonical REPRESENTATIVE for
// counting and display.
function _mediaIdentity(m) {
  if (!m) return null;
  return m._fingerprint || m.photoId || m.id || null;
}

// Which of two records for ONE piece of media speaks for it.
//
// THE BUG THIS EXISTS FOR: the canonical used to be whichever record was
// read first, so the answer to "is this media confirmed to a festival?"
// depended on array order. One file held by an auto-archived guess
// (festivalAttribution:"unresolved") and by a capture-time-proven record
// counted as CONFIRMED when the proven copy happened to be read first and as
// UNCONFIRMED — or as zero memories on the festival's own card — when the
// guess was. Evidence and a guess about the same media are not a tie to be
// broken by storage order: the evidence settles it, and the guess it
// supersedes is a duplicate, not a second open question.
//
// 2 = attributed and proven. 1 = unsettled, whether that is a declared guess
// or no festival at all (both need the same human answer, see
// unattributedMoments). Equal rank keeps the earlier record, so capture
// order still decides everything this rule does not.
function _mediaAttributionRank(m) {
  if (!m) return 0;
  // A retained stamp under festivalReview is as unsettled as a declared
  // guess — the landing's _festivalAttributionUnsettled agrees — so it never
  // outranks the proven copy of the same media.
  if (!m.festivalId || m.festivalAttribution === "unresolved" || m.festivalReview) return 1;
  return 2;
}

// Proven beats a guess, then first record wins; capture order preserved.
// Returns the canonical list plus the duplicate count, so a surface can say
// "2 duplicates hidden" rather than silently dropping rows.
function _dedupeByMedia(moments) {
  const list = moments || [];
  const winner = _mediaWinners(list);
  const out = [];
  let dupes = 0;
  for (const m of list) {
    const key = _mediaIdentity(m);
    if (key && winner.get(key) !== m) { dupes++; continue; }
    out.push(m);
  }
  out.duplicateCount = dupes;
  return out;
}

// media identity -> the one record that speaks for it. Separate from the
// walk that USES it so the whole-library pass can pick winners across every
// night first and still leave each winner in its own night.
function _mediaWinners(list) {
  const winner = new Map();
  for (const m of (list || [])) {
    if (!m) continue;
    const key = _mediaIdentity(m);
    if (!key) continue;
    const cur = winner.get(key);
    if (!cur || _mediaAttributionRank(m) > _mediaAttributionRank(cur)) winner.set(key, m);
  }
  return winner;
}

// Dedupe across the WHOLE library, not per group.
//
// THE BUG: _dedupeByMedia ran inside _buildLibraryDay's shape(), once per
// group. Dedupe keys on MEDIA IDENTITY (fingerprint/photoId), but grouping
// partitions RECORDS — and two records can share one piece of media while
// landing in different groups (a re-import tagged to a different artist, or
// a clip #215 recovered onto another night beside the original). Each group
// then saw its copy exactly once, kept it, drew it, and counted it, so one
// photo appeared twice on screen and twice in "N moments".
//
// Deduping first makes every count downstream a count of UNIQUE MEDIA, and
// the losing records are handed back keyed by the winner so they stay
// reachable (#210: a record that is in no group at all is an orphan).
function _dedupeLibrary(all) {
  const nights = Object.keys(all || {});
  // Winners are chosen over the WHOLE library first (proven beats a guess,
  // see _mediaAttributionRank) and only then placed. Choosing while walking
  // would let a night's arrival order decide, and swapping a winner in during
  // the walk would file it under the losing record's night.
  const flat = [];
  for (const night of nights) {
    const arr = all[night];
    if (Array.isArray(arr)) for (const m of arr) flat.push(m);
  }
  const winner = _mediaWinners(flat);
  const dupsByCanonical = new Map(); // canonical record id -> losing records
  const byNight = {};
  let unique = 0;
  for (const night of nights) {
    const arr = all[night];
    if (!Array.isArray(arr)) { byNight[night] = []; continue; }
    const keep = [];
    for (const m of arr) {
      if (!m) continue;
      const key = _mediaIdentity(m);
      if (key && winner.get(key) !== m) {
        const canon = winner.get(key);
        const list = dupsByCanonical.get(canon.id) || [];
        list.push(m);
        dupsByCanonical.set(canon.id, list);
        continue;
      }
      keep.push(m);
      unique++;
    }
    byNight[night] = keep;
  }
  return { byNight, dupsByCanonical, unique };
}

// Returns the densest `windowMs` stretch of the night.
//
// THE COPY BUG THIS RETURN SHAPE EXISTS FOR: the old shape returned only
// startMs/endMs — the OBSERVED capture span — while PeakMomentCard hardcoded
// "20 MIN" and "N moments in 20 minutes". Five clips shot between 10:00 and
// 10:01 were reported as "5 moments in 20 minutes", which claims the visible
// events lasted twenty minutes. They lasted one. The analysis window and the
// observed span are two different numbers and both are now returned, so copy
// can say "20-minute peak window · captures span 1 minute" and be true.
//
// Dedupe runs BEFORE the window scan, so one piece of media held by two
// records cannot inflate the peak count or appear twice in the strip.
function _peakWindow(moments, windowMs) {
  windowMs = windowMs || 20 * 60000;
  const timed = _dedupeByMedia(moments || [])
    .filter(m => m.photoId)
    .map(m => ({ m, t: _momentCaptureMs(m) }))
    .filter(x => x.t > 0)
    .sort((a, b) => a.t - b.t);
  if (timed.length < 3) return null;
  let best = null;
  for (let i = 0; i < timed.length; i++) {
    const end = timed[i].t + windowMs;
    const items = [];
    for (let j = i; j < timed.length && timed[j].t < end; j++) items.push(timed[j].m);
    if (!best || items.length > best.items.length) {
      best = { items, startMs: timed[i].t, endMs: timed[i + items.length - 1].t };
    }
  }
  if (!best || best.items.length < 3) return null;
  // spanMs is what the user's own clips cover; windowMs is the lens we looked
  // through. spanMs <= windowMs always, and is frequently far smaller.
  best.windowMs = windowMs;
  best.spanMs = Math.max(0, best.endMs - best.startMs);
  return best;
}

// Spotify-Wrapped-style stat card for the peak window: the count, the clock
// range, a thumb strip, and a one-tap "relive" reel of just that stretch.
function _clock12(ms) {
  const d = new Date(ms);
  let h = d.getHours(); const mn = d.getMinutes();
  const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12;
  return `${h}:${String(mn).padStart(2, "0")} ${ap}`;
}
// "20 minutes" and "1 minute" in words, for the two DIFFERENT durations a peak
// carries. Minute-resolution on purpose: the analysis window is always whole
// minutes, and rounding an observed span UP to a minute would re-introduce the
// overstatement this card exists to remove, so a sub-minute span says so.
function _fmtSpanMins(ms) {
  const mins = Math.floor((ms || 0) / 60000);
  if (mins <= 0) return "under a minute";
  return `${mins} minute${mins === 1 ? "" : "s"}`;
}
function PeakMomentCard({ peak, accent, onOpenLightbox, onPlayReel }) {
  if (!peak) return null;
  const { items, startMs, endMs } = peak;
  // Defaulted so a caller that still passes an old-shape peak degrades to the
  // window it actually used rather than rendering "undefined".
  const windowMs = peak.windowMs || 20 * 60000;
  const spanMs = typeof peak.spanMs === "number" ? peak.spanMs : Math.max(0, endMs - startMs);
  const windowLabel = _fmtSpanMins(windowMs);
  const a = accent || "var(--ember)";
  return (
    // The board's lifted card: the night's one highlight, so it takes the
    // glow instead of a tinted gradient.
    <div className="duo-card duo-lift" style={{
      marginTop: 10, marginBottom: 6, padding: "14px 16px",
    }}>
      {/* wrap + rowGap: at 320px and 200% text the RELIVE button used to fight
          the multi-line count copy on one line. It drops below instead. */}
      <div style={{ display: "flex", alignItems: "center", gap: 9, flexWrap: "wrap", rowGap: 8 }}>
        <div style={{ flex: "1 1 160px", minWidth: 0 }}>
          <div className="duo-label duo-acc">
            Your peak
          </div>
          {/* The count is of the window; the span is of the captures. Saying
              both is the whole point — never "N moments in 20 minutes". */}
          <div className="duo-headline" style={{ color: "var(--ink)", marginTop: 4 }}>
            {items.length} moment{items.length === 1 ? "" : "s"} in your busiest {windowLabel}
          </div>
          <div className="duo-data-s duo-ink2" style={{ marginTop: 3 }}>
            {_clock12(startMs)} – {_clock12(endMs)} · captures span {_fmtSpanMins(spanMs)}
          </div>
        </div>
        {onPlayReel && (
          <button onClick={() => { try { window.plurskyHaptic?.("MEDIUM"); } catch {} onPlayReel(items); }} className="duo-btn" style={{
            flexShrink: 0, background: "var(--acc)", color: "var(--on-acc)",
            minHeight: 44, padding: "0 16px", fontSize: 15,
          }}>▶ Relive</button>
        )}
      </div>
      <div className="no-scrollbar" style={{ display: "flex", gap: 5, overflowX: "auto", marginTop: 10 }}>
        {items.map((m, i) => (
          <_GroupHeroThumb key={m.id} moment={m} accent={a}
            onClick={() => onOpenLightbox?.(items, i)} />
        ))}
      </div>
    </div>
  );
}

// ── #3 Set-song timeline (v205) ───────────────────────────────────
// "The song you were filming." For a single-artist group, fetch the set's
// tracklist and surface a compact, tappable index of the tracks you captured
// — tap a song, jump straight to that photo/clip. Reuses _getTracklistForArtist
// + _matchSongAtTime (the same engine MomentCard's "now playing" line uses), so
// it renders nothing unless a real tracklist exists AND a capture maps to a
// track. confirmedSong (Shazam) always wins over the time-estimated match.
function SetSongTimeline({ artist, moments, onOpenMoment }) {
  const [data, setData] = React.useState(undefined); // undefined=loading · null=none
  const [open, setOpen] = React.useState(false);
  // The set's festival comes from its moments, so an archived weekend reads
  // its own tracklists.
  const festId = (moments || []).find(m => m && m.festivalId)?.festivalId || null;
  React.useEffect(() => {
    if (!artist?.name) { setData(null); return; }
    let cancelled = false;
    _getTracklistForArtist(artist.name, festId)
      .then(d => { if (!cancelled) setData(d || null); })
      .catch(() => { if (!cancelled) setData(null); });
    return () => { cancelled = true; };
  }, [artist?.id, festId]);

  const filmed = React.useMemo(() => {
    if (!data) return [];
    return (moments || [])
      .filter(m => m.photoId && (m.takenAt || m.confirmedSong))
      .map(m => {
        const match = m.confirmedSong
          ? { song: m.confirmedSong, confidence: "exact" }
          : _matchSongAtTime(artist, data, m.takenAt, m.festivalId || festId);
        return match?.song ? { m, song: match.song, confidence: match.confidence } : null;
      })
      .filter(Boolean)
      .sort((a, b) => (a.m.takenAt || "").localeCompare(b.m.takenAt || ""));
  }, [data, moments, artist?.id, festId]);

  const stage = artist ? (window.STAGES || []).find(s => s.id === artist.stage) : null;
  const accent = "var(--signal-ink)";
  if (data === undefined || !filmed.length) return null;

  return (
    <div style={{ margin: "2px 0 8px", padding: "8px 10px", background: "var(--paper-2)", border: "1px solid rgba(var(--signal-rgb),0.2)", borderRadius: 12 }}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="mono" style={{
        display: "flex", alignItems: "center", gap: 8, width: "100%",
        background: "transparent", border: "none", cursor: "pointer", padding: 0,
        color: accent, fontSize: 9, letterSpacing: 1.2, fontWeight: 800, textAlign: "left",
      }}>
        <span>🎵 {filmed.length} SONG{filmed.length === 1 ? "" : "S"} YOU FILMED</span>
        <span style={{ marginLeft: "auto", color: "var(--ink-2)", fontSize: 11 }}>{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
          {filmed.map(({ m, song, confidence }) => (
            <div key={m.id} role="button" tabIndex={0}
              onClick={() => onOpenMoment?.(m)}
              onKeyDown={e => { if (e.key === "Enter" || e.key === " ") onOpenMoment?.(m); }}
              style={{
                display: "flex", alignItems: "center", gap: 10, width: "100%",
                background: "var(--s2)", boxShadow: "var(--e1)", border: "none", borderRadius: "var(--rad-sm)",
                padding: 6, cursor: "pointer", textAlign: "left",
              }}>
              <_GroupHeroThumb moment={m} accent={accent} onClick={() => onOpenMoment?.(m)} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="mono" style={{ fontSize: 11, fontWeight: 700, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>♫ {song}</div>
                <div className="mono" style={{ fontSize: 8, letterSpacing: 1, color: "var(--ink-2)", fontWeight: 700, marginTop: 2 }}>
                  {m.takenAt ? m.takenAt.slice(11) : ""}{" · " + _songConfidenceLabel(confidence)}{m.kind === "video" ? " · VIDEO" : ""}
                </div>
              </div>
              <span className="mono" style={{ fontSize: 9, color: accent, fontWeight: 700, flexShrink: 0 }}>OPEN ›</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function _renderByGroup({ allMoments, keyOf, headerFor, sortKeys, state, setState, handleDelete, handleUpdate, onOpenLightbox }) {
  const groups = new Map();
  for (const m of allMoments) {
    const k = keyOf(m);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(m);
  }
  const keys = [...groups.keys()].sort(sortKeys);
  if (keys.length === 0) {
    return (
      <div style={{
        padding: "28px 14px", textAlign: "center", marginTop: 18,
        border: "1px dashed var(--line-2)", borderRadius: 14,
        background: "var(--paper-2)",
      }}>
        <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", fontWeight: 700 }}>
          NO MOMENTS YET — IMPORT FROM CAMERA ROLL ABOVE
        </div>
      </div>
    );
  }
  return keys.map(k => {
    const chrono = groups.get(k).slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    // Lead with the strongest shot, then the rest newest-first. The same hero
    // is the group's cover thumbnail in the header.
    const hero = _pickHeroMoment(chrono);
    const items = hero ? [hero, ...chrono.filter(m => m.id !== hero.id)] : chrono;
    const h = headerFor(k);
    return (
      <div key={k} style={{ marginTop: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={h.onClick || undefined} disabled={!h.onClick} style={{
            display: "flex", alignItems: "center", gap: 8,
            flex: 1, minWidth: 0, padding: "6px 4px",
            background: "transparent", border: "none",
            textAlign: "left", cursor: h.onClick ? "pointer" : "default",
          }}>
            <span style={{
              width: 4, alignSelf: "stretch",
              background: h.accent, borderRadius: 3, minHeight: 30,
            }}/>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="mono" style={{
                fontSize: 9, letterSpacing: 1.3, fontWeight: 700, color: h.accent,
              }}>{h.mono}</div>
              <div className="serif" style={{
                fontSize: 18, color: "var(--ink)", lineHeight: 1.1, marginTop: 2,
                whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              }}>{h.serif}</div>
            </div>
            <span className="mono" style={{
              fontSize: 9, letterSpacing: 1.1, color: "var(--muted)", fontWeight: 700,
              flexShrink: 0,
            }}>{items.length} {items.length === 1 ? "MOMENT" : "MOMENTS"}</span>
          </button>
          {hero && onOpenLightbox && (
            <_GroupHeroThumb moment={hero} accent={h.accent}
              onClick={() => onOpenLightbox(items, 0)} />
          )}
        </div>
        {items.map((m, i) => (
          <MomentCard
            key={m.id}
            moment={m}
            idx={i}
            total={items.length}
            groupMoments={items}
            onOpenLightbox={onOpenLightbox}
            onDelete={handleDelete}
            onUpdate={handleUpdate}
            savedArtistIds={state.saved || []}
            onArtistClick={(id) => setState(s => ({ ...s, artist: id }))}
          />
        ))}
      </div>
    );
  });
}

function AddMomentForm({ night, savedNightArtists, onAdd, onCancel }) {
  const [blob,       setBlob]       = React.useState(null);
  const [previewUrl, setPreviewUrl] = React.useState(null);
  const [text,       setText]       = React.useState("");
  const [artistId,   setArtistId]   = React.useState(null);
  const [busy,       setBusy]       = React.useState(false);
  const [err,        setErr]        = React.useState("");

  // Revoke any preview URL on unmount/replace.
  React.useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const [mediaKind, setMediaKind] = React.useState("image"); // image | video
  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true); setErr("");
    try {
      // Read EXIF / fall back to file.lastModified so the matcher can pre-fill
      // the artist chip. _compressMomentImage strips EXIF (canvas re-encode)
      // so we have to read it BEFORE processing.
      const exif = await _parseExifMeta(file).catch(() => null);
      const meta = _metaFromFile(file, exif);
      if (meta && meta.date && !artistId) {
        const attendedIds = _allFestivalAttendedIds();
        const matched = _matchArtistForPhoto(meta, savedNightArtists.map(a => a.id), attendedIds);
        // The chip must only ever name an artist from the festival this
        // moment will be SAVED under (handleSave stamps the ACTIVE festival).
        // Before v235 the matcher could only return active-festival artists
        // so this was implicit; now that it resolves across festivals, a
        // photo from a different one must leave the chip empty rather than
        // pre-fill a name that belongs to another lineup.
        const activeId = window.FESTIVAL_CONFIG?.id || null;
        if (matched.artistId && (!matched.festivalId || matched.festivalId === activeId)) {
          setArtistId(matched.artistId);
        }
      }
      const out = await _processMomentMedia(file);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setBlob(out.blob);
      setMediaKind(out.kind);
      setPreviewUrl(URL.createObjectURL(out.blob));
    } catch (err) {
      setErr(err?.message || "Couldn't load that file.");
    }
    setBusy(false);
  };
  const clearPhoto = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setBlob(null);
    setPreviewUrl(null);
  };

  const handleSave = async () => {
    if (!blob && !text.trim()) {
      setErr("Add a photo or some text first.");
      return;
    }
    setBusy(true); setErr("");
    try {
      const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      let photoId = null;
      if (blob) {
        photoId = `p_${id}`;
        await _putPhoto(photoId, blob);
      }
      const moment = {
        id, night, text: text.trim(), artistId, photoId,
        kind: blob ? mediaKind : null,
        createdAt: Date.now(),
        festivalId: window.FESTIVAL_CONFIG?.id || null,
        // The user saved this INTO the festival on screen, on purpose: their
        // stamp, never the machine's to overwrite (see _reconcileFestivalStamps).
        festivalStampSource: "user",
        tagSource: artistId ? "manual" : undefined,
      };
      onAdd(moment);
    } catch (e) {
      if (e?.name === "QuotaExceededError" || e?.message?.includes("quota")) {
        setErr("Storage full — delete an older moment to free space.");
      } else {
        setErr("Couldn't save. Try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{
      background: "var(--s3)", border: "none",
      borderRadius: "var(--rad-md)", padding: 14, marginTop: 8, marginBottom: 14,
    }}>
      {previewUrl ? (
        <div style={{ position: "relative", marginBottom: 10 }}>
          {mediaKind === "video" ? (
            <video src={previewUrl} controls playsInline
              style={{ width: "100%", borderRadius: "var(--rad-sm)", display: "block", background: "var(--paper)" }}/>
          ) : (
            <img src={previewUrl} alt="" style={{ width: "100%", borderRadius: "var(--rad-sm)", display: "block" }}/>
          )}
          <button onClick={clearPhoto} aria-label="Remove media" style={{
            position: "absolute", top: 8, right: 8,
            width: 28, height: 28, borderRadius: 999,
            background: "rgba(var(--shade-rgb),0.55)", color: "var(--media-ink)",
            border: "none", cursor: "pointer", fontSize: 14, fontWeight: 700,
            display: "flex", alignItems: "center", justifyContent: "center",
            backdropFilter: "blur(6px)",
          }}>×</button>
        </div>
      ) : (
        <label style={{
          display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
          padding: "14px", background: "var(--paper)", border: "1px dashed var(--line-2)",
          borderRadius: "var(--rad-sm)", cursor: "pointer", marginBottom: 10,
          color: "var(--ink-2)",
          fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.3, fontWeight: 700,
        }}>
          <span>📷 ADD PHOTO OR VIDEO (OPTIONAL)</span>
          <input type="file" accept="image/*,video/*"
            onChange={handlePhoto} style={{ display: "none" }}/>
        </label>
      )}

      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder="What happened?"
        rows={2}
        maxLength={240}
        style={{
          width: "100%", padding: "10px 12px", boxSizing: "border-box",
          background: "var(--paper)", border: "1px solid var(--line-2)",
          borderRadius: "var(--rad-sm)", resize: "none",
          fontFamily: "Geist, sans-serif", fontSize: 14, lineHeight: 1.4,
          color: "var(--ink)", outline: "none", marginBottom: 10,
        }}
      />

      {savedNightArtists.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--ink-2)", marginBottom: 6, fontWeight: 700 }}>
            TAG A SET (OPTIONAL)
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {savedNightArtists.map(a => {
              const on = artistId === a.id;
              return (
                <button key={a.id} onClick={() => setArtistId(on ? null : a.id)} className="mono" style={{
                  padding: "5px 10px", borderRadius: 999,
                  background: on ? "var(--ink)"  : "var(--paper)",
                  color:      on ? "var(--paper)" : "var(--ink)",
                  border:     on ? "none"         : "1px solid var(--line-2)",
                  fontSize: 9, letterSpacing: 1, fontWeight: 700, cursor: "pointer",
                  whiteSpace: "nowrap",
                }}>{a.name.toUpperCase()}</button>
              );
            })}
          </div>
        </div>
      )}

      {err && (
        <div className="mono" style={{ fontSize: 10, letterSpacing: 1, color: "var(--alert)", marginBottom: 10, fontWeight: 700 }}>
          {err}
        </div>
      )}

      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={onCancel} disabled={busy} className="mono" style={{
          flex: 1, padding: "12px", borderRadius: "var(--rad-sm)",
          background: "transparent", border: "1px solid var(--line-2)", color: "var(--ink)",
          fontSize: 10, letterSpacing: 1.2, fontWeight: 700, cursor: busy ? "default" : "pointer",
        }}>CANCEL</button>
        <button onClick={handleSave} disabled={busy} className="mono" style={{
          flex: 2, padding: "12px", borderRadius: "var(--rad-sm)",
          background: busy ? "var(--ink-2)" : "var(--ember)",
          color: "var(--ink)", border: "none",
          fontSize: 10, letterSpacing: 1.2, fontWeight: 700,
          cursor: busy ? "default" : "pointer",
        }}>{busy ? "WORKING…" : "✓ SAVE MOMENT"}</button>
      </div>
    </div>
  );
}


// v150: Manage-storage panel rendered at the bottom of the Memories screen.
// Surfaces how much disk space Plursky is using (via the Storage Manager
// API) + lets the user purge moments per-night or wholesale. Each delete
// nukes both the localStorage metadata AND the IndexedDB photo blob so
// nothing leaks.
// Delete exactly what the surface LISTED, and nothing else.
//
// Both purges used to walk the whole moment store while MomentStorage, the
// only screen that offers them, renders _activeMoments() — one festival.
// Measured 2026-09-07 against a seeded library of 42 moments, 3 of them on
// the active festival: the night row read "1 TOTAL" and CLEAR removed 14;
// the confirm read "Delete all 3 moments?" and DELETE ALL removed all 42,
// silently taking every other festival's memories with it. A number the user
// is shown before a destructive tap has to be the number that is acted on.
//
// Matching is by object IDENTITY, not by id: _activeMoments filters, it does
// not clone, so the visible moments ARE the stored ones — and that holds even
// for a legacy record that somehow lacks an id.
async function _purgeVisibleMoments(match) {
  const all = _readMoments();
  const visible = _activeMoments(all);
  const doomed = new Set();
  for (const night of Object.keys(visible)) {
    for (const m of visible[night] || []) if (match(m, night)) doomed.add(m);
  }
  if (!doomed.size) return 0;
  for (const night of Object.keys(all)) {
    const arr = Array.isArray(all[night]) ? all[night] : [];
    for (const m of arr) {
      if (!doomed.has(m) || !m.photoId) continue;
      try { await _deletePhoto(m.photoId); } catch {}
    }
    const kept = arr.filter(m => !doomed.has(m));
    if (kept.length) all[night] = kept; else delete all[night];
  }
  // A purge is a delete ("Delete all N moments?"), so it syncs as one too:
  // without tombstones the next sign-in restored every purged record from the
  // cloud backup, as a tile with no photo.
  try { window.sbMarkMomentsRemoved?.([...doomed].map(m => m && m.id).filter(Boolean)); } catch {}
  _writeMoments(all);
  return doomed.size;
}
async function _purgeNightMoments(night) {
  return _purgeVisibleMoments((m, n) => String(n) === String(night));
}
async function _purgeAllMoments() {
  return _purgeVisibleMoments(() => true);
}

// Post-import confirmation.
//
// An import used to end at a one-line banner — "12 TAGGED · 3 NEED RETAG" —
// which reports the score and not the mapping. The only way to find out WHICH
// clip landed on the wrong set was to scroll the wall afterwards and open
// moments one at a time, by which point you no longer remember what you
// imported. This shows the mapping while it is still fresh: every file, the
// act and stage it was tagged to, how that call was made, and a tap to fix it.
//
// Deliberately no thumbnails. A 40-file import would mean 40 more media
// decodes the instant the import finished, and the question this screen
// answers — "is this the right set?" — is answered by the name, not the
// picture.
// ── Post-import review ─────────────────────────────────────────────────────
// Every row reads the STORED moment, never the import result, so what it
// shows is what recap, trading cards, song-ID, sync and the wall will read.
// The pure helpers come first so scripts/test-import-review.mjs can call them.
const _REVIEW_WARN = new Set(Object.keys(_TAG_SOURCE_LABEL).filter(k => _TAG_SOURCE_LABEL[k].tone === "warn"));
// Needs a human: flagged by import (no usable time, overlapping sets), a
// source that asks for a pick, or nothing assigned at all. "Between sets"
// (GPS said so) and an explicit Unknown are answers, not gaps.
function _momentNeedsReview(m) {
  if (!m || m.tagSource === "unknown") return false;
  if (m.needsRetag || m.tagAmbiguous || m.tagSuggested || _REVIEW_WARN.has(m.tagSource)) return true;
  return !m.artistId && !m.stageId && m.tagSource !== "off_stage" && m.tagSource !== "off_venue";
}
// The moment's OWN festival — a clip filed to another festival by its capture
// date is still reviewable here, and must be retagged from that lineup.
// SPEC-178: the night a moment is filed under, named from ITS festival's
// calendar ("Saturday"), not the active one. Opened from a map pin, the
// viewer has no night header around it, so the tag must say the night itself.
function _momentNightName(m, cfg) {
  if (!m || m.night == null) return null;
  const d = cfg && cfg.dayDates && cfg.dayDates[m.night];
  return (d && (d.name || d.short)) || `Night ${m.night}`;
}
function _momentFestival(m) {
  const fid = (m && m.festivalId) || (window.FESTIVAL_CONFIG && window.FESTIVAL_CONFIG.id);
  const ds = (window._DATA_SETS || {})[fid] || {};
  return { fid, cfg: ds.config || window.FESTIVAL_CONFIG, artists: ds.artists || window.ARTISTS || [], stages: ds.stages || window.STAGES || [] };
}
// The "Wrong act? Fix it" list for one moment. With a query: every act of the
// moment's festival on its weekend whose billed name matches (stylized letters
// folded). Without: the acts playing at its capture time on its night (all
// of that night if none), the matcher's alternatives first.
function _retagOptionsFor(m, query) {
  if (!m) return [];
  const { cfg, artists } = _momentFestival(m);
  const wk = typeof momentWeekend === "function" ? momentWeekend(m.takenAt, cfg) : null;
  const lineup = artists.filter(a => !wk || !a.weekend || a.weekend === "both" || a.weekend === wk);
  const q = String(query || "").trim();
  if (q) return lineup.filter(a => billedNameMatches(a.name, q)).slice(0, 24);
  const hhmm = (m.takenAt?.split(" ")[1] || "").slice(0, 5);
  const t = hhmm ? toNightMin(hhmm) : null;
  const night = m.night || NOW.day;
  const all = lineup.filter(a => a.day === night);
  const playing = t != null ? all.filter(a => toNightMin(a.start) <= t && t < toNightMin(a.end)) : [];
  const rank = new Map((m.tagAlternatives || []).map((id, i) => [id, i]));
  const base = (playing.length ? playing : all).slice();
  for (const id of rank.keys()) if (!base.some(a => a.id === id)) { const a = lineup.find(x => x.id === id); if (a) base.push(a); }
  const r = (a) => (rank.has(a.id) ? rank.get(a.id) : 1e6);
  return base.sort((a, b) => (r(a) - r(b)) || (toNightMin(a.start) - toNightMin(b.start)));
}
// The sets a moment can be tagged to on a night: its festival's lineup, on
// the weekend it was captured.
function _reviewLineup(m, night) {
  const { cfg, artists } = _momentFestival(m);
  const wk = typeof momentWeekend === "function" ? momentWeekend(m && m.takenAt, cfg) : null;
  const n = String(night != null ? night : m && m.night);
  return artists.filter(a => String(a.day) === n && (!wk || !a.weekend || a.weekend === "both" || a.weekend === wk));
}
// One patch per choice, so the sheet, the batch bar and a card retag all mean
// the same thing. A set carries its own stage; a stage alone is "stage known,
// set unknown"; Unknown clears both and says so.
function _retagPatch(choice) {
  const base = { tagSource: "manual", autoTagged: false, needsRetag: false, tagAmbiguous: false, tagSuggested: false, tagAlternatives: null };
  if (!choice) return null;
  if (choice.unknown) return { ...base, tagSource: "unknown", artistId: null, stageId: null };
  if (choice.artistId) return { ...base, artistId: choice.artistId, stageId: null };
  if (choice.stageId) return { ...base, artistId: null, stageId: choice.stageId };
  return null;
}
// Applies a patch to exactly the listed moments. Night buckets, order, every
// other moment (another festival's included) and the count are unchanged.
function _patchMoments(all, ids, patch) {
  const want = new Set(ids || []), next = {};
  for (const n of Object.keys(all || {})) next[n] = (all[n] || []).map(m => (m && want.has(m.id) ? { ...m, ...patch } : m));
  return next;
}
// The store is keyed by night, so a night change is remove-then-insert (the
// handleRecoverNight shape). One moment in, one moment out: never a copy.
function _moveMoment(all, id, night, patch) {
  const next = {};
  let hit = null;
  for (const n of Object.keys(all || {})) {
    next[n] = (all[n] || []).filter(m => { if (m && m.id === id) { hit = m; return false; } return true; });
  }
  if (!hit) return all;
  const to = String(night);
  next[to] = [...(next[to] || []), { ...hit, ...(patch || {}), night: typeof hit.night === "number" ? Number(night) : night }];
  return next;
}

function _ReviewThumb({ moment }) {
  const thumb = useMomentThumb(moment);
  return (
    <div style={{ width: 44, height: 44, borderRadius: 8, overflow: "hidden", flexShrink: 0, background: "var(--paper-2)", position: "relative" }}>
      <_ThumbMedia moment={moment} thumb={thumb} showLength={false}/>
      {moment.kind === "video" && <_VideoBadge seconds={moment.duration} style={{ position: "absolute", bottom: 2, right: 2, fontSize: 7, padding: "1px 4px" }}/>}
    </div>
  );
}

// The compact retag control: the moment's festival nights, that night's sets
// (saved ones starred), a search, the stages for "stage known, set unknown",
// and an explicit Unknown. Nothing is pre-selected on weak confidence.
function _ReviewPicker({ moments, onClose, onApply }) {
  useEscapeToClose(onClose);
  const first = moments[0];
  const { fid, cfg, stages } = _momentFestival(first);
  const [night, setNight] = React.useState(first.night);
  const [q, setQ] = React.useState("");
  const saved = React.useMemo(() => { try { return new Set(JSON.parse(localStorage.getItem(`${fid}_saved_v1`) || "[]")); } catch { return new Set(); } }, [fid]);
  const term = q.trim();
  const sets = _reviewLineup(first, night)
    .filter(a => !term || billedNameMatches(a.name, term))
    .sort((a, b) => (saved.has(b.id) - saved.has(a.id)) || (typeof toNightMin === "function" && a.start && b.start ? toNightMin(a.start) - toNightMin(b.start) : 0));
  const nights = Object.entries((cfg && cfg.dayDates) || {}).map(([n, d]) => ({ n: Number(n), label: d.short || `DAY ${n}` }));
  const stageOf = id => stages.find(s => s.id === id);
  const chip = on => ({
    padding: "6px 10px", borderRadius: 999, cursor: "pointer", whiteSpace: "nowrap",
    fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1, fontWeight: 700,
    background: on ? "var(--ink)" : "var(--paper)", color: on ? "var(--paper)" : "var(--ink)",
    border: on ? "none" : "1px solid var(--line-2)",
  });
  const n = moments.length;
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 280, background: "rgba(var(--shade-rgb),0.35)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div role="dialog" aria-modal="true" aria-label="Pick a set" data-review-picker onClick={e => e.stopPropagation()} style={{
        width: "100%", maxWidth: 520, maxHeight: "78vh", display: "flex", flexDirection: "column",
        background: "var(--paper)", borderRadius: "18px 18px 0 0", borderTop: "1px solid var(--line)",
      }}>
        <div style={{ padding: "14px 16px 8px", flexShrink: 0 }}>
          <div className="duo-label" style={{ color: "var(--ink-3)", }}>
            {n === 1 ? "TAG THIS MOMENT" : `TAG ${n} MOMENTS`}
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 8, overflowX: "auto" }}>
            {nights.map(d => <button key={d.n} onClick={() => setNight(d.n)} style={chip(String(d.n) === String(night))}>{d.label}</button>)}
          </div>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search this night's sets" aria-label="Search sets" style={{
            width: "100%", boxSizing: "border-box", marginTop: 8, padding: "9px 11px", borderRadius: "var(--rad-sm)",
            border: "1px solid var(--line-2)", background: "var(--paper)", color: "var(--ink)", fontSize: 14, outline: "none",
          }}/>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "0 16px" }}>
          {sets.map(a => {
            const st = stageOf(a.stage);
            return (
              <button key={a.id} data-pick-artist={a.id} onClick={() => onApply({ artistId: a.id }, night)} style={{
                display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left", padding: "10px 2px",
                background: "none", border: "none", borderTop: "1px solid var(--line)", cursor: "pointer", color: "var(--ink)", fontFamily: "inherit",
              }}>
                <span aria-hidden="true" style={{ width: 4, alignSelf: "stretch", borderRadius: 3, background: st ? st.color : "var(--line-2)" }}/>
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {saved.has(a.id) ? "★ " : ""}{a.name}
                </span>
                <span className="mono" style={{ fontSize: 9, letterSpacing: 0.8, color: "var(--ink-2)", flexShrink: 0 }}>
                  {[st && st.short, setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : a.start && fmt12(a.start)].filter(Boolean).join(" · ")}
                </span>
              </button>
            );
          })}
          {!sets.length && <div className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--ink-2)", padding: "12px 0" }}>NO SETS MATCH</div>}
          <div className="duo-label" style={{ color: "var(--ink-3)", margin: "12px 0 6px" }}>OR JUST THE STAGE</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", paddingBottom: 12 }}>
            {stages.map(s => <button key={s.id} data-pick-stage={s.id} onClick={() => onApply({ stageId: s.id }, night)} style={chip(false)}>{s.short || s.name}</button>)}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, padding: "10px 16px calc(12px + env(safe-area-inset-bottom))", borderTop: "1px solid var(--line)", flexShrink: 0 }}>
          <button onClick={onClose} style={{ ...chip(false), flex: 1, padding: "11px 0" }}>CANCEL</button>
          <button data-pick-unknown onClick={() => onApply({ unknown: true }, night)} style={{ ...chip(false), flex: 2, padding: "11px 0" }}>UNKNOWN / NOT SURE</button>
        </div>
      </div>
    </div>
  );
}

function ImportReview({ results, moments, onClose, onPatch, onMove }) {
  useEscapeToClose(onClose);
  const byId = React.useMemo(() => {
    const m = {};
    for (const night of Object.keys(moments || {})) {
      for (const mo of moments[night] || []) if (mo && mo.id) m[mo.id] = mo;
    }
    return m;
  }, [moments]);
  const [sel, setSel] = React.useState(() => new Set());
  const [picking, setPicking] = React.useState(null);   // moment ids the picker is tagging

  const rows = React.useMemo(() => (results || []).filter(r => r.momentId && byId[r.momentId]).map(r => {
    const m = byId[r.momentId];
    const { fid, cfg, artists, stages } = _momentFestival(m);
    const artist = m.artistId ? artists.find(a => a.id === m.artistId) || null : null;
    const stageId = artist ? artist.stage : m.stageId || null;
    // Guarded: an act with no published stage is real (Escape, III Points).
    const stage = stageId ? (stages.find(s => s.id === stageId) || UNPLACED_STAGE) : null;
    const day = cfg && cfg.dayDates && cfg.dayDates[m.night];
    const reg = FESTIVALS_REGISTRY.find(e => e.config.id === fid);
    return { id: m.id, m, name: r.name || "", fid, artist, stage, day,
             fest: reg ? (reg.config.shortName || reg.config.name) : fid, review: _momentNeedsReview(m) };
  }), [results, byId]);

  // Night first, then stage: the order a festival happened in.
  const groups = React.useMemo(() => {
    const out = new Map();
    for (const r of rows) {
      const k = `${r.fid}|${r.m.night}`;
      if (!out.has(k)) out.set(k, { key: k, fest: r.fest, day: r.day, night: r.m.night, stages: new Map() });
      const g = out.get(k), sk = r.stage ? r.stage.id : "";
      if (!g.stages.has(sk)) g.stages.set(sk, { stage: r.stage, rows: [] });
      g.stages.get(sk).rows.push(r);
    }
    return [...out.values()].sort((a, b) => Number(a.night) - Number(b.night));
  }, [rows]);

  if (!rows.length) return null;
  const need = rows.filter(r => r.review).length;
  const toggle = id => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const pickMoments = (picking || []).map(id => byId[id]).filter(Boolean);
  const oneFestival = new Set([...sel].map(id => byId[id] && _momentFestival(byId[id]).fid)).size <= 1;
  const apply = (choice, night) => {
    const patch = _retagPatch(choice);
    if (!patch) return;
    const ids = picking || [];
    // A set on another night moves the moment to that night; everything else
    // is one write for the whole selection.
    const moving = choice.artistId ? ids.filter(id => byId[id] && String(byId[id].night) !== String(night)) : [];
    const staying = ids.filter(id => !moving.includes(id));
    if (staying.length) onPatch?.(staying, patch);
    for (const id of moving) onMove?.(id, night, patch);
    try { window.plurskyHaptic?.("LIGHT"); } catch {}
    setPicking(null); setSel(new Set());
  };
  const basis = m => {
    const src = (_TAG_SOURCE_LABEL[m.tagSource] || {}).text;
    const t = typeof m.takenAt === "string" && m.takenAt.length >= 16 ? m.takenAt.slice(11, 16) : null;
    return [src, t && `shot ${t}`, m.locationSource === "gps" ? "GPS" : null].filter(Boolean).join(" · ");
  };
  // Board label: Space Grotesk caps at the 11px floor (these were 8–10px Geist Mono).
  const mono = { fontFamily: "var(--f-ui)", letterSpacing: "0.14em", fontWeight: 400, textTransform: "uppercase", lineHeight: 1.27 };

  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, zIndex: 270, background: "rgba(var(--shade-rgb),0.55)",
      display: "flex", alignItems: "flex-end", justifyContent: "center",
      animation: "fadeIn .18s",
    }}>
      <div role="dialog" aria-modal="true" aria-label="Review imported moments" data-import-review onClick={e => e.stopPropagation()} style={{
        width: "100%", maxWidth: 520, maxHeight: "86vh",
        background: "var(--s1)", borderRadius: "var(--rad-lg) var(--rad-lg) 0 0",
        border: "none", boxShadow: "var(--e2)",
        display: "flex", flexDirection: "column", overflow: "hidden",
      }}>
        <div style={{ padding: "14px 18px 10px", borderBottom: "1px solid var(--line)", flexShrink: 0 }}>
          <div className="duo-headline" style={{ color: "var(--ink)" }}>
            {need === 0 ? <>All {rows.length} tagged</>
                        : <>{need} need{need === 1 ? "s" : ""} a set</>}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
            <div data-review-counts style={{ ...mono, fontSize: 11, color: "var(--ink-2)", flex: 1 }}>
              {/* Import results carry file names; the review-later list does not, and calling it "imported" there would not be true. */}
              {[(results || []).some(r => r.name) && `${rows.length} IMPORTED`, need ? `${need} NEED REVIEW` : "ALL ANSWERED"].filter(Boolean).join(" · ")}
            </div>
            {need > 0 && (
              <button onClick={() => setSel(new Set(rows.filter(r => r.review).map(r => r.id)))} className="duo-link">
                Select these
              </button>
            )}
          </div>
        </div>

        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: "4px 12px 8px" }}>
          {groups.map(g => (
            <div key={g.key} data-review-group={g.key}>
              <div style={{ ...mono, fontSize: 11, color: "var(--ink-2)", margin: "12px 2px 4px" }}>
                {[g.fest && g.fest.toUpperCase(), g.day ? (g.day.name || g.day.short || "").toUpperCase() : `NIGHT ${g.night}`].filter(Boolean).join(" · ")}
              </div>
              {[...g.stages.values()].map(sg => (
                <div key={sg.stage ? sg.stage.id : "none"}>
                  <div style={{ ...mono, fontSize: 11, color: "var(--text-2)", margin: "6px 4px 3px" }}>
                    {sg.stage ? (sg.stage.name || sg.stage.short).toUpperCase() : "NO STAGE YET"}
                  </div>
                  {sg.rows.map(r => {
                    const on = sel.has(r.id);
                    return (
                      <div key={r.id} data-review-row={r.id} data-review-state={r.review ? "review" : "ok"} style={{
                        display: "flex", alignItems: "center", gap: 9, padding: "7px 8px", marginBottom: 4, borderRadius: "var(--rad-sm)",
                        background: r.review ? "rgba(var(--signal-rgb),0.07)" : "transparent",
                        border: r.review ? "1px solid rgba(var(--signal-rgb),0.45)" : "1px solid var(--line)",
                      }}>
                        {/* 44x44 target around a 24px box (v341 pixel pass
                            measured it at 24x24). The tick keeps its size;
                            only the hit area grows. */}
                        <button onClick={() => toggle(r.id)} role="checkbox" aria-checked={on} aria-label={`Select ${_momentMediaLabel(r.m)}`} style={{
                          width: 44, height: 44, minWidth: 44, minHeight: 44, flexShrink: 0, cursor: "pointer", padding: 0,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          border: "none", background: "transparent",
                        }}>
                          <span aria-hidden="true" style={{
                            width: 24, height: 24, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center",
                            boxSizing: "border-box",
                            border: on ? "none" : "1.5px solid var(--line-2)", background: on ? "var(--acc)" : "transparent",
                            color: "var(--on-acc)", fontSize: 13, lineHeight: "24px",
                          }}>{on ? "✓" : ""}</span>
                        </button>
                        <_ReviewThumb moment={r.m}/>
                        <button onClick={() => setPicking([r.id])} aria-label={`Change the tag for ${_momentMediaLabel(r.m)}`} style={{
                          flex: 1, minWidth: 0, textAlign: "left", background: "none", border: "none", padding: 0,
                          cursor: "pointer", color: "var(--ink)", fontFamily: "inherit",
                        }}>
                          {/* Names in full: they wrap rather than ellipsise. */}
                          <div className="duo-name" style={{ fontSize: 15, lineHeight: 1.25, fontWeight: r.artist ? 700 : 500,
                                        color: r.artist ? "var(--ink)" : r.review ? "var(--acc-ink)" : "var(--ink-2)" }}>
                            {r.artist ? r.artist.name : r.m.tagSource === "unknown" ? "Unknown" : r.stage ? "Set not picked" : "No set matched"}
                          </div>
                          <div style={{ ...mono, fontSize: 11, color: "var(--ink-2)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {[r.fest, r.day ? r.day.short : `NIGHT ${r.m.night}`, r.stage && r.stage.short].filter(Boolean).join(" · ")}
                          </div>
                          <div data-review-basis style={{ fontSize: 10.5, color: "var(--ink-2)", marginTop: 2, opacity: 0.85, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {basis(r.m)}
                          </div>
                        </button>
                        <span style={{ ...mono, flexShrink: 0, fontSize: 11, color: "var(--acc-ink)" }}>{r.review ? "Fix" : "✓"}</span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>

        <div style={{ padding: "10px 14px calc(12px + env(safe-area-inset-bottom))", borderTop: "1px solid var(--line)", flexShrink: 0 }}>
          {sel.size > 0 ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <div style={{ ...mono, fontSize: 11, color: "var(--ink-2)", flex: 1 }}>
                {oneFestival ? `${sel.size} SELECTED` : "SELECT ONE FESTIVAL'S MOMENTS"}
              </div>
              <button onClick={() => setSel(new Set())} className="duo-chip"><span>Clear</span></button>
              <button data-review-batch disabled={!oneFestival} onClick={() => setPicking([...sel])} className="duo-btn" style={{ minHeight: 44, padding: "0 16px", fontSize: 15, background: oneFestival ? "var(--acc)" : "var(--s3)", color: oneFestival ? "var(--on-acc)" : "var(--ink-2)", cursor: oneFestival ? "pointer" : "default" }}>Tag {sel.size}</button>
            </div>
          ) : (
            <button data-review-done onClick={onClose} className="duo-btn pri" style={{
              width: "100%", minHeight: 48, fontSize: 15,
            }}>{need === 0 ? `Looks right · ${rows.length} saved` : `Done · ${need} left to review later`}</button>
          )}
        </div>
      </div>
      {pickMoments.length > 0 && <_ReviewPicker moments={pickMoments} onClose={() => setPicking(null)} onApply={apply}/>}
    </div>
  );
}

function MomentStorage({ all, onChange }) {
  const [usage, setUsage] = React.useState(null);
  const [busy, setBusy]   = React.useState(false);
  const [confirming, setConfirming] = React.useState(null); // night | 'all' | null

  const refresh = React.useCallback(async () => {
    try {
      if (navigator.storage?.estimate) {
        const e = await navigator.storage.estimate();
        setUsage({ used: e.usage || 0, quota: e.quota || 0 });
      } else setUsage({ used: null, quota: null });
    } catch { setUsage({ used: null, quota: null }); }
  }, []);
  React.useEffect(() => { refresh(); }, [refresh, all]);

  const totalMoments = Object.values(all).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
  if (totalMoments === 0) return null;

  const fmtBytes = (b) => {
    if (b == null) return "—";
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / 1048576).toFixed(1)} MB`;
    return `${(b / 1073741824).toFixed(2)} GB`;
  };
  const usedPct = usage?.quota ? Math.round((usage.used / usage.quota) * 100) : null;

  const handlePurge = async (target) => {
    setBusy(true);
    try {
      if (target === "all") await _purgeAllMoments();
      else                  await _purgeNightMoments(target);
    } finally {
      setBusy(false);
      setConfirming(null);
      onChange?.();
    }
  };

  const DAYS = window.DAYS || [];

  return (
    <div style={{
      marginTop: 22, padding: "14px 16px",
      background: "var(--s2)", boxShadow: "var(--e1)", border: "none", borderRadius: "var(--rad-md)",
    }}>
      <div className="duo-label" style={{ color: "var(--ink-3)", marginBottom: 10 }}>
        STORAGE
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
        <span style={{ fontSize: 13, color: "var(--ink)" }}>
          {totalMoments} moment{totalMoments === 1 ? "" : "s"}
        </span>
        {usage?.used != null && (
          <span className="mono" style={{ fontSize: 10, letterSpacing: 1, color: "var(--ink-2)", fontWeight: 600 }}>
            {fmtBytes(usage.used)}{usage.quota ? ` / ${fmtBytes(usage.quota)}` : ""}
          </span>
        )}
      </div>
      {usedPct != null && (
        <>
          <div style={{ height: 4, background: "var(--paper)", borderRadius: 4, overflow: "hidden", marginBottom: usedPct > 80 ? 6 : 10 }}>
            <div style={{
              height: "100%", width: `${Math.min(100, usedPct)}%`,
              background: usedPct > 80 ? "var(--ember)" : "var(--horizon)",
              transition: "width 0.3s",
            }}/>
          </div>
          {usedPct > 80 && (
            <div className="mono" style={{
              fontSize: 9, letterSpacing: 1.2, fontWeight: 700, marginBottom: 10,
              color: "var(--ember-ink)", background: "rgba(var(--signal-rgb),0.10)",
              border: "1px solid rgba(var(--signal-rgb),0.3)", borderRadius: 8,
              padding: "6px 10px",
            }}>
              ⚠ STORAGE {usedPct}% FULL · PURGE OLD NIGHTS TO FREE SPACE
            </div>
          )}
        </>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 4 }}>
        {DAYS.map(d => {
          const list = all[d.n] || [];
          if (list.length === 0) return null;
          const photos = list.filter(m => m.photoId && m.kind !== "video").length;
          const videos = list.filter(m => m.kind === "video").length;
          const isConfirm = confirming === d.n;
          return (
            <div key={d.n} style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "8px 10px", borderRadius: 8,
              background: isConfirm ? "rgba(var(--signal-rgb),0.10)" : "var(--paper)",
              border: isConfirm ? "1px solid rgba(var(--signal-rgb),0.5)" : "1px solid var(--line)",
            }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, color: "var(--ink)" }}>
                  {d.label} <span className="mono" style={{ fontSize: 10, letterSpacing: 1, color: "var(--ink-2)", fontWeight: 600 }}>· {list.length} TOTAL</span>
                </div>
                {(photos > 0 || videos > 0) && (
                  <div className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--ink-2)", marginTop: 2, fontWeight: 600 }}>
                    {photos > 0 && `${photos} PHOTO${photos === 1 ? "" : "S"}`}
                    {photos > 0 && videos > 0 && " · "}
                    {videos > 0 && `${videos} VIDEO${videos === 1 ? "" : "S"}`}
                  </div>
                )}
              </div>
              {isConfirm ? (
                <div style={{ display: "flex", gap: 4 }}>
                  <button onClick={() => setConfirming(null)} disabled={busy} className="mono" style={{
                    padding: "4px 9px", borderRadius: 999, background: "transparent", border: "1px solid var(--line-2)",
                    color: "var(--ink)", cursor: "pointer", fontSize: 9, letterSpacing: 1, fontWeight: 700,
                  }}>CANCEL</button>
                  <button onClick={() => handlePurge(d.n)} disabled={busy} className="mono" style={{
                    padding: "4px 9px", borderRadius: 999, background: "var(--ember)", color: "var(--on-ember)", border: "none",
                    cursor: "pointer", fontSize: 9, letterSpacing: 1, fontWeight: 700,
                    minHeight: 44, minWidth: 44,
                  }}>{busy ? "..." : "DELETE"}</button>
                </div>
              ) : (
                <button onClick={() => setConfirming(d.n)} aria-label="Clear night" className="mono" style={{
                  minHeight: 44, minWidth: 44, padding: "0 12px", borderRadius: 999,
                  display: "inline-flex", alignItems: "center", justifyContent: "center",
                  background: "transparent", border: "1px solid var(--line-2)",
                  color: "var(--ink-2)", cursor: "pointer", fontSize: 9, letterSpacing: 1, fontWeight: 700,
                }}>CLEAR</button>
              )}
            </div>
          );
        })}
      </div>
      {totalMoments > 0 && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--line)" }}>
          {confirming === "all" ? (
            <div style={{
              padding: "10px 12px", borderRadius: 8,
              background: "rgba(var(--signal-rgb),0.10)", border: "1px solid rgba(var(--signal-rgb),0.5)",
              display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8,
            }}>
              <span style={{ fontSize: 13, color: "var(--ink)" }}>
                Delete all {totalMoments} moments?
              </span>
              <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                <button onClick={() => setConfirming(null)} disabled={busy} className="mono" style={{
                  padding: "5px 10px", borderRadius: 999, background: "transparent", border: "1px solid var(--line-2)",
                  color: "var(--ink)", cursor: "pointer", fontSize: 9, letterSpacing: 1, fontWeight: 700,
                }}>NO</button>
                <button onClick={() => handlePurge("all")} disabled={busy} className="mono" style={{
                  padding: "5px 10px", borderRadius: 999, background: "var(--ember)", color: "var(--on-ember)", border: "none",
                  cursor: "pointer", fontSize: 9, letterSpacing: 1, fontWeight: 700,
                }}>{busy ? "..." : "DELETE ALL"}</button>
              </div>
            </div>
          ) : (
            <button onClick={() => setConfirming("all")} className="mono" style={{
              minHeight: 44, padding: "8px 14px", width: "100%", borderRadius: 8,
              background: "transparent", border: "1px dashed var(--line-2)",
              color: "var(--ink-2)", cursor: "pointer",
              fontSize: 10, letterSpacing: 1.2, fontWeight: 700,
            }}>🗑  CLEAR ALL MEMORIES</button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Recap reel — the auto-advancing montage ──────────────────────
// Full-screen story player (Instagram/Snapchat/Apple Memory Mixes): segmented
// progress bars up top, a Ken Burns drift on photos, autoplay for video, the
// artist + song that was playing animated over each beat. Tap right=next,
// left=prev, press-and-hold=pause. Ends on a recap card with Share + Replay.
// No background music track (we can't license one) — video beats play their
// own audio, photo beats are silent.
// Up next: a flat queue of the next moments' real thumbnails.
function _ReelNextThumb({ moment, onPick }) {
  const url = useMomentPhoto(moment.kind === "video" ? null : moment.photoId);
  const a = moment.artistId ? ARTISTS.find(x => x.id === moment.artistId) : null;
  return (
    <button onClick={onPick} aria-label={`Play ${a?.name || "next moment"}`} style={{
      width: 56, height: 56, borderRadius: 14, overflow: "hidden", padding: 0, flexShrink: 0,
      border: "none", background: "var(--paper-2)", color: "var(--text-2)", fontSize: 18, cursor: "pointer",
    }}>
      {url ? <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : (moment.kind === "video" ? "▶" : "")}
    </button>
  );
}

function MemoryReel({ moments, festival, nightLabel, night, onClose, onOpenArtist, onMakeVideo }) {
  const [idx, setIdx] = React.useState(0);
  const [ended, setEnded] = React.useState(false);
  const [prog, setProg] = React.useState(0);
  const pausedRef = React.useRef(false);
  const [pausedUI, setPausedUI] = React.useState(false);
  const m = moments[idx];
  const url = useMomentPhoto(m?.photoId);
  const vidRef = React.useRef(null);
  const advanceRef = React.useRef(() => {});

  const artist = m?.artistId ? ARTISTS.find(a => a.id === m.artistId) : null;
  const stage = artist ? STAGES.find(s => s.id === artist.stage) : null;
  const est = useSetlistSong(artist, m?.takenAt);
  const song = m?.confirmedSong || est?.song;
  const PHOTO_MS = 3800;
  const dur = m?.kind === "video" ? Math.min((m.duration || 6), 15) * 1000 : PHOTO_MS;

  advanceRef.current = () => {
    if (idx + 1 >= moments.length) { setEnded(true); }
    else { setIdx(idx + 1); }
  };

  const setPaused = (v) => { pausedRef.current = v; setPausedUI(v); const vid = vidRef.current; if (vid) { if (v) vid.pause(); else vid.play().catch(() => {}); } };

  // Per-slide progress + auto-advance. Re-runs only when the slide changes;
  // pause is read from a ref so toggling it doesn't restart the timer.
  React.useEffect(() => {
    if (ended || !m) return;
    let raf, last = performance.now(), acc = 0, stop = false;
    setProg(0);
    const tick = (now) => {
      if (stop) return;
      // Clamp the frame delta: a backgrounded tab freezes RAF, so the first
      // frame after resume would otherwise carry the whole hidden duration
      // and fast-forward past several beats. 100ms also smooths any GC stall.
      const dt = Math.min(now - last, 100); last = now;
      if (!pausedRef.current) {
        acc += dt;
        const p = Math.min(1, acc / dur);
        setProg(p);
        if (p >= 1) { advanceRef.current(); return; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { stop = true; cancelAnimationFrame(raf); };
  }, [idx, ended, dur]);

  useEscapeToClose(onClose);
  React.useEffect(() => {
    const onKey = (e) => {
      if (e.key === "ArrowRight") advanceRef.current();
      if (e.key === "ArrowLeft") setIdx(i => Math.max(0, i - 1));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Backgrounding the app would otherwise keep the (muted) video playing and
  // let progress lurch on return. Pause on hide; the user taps to resume so
  // they never miss a beat they weren't looking at.
  React.useEffect(() => {
    const onVis = () => { if (document.hidden) setPaused(true); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // The reel is a player too: while it runs, a feed card or lightbox clip
  // playing underneath stops, and a clip started elsewhere pauses the reel.
  useSolePlayer(!ended && !pausedUI, () => setPaused(true));

  // Hold-to-pause vs tap-to-navigate.
  const holdRef = React.useRef({ t: null, held: false });
  const onDown = () => { holdRef.current.held = false; holdRef.current.t = setTimeout(() => { holdRef.current.held = true; setPaused(true); }, 180); };
  const onUp = (e, side) => {
    clearTimeout(holdRef.current.t);
    if (holdRef.current.held) { setPaused(false); return; }
    if (side === "prev") { if (idx > 0) setIdx(idx - 1); }
    else advanceRef.current();
  };

  const fmtTime = (() => {
    if (!m?.takenAt) return null;
    try { const [h, mm] = (m.takenAt.split(" ")[1] || "").split(":").map(Number); const ap = h >= 12 ? "PM" : "AM"; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${ap}`; } catch { return null; }
  })();

  const tagged = moments.filter(x => x.artistId).length;
  const vids = moments.filter(x => x.kind === "video").length;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 250, background: "var(--paper)", overflow: "hidden", animation: "fadeIn .2s" }}>
      {/* Field Mode motion: a 220 ms crossfade/scale in, nothing ambient. The
          global prefers-reduced-motion rule makes it instant. */}
      <style>{`@keyframes reelMedia{from{opacity:0;transform:scale(1.02)}to{opacity:1;transform:none}}@keyframes reelIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}`}</style>

      {!ended ? (
        <>
          {/* Media */}
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--paper)" }}>
            {url && (m.kind === "video" ? (
              // Muted so iOS reliably autoplays each beat (autoplay-with-sound
              // is blocked without a fresh gesture); full audio lives in the
              // lightbox. The song that was playing still shows as a caption.
              <video ref={vidRef} key={m.id} src={url} autoPlay playsInline muted
                onEnded={() => advanceRef.current()}
                style={{ width: "100%", height: "100%", objectFit: "contain", animation: "reelMedia 220ms ease-out" }}/>
            ) : (
              <img key={m.id} src={url} alt="" style={{
                width: "100%", height: "100%", objectFit: "cover",
                animation: "reelMedia 220ms ease-out",
              }}/>
            ))}
            {/* One quiet top scrim for progress and close; the sheet carries the words. */}
            <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 120, background: "linear-gradient(180deg, rgba(var(--shade-rgb),0.45), transparent)", pointerEvents: "none" }}/>
          </div>

          {/* Tap zones */}
          <div onPointerDown={onDown} onPointerUp={(e) => onUp(e, "prev")} style={{ position: "absolute", left: 0, top: 60, bottom: 0, width: "33%", zIndex: 4 }}/>
          <div onPointerDown={onDown} onPointerUp={(e) => onUp(e, "next")} style={{ position: "absolute", right: 0, top: 60, bottom: 0, width: "67%", zIndex: 4 }}/>

          {/* Progress segments */}
          <div style={{ position: "absolute", top: "calc(10px + env(safe-area-inset-top, 0px))", left: 12, right: 12, display: "flex", gap: 4, zIndex: 6 }}>
            {moments.map((_, i) => (
              <div key={i} style={{ flex: 1, height: 2, borderRadius: 2, background: "rgba(var(--ink-rgb),0.28)", overflow: "hidden" }}>
                {/* Signal green marks the current beat only; finished beats are white. */}
                <div style={{ height: "100%", background: i === idx ? "var(--signal)" : "rgba(var(--ink-rgb),0.9)", width: i < idx ? "100%" : i === idx ? `${prog * 100}%` : "0%", transition: i === idx ? "none" : "width .2s" }}/>
              </div>
            ))}
          </div>

          {/* Close + pause hint */}
          <button onClick={onClose} aria-label="Close" style={{ ...fieldIconBtn, position: "absolute", top: "calc(18px + env(safe-area-inset-top, 0px))", right: 8, zIndex: 7, color: "var(--ink)" }}>
            <span style={{ width: 36, height: 36, borderRadius: 18, background: "var(--chrome)", display: "flex", alignItems: "center", justifyContent: "center" }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6 L18 18 M18 6 L6 18"/></svg></span>
          </button>

          {/* Bottom sheet: artist, identified song, stage and night, a visible
              pause, and a flat Up next queue. One grabber, one radius. */}
          <div key={`sheet-${idx}`} style={{
            position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 6,
            background: "var(--paper-3)", color: "var(--ink)", borderRadius: "14px 14px 0 0",
            padding: "8px 20px calc(16px + env(safe-area-inset-bottom, 0px))",
            animation: "reelIn 200ms ease-out",
          }}>
            <div aria-hidden="true" style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
              <div style={{ width: 36, height: 5, borderRadius: 3, background: "var(--line-2)" }} />
            </div>
            <div style={{ fontSize: 11, lineHeight: "14px", fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>
              {[stage?.name, nightLabel, fmtTime].filter(Boolean).join(" · ")}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 22, lineHeight: "28px", fontWeight: 700, overflowWrap: "anywhere" }}>{artist?.name || "A moment"}</div>
                {song && <div style={{ marginTop: 2, fontSize: 15, lineHeight: "21px", color: "var(--text-2)" }}>♫ {song}{m.confirmedSong ? " · Shazamed" : ""}</div>}
              </div>
              <button onClick={() => setPaused(!pausedUI)} aria-label={pausedUI ? "Play" : "Pause"} style={fieldIconBtn}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  {pausedUI ? <path d="M8 5 L19 12 L8 19 Z"/> : <><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></>}
                </svg>
              </button>
            </div>
            {idx + 1 < moments.length && (
              <div style={{ marginTop: 12 }}>
                <div style={{ fontSize: 11, lineHeight: "14px", fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--text-2)", marginBottom: 6 }}>Up next</div>
                <div style={{ display: "flex", gap: 8 }}>
                  {moments.slice(idx + 1, idx + 4).map((u, k) => (
                    <_ReelNextThumb key={u.id} moment={u} onPick={() => setIdx(idx + 1 + k)} />
                  ))}
                </div>
              </div>
            )}
          </div>

          {pausedUI && (
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none", zIndex: 5 }}>
              <div style={{ width: 64, height: 64, borderRadius: 64, background: "rgba(var(--shade-rgb),0.45)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--media-ink)", fontSize: 24 }}>❚❚</div>
            </div>
          )}
        </>
      ) : (
        /* End of the reel: one sentence and one share action. */
        <div style={{
          position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "flex-end",
          padding: "0 20px calc(24px + env(safe-area-inset-bottom, 0px))",
          background: "var(--paper)", color: "var(--ink)", animation: "reelIn 220ms ease-out",
        }}>
          <button onClick={onClose} aria-label="Close" style={{ ...fieldIconBtn, position: "absolute", top: "calc(18px + env(safe-area-inset-top, 0px))", right: 8 }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6 L18 18 M18 6 L6 18"/></svg></button>
          <div style={{ fontSize: 11, lineHeight: "14px", fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--text-2)" }}>That was</div>
          <h2 style={{ margin: "4px 0 0", fontSize: 34, lineHeight: "41px", fontWeight: 700 }}>Your {nightLabel || "night"}</h2>
          <div style={{ marginTop: 6, fontSize: 15, lineHeight: "21px", color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>
            {moments.length} {moments.length === 1 ? "moment" : "moments"}{tagged ? ` · ${tagged} tagged` : ""}{vids ? ` · ${vids} ${vids === 1 ? "video" : "videos"}` : ""}
          </div>
          {/* Share the whole night as a multi-moment collage; falls back to a
              single-moment story card if this reel isn't tied to a night. */}
          <FieldButton onClick={async () => {
              if (night != null && window._shareNightCollage) {
                await window._shareNightCollage(night, moments).catch(() => {});
                return;
              }
              const hero = _pickHeroMoment(moments) || moments.find(x => x.kind === "video") || moments.find(x => x.artistId) || moments[0];
              if (!hero) return;
              const a = hero.artistId ? ARTISTS.find(x => x.id === hero.artistId) : null;
              const s = a ? STAGES.find(x => x.id === a.stage) : null;
              const res = await _shareMoment(hero, { artistName: a?.name, songLabel: hero.confirmedSong || null, stageColor: s?.color, subLabel: nightLabel, festival }).catch(() => ({ ok: false, reason: "encode_fail" }));
              const why = _shareMomentFailText(res);
              if (why) window.plurskyToast?.(why, { error: true });
            }} style={{ marginTop: 24 }}>Share the night</FieldButton>
          <FieldButton kind="secondary" onClick={() => { setEnded(false); setIdx(0); }} style={{ marginTop: 8 }}>Replay</FieldButton>
          {/* Only with ≥3 moments: RecapScreen gates the recap video on that. */}
          {onMakeVideo && moments.length >= 3 && (
            <button onClick={() => { onClose(); onMakeVideo(); }} style={{ ...fieldIconBtn, width: "100%", marginTop: 4, color: "var(--text-2)", fontSize: 15, fontWeight: 500 }}>Create recap video</button>
          )}
        </div>
      )}
    </div>
  );
}

// ── "That Night" story view ──────────────────────────────────────
// Weaves the four facts into one chronological scroll per night: a
// vertical timeline where each captured moment becomes a beat —
// time · artist · the song that was playing · the photo. Reads like
// a story of the night instead of a grid of files. The emotional
// payoff surface for the who/what/where/when graph.
function _MemoryStoryBeat({ moment, isLast, onOpen }) {
  const thumb = useMomentThumb(moment), { url } = thumb;
  const artist = moment.artistId ? ARTISTS.find(a => a.id === moment.artistId) : null;
  const stage = artist ? STAGES.find(s => s.id === artist.stage) : null;
  const estSong = useSetlistSong(artist, moment.takenAt);
  const song = moment.confirmedSong || estSong?.song;
  const accent = "var(--text-2)";
  const time = (() => {
    if (!moment.takenAt) return null;
    try {
      const [h, mm] = (moment.takenAt.split(" ")[1] || "").split(":").map(Number);
      const ap = h >= 12 ? "PM" : "AM"; return `${h % 12 || 12}:${String(mm).padStart(2,"0")} ${ap}`;
    } catch { return null; }
  })();
  return (
    <div style={{ display: "flex", gap: 12, position: "relative" }}>
      {/* Timeline rail */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0, width: 14 }}>
        <div style={{ width: 11, height: 11, borderRadius: 11, background: "var(--text-3)", marginTop: 5 }}/>
        {!isLast && <div style={{ flex: 1, width: 2, background: "var(--line)", marginTop: 2 }}/>}
      </div>
      {/* Beat */}
      <div style={{ flex: 1, minWidth: 0, paddingBottom: 20 }}>
        {time && <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", fontWeight: 700, marginBottom: 3 }}>{time}</div>}
        {artist ? (
          <div className="serif" style={{ fontSize: 20, lineHeight: 1.05, color: "var(--ink)" }}>{artist.name}</div>
        ) : (
          <div className="serif" style={{ fontSize: 18, fontStyle: "italic", color: "var(--muted)" }}>A moment</div>
        )}
        {song && (
          <div className="mono" style={{ fontSize: 9, letterSpacing: 0.8, color: accent, fontWeight: 700, marginTop: 3 }}>
            ♫ {song}{moment.confirmedSong ? " · SHAZAMED" : ""}
          </div>
        )}
        {stage && (
          <div className="mono" style={{ fontSize: 8, letterSpacing: 1.1, color: "var(--muted)", marginTop: 2 }}>{stage.name.toUpperCase()}</div>
        )}
        {(url || thumb.noPoster) && (
          <button onClick={onOpen} aria-label="Open moment" style={{ marginTop: 8, padding: 0, border: "none", background: "none", cursor: "pointer", display: "block", width: "100%", position: "relative" }}>
            {moment.kind === "video" ? (
              <>
                {/* Poster frame, or the placeholder when none could be made.
                    One fixed height so a run of clips reads as even cards;
                    tapping opens the lightbox player (controls + autoplay). */}
                <div style={{ width: "100%", height: 300, borderRadius: 12, overflow: "hidden", background: "var(--paper)" }}>
                  <_ThumbMedia moment={moment} thumb={thumb} showLength={false}/>
                </div>
                <span style={{
                  position: "absolute", inset: 0, display: "flex",
                  alignItems: "center", justifyContent: "center", pointerEvents: "none",
                }}>
                  <span style={{
                    width: 52, height: 52, borderRadius: 52,
                    background: "rgba(var(--shade-rgb),0.5)", color: "var(--media-ink)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 19, paddingLeft: 3,
                  }}>▶</span>
                </span>
                <_VideoBadge seconds={moment.duration} style={{ position: "absolute", bottom: 8, right: 8 }}/>
              </>
            ) : (
              <img src={url} alt={_momentMediaLabel(moment)} loading="lazy" decoding="async" style={{ width: "100%", borderRadius: 12, display: "block", maxHeight: 340, objectFit: "cover" }}/>
            )}
            {moment.favorite && <_FavBadge style={{ top: 8, left: 8 }}/>}
          </button>
        )}
      </div>
    </div>
  );
}

// Night scrubber — drag along the night to scan it by time. Each moment is a
// tick placed by its capture time across the night's span; dragging snaps to
// the nearest moment and previews its thumb + clock, release opens it in the
// lightbox. Models the Apple Photos year-scrubber / a video timeline. Pointer
// events cover mouse + touch; setPointerCapture keeps the drag smooth.
function _ScrubPreview({ moment }) {
  const thumb = useMomentThumb(moment), { url } = thumb;
  return (
    <div style={{
      width: 56, height: 56, borderRadius: 10, overflow: "hidden",
      border: "1.5px solid var(--ink)", background: "var(--paper)", flexShrink: 0,
      boxShadow: "0 4px 14px rgba(var(--shade-rgb),0.4)",
    }}>
      <_ThumbMedia moment={moment} thumb={thumb} showLength={false}/>
    </div>
  );
}
function NightScrubber({ moments, onSeek }) {
  const trackRef = React.useRef(null);
  const [active, setActive] = React.useState(null); // index while dragging, else null
  const timed = React.useMemo(
    () => (moments || []).map(m => ({ m, t: _momentCaptureMs(m) })).sort((a, b) => a.t - b.t),
    [moments]
  );
  if (timed.length < 2) return null;
  const t0 = timed[0].t, t1 = timed[timed.length - 1].t;
  const span = Math.max(1, t1 - t0);
  const fracOf = (i) => (timed[i].t - t0) / span;
  const idxFromX = (clientX) => {
    const el = trackRef.current; if (!el) return 0;
    const r = el.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    let best = 0, bd = Infinity;
    for (let i = 0; i < timed.length; i++) { const d = Math.abs(fracOf(i) - f); if (d < bd) { bd = d; best = i; } }
    return best;
  };
  const down = (e) => {
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    const i = idxFromX(e.clientX); if (i !== active) { try { window.plurskyHaptic?.("LIGHT"); } catch {} } setActive(i);
  };
  const move = (e) => { if (active == null) return; const i = idxFromX(e.clientX); if (i !== active) { try { window.plurskyHaptic?.("LIGHT"); } catch {} setActive(i); } };
  const up = () => { if (active != null) onSeek?.(active); setActive(null); };

  // Hour gridlines across the span.
  const hourMarks = [];
  const firstHour = Math.ceil(t0 / 3600000) * 3600000;
  for (let h = firstHour; h <= t1; h += 3600000) hourMarks.push(h);
  const activeFrac = active != null ? fracOf(active) : null;

  return (
    <div style={{ marginBottom: 16, userSelect: "none" }}>
      {/* Preview bubble while dragging */}
      <div style={{ height: 66, display: "flex", alignItems: "flex-end", marginBottom: 4, position: "relative" }}>
        {active != null && (
          <div style={{
            position: "absolute", bottom: 0,
            left: `clamp(0px, ${activeFrac * 100}%, 100%)`, transform: "translateX(-50%)",
            display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
            pointerEvents: "none",
          }}>
            <_ScrubPreview moment={timed[active].m} />
            <span className="mono" style={{ fontSize: 12, letterSpacing: 1, color: "var(--ink)", fontWeight: 700 }}>
              {_clock12(timed[active].t)}
            </span>
          </div>
        )}
      </div>
      {/* Track */}
      <div
        ref={trackRef}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        role="slider" aria-label="Scrub the night by time"
        aria-valuemin={0} aria-valuemax={timed.length - 1} aria-valuenow={active ?? 0}
        style={{ position: "relative", height: 26, cursor: "pointer", touchAction: "none" }}
      >
        {/* base rail */}
        <div style={{ position: "absolute", left: 0, right: 0, top: 11, height: 4, borderRadius: 4, background: "var(--line)" }}/>
        {/* hour ticks */}
        {hourMarks.map((h, i) => {
          const f = (h - t0) / span;
          return <div key={`h${i}`} style={{ position: "absolute", left: `${f * 100}%`, top: 7, width: 1, height: 12, background: "var(--line-2)" }}/>;
        })}
        {/* moment ticks */}
        {timed.map((x, i) => {
          const on = i === active;
          const fav = x.m.favorite;
          return (
            <div key={x.m.id} style={{
              position: "absolute", left: `${fracOf(i) * 100}%`, top: on ? 4 : 8,
              transform: "translateX(-50%)",
              width: on ? 4 : 3, height: on ? 18 : 10, borderRadius: 3,
              background: fav ? "var(--signal)" : (on ? "var(--ink)" : "var(--signal)"),
              opacity: on ? 1 : 0.7, transition: "all .08s ease",
            }}/>
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 2 }}>
        <span className="mono" style={{ fontSize: 8, letterSpacing: 0.8, color: "var(--muted)", fontWeight: 700 }}>{_clock12(t0)}</span>
        <span className="mono" style={{ fontSize: 8, letterSpacing: 0.8, color: "var(--muted)", fontWeight: 700 }}>{_clock12(t1)}</span>
      </div>
    </div>
  );
}

function MemoryStory({ allMoments, state, setState, onOpenLightbox, onPlayReel }) {
  const [night, setNight] = React.useState(() => {
    const nights = [...new Set(allMoments.map(m => m.night))].sort((a, b) => a - b);
    return nights[0] || NOW.day || 1;
  });
  const nights = React.useMemo(
    () => [...new Set(allMoments.map(m => m.night))].sort((a, b) => a - b),
    [allMoments]
  );
  const beats = React.useMemo(() => {
    return allMoments
      .filter(m => m.night === night)
      .sort((a, b) => {
        const ta = a.takenAt || "", tb = b.takenAt || "";
        if (ta && tb) return ta.localeCompare(tb);
        return (a.createdAt || 0) - (b.createdAt || 0);
      });
  }, [allMoments, night]);

  if (allMoments.length === 0) {
    return (
      <p style={{ margin: "24px 0 0", fontSize: 15, lineHeight: "21px", color: "var(--text-2)" }}>
        No moments yet. Import from your camera roll above.
      </p>
    );
  }

  const dayMeta = DAYS.find(d => d.n === night);
  const nightName = dayMeta ? dayMeta.label.charAt(0) + dayMeta.label.slice(1).toLowerCase() : `Night ${night}`;
  return (
    <div style={{ marginTop: 16 }}>
      {nights.length > 1 && (
        <div role="tablist" aria-label="Night" style={{ display: "flex", gap: 8, marginBottom: 16 }}>
          {nights.map(n => {
            const dm = DAYS.find(d => d.n === n);
            const on = n === night;
            return (
              <button key={n} role="tab" aria-selected={on} onClick={() => setNight(n)} style={{
                flex: 1, minHeight: 44, borderRadius: 14, cursor: "pointer",
                background: on ? "var(--paper-3)" : "transparent",
                border: on ? "1.5px solid var(--signal)" : "1px solid var(--line)",
                color: on ? "var(--ink)" : "var(--text-2)",
                fontSize: 13, lineHeight: "18px", fontWeight: 600, letterSpacing: "0.04em",
              }}>{dm?.label || `DAY ${n}`}</button>
            );
          })}
        </div>
      )}
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 28, lineHeight: "34px", fontWeight: 700 }}>{nightName} night</h2>
        <div style={{ marginTop: 2, fontSize: 13, lineHeight: "18px", color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>
          {beats.length} {beats.length === 1 ? "moment" : "moments"} · your story
        </div>
      </div>
      <NightScrubber moments={beats} onSeek={(i) => onOpenLightbox(beats, i)} />
      {beats.length >= 2 && onPlayReel && (
        <FieldButton onClick={() => onPlayReel(beats, `${nightName} night`, night)} style={{ marginBottom: 20 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5 L19 12 L8 19 Z"/></svg>
          Play · {beats.length} moments
        </FieldButton>
      )}
      {beats.map((m, i) => (
        <_MemoryStoryBeat
          key={m.id}
          moment={m}
          isLast={i === beats.length - 1}
          onOpen={() => onOpenLightbox(beats, i)}
        />
      ))}
    </div>
  );
}

// Render-windowing wrapper (no lib). Mounts `children` only while the row is
// near the viewport (rootMargin pre-mounts ~one screen ahead so scrolling
// reveals ready tiles, not skeletons); otherwise renders a fixed-size
// placeholder so scroll position is preserved. Unmounting off-screen tiles
// frees their decoded image/video AND lets useMomentPhoto's cleanup revoke
// the object URL — the fix for the leaked-video-URL pile-up and the jank that
// hit once the grid held 100+ moments (every tile used to mount at once, each
// holding a live blob URL + a <video preload=metadata>). Falls back to
// always-visible where IntersectionObserver is absent.
function _LazyMount({ children, placeholder, minHeight = 120, rootMargin = "800px 0px", style }) {
  const ref = React.useRef(null);
  const [visible, setVisible] = React.useState(false);
  const [measured, setMeasured] = React.useState(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!window.IntersectionObserver) { setVisible(true); return; }
    const obs = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1];
      if (e.isIntersecting) { setVisible(true); }
      else {
        // Snapshot the rendered footprint before unmounting so the spacer
        // keeps the same height (no scroll jump when content drops out).
        const h = el.offsetHeight;
        if (h) setMeasured(h);
        setVisible(false);
      }
    }, { rootMargin });
    obs.observe(el);
    return () => obs.disconnect();
  }, [rootMargin]);
  return (
    <div ref={ref} style={style}>
      {visible
        ? children
        : (placeholder != null
            ? placeholder
            : <div aria-hidden="true" style={{ height: measured || minHeight }} />)}
    </div>
  );
}

// A++ default lens: a dense, scannable photo grid of every moment (newest
// first) — the view people expect from a "memories" tab (Apple/Google Photos,
// Retro, Snapchat). Tap a tile → full-screen lightbox.
function _GridTile({ moment, onClick, stackCount = 1 }) {
  const thumb = useMomentThumb(moment), { url } = thumb;
  const artist = moment.artistId ? ARTISTS.find(a => a.id === moment.artistId) : null;
  const stacked = stackCount > 1;
  return (
    <button onClick={onClick} style={{
      position: "relative", width: "100%", height: "100%", aspectRatio: "1 / 1",
      borderRadius: 10, overflow: "hidden",
      border: "1px solid var(--line)", background: url ? "var(--paper)" : "var(--paper-2)",
      padding: 0, cursor: "pointer",
      // Burst stack: fake two cards peeking out bottom-right (Apple Photos
      // stack tile). Shadow stays within the 6px grid gap so it doesn't
      // collide with the neighbour.
      boxShadow: stacked
        ? "2.5px 2.5px 0 -0.5px var(--paper-2), 2.5px 2.5px 0 0 var(--line), 5px 5px 0 -1px var(--paper-2), 5px 5px 0 -0.5px var(--line)"
        : "none",
    }}>
      <_ThumbMedia moment={moment} thumb={thumb} showLength={false}/>
      {moment.kind === "video" && <_VideoBadge seconds={moment.duration} style={{ position: "absolute", top: 5, right: 5 }}/>}
      {stacked && (
        <span className="mono" aria-label={`Burst of ${stackCount}`} style={{
          position: "absolute", top: 5, right: 5,
          display: "inline-flex", alignItems: "center", gap: 3,
          background: "rgba(var(--shade-rgb),0.6)", color: "var(--media-ink)",
          fontSize: 8, letterSpacing: 0.5, fontWeight: 700,
          padding: "2px 6px", borderRadius: 999, pointerEvents: "none",
        }}><span style={{ fontSize: 9 }}>⧉</span>{stackCount}</span>
      )}
      {moment.favorite && <_FavBadge style={{ top: 5, left: 5 }}/>}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, background: "linear-gradient(0deg, rgba(var(--shade-rgb),0.8), transparent)", padding: "16px 6px 5px" }}>
        <div className="mono" style={{ fontSize: 7.5, letterSpacing: 0.5, color: artist ? "var(--ink)" : "rgba(var(--ink-rgb),0.7)", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {artist ? artist.name.toUpperCase() : "+ TAP TO TAG"}
        </div>
      </div>
    </button>
  );
}

// Burst stacking: collapse a run of photos shot in quick succession (same
// artist/untagged, ≤4s apart, images — not videos) into one stacked tile, so
// 12 near-identical shots of a drop don't bury the rest of the night. Operates
// on the already-sorted (newest-first) list, so burst siblings are adjacent.
// The lightbox still receives the FULL list, so swiping traverses the whole
// burst — the collapse is display-only.
function _stackBursts(sorted, burstMs) {
  burstMs = burstMs || 4000;
  const stageOf = (m) => m.stageId || (m.artistId ? ARTISTS.find(a => a.id === m.artistId)?.stage : null) || null;
  const stacks = [];
  for (const m of sorted) {
    const last = stacks[stacks.length - 1];
    const t = _momentCaptureMs(m);
    if (last && m.kind === "image" && last.kind === "image"
        && (last.artistId || null) === (m.artistId || null)
        && (last.stageId || null) === stageOf(m)
        && Math.abs(last._t - t) <= burstMs) {
      last.items.push(m); last._t = t;
    } else {
      stacks.push({ items: [m], kind: m.kind, artistId: m.artistId || null, stageId: stageOf(m), _t: t });
    }
  }
  return stacks;
}
function MemoryGrid({ allMoments, onOpenLightbox }) {
  const sorted = React.useMemo(() =>
    allMoments.filter(m => m.photoId).slice().sort((a, b) => {
      const ta = a.takenAt || "", tb = b.takenAt || "";
      if (ta && tb) return tb.localeCompare(ta);
      return (b.createdAt || 0) - (a.createdAt || 0);
    }), [allMoments]);
  const stacks = React.useMemo(() => _stackBursts(sorted), [sorted]);
  if (!sorted.length) return null;
  return (
    <div data-wall style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginTop: 4 }}>
      {stacks.map((st) => {
        const hero = (st.items.length > 1 ? _pickHeroMoment(st.items) : st.items[0]) || st.items[0];
        const idx = sorted.indexOf(hero);
        return (
          <_LazyMount
            key={hero.id}
            rootMargin="600px 0px"
            style={{ aspectRatio: "1 / 1" }}
            placeholder={<div className="skel" style={{ width: "100%", height: "100%", borderRadius: 10 }} />}
          >
            <_GridTile moment={hero} stackCount={st.items.length}
              onClick={() => onOpenLightbox(sorted, idx < 0 ? 0 : idx)} />
          </_LazyMount>
        );
      })}
    </div>
  );
}

// Map lens — "where your night happened." Clusters moments onto the festival
// basemap by stage (artist→stage, or GPS projected to the nearest stage via
// map.jsx's gpsToMap/_nearestStageId), one count-pin per stage. Read-only:
// reuses STAGES coords + FESTIVAL_CONFIG.mapImage rather than the full
// MapScreen (which is coupled to live crew/zoom/meet state). Tap a pin → that
// stage's moments in the lightbox.
function MemoriesMapLens({ moments, onPinTap }) {
  const { pins, unplaced } = React.useMemo(() => {
    const byStage = new Map();
    let unplaced = 0;
    for (const m of (moments || [])) {
      if (!m.photoId) continue;
      let stageId = null;
      if (m.parsedGps && typeof gpsToMap === "function") {
        const p = gpsToMap(m.parsedGps.lat, m.parsedGps.lng);
        if (p && typeof _nearestStageId === "function") stageId = _nearestStageId(p.x, p.y);
      }
      const a = m.artistId ? ARTISTS.find(x => x.id === m.artistId) : null;
      if (!stageId && a) stageId = a.stage;
      const stage = stageId ? STAGES.find(s => s.id === stageId) : null;
      // A stage with no position on record cannot be drawn: it would land in the corner.
      if (!stage || !Number.isFinite(stage.x) || !Number.isFinite(stage.y)) { unplaced++; continue; }
      if (!byStage.has(stageId)) byStage.set(stageId, []);
      byStage.get(stageId).push(m);
    }
    const pins = [...byStage.entries()]
      .map(([id, items]) => ({ id, items, stage: STAGES.find(s => s.id === id) }))
      .sort((a, b) => b.items.length - a.items.length);
    return { pins, unplaced };
  }, [moments]);

  if (!pins.length) {
    return (
      <div style={{ padding: "28px 14px", textAlign: "center", marginTop: 14, border: "1px dashed var(--line-2)", borderRadius: 14, background: "var(--paper-2)" }}>
        <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", fontWeight: 700 }}>
          NO LOCATED MOMENTS YET — TAG A SET OR IMPORT GPS PHOTOS
        </div>
      </div>
    );
  }

  const img = (typeof FESTIVAL_CONFIG !== "undefined") ? FESTIVAL_CONFIG.mapImage : null;
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{
        position: "relative", width: "100%", aspectRatio: "1 / 1",
        borderRadius: 16, overflow: "hidden", border: "1px solid var(--line)",
        background: "var(--paper)",
      }}>
        <svg viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="xMidYMid slice"
          style={{ position: "absolute", inset: 0, display: "block" }}>
          {img && <image href={img} x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid slice" opacity="0.65"/>}
          <rect x="0" y="0" width="100" height="100" fill="rgba(8,7,11,0.42)"/>
          {pins.map(p => {
            const s = p.stage, c = p.items.length;
            const r = 3 + Math.min(6, Math.log2(c + 1) * 1.7);
            return (
              <g key={p.id} onClick={() => onPinTap?.(p)} style={{ cursor: "pointer" }}>
                <circle cx={s.x} cy={s.y} r={r + 1.6} fill={s.color} opacity="0.22"/>
                <circle cx={s.x} cy={s.y} r={r} fill={s.color} opacity="0.92" stroke="var(--ink)" strokeWidth="0.5"/>
                <text x={s.x} y={s.y} textAnchor="middle" dominantBaseline="central"
                  fontSize={Math.max(2.4, r * 0.9)} fontWeight="800" fill="var(--ink)"
                  fontFamily="ui-monospace, monospace" style={{ pointerEvents: "none" }}>{c}</text>
              </g>
            );
          })}
        </svg>
      </div>
      {/* Tappable legend — same targets as the pins, for fat fingers + a11y. */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
        {pins.map(p => (
          <button key={p.id} onClick={() => onPinTap?.(p)} className="mono" style={{
            display: "flex", alignItems: "center", gap: 6,
            background: `${p.stage.color}1a`, color: p.stage.color,
            border: `1px solid ${p.stage.color}44`, borderRadius: 999,
            padding: "5px 10px", cursor: "pointer",
            fontSize: 9, letterSpacing: 1, fontWeight: 700,
          }}>
            <span style={{ width: 7, height: 7, borderRadius: 7, background: p.stage.color }}/>
            {(p.stage.short || p.stage.name).toUpperCase()} · {p.items.length}
          </button>
        ))}
      </div>
      {unplaced > 0 && (
        <div className="mono" style={{ fontSize: 8.5, letterSpacing: 1, color: "var(--muted)", fontWeight: 600, marginTop: 8, opacity: 0.8 }}>
          +{unplaced} MOMENT{unplaced === 1 ? "" : "S"} NOT ON THE MAP
        </div>
      )}
    </div>
  );
}

// Deterministic hash of a moment id: gives each pin a stable tilt.
function _idHash(id) {
  let h = 0; const s = String(id || "");
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h >>> 0;
}
// Sortable capture time — prefer real EXIF/video takenAt, else createdAt.
function _momentTime(m) {
  if (m && m.takenAt) { const t = Date.parse(m.takenAt.replace(" ", "T")); if (!isNaN(t)) return t; }
  return (m && m.createdAt) || 0;
}

// One photo/video thumbnail pinned at its capture fix. Loads its blob lazily
// via useMomentPhoto (cloud restore-on-view), shows a ▶ marker on videos and a
// "+N" badge when it fronts a declustered group.
function _PhotoPin({ cluster, onTap }) {
  const m = cluster.face;
  const thumb = useMomentThumb(m, cluster.enabled !== false), { url } = thumb;
  const ring = "var(--acc)";
  const rot = ((_idHash(m.id) % 17) - 8); // -8..+8deg, stable per pin
  const extra = cluster.items.length - 1;
  const SIZE = cluster.items.length > 1 ? 52 : 46;
  // Lens accuracy class of the face shot (absent on other callers' clusters).
  const acc = cluster.acc;
  const accSay = acc === "unknown" ? ", location accuracy unknown" : acc === "coarse" ? ", rough location" : "";
  return (
    <button onClick={() => onTap && onTap(cluster)} data-moment-ids={cluster.items.map(x => x.id).join(",")} data-acc={acc || undefined}
      aria-label={(cluster.items.length === 1 ? (m.kind === "video" ? "Video" : "Photo") : `${cluster.items.length} moments`) + accSay} style={{
      position: "absolute", left: cluster.x + "%", top: cluster.y + "%",
      transform: `translate(-50%,-50%) rotate(${rot}deg)`,
      width: SIZE, height: SIZE, padding: 0, border: "none",
      background: "transparent", cursor: "pointer",
      zIndex: 2 + Math.min(40, cluster.items.length),
    }}>
      <div style={{
        width: "100%", height: "100%", borderRadius: 10, overflow: "hidden",
        border: `2px ${acc === "unknown" ? "dotted" : acc === "coarse" ? "dashed" : "solid"} ${ring}`, background: url ? "var(--paper)" : "var(--paper-2)",
        boxShadow: "0 3px 9px rgba(var(--shade-rgb),0.5)",
      }}>
        <_ThumbMedia moment={m} thumb={thumb} showLength={false}/>
      </div>
      {m.kind === "video" && (
        <span className="mono" style={{
          position: "absolute", bottom: 3, left: 3, display: "inline-flex", alignItems: "center",
          background: "rgba(var(--shade-rgb),0.62)", color: "var(--media-ink)", fontSize: 7, fontWeight: 800,
          padding: "1px 4px", borderRadius: 999, pointerEvents: "none",
        }}>▶</span>
      )}
      {extra > 0 && (
        <span className="mono" style={{
          position: "absolute", top: -7, right: -7, minWidth: 17, height: 17, padding: "0 3px",
          display: "inline-flex", alignItems: "center", justifyContent: "center",
          background: ring, color: "var(--ink)", fontSize: 9, fontWeight: 800,
          borderRadius: 999, border: "1.5px solid var(--ink)", boxShadow: "0 1px 3px rgba(var(--shade-rgb),0.4)",
          pointerEvents: "none",
        }}>+{extra}</span>
      )}
    </button>
  );
}

// PHOTOS lens: real GPS only. Each thumbnail sits where its OWN capture fix
// says, on a plain metric surface: no poster art, no stage positions, no
// jitter, and no fallback of any kind. A moment without a valid fix is not
// on this lens (it is counted, not placed). Stage x/y are poster art, never a
// survey, so nothing here may read them.
function _lensFix(m) {
  const g = m && m.parsedGps;
  if (!g || typeof g.lat !== "number" || typeof g.lng !== "number") return null;
  if (!Number.isFinite(g.lat) || !Number.isFinite(g.lng)) return null;
  if (Math.abs(g.lat) > 90 || Math.abs(g.lng) > 180) return null;
  if (g.lat === 0 && g.lng === 0) return null; // null island = an unset fix
  return { lat: g.lat, lng: g.lng };
}
// Accuracy: photoFixAccM / photoFixAccClass (data.jsx), shared with the map.
const _LENS_RING_CAP = 60;  // accuracy rings drawn at most
const _LENS_FAR_M = 3000;   // a fix this far from the rest is another place, not the venue
const _LENS_MIN_SPAN_M = 40; // one shot, or shots a step apart, still get a readable scale
// Pure layout, exported for the gate. Projects each fix onto a local plane
// (east/north metres around the fixes' median), one scale on both axes, so
// distances and bearings on screen are the real ones. x/y are 0-100 (%).
function _gpsLensLayout(moments, opts) {
  const pad = (opts && opts.pad) || 14, clusterPct = (opts && opts.clusterPct) || 6, cap = (opts && opts.cap) || 24;
  const fixes = [];
  let noGps = 0;
  for (const m of (moments || [])) {
    if (!m || !m.photoId) continue;
    const g = _lensFix(m);
    if (!g) { noGps++; continue; }
    fixes.push({ m, g, t: _momentTime(m) });
  }
  const empty = { clusters: [], rings: [], ringsCut: 0, hidden: 0, noGps, far: 0, coarse: 0, unknownAcc: 0, mPerPct: 0 };
  if (!fixes.length) return empty;
  const med = arr => { const s = arr.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  const lat0 = med(fixes.map(f => f.g.lat)), lng0 = med(fixes.map(f => f.g.lng));
  const R = 6371008.8, k = Math.PI / 180, cos0 = Math.cos(lat0 * k);
  const pts = [];
  let far = 0;
  for (const f of fixes) {
    const e = (f.g.lng - lng0) * k * R * cos0, n = (f.g.lat - lat0) * k * R;
    if (Math.hypot(e, n) > _LENS_FAR_M) { far++; continue; }
    const acc = photoFixAccM(f.m);
    pts.push({ m: f.m, t: f.t, e, n, acc, cls: photoFixAccClass(acc) });
  }
  if (!pts.length) return { ...empty, far };
  // Extents include each PRECISE fix's accuracy ring, so a trusted ring is
  // never cut off; a coarse ring may run past the edge (it is drawn dashed).
  let minE = Infinity, maxE = -Infinity, minN = Infinity, maxN = -Infinity;
  for (const p of pts) {
    const r = p.cls === "precise" ? p.acc : 0;
    minE = Math.min(minE, p.e - r); maxE = Math.max(maxE, p.e + r); minN = Math.min(minN, p.n - r); maxN = Math.max(maxN, p.n + r);
  }
  const span = Math.max(maxE - minE, maxN - minN, _LENS_MIN_SPAN_M);
  const scale = (100 - 2 * pad) / span; // % per metre, same on both axes
  const ce = (minE + maxE) / 2, cn = (minN + maxN) / 2;
  for (const p of pts) { p.x = 50 + (p.e - ce) * scale; p.y = 50 - (p.n - cn) * scale; }
  // Greedy decluster, newest first: a cluster sits at its newest shot's own
  // fix; it never moves a pin to a computed centre.
  const sorted = pts.slice().sort((a, b) => b.t - a.t);
  const used = new Array(sorted.length).fill(false);
  const clusters = [];
  for (let i = 0; i < sorted.length; i++) {
    if (used[i]) continue;
    const head = sorted[i]; used[i] = true;
    const group = [head];
    for (let j = i + 1; j < sorted.length; j++) {
      if (used[j]) continue;
      if (Math.hypot(sorted[j].x - head.x, sorted[j].y - head.y) <= clusterPct) { used[j] = true; group.push(sorted[j]); }
    }
    clusters.push({ x: head.x, y: head.y, face: head.m, acc: head.cls, items: group.map(g => g.m), pts: group });
  }
  const visible = clusters.slice(0, cap);
  const hidden = clusters.slice(cap).reduce((n, c) => n + c.items.length, 0);
  // One ring per shot on the lens, centred on that shot's OWN fix (not its
  // cluster's), radius = its own accuracy at lens scale. Unknown gets none.
  // Past the cap a ring is counted (ringsCut), never dropped silently.
  const rings = [];
  let ringsCut = 0;
  for (const c of visible) for (const p of c.pts) {
    if (p.cls === "unknown") continue;
    if (rings.length >= _LENS_RING_CAP) { ringsCut++; continue; }
    rings.push({ id: p.m.id, x: p.x, y: p.y, r: p.acc * scale, accM: p.acc, cls: p.cls });
  }
  for (const c of visible) delete c.pts;
  const coarse = pts.filter(p => p.cls === "coarse").length, unknownAcc = pts.filter(p => p.cls === "unknown").length;
  return { clusters: visible, rings, ringsCut, hidden, noGps, far, coarse, unknownAcc, mPerPct: 1 / scale };
}
// A round scale-bar length that fits in about a third of the lens.
function _lensScaleBar(mPerPct) {
  if (!(mPerPct > 0)) return null;
  const maxM = mPerPct * 34;
  const steps = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
  let m = steps[0];
  for (const s of steps) if (s <= maxM) m = s;
  return { m, pct: m / mPerPct, label: m >= 1000 ? `${m / 1000} km` : `${m} m` };
}
function MemoriesPhotoMapLens({ moments, onPinTap }) {
  const { clusters, rings, ringsCut, hidden, noGps, far, coarse, unknownAcc, mPerPct } = React.useMemo(() => _gpsLensLayout(moments), [moments]);
  const bar = _lensScaleBar(mPerPct);
  const notes = (
    (hidden > 0 || noGps > 0 || far > 0 || coarse > 0 || unknownAcc > 0 || ringsCut > 0) && (
      <div className="mono" style={{ fontSize: 8.5, letterSpacing: 1, color: "var(--muted)", fontWeight: 600, marginTop: 8, opacity: 0.85, display: "flex", flexWrap: "wrap", gap: 10 }}>
        {hidden > 0 && <span>+{hidden} MORE CLUSTERED</span>}
        {noGps > 0 && <span>{noGps} WITHOUT GPS NOT SHOWN</span>}
        {far > 0 && <span>{far} FAR FROM THE REST NOT SHOWN</span>}
        {coarse > 0 && <span data-gps-lens-note="coarse">{coarse} ROUGH FIX (OVER {STAGE_FIX_PHOTO.maxAccM} M), DASHED</span>}
        {ringsCut > 0 && <span data-gps-lens-note="rings-cut">{ringsCut} MORE ACCURACY {ringsCut === 1 ? "RING" : "RINGS"} NOT DRAWN</span>}
        {unknownAcc > 0 && <span data-gps-lens-note="unknown">{unknownAcc} NO ACCURACY RECORDED, DOTTED</span>}
      </div>
    )
  );
  if (!clusters.length) {
    return (
      <div style={{ marginTop: 14 }}>
        <div data-gps-lens-empty="1" style={{ padding: "28px 14px", textAlign: "center", border: "1px dashed var(--line-2)", borderRadius: 14, background: "var(--paper-2)" }}>
          <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", fontWeight: 700 }}>
            NO GPS IN THESE MOMENTS · SHOTS TAKEN WITH LOCATION ON SHOW UP HERE
          </div>
        </div>
        {notes}
      </div>
    );
  }
  return (
    <div style={{ marginTop: 14 }}>
      <div data-gps-lens="1" style={{
        position: "relative", width: "100%", aspectRatio: "1 / 1",
        borderRadius: 16, overflow: "hidden", border: "1px solid var(--line)",
        background: "var(--paper-2)",
      }}>
        {rings.map(g => (
          <span key={"ring-" + g.id} data-gps-lens-ring={g.id} data-acc={g.cls} data-acc-m={g.accM} aria-hidden="true" style={{
            position: "absolute", left: (g.x - g.r) + "%", top: (g.y - g.r) + "%", width: (2 * g.r) + "%", height: (2 * g.r) + "%",
            borderRadius: "50%", boxSizing: "border-box", pointerEvents: "none", zIndex: 1,
            border: g.cls === "precise" ? "1.5px solid color-mix(in srgb, var(--acc) 70%, transparent)" : "1.5px dashed color-mix(in srgb, var(--acc) 60%, transparent)",
            background: g.cls === "precise" ? "color-mix(in srgb, var(--acc) 13%, transparent)" : "color-mix(in srgb, var(--acc) 6%, transparent)",
          }}/>
        ))}
        {clusters.map((c, i) => <_PhotoPin key={c.face.id || i} cluster={c} onTap={onPinTap}/>)}
      </div>
      <div style={{ position: "relative", height: 22, marginTop: 6 }}>
        {bar && (
          <>
            <span data-gps-lens-bar={bar.m} role="img" aria-label={`Scale: ${bar.label}`} style={{ position: "absolute", left: 0, top: 4, width: `${bar.pct}%`, height: 3, borderRadius: 2, background: "var(--muted)" }}/>
            <span className="mono" aria-hidden="true" style={{ position: "absolute", left: 0, top: 10, fontSize: 8.5, fontWeight: 700, color: "var(--muted)", letterSpacing: 0.6 }}>{bar.label}</span>
          </>
        )}
        <span className="mono" aria-label="North is up" style={{ position: "absolute", right: 0, top: 2, fontSize: 9, fontWeight: 800, color: "var(--muted)", letterSpacing: 1 }}>N ↑</span>
      </div>
      {notes}
    </div>
  );
}

// MAP-lens wrapper: a CLUSTERS ⇄ PHOTOS segmented toggle over the two lenses.
// Defaults to CLUSTERS (the v206 count-bubble view) so existing behavior is
// preserved; PHOTOS places each moment at its own real GPS fix and nothing
// else (no stage fallback, no poster projection). Choice persists.
function MemoriesMapTab({ moments, onPinTap }) {
  const [mode, setMode] = React.useState(() => {
    try { return localStorage.getItem("plursky_maplens_mode") === "photos" ? "photos" : "clusters"; } catch { return "clusters"; }
  });
  const pick = (m) => { setMode(m); try { localStorage.setItem("plursky_maplens_mode", m); } catch {} };
  return (
    <div>
      <div style={{ display: "flex", gap: 4, padding: 3, background: "var(--paper-2)", borderRadius: 9, border: "1px solid var(--line)" }}>
        {[{ id: "clusters", label: "CLUSTERS" }, { id: "photos", label: "PHOTOS" }].map(o => {
          const on = mode === o.id;
          return (
            <button key={o.id} onClick={() => pick(o.id)} className="mono" style={{
              flex: 1, padding: "6px 0", borderRadius: 7,
              background: on ? "var(--ink)" : "transparent",
              color: on ? "var(--paper)" : "var(--muted)",
              border: "none", cursor: "pointer", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
            }}>{o.label}</button>
          );
        })}
      </div>
      {mode === "photos"
        ? <MemoriesPhotoMapLens moments={moments} onPinTap={onPinTap}/>
        : <MemoriesMapLens moments={moments} onPinTap={onPinTap}/>}
    </div>
  );
}

// v219: per-night inline map ("where this night happened"), collapsed by
// default so TIMELINE stays calm. Reuses the MAP-tab lens scoped to one night —
// this is where the old top-level MAP lens now lives.
function _NightMap({ moments, onPinTap }) {
  const [open, setOpen] = React.useState(false);
  if (!moments || !moments.length) return null;
  return (
    <div style={{ marginTop: 8 }}>
      {/* 38px tall before v341, under the 44 floor. A pin leads and the action is
          in words: as a bare row with a small arrow, people missed it. */}
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="duo-card" style={{
        display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "2px 10px",
        width: "100%", minHeight: 48, padding: "6px 16px",
        border: "none", color: "var(--ink)", cursor: "pointer",
      }}>
        {/* The width is in em so large text sends "Show map" to its own line
            instead of squeezing these words until they break. */}
        <span className="duo-body-s" style={{ flex: "1 1 9em", minWidth: 0, overflowWrap: "anywhere", textAlign: "left", fontSize: 15, fontWeight: 600 }}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--acc-ink)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign: "-4px", marginRight: 10 }}><path d="M12 21 C8 16.5 5.5 13.2 5.5 9.8 A6.5 6.5 0 0 1 18.5 9.8 C18.5 13.2 16 16.5 12 21 Z"/><circle cx="12" cy="9.8" r="2.3"/></svg>
          Where this night happened
        </span>
        <span className="duo-body-s" style={{ flexShrink: 0, color: "var(--acc-ink)", fontWeight: 650 }}>{open ? "Hide" : "Show map"}</span>
      </button>
      {open && <div style={{ marginTop: 8 }}><MemoriesMapTab moments={moments} onPinTap={onPinTap} /></div>}
    </div>
  );
}

// v219: one share affordance per night instead of two buttons (📸 SHARE +
// 🎬 GIF) competing with the day title. A single "SHARE ▾" opens a small menu.
function _NightShareMenu({ night, moments }) {
  const [open, setOpen] = React.useState(false);
  return (
    <div style={{ position: "relative", marginLeft: "auto" }}>
      {/* minHeight/minWidth 44: this measured 88x26 in the v341 pixel pass,
          under the 44x44 floor the design wave gates on. The visual pill is
          unchanged — the padding grows the TARGET, not the ink. */}
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="duo-chip">
        <span>Share ▾</span>
      </button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 4 }} />
          <div style={{
            position: "absolute", right: 0, top: "calc(100% + 4px)", zIndex: 5,
            background: "var(--s1)", border: "none", borderRadius: "var(--rad-sm)",
            boxShadow: "var(--e2)", overflow: "hidden", minWidth: 168,
          }}>
            {[["📸 Collage", undefined], ["🎬 Animated GIF", "gif"], ["🎞 Night video", "video"]].map(([lbl, mode], i) => (
              <button key={lbl}
                onClick={() => {
                  setOpen(false);
                  // "Night N", chronological across stages — the same renderer
                  // the weekend recap uses, just a narrower scope.
                  if (mode === "video") { window._shareScopedRecap?.({ scope: "night", night, moments }); return; }
                  window._shareNightCollage?.(night, moments, mode);
                }}
                className="duo-body-s" style={{
                  display: "block", width: "100%", textAlign: "left",
                  background: "transparent", border: "none",
                  borderTop: i ? "1px solid var(--line)" : "none",
                  padding: "0 14px", minHeight: 44, cursor: "pointer",
                  fontSize: 15, color: "var(--ink)",
                }}>{lbl}</button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// One night's moments, sorted into the groups the TIMELINE lens renders:
// the "SETS YOU WATCHED" spine (sets you attended ∪ artists you filmed) and
// the untagged "Between sets" pile.
//
// Extracted verbatim out of MemoriesScreen so the render path and the
// regression test run the SAME code. A test that re-implements this grouping
// would only prove the copy agrees with itself.
//
// PURE by construction: every input is a parameter. `artists` is the ACTIVE
// festival's lineup (CLAUDE.md §5 — bare ARTISTS is whatever festival is
// switched in), and `toMin` is lineup.jsx's toNightMin passed in rather than
// reached through window, so a node harness can exercise this without
// depending on script load order.
function _groupNightMoments({ moments, attendedSet, artists, toMin }) {
  const find = (id) => (artists || []).find(a => a.id === id);
  const byArtist = new Map(); // artistId → moments[]
  const untagged = [];
  for (const m of (moments || [])) {
    if (m.festivalReview) continue;   // shown in Needs Review below, not twice
    if (m.artistId) {
      if (!byArtist.has(m.artistId)) byArtist.set(m.artistId, []);
      byArtist.get(m.artistId).push(m);
    } else untagged.push(m);
  }
  // Spine = sets you attended ∪ artists you filmed, by set start.
  const spineIds = [...new Set([...(attendedSet || []), ...byArtist.keys()])]
    .filter(id => find(id))
    .sort((aId, bId) => {
      const aA = find(aId), bA = find(bId);
      const aMin = aA?.start ? (toMin?.(aA.start) ?? 9999) : 9999;
      const bMin = bA?.start ? (toMin?.(bA.start) ?? 9999) : 9999;
      return aMin - bMin;
    });
  // A truthy artistId the ACTIVE festival cannot resolve — a stale id, a set
  // dropped from the lineup, a moment carried across a festival switch — used
  // to fall out of BOTH groups: the spine filtered it (no matching artist) and
  // `untagged` never took it (its artistId is truthy). It rendered NOWHERE
  // while the day header's "N MOMENTS" and the peak window still counted it.
  //
  // It goes to Needs Review rather than Between Sets on purpose: Between Sets
  // means "I filmed this away from any set", which is a claim about the
  // moment. This is "I can't resolve the set you tagged" — a different fact,
  // and folding the two together would destroy the provenance needed to retag.
  // Capture order is preserved by filtering `moments` rather than byArtist.
  //
  // A moment whose own capture time contradicts its festival stamp, where the
  // stamp could not be proved machine-written (_reconcileFestivalStamps), is
  // the same kind of fact: "this may not belong here", kept where it was.
  const needsReview = (moments || []).filter(m => m.festivalReview || (m.artistId && !find(m.artistId)));
  return { byArtist, untagged, spineIds, needsReview };
}

// ── The organized library, one day at a time (v341) ────────────────────────
// Turns #210's grouping into the IA the v2 spec asks for:
//   festival -> collapsible day -> bounded set card -> deduped media stack.
//
// It deliberately CONSUMES _groupNightMoments rather than re-deriving the
// groups. That function is the #210 regression's subject; a second grouping
// path here would be a second place for orphans to appear, and the gate would
// only be watching one of them.
//
// Two invariants this must keep, both asserted by test-memories-library.mjs:
//   1. counts.moments === the number of UNIQUE media identities rendered in
//      the day, summed across every group. The header cannot claim a number
//      the sections do not contain.
//   2. every RECORD is reachable exactly once — as a set card's cover, in its
//      stack, in Between Sets, in Needs Review, or in that group's duplicates
//      list. Deduping for display must not make a record disappear.
function _buildLibraryDay({ moments, attendedSet, artists, toMin, dupsFor }) {
  const { byArtist, untagged, spineIds, needsReview } = _groupNightMoments({ moments, attendedSet, artists, toMin });
  const find = (id) => (artists || []).find(a => a.id === id);

  // One group: dedupe to canonical media, pick the cover, and keep the
  // duplicate RECORDS to one side so they stay reachable without being
  // counted or drawn twice.
  //
  // A record with no photoId — a typed note, a Live Set Check-in — has no
  // media to tile. It used to go into `media` anyway, so _GridTile drew a
  // permanent skeleton and the note or the check-in's stage + song were lost
  // from Memories. Those are NOTES: counted as moments, never tiles, never a
  // cover, never in the lightbox order, and rendered with their own card.
  const shape = (raw) => {
    const notes = (raw || []).filter(m => m && !m.photoId);
    const media = _dedupeByMedia((raw || []).filter(m => m && m.photoId));
    const keep = new Set(media.map(m => m.id));
    // Losers dropped inside this group, plus the ones already dropped
    // library-wide against a canonical record that lives in THIS group. Both
    // stay attached to the record that won, which is what keeps them
    // reachable instead of orphaned.
    const duplicates = (raw || []).filter(m => m && m.photoId && !keep.has(m.id))
      .concat(dupsFor ? media.flatMap(m => dupsFor(m.id) || []) : []);
    const hero = media.length ? _pickHeroMoment(media) : null;
    // The cover is NOT also a row. THE BUG THIS FIXES: _GroupHeroThumb drew
    // the hero, then the hero was prepended to orderedMoments and drawn again
    // as a full MomentCard, so the best shot of every set appeared twice.
    const stack = hero ? media.filter(m => m.id !== hero.id) : media;
    // Lightbox order still leads with the cover, so tapping it opens on it.
    const ordered = hero ? [hero, ...stack] : media;
    return { media, notes, hero, stack, ordered, duplicates, count: media.length + notes.length };
  };

  const sets = spineIds.map(aId => {
    const artist = find(aId);
    const stage = artist ? (window.STAGES || []).find(s => s.id === artist.stage) : null;
    const g = shape(byArtist.get(aId) || []);
    return {
      key: `set:${aId}`, kind: "set", artistId: aId, artist, stage,
      setTime: artist && artist.start ? artist.start : null,
      // An attended set with no media is a real library row, not an empty
      // state: you were there, and the card says so compactly.
      attendedOnly: g.count === 0,
      ...g,
    };
  });

  const between = { key: "between", kind: "between", ...shape(untagged) };
  const review  = { key: "review",  kind: "review",  ...shape(needsReview) };

  const groups = [...sets, between, review].filter(g => g.kind === "set" || g.count > 0 || g.duplicates.length > 0);
  const moments_ = groups.reduce((n, g) => n + g.count, 0);
  return {
    sets, between, review, groups,
    counts: {
      // "N sets · M moments". Sets counts attended-and-filmed set cards,
      // including the zero-media ones; moments counts unique media.
      sets: sets.length,
      moments: moments_,
      duplicates: groups.reduce((n, g) => n + g.duplicates.length, 0),
    },
    // A day with no sets, no media and nothing to review renders nothing at
    // all — the caller collapses it rather than printing an empty box per day.
    isEmpty: sets.length === 0 && between.count === 0 && review.count === 0,
  };
}

// All / Clips / Sets / Recaps. The filter narrows what a day SHOWS; it never
// changes provenance, never moves a record between groups, and never merges
// Needs Review into Between Sets.
const _LIBRARY_FILTERS = ["all", "clips", "sets", "recaps"];
function _filterLibraryDay(day, filter) {
  if (!day || !filter || filter === "all") return day;
  if (filter === "clips") {
    // Media only. Attended-with-no-media set cards drop out because there is
    // no clip in them; every group that holds media stays, in place, so a
    // clip is still filed under the set it was shot at.
    const sets = day.sets.filter(s => s.count > 0);
    const groups = [...sets, day.between, day.review].filter(g => g.count > 0);
    return { ...day, sets, groups,
      counts: { ...day.counts, sets: sets.length, moments: groups.reduce((n, g) => n + g.count, 0) },
      isEmpty: groups.length === 0 };
  }
  if (filter === "sets") {
    // The set spine, including the ones you caught but did not film. Between
    // Sets and Needs Review are by definition not sets, so they are out.
    return { ...day, groups: day.sets,
      counts: { ...day.counts, moments: day.sets.reduce((n, g) => n + g.count, 0) },
      isEmpty: day.sets.length === 0 };
  }
  // recaps: handled at the screen level (a recap is a festival artifact, not
  // a per-day one), so every day renders nothing.
  return { ...day, sets: [], groups: [], counts: { ...day.counts, sets: 0, moments: 0 }, isEmpty: true };
}

// ── Organized library: the bounded set card (v341) ─────────────────────────
// ONE card per set, with a stable boundary and a stable height. The card's
// cover is its best shot; the stack below is every OTHER unique clip. The
// cover is never also a row — that duplicate was the shipped bug — and the
// count is of unique media, so the header, the stack and the day total agree.
function _LibraryCover({ moment, onClick, label }) {
  const thumb = useMomentThumb(moment);
  if (!moment) return null;
  return (
    <button className="vx-memory-cover" data-cover={thumb && !thumb.url && (thumb.status || thumb.noPoster) ? "none" : ""} onClick={onClick} aria-label={label || "Open this set's photos"} style={{
      flexShrink: 0, width: 56, height: 56, borderRadius: "var(--rad-sm)", padding: 0, cursor: "pointer",
      overflow: "hidden", border: "none", background: "var(--s3)",
      position: "relative",
    }}>
      <_ThumbMedia moment={moment} thumb={thumb} showLength={false}/>
      {moment.kind === "video" && (
        <span aria-hidden="true" style={{
          position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
          color: "var(--ink)", fontSize: 13, textShadow: "0 1px 2px rgba(var(--shade-rgb),0.6)", pointerEvents: "none",
        }}>▶</span>
      )}
    </button>
  );
}

// The per-group chrome: which eyebrow, which title, which spine colour.
// Needs Review is visually distinct from Between Sets on purpose — they are
// different claims about a clip and #210 exists because folding them together
// destroyed the provenance a retag needs.
function _libraryGroupChrome(group) {
  if (group.kind === "between") {
    return { eyebrow: "Between sets", eyebrowColor: "var(--ink-2)", spine: "var(--line-2)",
             title: "Other moments", note: null };
  }
  if (group.kind === "review") {
    // Two different facts share this group (see _groupNightMoments): a set tag
    // this lineup can't resolve, and a festival stamp its own capture time
    // contradicts (#216's festivalReview). Neither line may claim the other.
    // Strings are #216's, exactly as merged. Duplicates count toward which
    // facts are present; the singular/plural follows the clips drawn.
    const all = [...(group.media || []), ...(group.notes || []), ...(group.duplicates || [])];
    const setOnly = all.every(m => !m.festivalReview);
    const festOnly = all.every(m => m.festivalReview);
    // Retag settles a set tag, never a festival conflict (that is #228's
    // control), so the button offers only the clips a retag can clear, and
    // a group of festival conflicts alone gets no button at all.
    const retag = [...(group.media || []), ...(group.notes || [])].filter(m => !m.festivalReview);
    return { eyebrow: "Needs review", eyebrowColor: "var(--warn)", spine: "var(--warn)", retag,
             title: setOnly ? "Set not in this festival"
               : festOnly ? "Outside this festival’s dates"
               : "Check these clips",
             note: setOnly ? "Tagged to a set this festival doesn’t have — retag to file it."
               : festOnly ? (group.count === 1 ? "Its capture time doesn’t match this festival’s dates. We left it here."
                 : "Their capture times don’t match this festival’s dates. We left them here.")
               : "Some are tagged to a set this festival doesn’t have. Others were shot outside this festival’s dates." };
  }
  const a = group.artist, s = group.stage;
  // A set card reads like a Lineup row: the name, then stage · time under it.
  return {
    eyebrow: null, eyebrowColor: null, spine: null,
    meta: [s && s.name, group.setTime && typeof fmt12 === "function" ? fmt12(group.setTime) : ""].filter(Boolean).join(" · "),
    title: (a && a.name) || "Unknown set", note: null,
  };
}

// "May 16, 2026 · 10:00 PM" from a stored takenAt ("YYYY-MM-DD HH:MM", with or
// without seconds). Anything else is shown as stored, never guessed at.
function _reviewShotLabel(takenAt) {
  const t = String(takenAt || "");
  const p = t.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!p) return t;
  const day = new Date(+p[1], +p[2] - 1, +p[3]).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const time = typeof fmt12 === "function" ? fmt12(`${p[4]}:${p[5]}`) : `${p[4]}:${p[5]}`;
  return `${day} · ${time}`;
}

// #228: settle one festival conflict. Keep is always offered; Move only to a
// festival the review names as claiming the capture time (_festivalMoveTargets).
function _FestivalReviewRow({ moment, onOpen, onSettle }) {
  const targets = _festivalMoveTargets(moment.festivalReview);
  const nameOf = (id) => window._DATA_SETS?.[id]?.config?.name || id;
  const btn = (primary) => ({
    minHeight: 44, padding: "0 12px", borderRadius: "var(--rad-sm)", border: "none", cursor: "pointer",
    background: primary ? "var(--s3)" : "transparent", color: "var(--ink)",
    boxShadow: primary ? "none" : "inset 0 0 0 1px var(--line-2)",
    fontSize: 14, lineHeight: 1.3, fontWeight: 650, fontFamily: "inherit", textAlign: "left",
  });
  return (
    <div data-festival-review={moment.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 10 }}>
      <div style={{ width: 48, height: 48, flexShrink: 0 }}>
        <_GridTile moment={moment} onClick={onOpen} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="duo-body-s duo-ink2" style={{ overflowWrap: "anywhere" }}>
          Shot {_reviewShotLabel(moment.takenAt)}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
          {targets.map(id => (
            <button key={id} data-settle="move" data-target={id} style={btn(true)}
              onClick={() => onSettle(moment, "move", id)}>Move to {nameOf(id)}</button>
          ))}
          <button data-settle="keep" style={btn(targets.length === 0)}
            onClick={() => onSettle(moment, "keep")}>Keep here</button>
        </div>
      </div>
    </div>
  );
}

function LibraryGroupCard({ group, onOpenLightbox, onArtistClick, onReview, onSettle, bulkRetag, renderNote }) {
  const chrome = _libraryGroupChrome(group);
  const n = group.count;
  const notes = group.notes || [];
  // "clips" only when every counted thing IS a clip; a note is a moment.
  const unit = notes.length ? (n === 1 ? "moment" : "moments") : (n === 1 ? "clip" : "clips");
  const countLabel = group.kind === "set" && n === 0
    ? "Caught"
    : `${n} ${unit}`;
  const openAt = (i) => onOpenLightbox(group.ordered, i);
  const titleTap = group.kind === "set" && group.artistId
    ? () => onArtistClick(group.artistId)
    : (group.ordered.length > 0 ? () => openAt(0) : null);
  return (
    <div className={`duo-card${group.kind === "set" && group.hero ? " vx-memory" : ""}`} style={{
      marginTop: 10, padding: "10px 12px 10px 16px",
      // Review and Between sets keep their spine as an inset edge; a set
      // card has none (stage colours stay on the map).
      boxShadow: chrome.spine ? `inset 3px 0 0 ${chrome.spine}, var(--e1)` : "var(--e1)",
      // A bounded card with a floor: the height cannot collapse while media
      // resolves and cannot jump when it fails, so scroll survives both.
      minHeight: 64, boxSizing: "border-box",
    }}>
      <div className="vx-memory-head" style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {group.kind === "set" && !group.hero && group.artist && <DuoAvatar name={group.artist.name} size={44} />}
        <button
          onClick={titleTap || undefined}
          disabled={!titleTap}
          style={{
            flex: 1, minWidth: 0, display: "block", textAlign: "left", padding: "2px 0",
            background: "transparent", border: "none", color: "var(--ink)",
            fontFamily: "inherit", cursor: titleTap ? "pointer" : "default",
            minHeight: 44,
          }}>
          {chrome.eyebrow && (
            <span className="duo-label" style={{ display: "block", color: chrome.eyebrowColor, marginBottom: 2 }}>
              {chrome.eyebrow}
            </span>
          )}
          {/* Wraps instead of truncating: at 200% text a clipped artist name
              is an ambiguous row and the full value is nowhere else on screen. */}
          <span className="duo-headline" style={{ display: "block", fontWeight: 700, color: "var(--ink)", overflowWrap: "anywhere" }}>
            {chrome.title}
          </span>
          {chrome.meta && (
            <span className="duo-body-s duo-ink2" style={{ display: "block", fontWeight: 400, marginTop: 1 }}>{chrome.meta}</span>
          )}
        </button>
        <span className="duo-data-s duo-ink2" style={{ flexShrink: 0 }}>{countLabel}</span>
        {group.hero && (
          <_LibraryCover moment={group.hero} onClick={() => openAt(0)}
            label={`Open ${chrome.title} — ${n} ${unit}`} />
        )}
      </div>

      {chrome.note && (
        <div style={{ marginTop: 6, fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>{chrome.note}</div>
      )}

      {/* An attended set with no media is a compact in-card line — NOT a
          full empty row, and never a page-level "no moments" box. */}
      {group.kind === "set" && n === 0 && (
        <div style={{ marginTop: 6, fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>
          You were here · no clips from this set yet
        </div>
      )}

      {/* The deduped stack: every unique clip EXCEPT the cover. */}
      {group.stack.length > 0 && (
        <div style={{
          display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(72px, 1fr))",
          gap: 6, marginTop: 10,
        }}>
          {group.stack.map((m, i) => (
            <_GridTile key={m.id} moment={m} onClick={() => openAt(i + 1)} />
          ))}
        </div>
      )}

      {/* Notes and check-ins keep their own card — text, stage, song, tag
          and delete — instead of a blank media tile. */}
      {notes.length > 0 && renderNote && (
        <div data-library-notes style={{ marginTop: 10 }}>
          {notes.map(m => <React.Fragment key={m.id}>{renderNote(m)}</React.Fragment>)}
        </div>
      )}

      {/* Duplicate RECORDS stay reachable. They are not counted and not drawn
          in the stack (one media, one tile), but they are not orphaned
          either — #210's invariant is that nothing countable vanishes. */}
      {group.duplicates.length > 0 && (
        <button onClick={() => onOpenLightbox(group.duplicates, 0)} style={{
          marginTop: 8, minHeight: 44, width: "100%", textAlign: "left", padding: "0 2px",
          background: "transparent", border: "none", cursor: "pointer",
          color: "var(--text-2)", fontSize: 13, lineHeight: 1.38, fontFamily: "inherit",
        }}>
          {group.duplicates.length} duplicate {group.duplicates.length === 1 ? "record" : "records"} of this media · View
        </button>
      )}

      {/* #228: each festival conflict gets its own Keep / Move. */}
      {group.kind === "review" && onSettle && (group.media || []).concat(notes).filter(m => m.festivalReview).map(m => (
        <_FestivalReviewRow key={m.id} moment={m} onSettle={onSettle}
          onOpen={() => { const i = group.ordered.indexOf(m); onOpenLightbox(i >= 0 ? group.ordered : [m], Math.max(0, i)); }} />
      ))}

      {/* Retag without going through Manage, where the work actually is. */}
      {group.kind === "review" && chrome.retag.length > 0 && onReview && (
        <button onClick={() => onReview(chrome.retag)} style={{
          marginTop: 8, minHeight: 44, width: "100%", padding: "0 14px", borderRadius: "var(--rad-sm)",
          background: "var(--s3)", border: "none", cursor: "pointer",
          color: "var(--ink)", fontSize: 15, lineHeight: 1.33, fontWeight: 650, fontFamily: "inherit",
        }}>Retag {chrome.retag.length === 1 ? "this clip" : `these ${chrome.retag.length} clips`}</button>
      )}
      {group.kind === "between" && bulkRetag}
    </div>
  );
}

function MemoriesScreen({ state, setState }) {
  const [rawAll, setAll] = React.useState(_readMoments);
  // Scope all views/counts to the active festival (moments share one store
  // keyed by night across festivals). Writes still go to the full store via
  // _readMoments()/_writeMoments in the handlers, preserving other festivals.
  const all = React.useMemo(() => _activeMoments(rawAll), [rawAll]);
  // Unresolved moments stay reviewable after the import sheet is dismissed:
  // the import card offers them again until each has an answer.
  const reviewIds = React.useMemo(() => Object.values(all).flat().filter(_momentNeedsReview).map(m => m.id), [all]);
  const [adding, setAdding] = React.useState(null); // night number being added to, or null
  const [batch, setBatch] = React.useState(null);   // null | { total, done, results: [{name, night, artistId, err?}] }
  const [review, setReview] = React.useState(null); // null | results[] — the post-import confirm sheet
  const [lightbox, setLightbox] = React.useState(null); // null | { moments: [], index }
  const [reel, setReel] = React.useState(null); // null | { moments: [], label }
  const [backupBusy, setBackupBusy] = React.useState(false); // cloud-backup in progress
  const [backupProg, setBackupProg] = React.useState(null);  // { done, total } while running
  const [showPlus, setShowPlus] = React.useState(false);     // paywall overlay (free taps backup)
  useDeclareModal(showPlus);   // hides the search FAB, which paints over this — see chrome.jsx
  const batchInputRef = React.useRef(null);
  const nightSectionRefs = React.useRef({});
  const openLightbox = React.useCallback((moments, index) => setLightbox({ moments, index }), []);
  const playReel = React.useCallback((moments, label, night) => { if (moments?.length) setReel({ moments, label, night }); }, []);

  // Stay in sync with cross-screen retags. The local handlers (handleAdd /
  // handleUpdate / handleDelete) all call setAll directly so this listener
  // is only doing work for external writes — e.g., the user retags a
  // moment from the Artist screen's "YourPhotosStrip" and we want the
  // Memories tab to reflect that next time they swap to it. _writeMoments
  // dispatches "plursky-moments-change" on every write.
  React.useEffect(() => {
    const refresh = () => { try { setAll(_readMoments()); } catch {} };
    window.addEventListener("plursky-moments-change", refresh);
    return () => window.removeEventListener("plursky-moments-change", refresh);
  }, []);

  // Poster frames outlive the moments they belong to — every delete path
  // drops the moment without knowing posters exist. One sweep per session,
  // scoped to the `ps_` prefix so it can never reach a real media blob.
  React.useEffect(() => { _sweepOrphanPosters(); }, []);

  // v141: when a user taps a FRI/SAT/SUN row on the Me-tab History list,
  // it sets state.memoriesNight + state.tab="memories". This effect scrolls
  // that night's section to the top of the ScrollBody so the user lands
  // on the right place + clears the hint so a manual navigation later
  // doesn't snap them back.
  React.useEffect(() => {
    if (!state.memoriesNight) return;
    const id = requestAnimationFrame(() => {
      const el = nightSectionRefs.current[state.memoriesNight];
      if (el?.scrollIntoView) el.scrollIntoView({ behavior: "instant", block: "start" });
      setState(s => ({ ...s, memoriesNight: null }));
    });
    return () => cancelAnimationFrame(id);
  }, [state.memoriesNight]);

  const handleAdd = (moment) => {
    const next = { ..._readMoments() };
    next[moment.night] = [...(next[moment.night] || []), moment];
    _writeMoments(next);
    setAll(next);
    setAdding(null);
  };

  // Auto-import multiple photos at once. For each file we read EXIF, ask the
  // matcher which artist+night it belongs to, compress + save to IndexedDB,
  // and write a moment. Photos with no EXIF date land in a fallback night
  // and surface a RETAG chip so the user can fix them.
  const handleBatchPick = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = ""; // allow re-pick of same files
    // Web analytics (analytics.js): the photo picker is the web's scan.
    if (files.length) window.plurskyTrack?.("photo_scan_started", { festival_id: window.FESTIVAL_CONFIG?.id || null, files: files.length, mode: "pick" });
    return processImportedFiles(files);
  };

  // The actual ingest loop. Pulled out of handleBatchPick so the native
  // @capacitor/camera picker can feed it File objects directly without
  // going through a hidden <input>.
  const _fileFingerprint = async (file) => {
    try {
      const slice = file.slice(0, 2048);
      const buf = await slice.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let h = 0x811c9dc5;
      for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193); }
      return `${(h >>> 0).toString(36)}_${file.size}_${file.name.replace(/[^a-zA-Z0-9.]/g, "")}`;
    } catch { return null; }
  };

  // opts.reviewAcc (Scan my weekend): an array shared across chunks, so the
  // review after each chunk lists everything the scan has landed so far
  // rather than only the latest chunk. Returns the settled results.
  // opts.nativePicker (PHPicker): files are native {path, mimeType} items,
  // read one at a time inside the loop; a row that failed while READING
  // carries unreadable: true.
  const processImportedFiles = async (files, opts = {}) => {
    const nativePicker = !!opts.nativePicker;
    if (files.length === 0) {
      window.plurskyToast?.("No photos received — pick a few at a time; if they're in iCloud, open them in Photos first so they download.");
      return [];
    }
    const results = [];
    setBatch({ total: files.length, done: 0, results });
    const savedIds = state.saved || [];
    // Every festival's attendance: the matcher keeps only ids its photo's own
    // festival bills (ids are unique per festival), so an EDC photo imported
    // while ACL is on screen still gets its EDC attended sets.
    const attendedIds = _allFestivalAttendedIds();
    const current = { ..._readMoments() };
    _importLog("batch_start", { files: files.length, active: window.FESTIVAL_CONFIG?.id || null, saved: savedIds.length, attended: attendedIds.length });

    // Content key → the moments that share it: candidates, not verdicts.
    const existingContent = new Map();
    const addCandidate = (ck, m) => { if (ck) existingContent.set(ck, [...(existingContent.get(ck) || []), m]); };
    for (const moments of Object.values(current)) {
      for (const m of moments) { if (m._fingerprint) addCandidate(_fingerprintContentKey(m._fingerprint), m); }
    }
    // Fallback target night when we can't infer one from EXIF: prefer the
    // current festival day, then yesterday (post-midnight shoot earlier in
    // the morning), else the first festival night. Better to import every
    // photo into SOME night so the user can re-tag than silently skip.
    const allNights = Object.keys(window.FESTIVAL_CONFIG?.dayDates || {}).map(Number).sort((a, b) => a - b);
    const fallbackNight = (window.NOW?.day && allNights.includes(window.NOW.day))
      ? window.NOW.day
      : (allNights[allNights.length - 1] || 1);
    let skippedDupes = 0;
    for (let i = 0; i < files.length; i++) {
      let f = files[i];
      // True only while the native item is being READ. A failure after the
      // read (an IndexedDB save hitting a full disk) is not "unreadable" and
      // must not get the iCloud banner.
      let reading = false;
      try {
        // PHPicker returns paths, not media blobs. Fetch just this item, write
        // it to IndexedDB, then advance. Twenty 200 MB files must not become
        // twenty simultaneous Blob/File objects in the WebView heap.
        if (nativePicker) {
          reading = true;
          const item = f;
          const src = item.path ? (window.Capacitor?.convertFileSrc?.(item.path) || item.path) : null;
          if (!src) throw new Error("No readable file path");
          const isVideo = /^video\//.test(item.mimeType || "") || /\.(mov|mp4|m4v)$/i.test(item.name || "");
          if (isVideo && item.size > _MAX_VIDEO_BYTES) throw new Error("Video exceeds 200 MB cap");
          const response = await fetch(src);
          if (!response.ok) throw new Error(`Media read failed (${response.status})`);
          const blob = await response.blob();
          if (!blob.size) throw new Error("Empty or unavailable iCloud media");
          if (isVideo && blob.size > _MAX_VIDEO_BYTES) throw new Error("Video exceeds 200 MB cap");
          const type = item.mimeType || blob.type || (isVideo ? "video/mp4" : "image/jpeg");
          if (!/^(image|video)\//.test(type)) throw new Error("Unsupported media type");
          f = new File([blob], item.name || `pick-${i}.${isVideo ? "mp4" : "jpg"}`, {
            type, lastModified: item.modifiedAt || Date.now(),
          });
          if (isVideo && item.path) Object.defineProperty(f, "nativePath", { value: item.path });
          reading = false;
        }
        const fp = await _fileFingerprint(f);
        const ck = _fingerprintContentKey(fp);
        const fileSha = /^image\//.test(f.type || "") ? await _blobSha256Hex(f).catch(() => null) : null;
        let isDupe = false;
        for (const cand of (ck && existingContent.get(ck)) || []) {
          if (await _confirmSameMedia(cand, f, fileSha)) { isDupe = true; break; }
        }
        if (isDupe) {
          skippedDupes++;
          results.push({ name: f.name, night: null, artistId: null, skipped: "duplicate" });
          _importLog("file_duplicate", { i, name: f.name });
          setBatch({ total: files.length, done: i + 1, results: results.slice() });
          continue;
        }
        // A file from Scan my weekend carries the photo library's own
        // capture instant and GPS fix. Those beat anything EXIF could say
        // (a real UTC time, no timezone guess, accuracy included), so the
        // EXIF read is skipped for it entirely.
        const pk = f.photoKitMeta || null;
        const exif = pk ? null : await _parseExifMeta(f).catch(() => null);
        const baseMeta = pk ? { ...pk, takenAtSource: "photokit" } : _metaFromFile(f, exif);
        const recovered = _recoverVideoMetaFromArchive(f, fp, baseMeta);
        const meta = recovered?.meta || baseMeta;
        // A past-edition scan names its edition (opts.ds); everything else
        // resolves the festival from the capture time, as before.
        const matched = meta?.date ? _matchArtistForPhoto(meta, savedIds, attendedIds, opts.ds || undefined) : { artistId: null, night: null, reason: "no_date" };
        // v141: never skip — if EXIF/lastModified didn't pick a night, drop
        // into the current festival night untagged. User can re-tag from
        // the moment card later or delete if it doesn't belong.
        const night = matched.night || fallbackNight;
        // Why was this tag picked? Surface it on the moment so the card can
        // show "TAGGED FROM EXIF" vs "FALLBACK — RETAG", and so we can debug
        // import failures from the UI alone.
        const hadExifDate = !!exif?.date;
        const hadFileTime = meta?.takenAtSource === "file-lastModified";
        const hadTrustedMeta = !!meta?.date && meta.takenAtSource !== "file-lastModified" && meta.takenAtSource !== "none";
        const tagSource =
          recovered ? "archive-recovered" :
          matched.reason === "stage_time_proximity" ? "stage-neighbor" :
          matched.reason === "off_stage"  ? "off_stage" :
          matched.reason === "off_venue"  ? "off_venue" :
          matched.artistId && hadExifDate ? "exif" :
          matched.artistId && /^video-/.test(meta?.takenAtSource || "") ? "video-metadata" :
          matched.artistId && hadTrustedMeta ? meta.takenAtSource :
          matched.artistId && hadFileTime ? "filetime" :
          matched.night    && hadExifDate ? "exif-night-only" :
          matched.night    && /^video-/.test(meta?.takenAtSource || "") ? "video-night-only" :
          matched.night    && hadTrustedMeta ? `${meta.takenAtSource}-night-only` :
          matched.night    && hadFileTime ? "filetime-night-only" :
          "fallback";
        const out = await _processMomentMedia(f);
        const id = `m_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
        const photoId = `p_${id}`;
        await _putPhoto(photoId, out.blob);
        // Poster frame for videos. Derived, so it is never cloud-backed and
        // never restored — a device that loses it regenerates it on view.
        let posterId = null;
        if (out.poster) {
          posterId = _posterKey(id);
          try { await _putPhoto(posterId, out.poster); } catch { posterId = null; }
        }
        const moment = {
          id, night, text: "", artistId: matched.artistId, photoId,
          posterId,
          kind: out.kind,
          duration: out.duration ?? null,
          createdAt: Date.now(),
          // matched.localDate is meta.date re-derived against the festival the
          // photo actually belongs to. For images the two are identical; for a
          // video imported while a DIFFERENT festival is active it is the fix —
          // the parse-time value used the on-screen festival's offset.
          takenAt: _momentDatePartsToTakenAt(matched?.localDate || meta?.date),
          takenAtSource: meta?.takenAtSource || "none",
          locationSource: meta?.locationSource || ((meta?.lat != null && meta?.lng != null) ? "gps" : "none"),
          importedAt: new Date().toISOString(),
          needsRetag: out.kind === "video" && !recovered && (!meta?.takenAtSource || meta.takenAtSource === "file-lastModified" || meta.takenAtSource === "none"),
          autoTagged: !!(matched.artistId || recovered?.moment?.artistId),
          tagSource,
          nativePath: out.kind === "video" ? (f.nativePath || null) : null,
          // Low-confidence auto-tag: 2+ sets overlap this timestamp and GPS
          // couldn't separate them. Keep the best guess but flag it so the
          // card surfaces a prominent "fix tag" chip instead of looking sure.
          tagAmbiguous: !!(matched.artistId && matched.ambiguous),
          // Build 39: WHY the set was picked, kept apart from tagSource (which
          // says where the capture time came from). A saved set + time alone
          // is a suggestion: it stays in the review list until someone checks
          // it, so "all answered" can never be claimed for a guess.
          matchReason: matched.reason || null,
          matchEvidence: matched.evidence || null,
          tagSuggested: !!(matched.artistId && matched.suggested),
          // SPEC-179: every act that could be this clip when the matcher would
          // not choose (several playing, no trusted fix) or chose with doubt.
          // The fix-it list offers these first.
          tagAlternatives: Array.isArray(matched.alternatives) && matched.alternatives.length ? matched.alternatives.slice(0, 12) : null,
          // Which anchor class decided this tag: "crowd" (measured) or
          // "poster" (derived from the map art, known-skewed). null when GPS
          // played no part. Kept on the record so a later re-tag pass can find
          // every poster-decided moment once real anchors land for its stage.
          anchorSource: matched.anchorSource || null,
          // GPSHPositioningError in metres, and whether it was coarse enough
          // that stage-level discrimination was refused. Kept on the record so
          // "why is this untagged" is answerable from the moment alone.
          gpsAccM: meta?.acc != null ? Math.round(meta.acc) : null,
          gpsRejected: !!matched.gpsRejected,
          // The capture time matched the file's mtime — this night is a guess
          // dressed as a fact until something confirms it. Song recovery below
          // is the first remedy; the flag ships regardless, because roughly
          // half of real clips never identify.
          dateUnverified: !!meta?.dateUnverified,
          dateUnverifiedDeltaS: meta?.dateUnverifiedDeltaS ?? null,
          // Compass heading at capture. Nothing reads it yet — it is the input
          // for triangulating a real stage position from a future batch, and
          // it can only ever be captured at import.
          heading: meta?.heading != null ? Math.round(meta.heading) : null,
          headingRef: meta?.headingRef || null,
          // v235: the festival the photo was TAKEN at, resolved from its
          // timestamp + GPS — not whichever festival is on screen. Stamping
          // the active one mis-filed every cross-festival import permanently:
          // _activeMoments() hides a moment whose festivalId isn't current,
          // so the photo vanished and switching festivals never brought it
          // back. Falls back to the active festival when nothing resolved.
          festivalId: matched.festivalId || window.FESTIVAL_CONFIG?.id || null,
          // WHO wrote festivalId, stored beside it. tagSource says how the
          // ARTIST was found, never who stamped the festival, so it cannot
          // stand in for this. Only "active-fallback" may later be corrected
          // automatically (_reconcileFestivalStamps).
          festivalStampSource: matched.festivalId ? "capture-time" : "active-fallback",
          parsedGps: meta?.lat != null && meta?.lng != null ? { lat: meta.lat, lng: meta.lng } : null,
          location: matched.location || null,
          hasGps: !!(meta?.lat != null && meta?.lng != null),
          fileType: f.type || null,
          _fingerprint: fp || null,
          _contentSha256: fileSha || null,
        };
        // A past-edition scan stamps the edition its library scan matched
        // (on site + in that edition's set hours). No live festival can claim
        // a past capture time, so _reconcileFestivalStamps must leave it alone
        // rather than flag it "no-claimant". Only a resolved edition qualifies:
        // an unresolved one keeps "active-fallback" above.
        if (opts.ds?.config?.historical && matched.festivalId) moment.festivalStampSource = "past-edition";
        if (recovered?.moment?.artistId && !moment.artistId) moment.artistId = recovered.moment.artistId;
        addCandidate(ck, moment);
        current[night] = [...(current[night] || []), moment];
        results.push({ name: f.name, fileIndex: i, momentId: id, night, artistId: matched.artistId, fallback: !matched.night, tagSource, festivalId: moment.festivalId });
        _importLog("file", {
          i, name: f.name, type: f.type || null, kind: out.kind,
          takenAtSource: meta?.takenAtSource || "none", exifDate: hadExifDate,
          dateUnverified: !!meta?.dateUnverified, gps: moment.hasGps, gpsAccM: moment.gpsAccM,
          gpsRejected: moment.gpsRejected, festivalId: moment.festivalId,
          resolvedBy: matched.resolvedBy || null, stamp: moment.festivalStampSource,
          night, nightFromCapture: !!matched.night, artistId: moment.artistId || null,
          reason: matched.reason || null, tagSource, ambiguous: moment.tagAmbiguous,
          anchorSource: moment.anchorSource, recovered: !!recovered,
        });
        // Persist + refresh after EACH file so a mid-batch Safari crash/OOM
        // (common on large iOS selections that include videos / iCloud photos)
        // keeps what's already imported and the grid fills in live — instead
        // of buffering everything in memory and losing it all if the tab dies
        // before the loop finishes. Photo blobs live in IndexedDB, so this
        // only re-serializes lightweight moment metadata each pass.
        _writeMoments(current);
        setAll({ ...current });
      } catch (err) {
        // A failure after the moment row lands (for example, a storage/UI
        // refresh failure) must not count the same file as both imported and
        // failed. The landed result is the durable outcome.
        if (!results.some(r => r.fileIndex === i && r.momentId)) {
          const name = f?.name || `item ${i + 1}`;
          const unreadable = reading && !(err?.message || "").includes("200 MB");
          results.push({ name, fileIndex: i, night: null, artistId: null, err: err?.message || "failed", ...(unreadable ? { unreadable: true } : {}) });
        }
        _importLog("file_failed", { i, name: f?.name ?? null, type: f?.type || f?.mimeType || null, size: f?.size ?? null, error: String(err?.message || err), stack: String(err?.stack || "").split("\n").slice(0, 3).join(" | ") });
      }
      setBatch({ total: files.length, done: i + 1, results: results.slice() });
    }
    _writeMoments(current);
    setAll({ ...current });
    // Freeze one settled snapshot before any toast/review rendering. A file can
    // land, then a later UI/storage bookkeeping step can throw; in that case
    // the persisted moment is the result that matters and must never be
    // contradicted by a zero-success toast assembled from a later error row.
    const settledResults = results.map(r => Object.freeze({ ...r }));
    const landed = settledResults.filter(r => r.momentId);
    const failedResults = settledResults.filter(r => r.err);
    const duplicateResults = settledResults.filter(r => r.skipped === "duplicate");
    _importLog("batch_end", {
      files: files.length, landed: landed.length, failed: failedResults.length, duplicates: duplicateResults.length,
      tagged: landed.filter(r => r.artistId).length, fallbackNight: landed.filter(r => r.fallback).length,
      byFestival: landed.reduce((m, r) => (m[r.festivalId || "none"] = (m[r.festivalId || "none"] || 0) + 1, m), {}),
    });
    // Never fail silently: if nothing landed, say why out loud.
    // ...and never file silently either. A cross-festival import is now
    // stamped correctly, which means it is CORRECTLY not visible on this
    // festival's page — indistinguishable from "the import failed" unless we
    // say where the files went. (v235)
    const activeFid = window.FESTIVAL_CONFIG?.id || null;
    const elsewhere = landed.filter(r => r.festivalId && r.festivalId !== activeFid);
    // A past-edition scan reports where its photos went on its own card.
    if (elsewhere.length && !opts.ds?.config?.historical) {
      const byFest = {};
      for (const r of elsewhere) byFest[r.festivalId] = (byFest[r.festivalId] || 0) + 1;
      const label = (id) => window._DATA_SETS?.[id]?.config?.shortName
                         || window._DATA_SETS?.[id]?.config?.name || id;
      const parts = Object.keys(byFest).map(id => `${byFest[id]} to ${label(id)}`);
      window.plurskyToast?.(`Filed by capture date — ${parts.join(", ")}. Switch festivals to see them.`);
    }
    // A past-edition scan reports on its own card and its photos live on the
    // edition's page. The live summary banner and review sheet below read the
    // ACTIVE festival's lineup and nights, so they would call every past
    // photo "No set matched" under the wrong weekday. Skip both.
    if (opts.ds?.config?.historical) {
      setBatch(null);
      return settledResults;
    }
    if (landed.length === 0) {
      const failed = failedResults.length;
      const dupes  = duplicateResults.length;
      if (dupes && !failed) window.plurskyToast?.(`Already imported — ${dupes} duplicate${dupes === 1 ? "" : "s"} skipped`);
      else window.plurskyToast?.(`Couldn't import ${failed} file${failed === 1 ? "" : "s"} — try a few at a time${failed ? ` · ${failedResults[0]?.err || "failed"}` : ""}`);
    } else if (failedResults.length) {
      window.plurskyToast?.(`Imported ${landed.length} · ${failedResults.length} failed`);
    }
    // Show the mapping while the import is still fresh. A banner that only
    // reports a score cannot tell you WHICH clip went to the wrong set, and
    // by the time you scroll the wall to find out you no longer remember what
    // you imported.
    if (Array.isArray(opts.reviewAcc)) {
      opts.reviewAcc.push(...landed);
      if (opts.reviewAcc.length) setReview(opts.reviewAcc.slice());
    } else if (landed.length) setReview(landed);
    // Auto-dismiss summary banner after 6s if user doesn't tap it
    setTimeout(() => setBatch(b => (b && b.done === b.total ? null : b)), 6000);
    return settledResults;
  };

  // Deletes one piece of MEDIA: the record the user is looking at and every
  // duplicate record of the same media. The library shows one tile per media
  // identity, so deleting only the canonical record would promote a hidden
  // duplicate into the same slot — or, since duplicates can share one stored
  // blob, leave it pointing at a photo that was just removed.
  // Confirmation is the caller's (the lightbox's two-tap button).
  const deleteMomentMedia = async (moment) => {
    const key = _mediaIdentity(moment);
    const cur = _readMoments();
    const gone = new Set();
    const blobs = new Set();
    const next = {};
    for (const n of Object.keys(cur)) {
      next[n] = (cur[n] || []).filter(m => {
        const hit = m && (m.id === moment.id || (key && _mediaIdentity(m) === key));
        if (hit) { gone.add(m.id); if (m.photoId) blobs.add(m.photoId); }
        return !hit;
      });
    }
    for (const b of blobs) { try { await _deletePhoto(b); } catch {} }
    // Tombstone before the write, so the push it schedules carries the
    // deletion to the cloud and other devices (supabase.jsx, board M27).
    try { window.sbMarkMomentsRemoved?.([...gone]); } catch {}
    _writeMoments(next);
    setAll(next);
    try { window.dispatchEvent(new CustomEvent("plursky-moments-change")); } catch {}
    return gone;
  };

  const handleDelete = async (moment) => {
    if (!window.confirm("Delete this moment?")) return;
    if (moment.photoId) { try { await _deletePhoto(moment.photoId); } catch {} }
    const next = { ..._readMoments() };
    for (const n of Object.keys(next)) {
      next[n] = (next[n] || []).filter(m => m.id !== moment.id);
    }
    try { window.sbMarkMomentsRemoved?.([moment.id]); } catch {}
    _writeMoments(next);
    setAll(next);
  };

  // Route the import button through the native @capawesome/capacitor-file-picker
  // PHPicker when (a) we're inside the iOS Capacitor shell AND (b) the
  // __USE_NATIVE_PICKER__ flag is on. `pickMedia` returns BOTH photos and
  // videos from one native sheet (Camera.pickImages was photos-only — the
  // reason videos couldn't be imported on the native build).
  //
  // skipTranscoding:false is load-bearing: iOS then transcodes HEIC photos
  // to JPEG, which keeps EXIF DateTimeOriginal in a form _parseExifMeta can
  // read (it bails on non-JPEG). That preserves time-based auto-tagging —
  // the whole point of the native picker. Videos come through as-is/MP4 and
  // get stored raw by _processMomentMedia.
  //
  // PHPicker is out-of-process, so it needs NO NSPhotoLibraryUsageDescription
  // and triggers no permission prompt. GPS is stripped by PHPicker unless the
  // user grants full library access in iOS Settings — same as before.
  // ── Picker capability states (v341) ──────────────────────────────────────
  // THE BUG THIS REPLACES: pickViaNative returned `null` for four different
  // situations — not native, flag off, plugin missing, and an EXCEPTION — and
  // the caller treated all four the same by clicking the hidden web input. On
  // a native WebView where that input does nothing, a failed import was a
  // button that silently did nothing at all. An error was also indistinguishable
  // from a cancel, so a real failure looked like the user changing their mind.
  //
  // The states, each of which the UI can now say out loud:
  //   picked      — files came back
  //   cancelled   — the sheet opened and the user backed out. A NO-OP.
  //   unsupported — no native picker here; the web input is the correct path
  //   nopicker    — native, but the picking plugin is absent. No dead fallback.
  //   error       — the call threw. NOT a cancel.
  //   nofile      — the sheet returned entries but none could be read
  //   unreadable  — some entries could not be read (iCloud not downloaded,
  //                 read failure, unsupported type). Reported, not swallowed.
  const [pickerState, setPickerState] = React.useState(null); // null | { status, detail }
  const _pickerCapability = () => {
    const cap = window.Capacitor;
    const isNative = !!cap?.isNativePlatform?.();
    if (!isNative || !window.__USE_NATIVE_PICKER__) return { native: false, plugin: false };
    return { native: true, plugin: !!cap.Plugins?.FilePicker?.pickMedia };
  };
  // Is there a working picker at all? On web the hidden <input> is one. On a
  // native build it is the FilePicker plugin — and if that is missing, there
  // is no fallback that does anything, so the UI must not offer the action.
  // A confirmed "nopicker" from an actual attempt outranks the capability
  // probe, because a probe can be right about the plugin and wrong about the
  // WebView that has to open it.
  //
  // Declared AFTER _pickerCapability on purpose: useMemo runs its factory
  // during this statement, so reading a `const` declared below it would be a
  // temporal-dead-zone ReferenceError at first render, not a lint nit.
  const pickerAvailable = React.useMemo(() => {
    if (pickerState && pickerState.status === "nopicker") return false;
    const c = _pickerCapability();
    return !c.native || c.plugin;
  }, [pickerState]);
  const pickViaNative = async () => {
    const cap = window.Capacitor;
    const capab = _pickerCapability();
    // Not a native build (or the flag is off): the web <input> IS the picker.
    if (!capab.native) return { status: "unsupported" };
    // Native, but the plugin that does the picking is not installed. The web
    // input is not a working fallback here, so say so instead of no-opping.
    if (!capab.plugin) return { status: "nopicker" };
    const FilePicker = cap.Plugins.FilePicker;
    try {
      const result = await FilePicker.pickMedia({ skipTranscoding: false, limit: 50, readData: false });
      const files = result?.files || [];
      // An empty selection is the user cancelling. Nothing to report.
      if (files.length === 0) return { status: "cancelled" };
      // Do not fetch here: the ingest loop resolves one path at a time.
      // The picker may select 50 clips of up to 200 MB each.
      return { status: "picked", files };
    } catch (err) {
      // FilePicker 6.2.0 rejects a dismissed sheet; that is the user backing
      // out, not a failure (build 39, the orange card after a cancel).
      if (_pickerErrorIsCancel(err)) return { status: "cancelled" };
      console.warn('[memories] native pickMedia failed', err);
      // An exception is an ERROR, never a cancel and never a silent web
      // fallback: on a native build that fallback does nothing visible.
      return { status: "error", error: String(err && err.message || err) };
    }
  };

  const handlePickClick = async () => {
    setPickerState(null);
    const res = await pickViaNative();
    if (res.status === "picked") {
      const settled = (await processImportedFiles(res.files, { nativePicker: true })) || [];
      const unreadable = settled.filter(r => r.unreadable).map(r => ({ name: r.name, why: "unreadable" }));
      if (unreadable.length) {
        setPickerState({ status: settled.some(r => r.momentId) ? "unreadable" : "nofile", detail: unreadable });
      }
      return;
    }
    if (res.status === "unsupported") {
      // The web <input> is the real picker on this platform.
      const el = batchInputRef.current;
      if (el && typeof el.click === "function") el.click();
      else setPickerState({ status: "nopicker" });
      return;
    }
    // cancelled is a deliberate no-op: no message, no state change.
    if (res.status === "cancelled") return;
    setPickerState({ status: res.status, detail: res.unreadable || res.error || null });
  };

  // ── Scan my weekend (v513) ───────────────────────────────────────────────
  // One tap finds every photo and video from the festival's nights in the
  // library, with no picking, no 50-item cap, and GPS intact (PHPicker strips
  // it without full access). The PhotoScan plugin lists assets and writes
  // them out one at a time; which nights to ask for, what to keep and how
  // each is tagged all live in photo-tag.jsx (_scanQueryRanges,
  // _scanPickAssets, _photoKitAssetMeta). Import runs in chunks so a weekend
  // of video never sits in memory at once, and each chunk persists before
  // the next starts. A library id is remembered only once its import landed,
  // so a second scan picks up exactly what the first missed.
  const [scan, setScan] = React.useState(null); // null | { phase, ... }
  const [diagNote, setDiagNote] = React.useState(null); // build 39: last "Share scan diagnostic" outcome
  const scanAvailable = !!(window.Capacitor?.isNativePlatform?.()
    && window.Capacitor?.Plugins?.PhotoScan?.scan
    && window.FESTIVAL_CONFIG?.dayDates);
  const _scanExportFile = async (PS, asset, cfg) => {
    const meta = _photoKitAssetMeta(asset, cfg);
    if (!meta) return null;
    try {
      const ex = await PS.export({ id: asset.id });
      if (!ex?.path) return null;
      const cap = window.Capacitor;
      const src = cap.convertFileSrc ? cap.convertFileSrc(ex.path) : ex.path;
      const blob = await fetch(src).then(r => r.blob());
      if (!blob || !blob.size) return null;
      const isVideo = asset.mediaType === "video";
      const type = ex.mimeType || blob.type || (isVideo ? "video/quicktime" : "image/jpeg");
      const file = new File([blob], ex.name || `scan-${Number(asset.createdMs)}.${isVideo ? "mov" : "jpg"}`,
        { type, lastModified: Number(asset.createdMs) });
      const tag = (k, v) => { try { Object.defineProperty(file, k, { value: v }); } catch { file[k] = v; } };
      tag("photoKitMeta", meta);
      tag("_scanPath", ex.path);
      if (isVideo) tag("nativePath", ex.path);
      return file;
    } catch (err) {
      console.warn("[memories] scan export failed", err);
      return null;
    }
  };
  const handleScanWeekend = async () => {
    const PS = window.Capacitor?.Plugins?.PhotoScan;
    const cfg = window.FESTIVAL_CONFIG;
    if (!PS || !cfg?.dayDates) return;
    if ((batch && batch.done < batch.total) || (scan && ["access", "scanning", "importing"].includes(scan.phase))) return;
    setScan({ phase: "access" });
    try { _scanDiagLog("scan-start"); } catch {}
    try {
      const access = await PS.requestAccess();
      const limited = access?.status === "limited";
      if (access?.status !== "authorized" && !limited) { setScan({ phase: "denied" }); return; }
      setScan({ phase: "scanning" });
      const assets = [];
      for (const r of _scanQueryRanges(cfg)) {
        const res = await PS.scan({ startMs: r.startMs, endMs: r.endMs });
        assets.push(...(res?.assets || []));
      }
      const { keep, already, outsideSets, untimedNights } = _scanPickAssets(assets, cfg, _scanSeenRead());
      const skipped = { outsideSets, untimedNights };
      if (!keep.length) { setScan({ phase: "none", already, limited, ...skipped }); return; }
      const reviewAcc = [];
      const chunks = _scanChunks(keep);
      let imported = 0, unreadable = 0, done = 0;
      for (const chunk of chunks) {
        setScan({ phase: "importing", done, total: keep.length });
        done += chunk.length;
        const files = [], fileAssets = [];
        for (const a of chunk) {
          const f = await _scanExportFile(PS, a, cfg);
          if (f) { files.push(f); fileAssets.push(a); } else unreadable++;
        }
        if (!files.length) continue;
        const results = (await processImportedFiles(files, { reviewAcc })) || [];
        const failed = new Set(results.filter(r => r.err).map(r => r.fileIndex));
        _scanSeenAdd(fileAssets.filter((_, k) => !failed.has(k)).map(a => a.id));
        imported += results.filter(r => r.momentId).length;
        unreadable += failed.size;
        // A photo is in IndexedDB now, so its export file is dead weight. A
        // video's file stays: song recognition reads it from nativePath.
        for (const f of files) if (!/^video\//.test(f.type)) PS.discard?.({ path: f._scanPath })?.catch?.(() => {});
      }
      setScan({ phase: "done", imported, unreadable, already, limited, ...skipped });
    } catch (err) {
      console.warn("[memories] scan failed", err);
      setScan({ phase: "error" });
    } finally {
      try { _scanDiagLog("scan-end"); } catch {}
    }
  };
  // ── Scan past festivals (2026-11-07) ─────────────────────────────────────
  // Jake: "the photo video scan can do any festival in the past if in users
  // photo gallery and if in our catalog". Every Past Festivals edition is
  // asked of the library the way a live festival's nights are, but only a
  // photo with a fix on that festival's own site is kept (_histAssetOnSite),
  // and the rest of the pipeline is the live scan's: that edition's set
  // hours, the matcher on its printed sets, chunked import, the seen-id list.
  // Each moment is stamped with the edition id, so it stays off the live
  // festival's screens and shows on the edition's Past Festivals page.
  const [pastScan, setPastScan] = React.useState(null);
  const _scanBusy = (st) => !!st && ["access", "scanning", "importing"].includes(st.phase);
  const handleScanPast = async () => {
    const PS = window.Capacitor?.Plugins?.PhotoScan;
    if (!PS?.scan) return;
    if ((batch && batch.done < batch.total) || _scanBusy(scan) || _scanBusy(pastScan)) return;
    setPastScan({ phase: "access" });
    try {
      // The first-run scan step already asked for access and looked through
      // the library; take what it found instead of asking twice.
      const handed = _pastScanHandoffTake();
      let limited, found, already, years;
      if (handed) {
        ({ limited, found, already, years } = handed);
      } else {
        const access = await PS.requestAccess();
        limited = access?.status === "limited";
        if (access?.status !== "authorized" && !limited) { setPastScan({ phase: "denied" }); return; }
        setPastScan({ phase: "scanning" });
        // The library index and the festival-year calendar; either alone still
        // scans what it knows, and neither means there is nothing to look for.
        ({ found, already, years } = await _pastScanFind(PS,
          (checked, n) => setPastScan({ phase: "scanning", checked, years: n })));
      }
      const total = found.reduce((n, f) => n + f.keep.length, 0);
      if (!total) { setPastScan({ phase: "none", already, limited, editions: years }); return; }
      let imported = 0, unreadable = 0, done = 0;
      const byEdition = [];
      for (const f of found) {
        let got = 0;
        for (const chunk of _scanChunks(f.keep)) {
          setPastScan({ phase: "importing", done, total });
          done += chunk.length;
          const files = [], fileAssets = [];
          for (const a of chunk) {
            const file = await _scanExportFile(PS, a, f.t.cfg);
            if (file) { files.push(file); fileAssets.push(a); } else unreadable++;
          }
          if (!files.length) continue;
          const results = (await processImportedFiles(files, { ds: f.ds })) || [];
          const failed = new Set(results.filter(r => r.err).map(r => r.fileIndex));
          _scanSeenAdd(fileAssets.filter((_, k) => !failed.has(k)).map(a => a.id));
          const n = results.filter(r => r.momentId).length;
          got += n; imported += n; unreadable += failed.size;
          for (const file of files) if (!/^video\//.test(file.type)) PS.discard?.({ path: file._scanPath })?.catch?.(() => {});
        }
        if (got) byEdition.push({ id: f.t.entry.id, name: f.t.entry.name, count: got });
      }
      setPastScan({ phase: "done", imported, unreadable, already, limited, byEdition });
    } catch (err) {
      console.warn("[memories] past scan failed", err);
      setPastScan({ phase: "error" });
    }
  };
  // Arriving from the first-run scan step with something found: import it
  // now, on the card the user can watch.
  // The screen may already be open underneath it, so it also listens.
  const scanPastRef = React.useRef(handleScanPast);
  scanPastRef.current = handleScanPast;
  React.useEffect(() => {
    const onHandoff = () => { if (window._pastScanHandoff) scanPastRef.current(); };
    onHandoff();
    window.addEventListener("plursky:past-scan-handoff", onHandoff);
    return () => window.removeEventListener("plursky:past-scan-handoff", onHandoff);
  }, []);
  const _pastScanMessage = (st) => {
    if (!st) return null;
    const limitedNote = st.limited ? "Plursky can see only the photos you shared with it; allow full access in Settings to scan the rest." : "";
    const alreadyNote = st.already ? `${st.already} ${st.already === 1 ? "was" : "were"} already imported.` : "";
    if (st.phase === "access" || st.phase === "scanning") return { busy: true, title: "Looking for photos from past festivals…",
      body: st.years ? `Checked ${st.checked} of ${st.years} festival years since 2010.` : null };
    if (st.phase === "importing") return { busy: true, title: `Importing ${st.done} of ${st.total}…` };
    if (st.phase === "denied") return { tone: "warn", title: "Plursky can’t see your photos", body: "Turn on photo access in Settings, Plursky, Photos, then scan again." };
    if (st.phase === "error") return { tone: "warn", title: "Couldn’t finish the scan", body: "Anything already imported is saved. Past festivals need a connection the first time; scan again to pick up the rest.", retry: true };
    if (st.phase === "none") return {
      title: "No new photos from past festivals",
      body: [alreadyNote || "Nothing in your library was taken on a past festival’s grounds while it was on.", limitedNote].filter(Boolean).join(" "),
    };
    if (st.phase === "done") return {
      title: `Imported ${st.imported} from past festivals`,
      body: [st.unreadable ? `${st.unreadable} couldn’t be read; they may still be downloading from iCloud, so scan again later.` : "", alreadyNote, limitedNote].filter(Boolean).join(" ") || null,
      editions: st.byEdition || [],
      retry: !!st.unreadable,
    };
    return null;
  };
  const _scanMessage = (st) => {
    if (!st) return null;
    const fest = window.FESTIVAL_CONFIG?.shortName || window.FESTIVAL_CONFIG?.name || "the festival";
    const limitedNote = st.limited ? " Plursky can see only the photos you shared with it; allow full access in Settings to scan the rest." : "";
    // Build 39: Scan keeps only each night's set hours (first set − 15 min to
    // last set + 15 min). Say how many it left alone, and why; none of them
    // were imported or marked as seen.
    const skipNote = [
      st.outsideSets ? `${st.outsideSets} taken outside set times ${st.outsideSets === 1 ? "was" : "were"} left out.` : "",
    ].filter(Boolean).join(" ");
    // Jake 2026-11-05: a night with no set times is scanned in full, and the
    // card says so on a line of its own, so it is never silently different.
    const untimedNote = st.untimedNights
      ? `${st.untimedNights} ${st.untimedNights === 1 ? "night has" : "nights have"} no set times, scanned in full.`
      : null;
    if (st.phase === "access" || st.phase === "scanning") return { busy: true, title: `Looking for photos from ${fest} nights…` };
    if (st.phase === "importing") return { busy: true, title: `Importing ${st.done} of ${st.total}…` };
    if (st.phase === "denied") return { tone: "warn", title: "Plursky can’t see your photos", body: "Turn on photo access in Settings, Plursky, Photos, then scan again." };
    if (st.phase === "error") return { tone: "warn", title: "Couldn’t finish the scan", body: "Anything already imported is saved. Scan again to pick up the rest.", retry: true };
    if (st.phase === "none") return {
      title: `No new photos from ${fest} set times`,
      body: [st.already ? `${st.already} ${st.already === 1 ? "was" : "were"} already imported.` : (skipNote ? "" : "Nothing in your library was taken during the festival’s set times."), skipNote, limitedNote.trim()].filter(Boolean).join(" "),
      note: untimedNote,
    };
    if (st.phase === "done") return {
      title: `Imported ${st.imported} from ${fest}`,
      body: [st.unreadable ? `${st.unreadable} couldn’t be read; they may still be downloading from iCloud, so scan again later.` : "", skipNote, limitedNote.trim()].filter(Boolean).join(" ") || null,
      retry: !!st.unreadable,
      note: untimedNote,
    };
    return null;
  };

  // What the user is told for each non-success picker state. `cancelled` is
  // absent on purpose — it has no message.
  const _pickerMessage = (st) => {
    if (!st) return null;
    if (st.status === "nopicker") return {
      tone: "warn",
      title: "Photo picking isn’t available on this build",
      body: "Import needs the media picker, which this install doesn’t have. Your existing moments, sets and recaps are unaffected.",
      retry: false,
    };
    if (st.status === "error") return {
      tone: "warn",
      title: "Couldn’t open your photos",
      body: "The picker returned an error. Nothing was imported.",
      retry: true,
    };
    if (st.status === "nofile") return {
      tone: "warn",
      title: "Nothing could be read",
      body: "The items you picked couldn’t be opened — they may still be downloading from iCloud. Nothing was imported.",
      retry: true,
    };
    if (st.status === "unreadable") {
      const n = (st.detail || []).length;
      const icloud = (st.detail || []).some(d => d.why === "unreadable");
      return {
        tone: "warn",
        title: `${n} ${n === 1 ? "item" : "items"} couldn’t be read`,
        body: icloud
          ? "They may still be downloading from iCloud, or aren’t a supported photo or video. Everything else was imported."
          : "They aren’t a supported photo or video. Everything else was imported.",
        retry: false,
      };
    }
    return null;
  };

  // In-place edit (e.g. retagging the artist on an auto-imported photo
  // that landed without a match). Re-reads from disk first so concurrent
  // batch imports don't get clobbered.
  const handleUpdate = (moment, patch) => {
    const next = { ..._readMoments() };
    for (const n of Object.keys(next)) {
      next[n] = (next[n] || []).map(m => m.id === moment.id ? { ...m, ...patch } : m);
    }
    _writeMoments(next);
    setAll(next);
  };

  // #228: Keep / Move on a Needs Review festival conflict. Re-reads from disk
  // first, like handleUpdate, and writes nothing when the action does not apply.
  const handleSettleFestival = (moment, action, targetId) => {
    const next = _settleFestivalReview(_readMoments(), moment.id, action, targetId);
    if (!next) return;
    _writeMoments(next);
    setAll(next);
    try { window.plurskyHaptic?.("LIGHT"); } catch {}
  };

  // 0.4: move a moment to the night its song proves. handleUpdate CANNOT do
  // this — the store is keyed by night, so it merges a patch inside whichever
  // bucket already holds the moment and setting `night` there would desync the
  // field from its array. Same remove-then-insert shape as the archive
  // recovery path below.
  const handleRecoverNight = (moment, rec) => {
    if (!moment || !rec || rec.night == null) return;
    const next = { ..._readMoments() };
    const to = String(rec.night);
    let found = null;
    for (const n of Object.keys(next)) {
      const arr = next[n] || [];
      const hit = arr.find(m => m.id === moment.id);
      if (!hit) continue;
      found = { ...hit, night: rec.night, artistId: rec.artistId,
                tagSource: "song-recovered", autoTagged: false,
                dateUnverified: false, needsRetag: false, tagAmbiguous: false, tagSuggested: false };
      next[n] = arr.filter(m => m.id !== moment.id);
    }
    if (!found) return;
    next[to] = [...(next[to] || []), found];
    _writeMoments(next);
    setAll(next);
    try { window.plurskyHaptic?.("MEDIUM"); } catch {}
    if (found.night != null && typeof markAttended === "function") {
      try { markAttended(found.night, found.artistId, "shazam"); } catch {}
    }
  };

  // Import review: one write for a whole selection, and a night change as a
  // remove-then-insert. Both go through _writeMoments, so cloud sync, recap,
  // trading cards, song-ID and the wall all read the retag.
  const handlePatchMany = (ids, patch) => {
    const next = _patchMoments(_readMoments(), ids, patch);
    _writeMoments(next);
    setAll(next);
  };
  const handleMoveNight = (id, night, patch) => {
    const next = _moveMoment(_readMoments(), id, night, patch);
    _writeMoments(next);
    setAll(next);
  };

  // ONE dedupe for the whole festival, shared by the header and every day, so
  // the three numbers on screen cannot disagree. The header used to count raw
  // RECORDS while the day summaries counted unique media and the landing card
  // counted unique media again: a duplicated import made the header say 12
  // over days that added up to 10.
  const library = React.useMemo(() => _dedupeLibrary(all), [all]);
  const dupsFor = React.useCallback(
    (id) => library.dupsByCanonical.get(id) || [], [library]);
  const totalCount = library.unique;
  const wallMoments = React.useMemo(
    () => Object.values(library.byNight).flatMap(arr => Array.isArray(arr) ? arr.filter(Boolean) : []),
    [library]);
  // Records this festival holds on a DECLARED GUESS (#213). They are drawn —
  // evicting them would be a second data-loss bug — but they are not counted
  // as things we know, and the header says how many are unconfirmed so the
  // two numbers add up to what is on screen.
  const unconfirmedCount = React.useMemo(() => Object.values(library.byNight)
    .reduce((n, arr) => n + (Array.isArray(arr) ? arr.filter(m => m && (m.festivalAttribution === "unresolved" || m.festivalReview)).length : 0), 0), [library]);
  const confirmedCount = Math.max(0, totalCount - unconfirmedCount);
  // Attended sets are library records too. The old empty state counted only
  // media, so "NO MOMENTS YET" could contradict the set cards below it.
  const [attendedTick, setAttendedTick] = React.useState(0);
  React.useEffect(() => {
    const bump = () => setAttendedTick(t => t + 1);
    window.addEventListener("plursky-attended-change", bump);
    return () => window.removeEventListener("plursky-attended-change", bump);
  }, []);
  const attendedTotal = React.useMemo(() => {
    try {
      return (typeof DAYS !== "undefined" ? DAYS : []).reduce((n, d) => {
        const s = typeof getAttendedForNight === "function" ? getAttendedForNight(d.n) : null;
        return n + (s && typeof s.size === "number" ? s.size : 0);
      }, 0);
    } catch { return 0; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attendedTick, totalCount]);

  // Two surfaces, not lenses (v341): LIBRARY is Memories — the organized
  // festival -> day -> set -> media hierarchy — and WALL is the separate
  // glanceable grid that owns artist/song/stage search. The choice persists
  // across navigations; users settle on one and resetting it every time they
  // came back from another tab was friction.
  const [view, setView] = React.useState(() => {
    try {
      // A navigation can ask for a lens: a Live Set Check-in has no photo, so
      // the WALL can't show it and its VIEW link opens TIMELINE.
      // A navigation may still ask for the old "night" lens name; it means
      // the organized library now.
      if (state.memoriesView === "night") return "library";
      if (state.memoriesView === "library" || state.memoriesView === "grid") return state.memoriesView;
      const v = localStorage.getItem("plursky_memories_view_v1");
      // v206: lenses simplified to GRID · STORY · NIGHT (the old 5-tab bar read
      // as cluttered). A persisted artist/stage selection falls back to NIGHT —
      // you still reach a single artist by tapping its group header.
      // v219: lenses collapsed to two modes — WALL (grid) · TIMELINE (night).
      // Legacy story/map/artist/stage all fold into TIMELINE: the per-night map
      // is inline now, and the whole-weekend reel is the "Relive your weekend"
      // hero at the top. Unknown/legacy → WALL (the calm default browse wall).
      // v341: Memories IS the organized library, so "library" is the default
      // and "night" (the old TIMELINE lens) maps onto it. WALL stays a real,
      // separate surface — the v2 spec keeps artist/song/stage search there —
      // it is just no longer what Memories opens on.
      if (v === "library" || v === "grid") return v;
      if (["night", "story", "map", "artist", "stage"].includes(v)) return "library";
    } catch {}
    return "library";
  });
  const [memQuery, setMemQuery] = React.useState(""); // grid search: artist/song/stage

  // ── Library view state, per festival (v341) ─────────────────────────────
  // Filter, day-collapse and scroll are remembered PER FESTIVAL, so returning
  // from General Home lands you where you were — and so two festivals never
  // share a scroll offset. Reading it never saves the festival.
  const _festKey = FESTIVAL_CONFIG && FESTIVAL_CONFIG.id;
  const _view0 = React.useMemo(() => {
    try { return typeof readFestivalView === "function" ? readFestivalView(_festKey) : {}; } catch { return {}; }
  }, [_festKey]);
  const [filter, setFilter] = React.useState(() =>
    (typeof _LIBRARY_FILTERS !== "undefined" && _LIBRARY_FILTERS.includes(_view0.filter)) ? _view0.filter : "all");
  const [collapsedDays, setCollapsedDays] = React.useState(() => new Set(Array.isArray(_view0.collapsed) ? _view0.collapsed : []));
  const scrollRef = React.useRef(null);
  // Any media that settles into `offline` announces itself; the library then
  // offers ONE explicit retry for all of them. Bumping mediaEpoch is used as a
  // React key below, which remounts the cards and re-runs every media hook.
  const [offlineMedia, setOfflineMedia] = React.useState(false);
  const [mediaEpoch, setMediaEpoch] = React.useState(0);
  React.useEffect(() => {
    const seen = () => setOfflineMedia(true);
    window.addEventListener("plursky-media-offline", seen);
    // A reconnect clears the banner; the hooks retry themselves on the same
    // event, so the banner must not outlive the condition it describes.
    const back = () => { setOfflineMedia(false); setMediaEpoch(e => e + 1); };
    window.addEventListener("online", back);
    return () => { window.removeEventListener("plursky-media-offline", seen); window.removeEventListener("online", back); };
  }, []);
  const retryMedia = React.useCallback(() => { setOfflineMedia(false); setMediaEpoch(e => e + 1); }, []);
  const toggleDay = React.useCallback((n) => {
    setCollapsedDays(prev => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n); else next.add(n);
      return next;
    });
  }, []);
  React.useEffect(() => {
    try { if (typeof writeFestivalView === "function") writeFestivalView(_festKey, { filter, collapsed: [...collapsedDays] }); } catch {}
  }, [_festKey, filter, collapsedDays]);
  // Scroll is restored once on mount and written back on a settled scroll.
  // Filter and collapse changes deliberately do NOT reset it: the v2 spec
  // requires the position to survive filter, collapse, load, failure, restore
  // and retag, and the only thing that legitimately moves it is the user.
  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const want = +(_view0.scroll || 0);
    if (want > 0) { try { el.scrollTop = want; } catch {} }
    let t = null;
    const onScroll = () => {
      if (t) return;
      t = setTimeout(() => {
        t = null;
        try { if (typeof writeFestivalView === "function") writeFestivalView(_festKey, { scroll: el.scrollTop }); } catch {}
      }, 250);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => { el.removeEventListener("scroll", onScroll); if (t) clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [_festKey]);
  // v219: TIMELINE defaults to pure relive. Attendance check-off + ADD MOMENT
  // (data-entry) hide behind MANAGE so they don't clutter the browse surface.
  const [manage, setManage] = React.useState(false);
  React.useEffect(() => {
    try { localStorage.setItem("plursky_memories_view_v1", view); } catch {}
  }, [view]);
  // The requested lens applies to this visit only.
  React.useEffect(() => { if (state.memoriesView) setState(s => ({ ...s, memoriesView: null })); }, []);
  // Flatten moments once for the artist/stage views.
  const allMoments = React.useMemo(() => {
    const out = [];
    for (const n of Object.keys(all)) {
      for (const m of (all[n] || [])) out.push(m);
    }
    return out;
  }, [all]);

  // Cloud-backup status (X/Y + bytes) + handler. Plus-gated media backup.
  // Free users tapping it open the paywall overlay.
  const [autoOn, setAutoOn] = React.useState(() => _autoBackupOn());
  const _autoBusy = React.useRef(false);
  // EVERY moment on the device, not the active festival's. The backup is
  // per-account against one global byte cap and _backupMyWeekend() already
  // walks the whole store — this counter was the only scoped part of it, so
  // the row read "3/3 · ALL SAFE" with 39 unbacked moments on disk, the
  // progress total was smaller than the upload it was measuring, and the
  // auto-backup gate below stopped catching up the rest for good once the
  // active festival was clean.
  const everyMoment = React.useMemo(
    () => Object.values(_accountMoments(rawAll) || {}).flatMap(a => Array.isArray(a) ? a : []),
    [rawAll]);
  const backupStat = React.useMemo(() => {
    let total = 0, done = 0, bytes = 0;
    for (const m of everyMoment) { if (!m.photoId) continue; total++; if (m.backedUp) { done++; bytes += (m.backedUpBytes || 0); } }
    return { total, done, bytes };
  }, [everyMoment]);
  // Still here from a deleted account, so not in this one's backup.
  const unlinkedPhotos = React.useMemo(
    () => Object.values(rawAll || {}).flat().filter(m => m?.photoId).length - backupStat.total,
    [rawAll, backupStat.total]);
  // The header above this row reads "3 MOMENTS · ACL 2026" and this row now
  // reads 42, because 42 is genuinely what the button uploads. Say which,
  // rather than leaving the reader to reconcile two numbers on one screen.
  const backupScopeHint = React.useMemo(() => {
    const here = allMoments.filter(m => m.photoId).length;
    return backupStat.total > here ? " · ALL FESTIVALS" : "";
  }, [allMoments, backupStat.total]);
  const _afterBackup = (res) => {
    if (res?.error === "signin") window.plurskyToast?.("Sign in on the Me tab to back up");
    else if (res?.error) window.plurskyToast?.("Backup unavailable right now");
    else if (res?.capped) window.plurskyToast?.(`Backup limit reached (${_fmtSize(_BACKUP_HARD_CAP)}) · ${res.done} saved`);
    else window.plurskyToast?.(`☁ Backed up ${res.done} ${res.done === 1 ? "memory" : "memories"}${res.failed ? ` · ${res.failed} failed` : ""}${res.gpsHeld ? ` · ${res.gpsHeld} ${res.gpsHeld === 1 ? "video stays" : "videos stay"} on this phone (location could not be removed)` : ""}`);
  };
  const handleBackup = async () => {
    if (!_isPlusSub()) { setShowPlus(true); return; }
    if (!_onWifi()) { window.plurskyToast?.("Wi-Fi only — connect to back up your media"); return; }
    setBackupBusy(true);
    setBackupProg({ done: backupStat.done, total: backupStat.total });
    const res = await _backupMyWeekend(p => setBackupProg({ done: backupStat.done + p.done, total: backupStat.total }));
    setBackupBusy(false); setBackupProg(null);
    setAll(_readMoments()); // refresh backedUp flags → button updates
    _afterBackup(res);
  };
  // P2 auto-backup: Plus + opted-in + Wi-Fi → quietly catch up pending uploads
  // on mount and whenever moments change (e.g. after an import). Ref-guarded
  // against concurrent runs; no-ops when nothing is pending.
  React.useEffect(() => {
    // Auto-backup waits out a weak signal (or battery saver); the manual
    // BACK UP button still works.
    if (!autoOn || !_isPlusSub() || !_onWifi() || _autoBusy.current) return;
    if (typeof plurskyNetSaver === "function" && plurskyNetSaver()) return;
    if (!everyMoment.some(m => m.photoId && !m.backedUp)) return;
    let cancelled = false;
    (async () => {
      if (!(window.sbGetUser && await window.sbGetUser())) return;
      if (cancelled || _autoBusy.current) return;
      _autoBusy.current = true;
      const res = await _backupMyWeekend().catch(() => null);
      _autoBusy.current = false;
      if (!cancelled) { setAll(_readMoments()); if (res?.done) window.plurskyToast?.(`☁ Auto-backed up ${res.done}`); }
    })();
    return () => { cancelled = true; };
  }, [everyMoment, autoOn]);

  return (
    <ScreenFrame bg="var(--paper)">
      {review && (
        <ImportReview
          results={review}
          // rawAll, not the active-festival view: a photo whose timestamp
          // resolves to a DIFFERENT festival is still a row in this list, and
          // it has to be reachable to be fixed.
          moments={rawAll}
          onClose={() => { setReview(null); try { _scanDiagLog("review-close"); } catch {} }}
          onPatch={handlePatchMany}
          onMove={handleMoveNight}
        />
      )}
      {lightbox && (
        <MomentLightbox
          moments={lightbox.moments}
          index={lightbox.index}
          onClose={() => setLightbox(null)}
          onIndexChange={(i) => setLightbox(lb => ({ ...lb, index: i }))}
          onArtistClick={(id) => setState(s => ({ ...s, artist: id }))}
          onRecoverNight={handleRecoverNight}
          onDelete={async (mom) => {
            const gone = await deleteMomentMedia(mom);
            setLightbox(lb => {
              if (!lb) return lb;
              const rest = lb.moments.filter(mm => !gone.has(mm.id));
              if (!rest.length) return null;
              return { ...lb, moments: rest, index: Math.min(lb.index, rest.length - 1) };
            });
          }}
          onUpdate={(mom, patch) => {
            handleUpdate(mom, patch);
            // Reflect the patch in the open lightbox immediately
            setLightbox(lb => lb ? { ...lb, moments: lb.moments.map(mm => mm.id === mom.id ? { ...mm, ...patch } : mm) } : lb);
          }}
        />
      )}
      {reel && (
        <MemoryReel
          moments={reel.moments}
          nightLabel={reel.label}
          night={reel.night}
          festival={FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name}
          onClose={() => setReel(null)}
          onOpenArtist={(id) => setState(s => ({ ...s, artist: id }))}
          onMakeVideo={() => setState(s => ({ ...s, tab: "recap", artist: null }))}
        />
      )}
      {/* Memories is a root bottom-nav tab — no back arrow (that read as a
          sub-screen). The tab bar is the way out. */}
      {/* The title SCROLLS with the library (iOS large-title behaviour)
          rather than sitting in fixed chrome. As a fixed flex child of Screen
          — which is overflow:hidden — it was squeezed below its own content
          at 200% type and clipped the title; pinning it with flexShrink:0
          instead pushed the whole screen 11px past its own box. Inside the
          scroller both problems go away, and at normal type it looks the
          same until you scroll. */}
      <ScrollBody ref={scrollRef} style={{ padding: "0 20px calc(94px + env(safe-area-inset-bottom, 0px))" }}>
        <div style={{ margin: "0 -20px" }}>
          <TopBar
            title="Memories"
            // No "0 MOMENTS": an empty library says so in its own words below.
            sub={[confirmedCount ? `${confirmedCount} ${confirmedCount === 1 ? "MOMENT" : "MOMENTS"}` : null,
              unconfirmedCount ? `${unconfirmedCount} UNCONFIRMED` : null,
              FESTIVAL_CONFIG.shortName.toUpperCase()].filter(Boolean).join(" · ")}
            tight
          />
        </div>
        {/* v135 batch import — auto-tags each photo by EXIF time + GPS,
            then drops it into the right night without further input. */}
        <input
          ref={batchInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          onChange={handleBatchPick}
          style={{ display: "none" }}
        />
        {/* Scan my weekend (v513): the iPhone app reads the festival's nights
            straight from the photo library. Shown only where the plugin is
            present and the festival has dates to scan; the picker below
            stays for anything taken outside those nights. */}
        {scanAvailable && (() => {
          const msg = _scanMessage(scan);
          const busy = !!msg?.busy || (!!batch && batch.done < batch.total);
          return (
            <div style={{ marginTop: 12 }}>
              <button onClick={handleScanWeekend} disabled={busy} data-scan-weekend
                className="duo-card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, width: "100%", minHeight: 64, padding: "10px 16px", border: "none", color: "var(--ink)", textAlign: "left", fontFamily: "inherit", cursor: busy ? "default" : "pointer" }}>
                <span aria-hidden="true" className="duo-well" style={{ width: 40, height: 40, flexShrink: 0, display: "grid", placeItems: "center", color: "var(--acc-ink)" }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20 l-4.2-4.2"/><path d="M8.5 11 h5 M11 8.5 v5"/></svg>
                </span>
                <span style={{ flex: "1 1 150px", minWidth: 0 }}>
                  <span data-fit-words data-fit-min="13" className="duo-headline" style={{ display: "block" }}>Scan my weekend</span>
                  <span data-fit-words data-fit-min="11" className="duo-body-s duo-ink2" style={{ display: "block", fontWeight: 400 }}>Finds every photo and video from festival nights</span>
                </span>
                <span className="duo-body-s" style={{ color: "var(--acc-ink)", fontWeight: 650, fontSize: 15 }}>{busy ? "…" : "Scan"}</span>
              </button>
              {msg && (
                <div role="status" style={{ marginTop: 8, padding: "12px 14px", borderRadius: 14, background: "var(--paper-2)", border: "1px solid var(--line)" }}>
                  <div style={{ fontSize: 15, lineHeight: 1.33, fontWeight: 600, color: msg.tone === "warn" ? "var(--warn)" : "var(--ink)" }}>{msg.title}</div>
                  {msg.body && <p style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>{msg.body}</p>}
                  {msg.note && <p data-scan-untimed-note style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>{msg.note}</p>}
                  {!msg.busy && (
                    <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                      {msg.retry && (
                        <button onClick={handleScanWeekend} style={{ minHeight: 44, padding: "0 14px", borderRadius: 12, border: "none", cursor: "pointer", background: "var(--paper-3)", color: "var(--ink)", fontSize: 15, lineHeight: 1.33, fontWeight: 600, fontFamily: "inherit" }}>Scan again</button>
                      )}
                      <button onClick={() => setScan(null)} style={{ minHeight: 44, padding: "0 14px", borderRadius: 12, border: "none", cursor: "pointer", background: "transparent", color: "var(--text-2)", fontSize: 15, lineHeight: 1.33, fontWeight: 600, fontFamily: "inherit" }}>Dismiss</button>
                    </div>
                  )}
                </div>
              )}
              {/* Scan past festivals (2026-11-07): every Past Festivals edition,
                  photos on that festival's grounds only, each filed under its
                  edition. Same card shape as Scan my weekend. */}
              {(() => {
                const pm = _pastScanMessage(pastScan);
                const pbusy = !!pm?.busy || busy;
                const ghost = { minHeight: 44, padding: "0 14px", borderRadius: 12, border: "none", cursor: "pointer", background: "var(--paper-3)", color: "var(--ink)", fontSize: 15, lineHeight: 1.33, fontWeight: 600, fontFamily: "inherit" };
                return (
                  <div style={{ marginTop: 8 }}>
                    <button onClick={handleScanPast} disabled={pbusy} data-scan-past
                      className="duo-card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, width: "100%", minHeight: 64, padding: "10px 16px", border: "none", color: "var(--ink)", textAlign: "left", fontFamily: "inherit", cursor: pbusy ? "default" : "pointer" }}>
                      <span aria-hidden="true" className="duo-well" style={{ width: 40, height: 40, flexShrink: 0, display: "grid", placeItems: "center", color: "var(--acc-ink)" }}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12 a8 8 0 1 0 2.4-5.7"/><path d="M4 4 v4.5 h4.5"/><path d="M12 8 v4.2 l2.8 1.8"/></svg>
                      </span>
                      <span style={{ flex: "1 1 150px", minWidth: 0 }}>
                        <span data-fit-words data-fit-min="13" className="duo-headline" style={{ display: "block" }}>Scan past festivals</span>
                        <span data-fit-words data-fit-min="11" className="duo-body-s duo-ink2" style={{ display: "block", fontWeight: 400 }}>Finds photos from past years you were there</span>
                      </span>
                      <span className="duo-body-s" style={{ color: "var(--acc-ink)", fontWeight: 650, fontSize: 15 }}>{pbusy ? "…" : "Scan"}</span>
                    </button>
                    {pm && (
                      <div role="status" data-scan-past-card style={{ marginTop: 8, padding: "12px 14px", borderRadius: 14, background: "var(--paper-2)", border: "1px solid var(--line)" }}>
                        <div style={{ fontSize: 15, lineHeight: 1.33, fontWeight: 600, color: pm.tone === "warn" ? "var(--warn)" : "var(--ink)" }}>{pm.title}</div>
                        {pm.body && <p style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>{pm.body}</p>}
                        {!pm.busy && (
                          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                            {(pm.editions || []).map(e => (
                              <button key={e.id} data-scan-past-open={e.id} style={ghost}
                                onClick={() => (window._pushNav || (() => {}))({ tab: "past", pastEdition: e.id, pastDirect: true, pastBefore: null, artist: null })}>
                                {e.name} · {e.count}
                              </button>
                            ))}
                            {pm.retry && <button onClick={handleScanPast} style={ghost}>Scan again</button>}
                            <button onClick={() => setPastScan(null)} style={{ ...ghost, background: "transparent", color: "var(--text-2)" }}>Dismiss</button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
              {/* Build 39: one tap opens the share sheet with a privacy-safe
                  summary of the moment store and its recent writes (no
                  photos, names, paths or GPS). Read-only. */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                <button data-scan-diag onClick={async () => {
                    setDiagNote({ mode: "busy" });
                    const r = await _scanDiagShare({ appVersion: typeof APP_VERSION !== "undefined" ? APP_VERSION : null });
                    setDiagNote(r);
                  }}
                  style={{ minHeight: 44, padding: "0 4px", border: "none", background: "transparent", color: "var(--text-2)", fontSize: 13, lineHeight: 1.38, fontWeight: 600, textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer", fontFamily: "inherit" }}>
                  Share scan diagnostic
                </button>
                {diagNote && diagNote.mode !== "busy" && (
                  <span role="status" style={{ fontSize: 13, lineHeight: 1.38, color: diagNote.ok ? "var(--text-2)" : "var(--warn)" }}>
                    {diagNote.mode === "share" ? "Diagnostic ready to send"
                      : diagNote.mode === "copied" ? "Diagnostic copied"
                      : diagNote.mode === "cancelled" ? "Not sent"
                      : diagNote.mode === "unavailable" ? "Sharing isn't available here"
                      : "Couldn't open the share sheet"}
                  </span>
                )}
              </div>
            </div>
          );
        })()}
        {/* ONE import CTA (v341). The old screen drew this card AND a
            full-width "Import from camera roll" button inside the empty
            state, so the first thing a new user saw was the same action
            twice. At zero moments the empty state owns it; above zero this
            card does. And when there is no picker at all, neither renders a
            dead button — see the honest capability state below. */}
        {pickerAvailable && totalCount > 0 && (
        <button onClick={handlePickClick}
          disabled={!!batch && batch.done < batch.total}
          className="duo-card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, width: "100%", minHeight: 64, marginTop: 12, padding: "10px 16px", border: "none", color: "var(--ink)", textAlign: "left", fontFamily: "inherit", cursor: "pointer" }}>
          <span aria-hidden="true" className="duo-well" style={{ width: 40, height: 40, flexShrink: 0, display: "grid", placeItems: "center", color: "var(--acc-ink)" }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16 l-5-5 L6 19"/></svg>
          </span>
          {/* The text column keeps at least 150px: at large text "Pick"
              wraps under it rather than squeezing it until the words break
              ("Impor / t / came / ra"). The fit is the last resort. */}
          <span style={{ flex: "1 1 150px", minWidth: 0 }}>
            <span data-fit-words data-fit-min="13" className="duo-headline" style={{ display: "block" }}>Import from camera roll</span>
            <span data-fit-words data-fit-min="11" className="duo-body-s duo-ink2" style={{ display: "block", fontWeight: 400 }}>Auto-tags by time and location</span>
          </span>
          <span className={batch && batch.done < batch.total ? "duo-data" : "duo-body-s"} style={{ color: "var(--acc-ink)", fontWeight: 650, fontSize: 15 }}>{batch && batch.done < batch.total ? `${batch.done}/${batch.total}` : "Pick"}</span>
        </button>
        )}

        {/* Picker capability / failure states. Cancel is absent by design —
            it is a no-op and says nothing. An error is never shown as a
            cancel, and a missing picker never leaves a button that does
            nothing when tapped. */}
        {(() => {
          const msg = _pickerMessage(pickerState);
          if (!msg) return null;
          return (
            <div role="status" style={{
              marginTop: 12, padding: "12px 14px", borderRadius: 14,
              background: "var(--paper-2)", border: "1px solid var(--line)",
            }}>
              <div style={{ fontSize: 15, lineHeight: 1.33, fontWeight: 600, color: "var(--warn)" }}>{msg.title}</div>
              <p style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>{msg.body}</p>
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                {msg.retry && (
                  <button onClick={handlePickClick} style={{
                    minHeight: 44, padding: "0 14px", borderRadius: 12, border: "none", cursor: "pointer",
                    background: "var(--paper-3)", color: "var(--ink)",
                    fontSize: 15, lineHeight: 1.33, fontWeight: 600, fontFamily: "inherit",
                  }}>Try again</button>
                )}
                <button onClick={() => setPickerState(null)} style={{
                  minHeight: 44, padding: "0 14px", borderRadius: 12, border: "none", cursor: "pointer",
                  background: "transparent", color: "var(--text-2)",
                  fontSize: 15, lineHeight: 1.33, fontWeight: 600, fontFamily: "inherit",
                }}>Dismiss</button>
              </div>
            </div>
          );
        })()}
        {!batch && reviewIds.length > 0 && (
          <button data-review-later onClick={() => setReview(reviewIds.map(id => ({ momentId: id })))} className="duo-card" style={{
            display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", marginTop: 8, minHeight: 52, padding: "8px 16px", cursor: "pointer",
            border: "none", color: "var(--ink)", fontFamily: "inherit",
            overflowWrap: "anywhere",
          }}>
            <i aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--warn)", flexShrink: 0 }} />
            <span className="duo-body-s" style={{ flex: 1, minWidth: 0, fontSize: 15 }}>
              {reviewIds.length} {reviewIds.length === 1 ? "moment needs" : "moments need"} a set · <span style={{ color: "var(--acc-ink)", fontWeight: 650 }}>Review</span>
            </span>
          </button>
        )}
        {batch && batch.done === batch.total && (() => {
          const tagged    = batch.results.filter(r => !r.err && !r.skipped && r.artistId).length;
          const needRetag = batch.results.filter(r => !r.err && !r.skipped && !r.artistId).length;
          const failed    = batch.results.filter(r => r.err).length;
          const dupes     = batch.results.filter(r => r.skipped === "duplicate").length;
          const allTagged = tagged > 0 && needRetag === 0 && failed === 0;
          return (
            <button onClick={() => { if (batch.results.some(r => r.momentId)) setReview(batch.results.filter(r => r.momentId)); else setBatch(null); }} style={{
              display: "block", width: "100%", textAlign: "left", marginTop: 8, padding: "10px 16px", minHeight: 44,
              background: "var(--paper-2)", border: "none", borderRadius: 14, cursor: "pointer", color: "var(--ink)", fontFamily: "inherit",
            }}>
              <div style={{ fontSize: 15, lineHeight: 1.33, fontWeight: 600, color: allTagged ? "var(--signal-ink)" : "var(--warn)" }}>
                ✓ {tagged} tagged{needRetag > 0 ? ` · ${needRetag} need a set` : ""}{dupes > 0 ? ` · ${dupes} skipped (duplicate)` : ""}{failed > 0 ? ` · ${failed} failed` : ""}
              </div>
              {needRetag > 0 && (
                <div style={{ marginTop: 4, fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>
                  iOS sometimes strips photo time when copying — tap an untagged moment to pick its set.
                </div>
              )}
              <div style={{ marginTop: 4, fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>
                {batch.results.some(r => r.momentId) ? "Tap to review tags" : "Tap to dismiss"}
              </div>
            </button>
          );
        })()}

        {/* Cloud backup (Plursky+) — manual, wifi-only. Free taps open the
            paywall; Plus runs the upload and shows X/Y backed up. Behind MANAGE. */}
        {manage && backupStat.total > 0 && (
          <button onClick={handleBackup} disabled={backupBusy}
            aria-label={_isPlusSub() ? "Back up your memories to the cloud" : "Back up to cloud — Plursky Plus"}
            style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              width: "100%", marginTop: 8, padding: "11px 14px",
              background: "var(--paper-2)", border: "1px solid var(--line)",
              borderRadius: 14, color: "var(--ink)", cursor: backupBusy ? "wait" : "pointer",
            }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <span style={{ fontSize: 16 }}>☁️</span>
              <div style={{ textAlign: "left", minWidth: 0 }}>
                <div className="serif" style={{ fontSize: 15, lineHeight: 1.1 }}>
                  {backupBusy ? "Backing up…" : (backupStat.done < backupStat.total ? "Back up my weekend" : unlinkedPhotos > 0 ? `${unlinkedPhotos} not backed up` : "Memories backed up")}
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.38, marginTop: 2, fontVariantNumeric: "tabular-nums",
                  color: backupStat.bytes >= _BACKUP_SOFT_CAP ? "var(--warn)" : "var(--text-2)" }}>
                  {backupBusy && backupProg ? `BACKING UP… ${backupProg.done}/${backupProg.total}`
                    : backupStat.done >= backupStat.total && unlinkedPhotos > 0 ? "From a deleted account. Add them on the Me tab."
                    : backupStat.done >= backupStat.total ? `ALL SAFE${backupScopeHint} · ${_fmtSize(backupStat.bytes)}`
                    : `${backupStat.done}/${backupStat.total}${backupScopeHint} · ${_fmtSize(backupStat.bytes)} · WI-FI`}
                  {backupStat.bytes >= _BACKUP_SOFT_CAP ? ` · NEAR ${_fmtSize(_BACKUP_HARD_CAP)} LIMIT` : ""}
                </div>
              </div>
            </div>
            <span style={{ flexShrink: 0, fontSize: 15, lineHeight: 1.33, fontWeight: 600, color: _isPlusSub() ? "var(--ink)" : "var(--text-2)" }}>
              {_isPlusSub() ? (backupStat.done < backupStat.total ? "Back up" : unlinkedPhotos > 0 ? "" : "✓") : "Plursky+"}
            </span>
          </button>
        )}

        {/* P2: auto-backup toggle (Plus). Default on; wifi-only. Behind MANAGE. */}
        {manage && backupStat.total > 0 && _isPlusSub() && (
          <button onClick={() => { const v = !autoOn; _setAutoBackup(v); setAutoOn(v); }} aria-pressed={autoOn} style={{
            display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8,
            width: "100%", marginTop: 8, minHeight: 44, padding: "0 16px", borderRadius: 14,
            background: "var(--paper-2)", border: "none", color: "var(--ink)", cursor: "pointer",
            fontSize: 15, lineHeight: 1.33, fontFamily: "inherit",
          }}>
            <span>Auto-backup on Wi-Fi</span>
            <span style={{ fontWeight: 600, color: autoOn ? "var(--signal-ink)" : "var(--text-2)" }}>{autoOn ? "On" : "Off"}</span>
          </button>
        )}

        {/* Paywall overlay — shown when a free user taps cloud backup. */}
        {showPlus && <PlusSheet feature="cloud backup" onClose={() => setShowPlus(false)} />}

        {/* ── Empty states (v341) ─────────────────────────────────────────
            ONE page-level empty state, and only when the library is genuinely
            empty. The old copy keyed on media alone, so a user who had marked
            six sets attended was told they had nothing — while the sets they
            had just ticked sat right below the message.

            Three cases:
              no media, no attended sets  → the full invitation
              no media, attended sets     → a compact import line ABOVE the
                                            set library, which renders as normal
              no picker                   → an honest explanation, never a
                                            dead picker button; with Scan
                                            available it points at Scan
                                            instead (_memoriesImportCopy) */}
        {totalCount === 0 && attendedTotal === 0 && (
          <div className="mem-first">
            <h2>Your weekend, remembered</h2>
            <p>
              {_memoriesImportCopy(pickerAvailable, scanAvailable).invite}
            </p>
            {pickerAvailable
              ? <FieldButton onClick={handlePickClick}>Import from camera roll</FieldButton>
              : (
                <p>
                  The sets you mark as seen still build your library and your recap.
                </p>
              )}
            {/* The ticks in this screen sit behind Manage, which only shows once
                there is something to manage. Recap asks which sets you saw, so
                a person with no photos can mark them too. */}
            {caughtSetsAsk(state.saved).length > 0 && (
              <FieldButton data-mem-mark-sets kind="secondary" style={{ marginTop: 10 }}
                onClick={() => setState(s => ({ ...s, tab: "recap", artist: null }))}>Mark the sets you saw</FieldButton>
            )}
          </div>
        )}
        {totalCount === 0 && attendedTotal > 0 && (
          <div style={{ marginTop: 16 }}>
            <div style={{ fontSize: 15, lineHeight: 1.33, fontWeight: 600 }}>
              {attendedTotal} {attendedTotal === 1 ? "set" : "sets"} caught · no clips yet
            </div>
            <p style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>
              {_memoriesImportCopy(pickerAvailable, scanAvailable).withSets}
            </p>
            {pickerAvailable && (
              <button onClick={handlePickClick} style={{
                marginTop: 8, minHeight: 44, padding: "0 14px", borderRadius: 12, border: "none", cursor: "pointer",
                background: "var(--paper-2)", color: "var(--ink)",
                fontSize: 15, lineHeight: 1.33, fontWeight: 600, fontFamily: "inherit",
              }}>Import from camera roll</button>
            )}
          </div>
        )}

        {/* View selector (v206) — three clear lenses instead of five. GRID is
            the scannable photo wall, STORY is the auto-play reel, NIGHT is the
            "manage" view (+ ADD MOMENT + retag, grouped by night→artist with
            the hero + song timeline). Per-artist / per-stage are reached by
            tapping a group, not a top-level tab. */}
        {/* ── Library filters + the Wall (v341) ──────────────────────────
            EXACTLY four filters, per the v2 spec. Wall is NOT a fifth: it is
            a separate surface with its own artist/song/stage search, reached
            by its own labelled control, so filtering the library can never be
            confused with leaving it. */}
        {(totalCount > 0 || attendedTotal > 0) && (
          <div style={{ marginTop: 16, marginBottom: 8 }}>
            {/* The four filters get their own WRAPPING row. Sharing one line
                with Wall + Manage pushed "Recaps" into a horizontal scroll,
                and a half-clipped pill reads as broken even though it worked. */}
            <div role="tablist" aria-label="Library filter" style={{
              display: "flex", gap: 6, flexWrap: "wrap", minWidth: 0,
            }}>
              {[
                { id: "all",    label: "All" },
                { id: "clips",  label: "Clips" },
                { id: "sets",   label: "Sets" },
                { id: "recaps", label: "Recaps" },
              ].map(f => {
                const on = view === "library" && filter === f.id;
                return (
                  <button key={f.id} role="tab" aria-selected={on} className="duo-chip"
                    onClick={() => { setView("library"); setFilter(f.id); }}>
                    <span style={{ fontSize: 14, height: 36, padding: "0 13px" }}>{f.label}</span>
                  </button>
                );
              })}
            </div>
            {/* Wall (a separate SURFACE, not a fifth filter) and Manage (the
                data surfaces) sit under the filters as quiet text actions —
                they are not peers of the filter pills and should not read as
                one. Keeping them off their own full-width line each is what
                the spec's "import, review, recap, manage and the view controls
                all before the first library card" finding asked for. */}
            {/* Wraps rather than pans: at 280pt with 200% text the CI runner's
                fonts put the two links 10px past the column. */}
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 4, marginTop: 2, minWidth: 0 }}>
              <button
                onClick={() => setView(v => (v === "grid" ? "library" : "grid"))}
                aria-pressed={view === "grid"}
                className="duo-link" style={{ padding: "0 4px", fontSize: 15 }}>{view === "grid" ? "← Library" : "Wall →"}</button>
              <span style={{ flex: 1 }} />
              <button onClick={() => setManage(m => !m)} aria-pressed={manage} className="duo-link" style={{
                padding: "0 4px", fontSize: 15, color: manage ? "var(--acc-ink)" : "var(--ink-2)",
              }}>{manage ? "Done" : "Manage"}</button>
            </div>
          </div>
        )}
        {/* Offline media: one honest line and one explicit retry, because a
            56px cover has nowhere to put a button of its own. The hooks also
            retry themselves when the browser reports it is back. */}
        {offlineMedia && view === "library" && (
          <div role="status" style={{
            display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", rowGap: 6,
            marginBottom: 8, padding: "10px 14px", borderRadius: 14,
            background: "var(--paper-2)", border: "1px solid var(--line)",
          }}>
            <span style={{ flex: "1 1 180px", minWidth: 0, fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>
              Some media is unavailable offline · retry when connected
            </span>
            <button onClick={retryMedia} style={{
              flexShrink: 0, minHeight: 44, padding: "0 14px", borderRadius: 12, border: "none", cursor: "pointer",
              background: "var(--paper-3)", color: "var(--ink)",
              fontSize: 15, lineHeight: 1.33, fontWeight: 600, fontFamily: "inherit",
            }}>Retry</button>
          </div>
        )}

        {view === "grid" && (<>
          {/* Search — filter the grid by artist, song, or stage. */}
          <input
            value={memQuery}
            onChange={e => setMemQuery(e.target.value)}
            placeholder="Search artist, song, or stage…"
            aria-label="Search artist, song, or stage"
            className="duo-input"
            style={{ marginBottom: 10, padding: "0 14px" }}
          />
          <MemoryGrid
            allMoments={(() => {
              // The SAME canonical media set the header counts (library.byNight
              // holds one winning record per media identity). Raw records made
              // the Wall draw six tiles under a "5 MOMENTS" header, and label
              // two copies of one photo as a burst.
              const canon = wallMoments;
              const q = memQuery.trim();
              if (!q) return canon;
              return canon.filter(m => {
                const a = m.artistId ? ARTISTS.find(x => x.id === m.artistId) : null;
                const s = a ? STAGES.find(st => st.id === a.stage) : null;
                return billedNameMatches(a?.name, q)
                  || billedNameMatches(m.confirmedSong, q)
                  || billedNameMatches(s?.name, q);
              });
            })()}
            onOpenLightbox={openLightbox}
          />
        </>)}
        {/* ── Recaps (v341) ───────────────────────────────────────────────
            A recap is a FESTIVAL artifact, not a per-day one, so this filter
            replaces the day list rather than filtering inside it. It states
            its own empty case honestly instead of showing an empty library. */}
        {view === "library" && filter === "recaps" && (() => {
          const mediaCount = _dedupeByMedia(allMoments.filter(m => m.photoId)).length;
          const archived = (() => { try { return _getRecapArchive()[FESTIVAL_CONFIG.id] || null; } catch { return null; } })();
          if (mediaCount < 3 && !archived) {
            return (
              <div style={{ marginTop: 18 }}>
                <div style={{ fontSize: 17, lineHeight: 1.29, fontWeight: 600 }}>No recap yet</div>
                <p style={{ margin: "6px 0 0", fontSize: 15, lineHeight: 1.4, color: "var(--text-2)" }}>
                  {mediaCount === 0
                    ? "Import a few photos or clips and Plursky builds your recap from them."
                    : `${mediaCount} ${mediaCount === 1 ? "moment" : "moments"} so far — a recap needs at least 3.`}
                </p>
              </div>
            );
          }
          return (
            <div style={{ marginTop: 12 }}>
              <div style={{
                display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 64,
                padding: "10px 14px", background: "var(--paper-2)", borderRadius: 14, flexWrap: "wrap", rowGap: 8,
              }}>
                <div style={{ flex: "1 1 160px", minWidth: 0 }}>
                  <div style={{ fontSize: 17, lineHeight: 1.29, fontWeight: 600 }}>
                    {FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name} recap
                  </div>
                  <div style={{ fontSize: 13, lineHeight: 1.38, color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>
                    {mediaCount > 0
                      ? `${mediaCount} ${mediaCount === 1 ? "moment" : "moments"} · auto-play reel`
                      : "Archived recap · its photos and clips are no longer on this device"}
                  </div>
                </div>
                {/* Play only when there is something to play: with the media
                    cleared, the reel got [] and the button did nothing. */}
                {mediaCount > 0 && <button onClick={() => {
                  const ms = _dedupeByMedia(allMoments.filter(m => m.photoId)).slice()
                    .sort((a, b) => _momentTime(a) - _momentTime(b));
                  playReel(ms, FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name, null);
                }} style={{
                  flexShrink: 0, minHeight: 44, padding: "0 16px", borderRadius: 14, border: "none", cursor: "pointer",
                  background: "var(--signal)", color: "var(--on-signal)", fontSize: 15, lineHeight: 1.33, fontWeight: 600, fontFamily: "inherit",
                }}>▶ Play</button>}
              </div>
              <button onClick={() => setState(s => ({ ...s, tab: "recap", artist: null }))} style={{
                width: "100%", marginTop: 8, minHeight: 44, padding: "0 14px", borderRadius: 14,
                background: "var(--paper-2)", border: "none", cursor: "pointer", textAlign: "left",
                color: "var(--ink)", fontSize: 15, lineHeight: 1.33, fontWeight: 600, fontFamily: "inherit",
              }}>Create recap video</button>
              {archived && (
                <div style={{ marginTop: 8, fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>
                  Archived recap saved for this festival.
                </div>
              )}
            </div>
          );
        })()}

        {/* ── The organized library (v341) ────────────────────────────────
            festival -> collapsible day -> bounded set card -> deduped media
            stack. A day that holds nothing renders NOTHING: the old code drew
            a "NO MOMENTS YET" box per day, so an empty festival showed three
            of them under a page empty state that already said it once. */}
        {view === "library" && filter !== "recaps" && DAYS.map(d => {
          // Chronological by when the moment was CAPTURED (takenAt), not when
          // it was imported — _momentTime falls back to createdAt only when the
          // capture time is missing. takenAt carries a full date+time, so a clip
          // shot at 00:32 naturally sorts after one shot at 23:35 the same night.
          const moments = (library.byNight[d.n] || []).slice().sort((a, b) => _momentTime(a) - _momentTime(b));
          const dateInfo = FESTIVAL_CONFIG.dayDates?.[d.n];
          const savedNightArtists = state.saved
            .map(id => ARTISTS.find(a => a.id === id))
            .filter(a => a && a.day === d.n);
          const attendedSet = (typeof getAttendedForNight === "function" ? getAttendedForNight(d.n) : null) || new Set();
          const dayAll = _buildLibraryDay({ moments, attendedSet, artists: ARTISTS, toMin: window.toNightMin, dupsFor });
          const day = _filterLibraryDay(dayAll, filter);
          const collapsed = collapsedDays.has(d.n);
          // Nothing here and nothing to manage — draw nothing at all.
          if (day.isEmpty && !manage) return null;
          const dayLabel = dateInfo
            ? `${["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"][dateInfo.m]} ${dateInfo.d}`
            : `DAY ${d.n}`;
          const summary = `${day.counts.sets} ${day.counts.sets === 1 ? "set" : "sets"} · ${day.counts.moments} ${day.counts.moments === 1 ? "moment" : "moments"}`;
          return (
            <section key={d.n}
              ref={el => { nightSectionRefs.current[d.n] = el; }}
              style={{ marginBottom: 22, scrollMarginTop: 12 }}
            >
              {/* Collapsible day header. Wraps to two rows at 320px and large
                  text rather than squeezing the label, the date, the share
                  menu and the count onto one dense line. */}
              <div style={{
                display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", rowGap: 4,
                paddingTop: 16, paddingBottom: 6, marginBottom: 2,
              }}>
                <button
                  onClick={() => toggleDay(d.n)}
                  aria-expanded={!collapsed}
                  style={{
                    flex: "1 1 auto", minWidth: 0, minHeight: 44, display: "flex", alignItems: "center", gap: 8,
                    background: "transparent", border: "none", cursor: "pointer",
                    color: "var(--ink)", textAlign: "left", fontFamily: "inherit", padding: 0,
                  }}>
                  <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)"
                       strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                       style={{ flexShrink: 0, transform: collapsed ? "rotate(0deg)" : "rotate(90deg)", transition: "transform .2s var(--ease-smooth)" }}>
                    <path d="M9 18 L15 12 L9 6"/>
                  </svg>
                  <span style={{ minWidth: 0 }}>
                    <h2 className="duo-title" style={{ display: "inline", margin: 0, fontSize: 22, color: "var(--ink)" }}>{dateInfo?.name || d.label}</h2>
                    <span className="duo-data-s duo-ink2" style={{ marginLeft: 8 }}>
                      {dayLabel}
                    </span>
                    {/* "N sets · M moments" — both numbers come from the
                        records this section actually contains. */}
                    <span className="duo-data-s duo-ink2" style={{ display: "block", marginTop: 3 }}>{summary}</span>
                  </span>
                </button>
                {day.counts.moments > 0 && <_NightShareMenu night={d.n} moments={moments} />}
              </div>

              {/* Collapsing UNMOUNTS the cards, which revokes their object
                  URLs through the media hooks' cleanup. No edit state is lost
                  because edits live in the moments store, not in card state. */}
              {!collapsed && (
                <>
                  {filter !== "sets" && day.counts.moments > 0 && (
                    <PeakMomentCard
                      peak={_peakWindow(day.groups.flatMap(g => g.media))}
                      accent="var(--acc)"
                      onOpenLightbox={openLightbox}
                      onPlayReel={(items) => playReel(items, `${d.label} peak`, d.n)}
                    />
                  )}

                  {/* Inline "where this night happened" map — scoped to this
                      night, collapsed by default. */}
                  {filter === "all" && day.counts.moments > 0 && (
                    <_NightMap moments={moments} onPinTap={(p) => openLightbox(p.items, 0)} />
                  )}

                  {/* Bounded cards, lazy-mounted. At 100+ moments the bodies
                      outside the viewport are not in the DOM and hold no
                      decoded media, and the spacer keeps the scroll position. */}
                  {day.groups.map(g => (
                    <_LazyMount key={`${g.key}:${mediaEpoch}`} minHeight={g.kind === "set" && g.hero ? 280 : g.count > 0 ? 120 : 76}>
                      <LibraryGroupCard
                        group={g}
                        onOpenLightbox={openLightbox}
                        onArtistClick={(id) => setState(s => ({ ...s, artist: id }))}
                        onReview={(ms) => setReview(ms.map(m => ({ momentId: m.id })))}
                        onSettle={handleSettleFestival}
                        renderNote={(m) => (
                          <MomentCard moment={m} idx={0} total={1} groupMoments={[m]}
                            onOpenLightbox={openLightbox} onDelete={handleDelete} onUpdate={handleUpdate}
                            savedArtistIds={state.saved || []}
                            onArtistClick={(id) => setState(s => ({ ...s, artist: id }))} />
                        )}
                        bulkRetag={g.kind === "between" && g.count >= 3 && savedNightArtists.length > 0
                          ? <BulkRetagRow moments={g.media} savedNightArtists={savedNightArtists} onUpdate={handleUpdate} />
                          : null}
                      />
                    </_LazyMount>
                  ))}

                  {(manage || adding === d.n) && (adding === d.n ? (
                    <AddMomentForm
                      night={d.n}
                      savedNightArtists={savedNightArtists}
                      onAdd={handleAdd}
                      onCancel={() => setAdding(null)}
                    />
                  ) : (
                    <button onClick={() => setAdding(d.n)} className="duo-body-s" style={{
                      width: "100%", minHeight: 48, padding: "0 12px",
                      background: "transparent", border: "1px dashed var(--line-2)",
                      borderRadius: "var(--rad-md)", color: "var(--acc-ink)",
                      fontSize: 15, fontWeight: 650, cursor: "pointer",
                      marginTop: 8,
                    }}>+ Add moment</button>
                  ))}

                  {manage && savedNightArtists.length > 0 && (
                    <AttendanceReview night={d.n} savedNightArtists={savedNightArtists} />
                  )}
                </>
              )}
            </section>
          );
        })}

        {/* Storage meter + per-night CLEAR + CLEAR-ALL is destructive admin —
            keep it off the browse surface, behind ⚙ MANAGE. */}
        {manage && <MomentStorage all={all} onChange={() => setAll(_readMoments())} />}
        {view === "library" && filter !== "recaps" && Object.values(getAllAttended()).some(ids => ids.length > 0) && <PhotoCreditLink />}
      </ScrollBody>
    </ScreenFrame>
  );
}

// The nights with saved sets that have already played, for asking "which did you
// see?" when there are no photos to answer it. A set without a published time
// counts once its night has opened. Dates are each act's own weekend; between two
// weekends the clock already points at the second, so the first one's nights are
// read from the base dates or its crowd would be told nothing had played.
function caughtSetsAsk(savedIds) {
  const now = Date.now(), H = 3600000;
  const w2 = FESTIVAL_CONFIG.weekendStartMs?.W2;
  const past = d => !!d && typeof d.midnightUtc === "number" && now >= d.midnightUtc + 32 * H;
  const played = a => {
    const d = artistDayDate(a);
    if (past(d)) return true;
    if (w2 && now < w2 && a.weekend !== "W2" && past(FESTIVAL_CONFIG.dayDates?.[a.day])) return true;
    if (!d || now < d.midnightUtc + 8 * H) return false;
    const t = setTimingMin(a);
    return t && t.start != null ? toNightMin(NOW.time) >= t.start : !tonightStartsAt();
  };
  const mine = (savedIds || []).map(id => ARTISTS.find(a => a.id === id)).filter(a => a && played(a));
  return festivalDayNums().map(n => ({ n, sets: mine.filter(a => a.day === n) })).filter(d => d.sets.length > 0);
}

// v137: manual attendance review — checkbox list of every saved set for a
// given night. Toggling persists via markAttended/unmarkAttended which both
// emit the "plursky-attended-change" event so other UI (Me-tab SETS CAUGHT)
// stays in sync.
function AttendanceReview({ night, savedNightArtists }) {
  const [attended, setAttended] = React.useState(() => getAttendedForNight(night));
  React.useEffect(() => {
    const refresh = () => setAttended(getAttendedForNight(night));
    window.addEventListener("plursky-attended-change", refresh);
    return () => window.removeEventListener("plursky-attended-change", refresh);
  }, [night]);
  const toggle = (id) => {
    try { window.plurskyHaptic?.(attended.has(id) ? "LIGHT" : "MEDIUM"); } catch {}
    if (attended.has(id)) unmarkAttended(night, id);
    else markAttended(night, id, "manual");
  };
  const caught = savedNightArtists.filter(a => attended.has(a.id)).length;
  return (
    <div style={{
      marginTop: 10, padding: "12px 14px",
      background: "var(--paper-2)", border: "1px solid var(--line)", borderRadius: 12,
    }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8 }}>
        <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", fontWeight: 700 }}>
          SETS YOU CAUGHT
        </div>
        <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: caught === savedNightArtists.length ? "var(--success)" : "var(--muted)", fontWeight: 700 }}>
          {caught} / {savedNightArtists.length}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {savedNightArtists
          .slice()
          .sort((a, b) => (window.toNightMin?.(a.start) ?? 9999) - (window.toNightMin?.(b.start) ?? 9999))
          .map(a => {
            const on = attended.has(a.id);
            const stage = STAGES.find(s => s.id === a.stage);
            const src = on ? getAttendanceSource(a.id) : null;
            const tracked = setTrackVerdict(a);
            return (
              <button key={a.id} onClick={() => toggle(a.id)} style={{
                display: "flex", alignItems: "center", gap: 10,
                padding: "8px 10px", borderRadius: 8,
                background: on ? "rgba(var(--signal-rgb),0.10)" : "var(--paper)",
                border: on ? "1px solid rgba(var(--signal-rgb),0.4)" : "1px solid var(--line)",
                cursor: "pointer", textAlign: "left",
              }}>
                <span style={{
                  width: 18, height: 18, borderRadius: 5, flexShrink: 0,
                  background: on ? "var(--success)" : "transparent",
                  border: on ? "none" : "1.5px solid var(--line-2)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: "var(--ink)", fontSize: 10, fontWeight: 700,
                }}>{on ? "✓" : ""}</span>
                <div style={{ width: 3, alignSelf: "stretch", background: "var(--line-2)", borderRadius: 3 }}/>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="serif" style={{ fontSize: 14, lineHeight: 1.1 }}>{a.name}</div>
                  <div className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--muted)", marginTop: 2, fontWeight: 600 }}>
                    {[(stage?.short || "").toUpperCase(), a.start ? setTimeLabel(a) : "SET TIME NOT PUBLISHED"].filter(Boolean).join(" · ")}
                  </div>
                  {tracked && tracked.label && (
                    <span data-set-track-badge className="mono" style={{
                      display: "inline-block", marginTop: 4,
                      fontSize: 10, letterSpacing: 0.4, color: "var(--ink)", fontWeight: 700,
                      padding: "2px 8px", borderRadius: 999, whiteSpace: "nowrap",
                      background: "var(--s3)",
                    }}>{tracked.label}</span>
                  )}
                </div>
                {src === "gps" && (
                  <span className="mono" style={{
                    fontSize: 8, letterSpacing: 1, color: "var(--success)", fontWeight: 700,
                    padding: "2px 6px", borderRadius: 999,
                    background: "rgba(var(--signal-rgb),0.14)",
                  }}>📍 GPS</span>
                )}

              </button>
            );
          })}
      </div>
    </div>
  );
}

// Collapsible section — used to tuck away during-festival surfaces (badges,
// safety) once the festival is over, so the post-fest Me tab leads with what
// still matters. Tap the header to expand.
function Collapsible({ title, sub, icon, defaultOpen = false, children }) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <div style={{ marginTop: 20 }}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="duo-card" style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        width: "100%", border: "none", minHeight: 64,
        padding: "12px 16px", cursor: "pointer", color: "var(--ink)", fontFamily: "inherit",
      }}>
        {/* Same icon well and type as every other Me row (MeRow). */}
        {icon && typeof ME_ROW_ICONS === "object" && (
          <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 40, flexShrink: 0, marginRight: 12, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--s3)", color: "var(--ink)" }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{ME_ROW_ICONS[icon] || null}</svg>
          </span>
        )}
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", textAlign: "left" }}>
          <span className="duo-headline">{title}</span>
          {sub ? <span className="duo-body-s duo-ink2" style={{ marginTop: 2 }}>{sub}</span> : null}
        </span>
        <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          style={{ flexShrink: 0, transition: "transform 0.25s var(--ease-spring)", transform: open ? "rotate(90deg)" : "rotate(0deg)" }}>
          <path d="M9 18 L15 12 L9 6"/>
        </svg>
      </button>
      {open && <div style={{ marginTop: 12 }}>{children}</div>}
    </div>
  );
}

function MeScreen({ state, setState }) {
  // Post-festival: during-festival sections (badges, safety) collapse so the
  // Me tab isn't cluttered with stuff that only mattered on-site.
  const _mePostFest = Date.now() > (FESTIVAL_CONFIG?.endMs || Infinity);
  // Build identity from Spotify profile when available, else fall back to user-set name
  const [profile, setProfile] = React.useState(getSpotifyProfileSync);
  const [localName, setLocalName] = React.useState(plurskyLocalName);
  React.useEffect(() => {
    if (state.spotifyConnected && !profile) {
      ensureSpotifyProfile().then(setProfile);
    }
  }, [state.spotifyConnected]);
  // Personalize saves the name while Me stays mounted, so follow its event.
  React.useEffect(() => {
    const onName = e => { if (e.detail) setLocalName(e.detail); };
    window.addEventListener("plursky:display-name", onName);
    return () => window.removeEventListener("plursky:display-name", onName);
  }, []);
  // Opening Me no longer pops the quick-name ask: the pass card's "Add your
  // name" offers it, and a first crew join still asks when it is due.

  // The local name first — it is what your crew sees (plurskyLocalName) — then
  // the Spotify profile's name for a user who never typed one.
  const rawName = localName || profile?.name || "";
  const displayName = rawName || "—";
  const initial = rawName ? (rawName.match(/[A-Za-z0-9]/) || ["?"])[0].toUpperCase() : "?";
  // The in-app name sheet, not the browser's prompt() box.
  const promptName = () => {
    if (!window.plurskyEditName) return;
    window.plurskyEditName().then(next => { if (next) setLocalName(next); });
  };

  // Your crew colour: the same hue friends see on your map pin (supabase.jsx
  // _presColor), so the chip here and your dot on their map match.
  const pingColor = typeof _presColor === "function" && typeof _myPresId === "function"
    ? _presColor(_myPresId()) : "var(--signal-ink)";

  // Live crew count from Supabase Realtime presence (0 if not connected)
  const [crewCount, setCrewCount] = React.useState(() => {
    try {
      const snap = window.sbGetPresSnap?.() || {};
      const mine = window.sbGetMyPresId?.();
      return Object.keys(snap).filter(id => id !== mine).length;
    } catch { return 0; }
  });
  React.useEffect(() => {
    if (typeof window.sbOnPresenceChange !== "function") return;
    return window.sbOnPresenceChange(snap => {
      try {
        const mine = window.sbGetMyPresId?.();
        setCrewCount(Object.keys(snap).filter(id => id !== mine).length);
      } catch {}
    });
  }, []);

  // Settings (Notifications / Battery / Pack list / Wizard) folded into a
  // single disclosure so the festival-flavored top of the page reads first.
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [festivalOpen, setFestivalOpen] = React.useState(true);
  const [socialOpen, setSocialOpen] = React.useState(true);
  // Plursky+ paywall overlay, opened from the always-visible row below.
  // App Review 2.1(b) rejected 1.12: every other paywall entry sits behind
  // content a fresh install does not have — cloud backup needs imported
  // moments AND the MANAGE toggle, hidden gems needs a connected Spotify,
  // trading cards needs a saved lineup. A reviewer could reach none of
  // them, so the IAPs read as missing. This row is the unconditional one.
  const [plusOpen, setPlusOpen] = React.useState(false);
  useDeclareModal(plusOpen);   // hides the search FAB, which paints over this — see chrome.jsx
  // Re-read on every entitlement change: RevenueCat answers after the first
  // paint, and a purchase, a restore or a lapse can land while Me is open.
  const [, plusBump] = React.useReducer(x => x + 1, 0);
  React.useEffect(() => {
    window.addEventListener("plursky-plus-change", plusBump);
    return () => window.removeEventListener("plursky-plus-change", plusBump);
  }, []);
  const plusActive = _isPlusSub();

  // Stats — kept locally per the spec; intentionally cheap, not precious.
  // SETS CAUGHT now reflects real attendance (live GPS auto-detect + manual
  // review checklist in Memories). Re-renders on any attendance change via
  // the global "plursky-attended-change" event.
  const [setsCaught, setSetsCaught] = React.useState(getAttendedCount);
  React.useEffect(() => {
    const refresh = () => setSetsCaught(getAttendedCount());
    window.addEventListener("plursky-attended-change", refresh);
    return () => window.removeEventListener("plursky-attended-change", refresh);
  }, []);
  const savedCount = savedInLineup(state.saved).length;
  // Earned-badge count for the 4-card grid — same source of truth as
  // BadgesSection (v227: the old hand-mirrored copy here desynced and
  // carried EDC-only stage ids onto ACL).
  const badgesEarnedCount = React.useMemo(
    () => _computeBadges(state.saved).filter(b => b.earned).length,
    [state.saved]
  );

  // Tagline — "DAY N OF EDC LV 2026" once the festival is live, otherwise
  // a pre-festival countdown line with the date range.
  const _cfg = window.FESTIVAL_CONFIG || {};
  // NOW.day falls back to the next set's day, so before and after the
  // festival it still says 1; only a running night makes it "Day N".
  const passLive = !!NOW.night && !_mePostFest;
  const _fname = (_cfg.shortName || _cfg.brand || "").toUpperCase();
  const tagline = passLive
    ? `DAY ${NOW.night} OF ${_fname}`
    : `${_fname}${_cfg.dates ? ` · ${_cfg.dates.toUpperCase()}` : ""}`;
  // The pass's photo: the festival's licensed art, as on the chooser.
  const _passRec = typeof festivalArtFor === "function" ? festivalArtFor(_cfg.id) : null;
  const [passFailed, setPassFailed] = React.useState(false);
  const passPhoto = _passRec && /^festival-art\/[a-z0-9-]+\.webp$/.test(_passRec.card || "") && !passFailed ? _passRec.card : null;

  return (
    <ScreenFrame bg="var(--paper)">
      {/* TopBar brings its own 20px side padding: a second 20 here set the
          title 20px in from everything under it. */}
      <div style={{ padding: "8px 0" }}>
        <TopBar title="Me" tight />
      </div>
      <ScrollBody ref={useStaggerFade("me")} style={{ padding: "10px 20px 94px" }}>
        {/* ── 1. Identity: a festival pass. The festival's own licensed
            photo behind your avatar, name and ping code, with the day line
            as the pass's stamp. With no photo for this festival the card
            keeps its shape on the accent wash. ─────────────────────── */}
        <section data-animate data-me-pass aria-label="Your festival pass" style={{ margin: "4px 0 16px" }}>
          <div className={`me-pass${passPhoto ? "" : " plain"}`}>
            {passPhoto && (
              <span className="me-pass-media" aria-hidden="true">
                <img src={`./${passPhoto}`} alt="" decoding="async" onError={() => setPassFailed(true)} />
                <span className="me-pass-scrim" />
              </span>
            )}
            <span className="me-pass-stamp">{passLive && <i aria-hidden="true" />}<span>{tagline}</span></span>
            <div className="me-pass-who">
              <div
                onClick={profile ? undefined : promptName}
                className="me-pass-avatar"
                style={{ cursor: profile ? "default" : "pointer" }}
              >
                {profile?.image ? (
                  <img src={profile.image} alt="" />
                ) : (
                  <span>{initial}</span>
                )}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                {rawName ? (
                  <div className="duo-name me-pass-name">{displayName}</div>
                ) : (
                  // An empty account is designed, not a dash: the one thing to
                  // do here is say who you are.
                  <button data-me-add-name className="me-pass-add" onClick={promptName}>Add your name</button>
                )}
                <span className="me-pass-code">
                  <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 999, background: pingColor, display: "inline-block", flexShrink: 0 }}/>
                  <span>Your crew color{setsCaught > 0 ? ` · ${setsCaught} set${setsCaught === 1 ? "" : "s"} caught` : ""}</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ── Plursky+ entry (v249) ─────────────────────────────
            UNCONDITIONAL BY DESIGN. Every other paywall entry is content-
            gated, which is what App Review 2.1(b) rejected 1.12 for — the
            reviewer could not reach a single in-app purchase on a fresh
            install. This row renders for everyone, on first launch, with no
            data of any kind required, and opens the existing PlusGate.
            ⚠ Do NOT wrap this in a condition. Not `savedCount > 0`, not
            "festival is over", not a disclosure. Its whole job is being the
            one paywall entry that cannot be missed. It carries no price
            strings either — the overlay reads live prices via usePlusPrices,
            so this row cannot drift out of sync with the store.
            PLACEMENT IS MEASURED, not chosen by feel. At iPhone 14 Pro size
            the Me tab's scroller is 596px; sitting below the 4-card grid put
            this row's top at 630px — off-screen until the reviewer scrolls,
            which is a thin fix for a rejection whose literal cause was "could
            not find the IAPs". Above the grid it lands at ~409px, fully
            visible at scrollTop=0. Moving it back down re-breaks that. */}
        {plusActive ? (
          <PlusActiveRow />
        ) : (
          <button onClick={() => setPlusOpen(true)}
            aria-label="Plursky Plus — see what's included and subscribe"
            style={{
              display: "flex", alignItems: "center", gap: 12,
              width: "100%", padding: "14px 16px", marginBottom: 14,
              background: "var(--s2)", boxShadow: "var(--e1)",
              border: "none", borderRadius: "var(--rad-md)", minHeight: 64,
              color: "var(--ink)", cursor: "pointer", textAlign: "left",
              fontFamily: "inherit",
            }}>
            <span aria-hidden="true" style={{
              width: 36, height: 36, borderRadius: 18, flexShrink: 0,
              background: "var(--acc)", color: "var(--on-acc)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 20, fontWeight: 700, lineHeight: 1,
            }}>+</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="duo-headline">Plursky+</div>
              <div style={{ font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)", marginTop: 2 }}>
                No watermarks, cloud backup and more
              </div>
            </div>
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <path d="M9 18 L15 12 L9 6"/>
            </svg>
          </button>
        )}

        {plusOpen && <PlusSheet feature="everything in Plursky+" onClose={() => setPlusOpen(false)} />}

        {/* ── 3. The board's action row ───────────────────────────
            Plan, Memories, Crew and Badges as four round actions. A count
            rides under the label only when there is one: an empty account
            is not a wall of zeros. */}
        <div data-animate data-me-actions style={{
          display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8,
          marginBottom: 22,
        }}>
          {[
            { key: "saved", label: "Plan", count: savedCount,
              icon: <path d="M12 3.5 L14.6 9 L20.5 9.6 L16 13.6 L17.3 19.5 L12 16.5 L6.7 19.5 L8 13.6 L3.5 9.6 L9.4 9 Z"/>,
              onClick: () => setState(st => ({ ...st, tab: "lineup" })) },
            { key: "memories", label: "Memories", count: _countMoments(),
              icon: <><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M3.5 15.5 L9 11 L14 15 L17 12.5 L20.5 15.5"/><circle cx="15.5" cy="9.5" r="1.4"/></>,
              onClick: () => setState(s => ({ ...s, tab: "memories" })) },
            { key: "crew", label: "Crew", count: crewCount,
              icon: <><circle cx="9" cy="9" r="3"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M3.5 19 C4 15.5 6.3 14 9 14 C11.7 14 14 15.5 14.5 19 M14.5 14.2 C17.6 13.8 19.8 15.5 20.5 18.5"/></>,
              onClick: () => document.getElementById("plursky-crew-anchor")?.scrollIntoView({ behavior: "smooth", block: "start" }) },
            { key: "badges", label: "Badges", count: badgesEarnedCount,
              icon: <><circle cx="12" cy="9.5" r="5.5"/><path d="M8.8 14 L7.5 20.5 L12 18.2 L16.5 20.5 L15.2 14"/></>,
              onClick: () => document.getElementById("plursky-badges-anchor")?.scrollIntoView({ behavior: "smooth", block: "start" }) },
          ].map(a => (
            <button key={a.key} data-me-action={a.key} onClick={a.onClick}
              aria-label={`${a.label}${a.count ? `, ${a.count}` : ""}`}
              style={{
                display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
                minWidth: 0, padding: "4px 0", border: "none", background: "none", cursor: "pointer",
                color: "var(--ink)", fontFamily: "inherit",
              }}>
              <span aria-hidden="true" style={{
                width: 52, height: 52, borderRadius: 26, flexShrink: 0,
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: "inset 0 0 0 1.5px var(--line-2)", color: "var(--ink)",
              }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{a.icon}</svg>
              </span>
              <span data-fit-words data-fixed-type style={{ font: "500 13px/1.25 var(--f-ui)", color: "var(--ink-2)", textAlign: "center", maxWidth: "100%" }}>{a.label}</span>
              {a.count > 0 && <span className="duo-data-s" style={{ marginTop: -6, color: "var(--ink-3)" }}>{a.count}</span>}
            </button>
          ))}
        </div>

        {/* ── Festival Recap entry (v145) ───────────────────────────
            Spotify-Wrapped-style summary of the weekend — sets caught,
            top stage, top genre, hidden gems. Lives behind a big card
            on Me so it's discoverable but optional. Only renders once
            the festival is over (otherwise the stats are noise). */}
        {typeof window.FESTIVAL_CONFIG?.endMs === "number" && Date.now() > window.FESTIVAL_CONFIG.endMs && (
          <button onClick={() => setState(s => ({ ...s, tab: "recap" }))} style={{
            display: "flex", alignItems: "center", gap: 12,
            width: "100%", padding: "14px 16px", marginBottom: 14,
            background: "var(--s2)", boxShadow: "var(--e1)",
            border: "none", borderRadius: "var(--rad-md)",
            color: "var(--ink)", cursor: "pointer", textAlign: "left",
          }}>
            <span style={{ fontSize: 24, lineHeight: 1, flexShrink: 0, color: "var(--acc-ink)" }}>✦</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="duo-headline">
                Your <span style={{ color: "var(--acc-ink)" }}>{_cfg.brand || "festival"}</span> weekend
              </div>
              <div className="duo-data-s duo-ink2" style={{ marginTop: 4 }}>
                {(n => n > 0 ? `See your recap · ${n} set${n === 1 ? "" : "s"} caught` : "See your recap")(getAttendedCount?.() || 0)}
              </div>
            </div>
            <span style={{ fontSize: 18, opacity: 0.75 }}>→</span>
          </button>
        )}

        {/* ── FESTIVAL section (collapsible) ──────────────────── */}
        <div data-animate style={{ marginTop: 10, marginBottom: 18 }}>
          <button onClick={() => setFestivalOpen(o => !o)} aria-expanded={festivalOpen} style={{
            width: "100%", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "space-between",
            background: "transparent", border: "none", cursor: "pointer", padding: "0 0 4px",
            textAlign: "left", color: "var(--ink)",
          }}>
            <h2 className="duo-sect">Festival</h2>
            <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              style={{ flexShrink: 0, transition: "transform 0.25s var(--ease-spring)", transform: festivalOpen ? "rotate(90deg)" : "rotate(0deg)" }}>
              <path d="M9 18 L15 12 L9 6"/>
            </svg>
          </button>
          <div style={{
            display: "grid",
            gridTemplateRows: festivalOpen ? "1fr" : "0fr",
            transition: "grid-template-rows 0.3s var(--ease-smooth)",
          }}>
            <div style={{ overflow: "hidden" }}>
              {/* The festival page owns Save/Unsave (v341). Saving is separate
                  from entering: browsing a festival never saves it, and saving
                  never navigates. */}
              <div className="me-group">
              {typeof FestivalSaveRow === "function" && (
                <FestivalSaveRow festivalId={FESTIVAL_CONFIG?.id} name={FESTIVAL_CONFIG?.shortName || FESTIVAL_CONFIG?.name} />
              )}
              {/* Back to General Home. The scoped plan is untouched — this
                  changes the screen, not active_festival_id or any saved key. */}
              <MeRow onClick={() => setState(s => ({ ...s, tab: "landing", artist: null }))}
                icon="grid" title="All festivals" sub="Your plan is kept" />
              {typeof ArtistsDirectoryRow === "function" && <ArtistsDirectoryRow />}
              </div>
              <HistoryRecordsSection state={state} setState={setState} />
              <div style={{ marginTop: 14 }}/>
              <div id="plursky-badges-anchor"/>
              {/* v227: always collapsed by default — 13 rows of badges per
                  festival is a wall; the grid card already shows the count */}
              <Collapsible title="Badges" icon="badge" sub="What you've earned this festival"><BadgesSection state={state} /></Collapsible>
              <div style={{ marginTop: 14 }}/>
              <button
                onClick={() => setState({ ...state, tab: "spotify" })}
                className="duo-card"
                style={{
                  display: "flex", alignItems: "center", gap: 12,
                  width: "100%", padding: "12px 16px", marginBottom: 14,
                  border: "none", cursor: "pointer", textAlign: "left",
                }}>
                <div style={{
                  width: 40, height: 40, borderRadius: 40, flexShrink: 0,
                  background: state.spotifyConnected ? "var(--spotify)" : "var(--s3)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={state.spotifyConnected ? "var(--on-spotify)" : "var(--ink)"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="7" cy="17" r="2.5"/><circle cx="17" cy="15" r="2.5"/>
                    <path d="M9.5 17 L9.5 5 L19.5 3 L19.5 15"/>
                  </svg>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="duo-headline" style={{ color: "var(--ink)" }}>
                    {state.spotifyConnected ? "Music · matched" : "Music"}
                  </div>
                  <div className="duo-body-s duo-ink2" style={{ marginTop: 2 }}>
                    {state.spotifyConnected ? "Top artists and discoveries" : "Apple Music matches and playlists"}
                  </div>
                </div>
                <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                  <path d="M9 18 L15 12 L9 6"/>
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* ── SOCIAL section (collapsible) ─────────────────────── */}
        <div style={{ marginBottom: 18 }}>
          <button onClick={() => setSocialOpen(o => !o)} aria-expanded={socialOpen} style={{
            width: "100%", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "space-between",
            background: "transparent", border: "none", cursor: "pointer", padding: "0 0 4px",
            textAlign: "left", color: "var(--ink)",
          }}>
            <h2 className="duo-sect">Friends &amp; crew</h2>
            <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              style={{ flexShrink: 0, transition: "transform 0.25s var(--ease-spring)", transform: socialOpen ? "rotate(90deg)" : "rotate(0deg)" }}>
              <path d="M9 18 L15 12 L9 6"/>
            </svg>
          </button>
          <div style={{
            display: "grid",
            gridTemplateRows: socialOpen ? "1fr" : "0fr",
            transition: "grid-template-rows 0.3s var(--ease-smooth)",
          }}>
            <div style={{ overflow: "hidden" }}>
              <div style={{ marginBottom: 14 }}>
                <FriendsCard state={state} setState={setState} />
              </div>
              <div id="plursky-crew-anchor" style={{ marginBottom: 14, scrollMarginTop: 12 }}>
                <CrewCard state={state} />
              </div>
              <AccountCard state={state} setState={setState} />
            </div>
          </div>
        </div>

        {/* Appearance sits in the open, not inside Settings: one tap. */}
        <AppearanceRow />

        {/* Settings — folds Notifications, Battery saver, Pack list, and the
            setup-wizard re-run into one disclosure to keep the festival top
            of the page above the fold. */}
        <div style={{ marginBottom: 14 }}>
          <button
            onClick={() => setSettingsOpen(o => !o)}
            aria-expanded={settingsOpen}
            className="duo-card"
            style={{
              width: "100%", padding: "12px 16px", minHeight: 60,
              border: "none", cursor: "pointer", textAlign: "left",
              display: "flex", alignItems: "center", gap: 12,
              fontFamily: "inherit", color: "var(--ink)",
            }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="duo-headline">Settings</div>
              <div className="duo-body-s duo-ink2" style={{ marginTop: 2 }}>
                Notifications, battery, pack list
              </div>
            </div>
            <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              style={{ flexShrink: 0, transition: "transform 0.25s var(--ease-spring)", transform: settingsOpen ? "rotate(90deg)" : "rotate(0deg)" }}>
              <path d="M9 18 L15 12 L9 6"/>
            </svg>
          </button>
          {settingsOpen && (
            <div style={{ marginTop: 10 }}>
              <NotificationsCard state={state} />
              <BatterySaverCard />
              <SetTrackingCard />
              <PackListCard />
              <div style={{ marginTop: 14 }}>
                <button onClick={() => window.plurskyOpenPersonalize?.()} className="duo-btn" style={{
                  background: "var(--s3)", color: "var(--ink)", minHeight: 44,
                }}>
                  Personalize Plursky
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Safety & Wellness — harm-reduction one tap away. Collapses
            post-festival (on-site teams aren't relevant once it's over). */}
        {_mePostFest ? (
          <Collapsible title="Safety & care" icon="shield"><SafetyCards /></Collapsible>
        ) : (<>
          <h2 className="duo-sect" style={{ marginTop: 24 }}>Safety &amp; care</h2>
          <div className="duo-body-s duo-ink2" style={{ marginTop: 4, marginBottom: 12 }}>
            Where to get help, and what to read before you go.
          </div>
          <SafetyCards state={state} setState={setState} />
        </>)}

        {/* Your headliners — saved tier-3 sets, tappable to artist screen.
            Replaces the old static "Memories" grid which was unlinked
            decoration. Hidden if the user hasn't saved any headliners yet. */}
        {(() => {
          const savedHeadliners = state.saved
            .map(id => ARTISTS.find(a => a.id === id))
            .filter(a => a && a.tier === 3)
            .slice(0, 6);
          if (savedHeadliners.length === 0) return null;
          return (
            <>
              <h2 className="duo-sect" style={{ marginTop: 24, marginBottom: 6 }}>Your headliners</h2>
              <div style={{ display: "flex", flexDirection: "column" }}>
                {savedHeadliners.map(a => {
                  const st = STAGES.find(x => x.id === a.stage);
                  return (
                    <button key={a.id} onClick={() => setState({ ...state, artist: a.id })} className="duo-lrow duo-press" style={{
                      display: "flex", width: "auto", color: "var(--ink)",
                    }}>
                      <span className="duo-data-s duo-ink2" style={{ width: 72, flexShrink: 0 }}>
                        {FESTIVAL_CONFIG.dayDates[a.day]?.short || ""}<br/>{setTimesUnconfirmed(a) ? null : fmt12(a.start)}
                      </span>
                      {typeof DuoAvatar === "function" && <DuoAvatar name={a.name} size={42} />}
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span className="duo-headline duo-name" style={{ display: "block", fontWeight: 700 }}>{actDisplayName(a.name)}</span>
                        <span className="duo-body-s duo-ink2" style={{ display: "block" }}>{st?.name || ""}</span>
                        {setTimesUnconfirmed(a) && <span data-set-time-status className="duo-body-s duo-ink2" style={{ display: "block" }}>{SET_TIMES_UNCONFIRMED}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          );
        })()}
        <div style={{
          padding: "20px 0 40px", textAlign: "center",
          borderTop: "1px solid var(--line)", marginTop: 24,
        }}>
          <div className="duo-label duo-ink3" style={{ marginBottom: 4 }}>
            Plursky · {window.FESTIVAL_CONFIG?.shortName || ""}
          </div>
          <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
            <a href="https://plursky.com/privacy" target="_blank" rel="noopener noreferrer"
              className="duo-body-s duo-ink2" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 8px", textDecoration: "none" }}>
              Privacy policy
            </a>
            <a href="https://plursky.com/terms" target="_blank" rel="noopener noreferrer"
              className="duo-body-s duo-ink2" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 8px", textDecoration: "none" }}>
              Terms
            </a>
            <a href="https://plursky.com/photo-credits.html" target="_blank" rel="noopener noreferrer" data-photo-credits-link
              className="duo-body-s duo-ink2" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 8px", textDecoration: "none" }}>
              Photo credits
            </a>
            <button onClick={() => window.open("mailto:hello@plursky.com")}
              className="duo-body-s duo-ink2" style={{ minHeight: 44, padding: "0 8px", background: "none", border: "none", cursor: "pointer" }}>
              Contact
            </button>
          </div>
        </div>
      </ScrollBody>
    </ScreenFrame>
  );
}

function FollowedNudge({ state, setState }) {
  const [followed, setFollowed] = React.useState(null); // null=loading, []=none
  const [expanded, setExpanded] = React.useState(false);

  React.useEffect(() => {
    fetchFollowedEdcArtists(state.saved).then(setFollowed);
  }, [state.saved.join(",")]);

  if (!followed || followed.length === 0) return null;

  const handleSave = (artist) => {
    setState(s => ({ ...s, saved: [...new Set([...s.saved, artist.id])] }));
  };
  const handleSaveAll = () => {
    setState(s => ({ ...s, saved: [...new Set([...s.saved, ...followed.map(a => a.id)])] }));
  };

  return (
    <div className="duo-card" style={{ padding: "14px 16px", marginBottom: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <i aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--spotify)", flexShrink: 0 }} />
        <span className="duo-body-s" style={{ flex: 1, minWidth: 0, fontSize: 15 }}>
          You follow {followed.length} {FESTIVAL_CONFIG.brand || ""} act{followed.length > 1 ? "s" : ""} not in your lineup
        </span>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
        <button onClick={handleSaveAll} className="duo-btn pri" style={{ minHeight: 44, padding: "0 16px", fontSize: 14 }}>Save all</button>
        <button onClick={() => setExpanded(e => !e)} aria-expanded={expanded} className="duo-chip"><span>{expanded ? "Hide" : "View"}</span></button>
      </div>
      {expanded && (
        <div style={{ display: "flex", flexDirection: "column", marginTop: 6 }}>
          {followed.map(a => {
            const st = STAGES.find(s => s.id === a.stage);
            const day = FESTIVAL_CONFIG.dayDates?.[a.day];
            return (
              <div key={a.id} className="duo-lrow">
                <span className="duo-data duo-ink2" style={{ width: 72, flexShrink: 0, fontSize: 13 }}>{setTimesUnconfirmed(a) ? null : fmt12(a.start)}</span>
                <DuoAvatar name={a.name} size={42} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="duo-headline duo-name" style={{ display: "block", fontWeight: 700 }}>{actDisplayName(a.name)}</span>
                  <span className="duo-body-s duo-ink2" style={{ display: "block", fontWeight: 400 }}>{[st?.name, day?.name].filter(Boolean).join(" · ")}</span>
                  {setTimesUnconfirmed(a) && <span data-set-time-status className="duo-body-s duo-ink2" style={{ display: "block", fontWeight: 400 }}>{SET_TIMES_UNCONFIRMED}</span>}
                </span>
                <button onClick={() => handleSave(a)} className="duo-add" aria-pressed="false" aria-label={`Save ${a.name}`}>
                  <span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg></span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Apple Music playlist builder. The only playlist Plursky builds: Spotify is
// read-only here (listening import and artist photos).
// Renders nothing until APPLE_DEV_TOKEN is configured (see spotify-api.jsx),
// so it's invisible until Apple Music is wired up.
function AppleMusicPlaylistButton({ state, soundtrack }) {
  const [status, setStatus] = React.useState("idle"); // idle | working | done | err
  const [result, setResult] = React.useState(null);
  const [prog, setProg]     = React.useState("");
  if (!_appleMusicConfigured()) return null;

  const run = async () => {
    setStatus("working"); setProg("");
    try {
      const r = await createAppleMusicPlaylist(state, { soundtrack, onProgress: setProg });
      setResult(r);
      setStatus(r.ok ? "done" : "err");
    } catch (e) {
      const r = { ok: false, reason: "create_fail", message: String(e?.message || e) };
      r.userMessage = appleMusicFailureMessage(r);
      try { console.warn("[plursky:applemusic] threw", r.message); } catch {}
      setResult(r); setStatus("err");
    }
  };
  const onClick = () => {
    if (status === "working") return;
    // When done, clicking opens the playlist in Apple Music (user-initiated,
    // so popup-safe).
    if (status === "done" && result?.url) { window.open(result.url, "_blank", "noopener"); return; }
    window.plurskyHaptic?.("MEDIUM"); run();
  };

  // Brand tint and border, readable ink (the brand red as 10px text on its own
  // tint fell under AA in both modes).
  let label, bg = "rgba(var(--apple-music-rgb),0.14)", color = "var(--ink)", border = "1px solid var(--apple-music)";
  if (status === "working") {
    label = prog ? `Building · ${prog}` : "Building…";
  } else if (status === "done") {
    const sm = result?.songsMatched || 0;
    const open = result?.url ? " — open ↗" : "";
    const acts = n => `${n} act${n === 1 ? "" : "s"}`;
    const miss = (result?.missed ? ` · ${acts(result.missed)} not found on Apple Music` : "")
      + (result?.unchecked ? ` · ${acts(result.unchecked)} couldn't be checked` : "");
    label = soundtrack && sm > 0
      ? `✓ ${sm} of your songs + ${result?.added - sm} more${miss}${open}`
      : `✓ ${result?.added} tracks in Apple Music${miss}${open}`;
    bg = "var(--apple-music)"; color = "var(--on-apple-music)"; border = "none";
  } else if (status === "err") {
    // The reason stays on the button until the next tap (it used to reset to
    // idle after 4.5 s, and "not connected" never said WHY it could not connect).
    label = result?.userMessage || appleMusicFailureMessage(result) || "Apple Music playlist failed";
    bg = "rgba(var(--alert-rgb),0.16)"; color = "var(--ink)"; border = "1px solid var(--alert)";
  } else {
    label = soundtrack ? "Soundtrack to Apple Music" : "Build Apple Music playlist";
  }

  return (
    <button onClick={onClick} disabled={status === "working"} style={{
      background: bg, color, border, borderRadius: status === "err" ? 14 : 999, padding: "10px 16px",
      maxWidth: "100%", textAlign: "left", overflowWrap: "anywhere",
      cursor: status === "working" ? "wait" : "pointer",
      fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 700,
      transition: "all .2s",
    }}>{label}</button>
  );
}


// ── Festival Archive — multi-festival memory ──────────────────
// Snapshots the current festival's attendance + moments + saved sets
// when the active festival changes (e.g., EDC ends, ACL activates).
// Snapshots are immutable so users can scroll back through past festivals.
const ARCHIVE_KEY = "plursky_festival_archive_v1";

function _readArchive() {
  try { return JSON.parse(localStorage.getItem(ARCHIVE_KEY) || "{}"); } catch { return {}; }
}

function archiveFestival(festivalId, festivalName, festivalConfig) {
  if (!festivalId) return false;
  try {
    const archive = _readArchive();
    // Don't overwrite an existing snapshot — first archive wins (the user
    // explicitly archived) unless empty (auto-archive after re-entry).
    const attended = getAllAttended(festivalId);   // this festival only, never the mixed store
    const moments  = JSON.parse(localStorage.getItem("plursky_moments_v1")  || "{}");
    const saved    = JSON.parse(localStorage.getItem("edc_saved") || "[]");
    const totalAttended = Object.values(attended).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
    const totalMoments  = Object.values(moments).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
    if (totalAttended === 0 && totalMoments === 0 && saved.length === 0) return false;
    archive[festivalId] = {
      id: festivalId,
      name: festivalName,
      brand: festivalConfig?.brand,
      year: festivalConfig?.year,
      dates: festivalConfig?.dates,
      locationShort: festivalConfig?.locationShort,
      archivedAt: new Date().toISOString(),
      saved, attended, moments,
      totalAttended, totalMoments, totalSaved: saved.length,
    };
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(archive));
    return true;
  } catch { return false; }
}

// Auto-archive trigger: stamp the current festival ID on first load. When it
// changes, snapshot the previous one. Runs once per session via a module-level
// flag so multiple component mounts don't re-trigger.
let _archiveCheckDone = false;
let _videoArchiveRecoveryDone = false;
function _recoverCurrentVideoMomentsFromArchive() {
  if (_videoArchiveRecoveryDone) return;
  _videoArchiveRecoveryDone = true;
  try {
    const cur = window.FESTIVAL_CONFIG?.id;
    if (!cur) return;
    const all = _readMoments();
    let changed = false;
    const moves = [];
    for (const night of Object.keys(all)) {
      const arr = Array.isArray(all[night]) ? all[night] : [];
      for (const m of arr) {
        if (!m || m.kind !== "video" || !m._fingerprint) continue;
        if (m.festivalId && m.festivalId !== cur) continue;
        // "Can this clip's capture time be placed AT ALL?" — asked of every
        // festival we hold data for, not just the one on screen.
        // _photoFestivalNight(parsed) with no config falls back to
        // window.FESTIVAL_CONFIG, so a clip from any OTHER festival was
        // unplaceable by definition and therefore always looked broken enough to
        // need recovering, however good its own metadata was.
        const placeable = _festivalClaimantsFor(m.takenAt).length > 0;
        if (m.tagSource === "unknown") continue;      // the user's answer, not a gap
        if (m.tagSource === "manual") continue;       // build 39: a hand pick is never re-guessed
        if (m.tagSource === "off_venue") continue;    // GPS said "not at the festival"; an archive guess does not outrank it
        const needsRecovery = !placeable || !m.artistId || m.tagSource === "fallback" || m.needsRetag;
        if (!needsRecovery) continue;
        const archived = _findArchivedVideoMomentForFingerprint(m._fingerprint);
        const recoveredDate = _momentTakenAtToDateParts(archived?.takenAt);
        if (!archived || !recoveredDate) continue;
        m.takenAt = archived.takenAt;
        m.takenAtSource = "archive-recovered";
        m.artistId = archived.artistId || m.artistId || null;
        // The archived record carries a REAL capture time — copied on the line
        // above, then ignored: the old code stamped `cur`. Note the lookup
        // searches only archive[cur].moments, so `= cur` PROPAGATED that bucket's
        // prior attribution rather than inventing a fresh one. It is still not
        // evidence: the bucket was filled by whichever festival was on screen.
        const claims = _festivalClaimantsFor(archived.takenAt);
        const attributedTo = claims.length === 1 ? claims[0] : null;
        if (!m.festivalId) {
          if (attributedTo) {
            m.festivalId = attributedTo;
            m.festivalAttribution = "capture-time";
            m.festivalStampSource = "capture-time";
          } else {
            // Unprovable — no claimant at all, or two festivals sharing the
            // weekend. Keep the moment exactly where it has always been visible
            // and SAY the attribution is unproven. Evicting it would be a second
            // data-loss bug stacked on the first.
            m.festivalId = cur;
            m.festivalAttribution = "unresolved";
            m.festivalStampSource = "active-fallback";
            if (claims.length > 1) m.festivalCandidates = claims;
          }
        }
        // The night follows the attribution. A night computed against the wrong
        // festival's dayDates is the same guess wearing a different field, which
        // is what _photoFestivalNight(recoveredDate) produced — it falls back to
        // the ACTIVE config. archived.night is kept as the next-best source, but
        // it ranks BELOW evidence because it was itself computed while some
        // other festival may have been on screen.
        const attributedCfg = attributedTo ? window._DATA_SETS?.[attributedTo]?.config : null;
        const evidenceNight = attributedCfg ? _photoFestivalNight(recoveredDate, attributedCfg, null) : null;
        const recoveredNight = evidenceNight || archived.night || _photoFestivalNight(recoveredDate) || m.night;
        m.night = recoveredNight;
        m.tagSource = "archive-recovered";
        m.autoTagged = !!m.artistId;
        m.needsRetag = false;
        m.tagAmbiguous = false;
        m.tagSuggested = false;
        if (String(recoveredNight) !== String(night)) moves.push({ from: night, to: String(recoveredNight), moment: m });
        changed = true;
      }
    }
    for (const move of moves) {
      all[move.from] = (all[move.from] || []).filter(m => m !== move.moment);
      all[move.to] = [...(all[move.to] || []), move.moment];
    }
    if (changed) _writeMoments(all);
  } catch {}
}
// Which festivals' night windows contain this moment's OWN capture time?
//
// Walks _DATA_SETS directly rather than photo-tag's _allDataSets(), which
// filters to registry-`available` festivals (photo-tag.jsx:522). edc-orlando-2026
// is GATED today, so a registry-filtered walk is blind to exactly the festival
// whose clips this migration orphans — and a user cannot switch to a gated
// festival to go find them, because getActiveFestivalId() also requires
// `available`. That combination is what makes a wrong stamp unrecoverable.
//
// Returns EVERY claimant instead of the first. The import-side trust question
// is answered by _someFestivalClaimsCaptureTime, which returns only yes/no —
// all its two callers need, and deliberately incapable of naming a festival.
// This function must name them, and so must return all of them: 10 of the
// registry's 53 night windows are claimed by two festivals running the same
// weekend (lost-lands/nocturnal, lollapalooza/hard-summer, crssd/portola), and
// taking the first would attribute by _DATA_SETS declaration order — an
// ordering accident presented as a fact.
//
// takenAt ONLY. _momentCaptureMs falls back to createdAt, i.e. IMPORT time, which
// would attribute a moment by when the user happened to import it — the same
// guess this function exists to replace, wearing better clothes.
function _festivalClaimantsFor(takenAt) {
  if (!takenAt) return [];
  const sets = window._DATA_SETS || {};
  const date = typeof _momentTakenAtToDateParts === "function" ? _momentTakenAtToDateParts(takenAt) : null;
  if (!date || typeof _photoFestivalNight !== "function") return [];
  const out = [];
  for (const id of Object.keys(sets)) {
    const cfg = sets[id] && sets[id].config;
    if (!cfg || !cfg.dayDates) continue;
    if (_photoFestivalNight(date, cfg, null) != null) out.push(id);
  }
  return out;
}

// Re-checks every STAMPED moment against its own capture time.
//
// The sweep below and #215's recovery only ever stamp an EMPTY festivalId, so a
// moment mis-stamped before them stayed mis-stamped: _activeMoments() keeps a
// moment only when festivalId is the current festival, so an EDC clip stamped
// ACL is unreachable from EDC. But capture time proves a CONFLICT, not who
// wrote the stamp. A legacy active-festival stamp and a correct one can be
// field-identical except for takenAt, and tagSource only says how the ARTIST
// was found. So an existing festivalId is replaced automatically only when
// festivalStampSource says the machine wrote it as a fallback (or, for records
// older than that field, festivalAttribution is "unresolved"; see below):
//   · stamp source "active-fallback" (or no source + "unresolved") + exactly
//     one claimant that disagrees + a trusted capture time -> correct
//     festivalId AND night AND bucket together
//   · anything else that disagrees (user, check-in, capture-time, or no
//     stored source and no "unresolved" marker, which covers most records
//     written before this field existed) -> keep the stamp, and record the conflict in festivalReview so
//     the NEEDS REVIEW group shows it and a person can settle it.
//   · a record whose stamp agrees with its capture time is untouched, and a
//     stale festivalReview is dropped.
//
// Runs on every boot, and every write triggers the cloud sync, so every branch
// compares before it writes: a second pass over its own output is a no-op.
// Returns whether anything changed; the caller writes.
function _reconcileFestivalStamps(moments) {
  let changed = false;
  const moves = [];
  for (const bucket of Object.keys(moments || {})) {
    const arr = moments[bucket];
    if (!Array.isArray(arr)) continue;
    for (const m of arr) {
      if (!m || !m.festivalId || !m.takenAt) continue;   // no stamp, or no evidence
      // Filed by "Scan past festivals" under a Past Festivals edition id. Only
      // live festivals are claimants, so none can ever claim a past capture
      // time; checking would flag every past photo "no-claimant".
      if (m.festivalStampSource === "past-edition") continue;
      // A capture time this parser cannot read is NO evidence, not "no festival
      // claims it". _festivalClaimantsFor returns [] for both, and reading the
      // first as the second flagged every unparseable record "no-claimant"
      // (measured: an ISO "2026-05-16T05:40:00.000Z" takenAt inside EDC's own
      // dates went to Needs Review).
      //
      // v350 (live 7:58-8:19 CT on 2026-09-24) did make that mistake and
      // PERSISTED it, so skipping alone would keep that false flag forever.
      // Drop exactly that review: "no-claimant" on a time we cannot read is
      // the v350 bug's signature, since a real "no-claimant" needs a readable
      // time. Any other review reason is left alone.
      if (!_momentTakenAtToDateParts(m.takenAt)) {
        if (m.festivalReview && m.festivalReview.reason === "no-claimant") {
          delete m.festivalReview;
          changed = true;
        }
        continue;
      }
      const claims = _festivalClaimantsFor(m.takenAt);
      if (claims.includes(m.festivalId)) {
        if (m.festivalReview) { delete m.festivalReview; changed = true; }
        continue;
      }
      // A person kept this exact stamp for this exact capture time in Needs
      // Review (#228). The same conflict is not flagged again; a different
      // stamp or capture time is a new conflict and is judged below.
      if (_festivalConflictSettled(m)) {
        if (m.festivalReview) { delete m.festivalReview; changed = true; }
        continue;
      }
      const claimant = claims.length === 1 ? claims[0] : null;
      const cfg = claimant ? window._DATA_SETS?.[claimant]?.config : null;
      const date = claimant ? _momentTakenAtToDateParts(m.takenAt) : null;
      const night = cfg && date ? _photoFestivalNight(date, cfg, null) : null;
      // A record with no stored stamp source but festivalAttribution
      // "unresolved" was stamped by #213's sweep or #215's recovery: those are
      // the only writers of "unresolved", and both write it in the same
      // statement as a machine fallback stamp (lane ruling 2026-09-24).
      const machineStamp = m.festivalStampSource === "active-fallback"
        || (!m.festivalStampSource && m.festivalAttribution === "unresolved");
      if (claimant && night != null && !m.dateUnverified && machineStamp) {
        const move = _restampMoment(m, bucket, claimant, night, "capture-time");
        if (move) moves.push(move);
        changed = true;
        continue;
      }
      const review = {
        reason: claims.length > 1 ? "multiple-claimants"
          : claims.length === 0 ? "no-claimant"
          : m.dateUnverified ? "unverified-capture-time"
          : "unproven-stamp",
        existingFestivalId: m.festivalId,
        claimant,
        candidates: claims,
        takenAt: m.takenAt,
        takenAtSource: m.takenAtSource || null,
        dateUnverified: !!m.dateUnverified,
        stampSource: m.festivalStampSource || "unknown",
      };
      if (JSON.stringify(m.festivalReview) !== JSON.stringify(review)) {
        m.festivalReview = review;
        changed = true;
      }
    }
  }
  _applyMomentMoves(moments, moves);
  return changed;
}

// Files a moment under another festival: festivalId, night and bucket in one
// step, because festivalId with the old night or the old bucket would file it
// under a night the festival never had. The boot pass above and Needs
// Review's Move (#228) both go through here: one repair, two doors. Returns
// the bucket move for _applyMomentMoves, or null when the bucket is unchanged.
function _restampMoment(m, bucket, festivalId, night, source) {
  m.festivalId = festivalId;
  m.festivalAttribution = source;
  m.festivalStampSource = source;
  m.night = night;
  delete m.festivalCandidates;
  delete m.festivalReview;
  delete m.festivalSettled;
  return String(night) !== String(bucket) ? { from: String(bucket), to: String(night), moment: m } : null;
}

function _applyMomentMoves(moments, moves) {
  for (const move of moves) {
    moments[move.from] = (moments[move.from] || []).filter(x => x !== move.moment);
    if (!moments[move.from].length) delete moments[move.from];
    moments[move.to] = [...(moments[move.to] || []), move.moment];
  }
}

// #228: Keep records which conflict was settled, so a later change to the
// stamp or the capture time is judged afresh instead of staying settled.
function _festivalConflictSettled(m) {
  const k = m && m.festivalSettled;
  return !!k && k.festivalId === m.festivalId && k.takenAt === m.takenAt;
}

// The festivals a flagged moment may move to: only ones its review names as
// claiming the capture time, that are loaded, and that are not its current
// stamp. "no-claimant" has nowhere true to go, so it offers none.
function _festivalMoveTargets(review) {
  if (!review || review.reason === "no-claimant") return [];
  const named = Array.isArray(review.candidates) && review.candidates.length ? review.candidates
    : review.claimant ? [review.claimant] : [];
  return named.filter((id, i) => id && named.indexOf(id) === i && id !== review.existingFestivalId && !!window._DATA_SETS?.[id]?.config);
}

// #228: a person settles a festival conflict from Needs Review.
//   keep: the stamp stays; the stamp is the user's now, and this conflict is
//         recorded as settled so the boot pass does not flag it again.
//   move: re-files the moment under a festival the review names, through the
//         boot pass's own _restampMoment, with the night recomputed from that
//         festival's calendar.
// Returns a new store, or null when the action does not apply (no review,
// a target the review does not name, or no night for the capture time).
function _settleFestivalReview(all, momentId, action, targetId) {
  const next = { ...(all || {}) };
  for (const bucket of Object.keys(next)) {
    const arr = next[bucket];
    if (!Array.isArray(arr)) continue;
    const i = arr.findIndex(x => x && x.id === momentId);
    if (i < 0) continue;
    const m = { ...arr[i] };
    if (!m.festivalReview || !m.festivalId) return null;
    if (action === "keep") {
      m.festivalStampSource = "user";
      m.festivalSettled = { festivalId: m.festivalId, takenAt: m.takenAt };
      delete m.festivalReview;
      next[bucket] = arr.map((x, j) => (j === i ? m : x));
      return next;
    }
    if (action !== "move" || !_festivalMoveTargets(m.festivalReview).includes(targetId)) return null;
    const cfg = window._DATA_SETS[targetId].config;
    const date = _momentTakenAtToDateParts(m.takenAt);
    const night = date ? _photoFestivalNight(date, cfg, null) : null;
    if (night == null) return null;
    const move = _restampMoment(m, bucket, targetId, night, "user");
    next[bucket] = arr.map((x, j) => (j === i ? m : x));
    if (move) _applyMomentMoves(next, [move]);
    return next;
  }
  return null;
}

function _maybeAutoArchive() {
  if (_archiveCheckDone) return;
  try {
    const cur = window.FESTIVAL_CONFIG?.id;
    // The once-per-load flag is consumed only by a run that can actually do
    // something. It used to be set ABOVE this guard, so a load where
    // FESTIVAL_CONFIG was not ready at the 100 ms timeout burned the flag on a
    // run that returned immediately — and migration never ran again for that
    // whole session, leaving every legacy moment unattributed.
    if (!cur) return;
    _archiveCheckDone = true;
    const lastSeen = localStorage.getItem("plursky_last_festival_id");
    // Backfill festivalId on legacy moments (pre-v204) so multi-festival
    // scoping works.
    //
    // This used to stamp every unstamped moment with `lastSeen || cur` in one
    // sweep — a guess about a mixed bucket, applied to records whose own capture
    // time disproves it. Measured 2026-09-17 with ACL active on a first load: a
    // clip shot 2026-05-15 (EDC Las Vegas) and one shot 2026-11-06 (EDC Orlando)
    // were both stamped `acl-2026`, whose window is Oct 2-4 & 9-11.
    // _activeMoments() keeps a moment only when its festivalId is the current
    // one, so neither clip could be reached from the festival it was shot at —
    // photo-tag.jsx:486 already spelled out that this is "not a display glitch
    // you can switch away from".
    //
    // The defect was never the guess itself. It was that the guess was
    // INDISTINGUISHABLE FROM EVIDENCE, and therefore permanent. So: where the
    // record's own capture time proves an owner, use it; where it cannot, keep
    // the record exactly where it has always been visible and SAY that the
    // attribution is unproven, so a later pass (or a review surface) can fix it.
    let sweptCleanly = false;
    try {
      const moments = _readMoments();
      let changed = false;
      for (const arr of Object.values(moments)) {
        if (!Array.isArray(arr)) continue;
        for (const m of arr) {
          if (!m || m.festivalId) continue;          // already attributed: never re-stamp
          const claims = _festivalClaimantsFor(m.takenAt);
          if (claims.length === 1) {
            m.festivalId = claims[0];
            m.festivalAttribution = "capture-time";
            m.festivalStampSource = "capture-time";
          } else {
            m.festivalId = lastSeen || cur;
            m.festivalAttribution = "unresolved";
            m.festivalStampSource = "active-fallback";
            if (claims.length > 1) m.festivalCandidates = claims;
          }
          changed = true;
        }
      }
      // Same read/write cycle as the sweep, so the two passes cannot interleave
      // writes or double-fire the cloud sync.
      if (_reconcileFestivalStamps(moments)) changed = true;
      if (changed) _writeMoments(moments);
      sweptCleanly = true;
    } catch {}
    if (lastSeen && lastSeen !== cur) {
      // Festival switched — snapshot the previous one's data BEFORE it's
      // co-mingled with the new festival
      const archive = _readArchive();
      if (!archive[lastSeen]) {
        // Need the old config to populate the snapshot meta; pull from registry
        const reg = window.FESTIVALS_REGISTRY || [];
        const prevCfg = reg.find(r => r.config?.id === lastSeen)?.config;
        archiveFestival(lastSeen, prevCfg?.name || lastSeen, prevCfg);
      }
    }
    // Advance the pointer ONLY when the sweep actually completed. `lastSeen` is
    // the sole evidence a later load has for attributing the records this run
    // could not prove. The old code set it inside the OUTER try, so a backfill
    // that threw (quota, corrupt JSON) still moved the pointer to `cur` — the
    // failure was swallowed, the evidence was destroyed, and the next load then
    // guessed `cur` for everything with nothing left to contradict it.
    if (sweptCleanly) localStorage.setItem("plursky_last_festival_id", cur);
  } catch {}
}
if (typeof window !== "undefined") setTimeout(_maybeAutoArchive, 100);
if (typeof window !== "undefined") setTimeout(_recoverCurrentVideoMomentsFromArchive, 200);

// ── "Your Festival Year" (v226 · integrations #6) ─────────────
// Cross-festival ANNUAL aggregate: archive snapshots + the live active
// festival → one Wrapped-style summary. Lineups for non-active festivals
// resolve via the top-level data.jsx globals (everything is global across
// <script type=text/babel> — see CLAUDE.md §5), so archived attended IDs
// still map to artist names after a festival switch.
function _artistsForFestival(festId) {
  try {
    if (window.FESTIVAL_CONFIG?.id === festId) return window.ARTISTS || [];
    // Registry-keyed lookup (v228): _DATA_SETS (data.jsx) holds every
    // festival's ORIGINAL lineup. The pre-v228 fallthrough returned bare
    // ARTISTS — but data.jsx's window export overwrites that with the
    // ACTIVE lineup, so archived festivals resolved against the wrong
    // artist list (verified: EDC lookup returned ACL names).
    const set = (window._DATA_SETS || {})[festId];
    if (set?.artists) return set.artists;
  } catch {}
  return window.ARTISTS || [];
}

function _computeFestivalYear() {
  const CFG = window.FESTIVAL_CONFIG || {};
  const entries = [];

  // Past festivals from the archive (the active one is read live below —
  // an archived copy of the current id would be stale, so skip it)
  try {
    Object.values(_readArchive()).forEach(f => {
      if (!f || f.id === CFG.id) return;
      entries.push({
        id: f.id, name: f.name || f.id, brand: f.brand, year: f.year,
        dates: f.dates, attended: f.attended || {}, moments: f.totalMoments || 0,
        archived: true,
      });
    });
  } catch {}

  // Active festival, live data
  try {
    entries.push({
      id: CFG.id, name: CFG.name || CFG.id, brand: CFG.brand, year: CFG.year,
      dates: CFG.dates, attended: getAllAttended(),
      moments: Object.values(_activeMoments(_readMoments())).flat().length,
      archived: false,
    });
  } catch {}

  // Per-festival stats: sets, artist names (for cross-festival top
  // artists), minutes on dancefloors from lineup set times.
  const artistCounts = {};
  const festivals = [];
  let totalSets = 0, totalMoments = 0, totalMin = 0;
  entries.forEach(e => {
    const lineup = _artistsForFestival(e.id);
    let sets = 0;
    Object.values(e.attended || {}).forEach(ids => (Array.isArray(ids) ? ids : []).forEach(aid => {
      sets++;
      const a = lineup.find(x => x.id === aid);
      if (a?.name) artistCounts[a.name] = (artistCounts[a.name] || 0) + 1;
      if (a?.start && a?.end) {
        const sm = window.toNightMin?.(a.start) || 0;
        const em = window.toNightMin?.(a.end)   || 0;
        totalMin += Math.max(0, em - sm);
      }
    }));
    if (sets === 0 && e.moments === 0) return; // nothing happened there
    festivals.push({ id: e.id, name: e.name, brand: e.brand, year: e.year, dates: e.dates, sets, moments: e.moments, archived: e.archived });
    totalSets += sets;
    totalMoments += e.moments;
  });

  const topArtists = Object.entries(artistCounts)
    .sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([name, count]) => ({ name, count }));
  const years = festivals.map(f => f.year).filter(Boolean);

  return {
    year: years.length ? Math.max(...years) : (CFG.year || new Date().getFullYear()),
    festivals,
    totalFestivals: festivals.length,
    archivedCount: festivals.filter(f => f.archived).length,
    totalSets, totalMoments, totalMin, topArtists,
  };
}

// ── Festival Recap (v145) ─────────────────────────────────────
// Spotify-Wrapped-style post-festival summary. Stitches together the
// attendance store (plursky_attended_v1), saved sets, Memories moments,
// and any cached Spotify popularity stats into a series of full-bleed
// cards that scroll vertically. No "tap to next" gesture — just a clean
// long-form recap the user can screenshot at will.
function _computeRecap(state) {
  const attended = getAllAttended();                // { night: artistId[] }
  const moments  = _activeMoments(_readMoments());   // active-festival { night: moment[] }
  const ARTISTS  = window.ARTISTS || [];
  const STAGES   = window.STAGES  || [];
  const CFG      = window.FESTIVAL_CONFIG;

  // Flatten to attended-artist objects with night info
  const caughtArtists = [];
  Object.keys(attended).forEach(n => {
    (attended[n] || []).forEach(id => {
      const a = ARTISTS.find(x => x.id === id);
      if (a) caughtArtists.push({ ...a, _night: +n });
    });
  });
  const setsCount = caughtArtists.length;

  // Time spent (minutes) across all attended sets
  const totalMin = caughtArtists.reduce((sum, a) => {
    const sm = window.toNightMin?.(a.start) || 0;
    const em = window.toNightMin?.(a.end)   || 0;
    return sum + Math.max(0, em - sm);
  }, 0);

  // Sets per night → busiest night
  const byNight = {};
  caughtArtists.forEach(a => { byNight[a._night] = (byNight[a._night] || 0) + 1; });
  const busiestNight = Object.keys(byNight).sort((x, y) => byNight[y] - byNight[x])[0];
  const busiestNightCount = busiestNight ? byNight[busiestNight] : 0;
  const busiestNightLabel = busiestNight && CFG?.dayDates?.[busiestNight]?.name || `Night ${busiestNight || "—"}`;

  // Sets per stage → top stage
  const byStage = {};
  const stageMinutes = {};
  caughtArtists.forEach(a => {
    byStage[a.stage] = (byStage[a.stage] || 0) + 1;
    const sm = window.toNightMin?.(a.start) || 0;
    const em = window.toNightMin?.(a.end)   || 0;
    stageMinutes[a.stage] = (stageMinutes[a.stage] || 0) + Math.max(0, em - sm);
  });
  const topStageId = Object.keys(stageMinutes).filter(k => stageMinutes[k] > 0).sort((x, y) => stageMinutes[y] - stageMinutes[x])[0];
  const topStage   = topStageId ? STAGES.find(s => s.id === topStageId) : null;
  const topStageMin = topStageId ? stageMinutes[topStageId] : 0;

  // Genre tally
  const byGenre = {};
  // An act with no known genre is stored as "—": that is not a genre to report.
  const genreOf = a => /[a-z0-9]/i.test(a.genre || "") ? a.genre : "";
  caughtArtists.filter(genreOf).forEach(a => { byGenre[a.genre] = (byGenre[a.genre] || 0) + 1; });
  const topGenre = Object.keys(byGenre).sort((x, y) => byGenre[y] - byGenre[x])[0] || null;

  // First and last set (chronologically across all 3 nights)
  const _artistEpoch = (a) => {
    const dm = CFG?.dayDates?.[a._night];
    if (!dm) return 0;
    const [h, m] = a.start.split(":").map(Number);
    const adjustH = h < 6 ? h + 24 : h;
    return dm.midnightUtc + adjustH * 3600000 + m * 60000;
  };
  // Bookends need real times: an untimed set (unconfirmed or TBA) has no
  // place in "you opened with / closed with", and parsed to NaN here.
  const chronological = caughtArtists.filter(a => window.setTimingMin?.(a)).sort((x, y) => _artistEpoch(x) - _artistEpoch(y));
  const firstSet = chronological[0] || null;
  const lastSet  = chronological[chronological.length - 1] || null;

  // Headliners caught
  const headlinersCaught = caughtArtists.filter(a => a.tier === 3);
  const headlinerNames = headlinersCaught.map(a => a.name);

  // Sunrise sets caught (started at or after 04:00 next-day, i.e. early-AM)
  const sunriseSets = caughtArtists.filter(a => {
    const h = a.start ? Number(a.start.split(":")[0]) : -1;
    return h >= 4 && h <= 8;
  });

  // Hidden gem: lowest Spotify popularity among the artists they caught
  // (requires the spotify_artist_data_v1 cache that artist.jsx populates).
  let hiddenGem = null;
  let topByPop  = null;
  try {
    const cache = JSON.parse(localStorage.getItem("spotify_artist_data_v1") || "{}");
    const annotated = caughtArtists
      .map(a => {
        // The cache is keyed by name: a namesake's numbers are not this act's.
        const c = nameLookupHeld(a.name) ? null : cache[a.name.toLowerCase()];
        return c?.popularity > 0 ? { ...a, _pop: c.popularity } : null;
      })
      .filter(Boolean);
    if (annotated.length) {
      annotated.sort((x, y) => x._pop - y._pop);
      hiddenGem = annotated[0];
      topByPop  = annotated[annotated.length - 1];
    }
  } catch {}

  // Memories
  const allMoments = Object.values(moments).flat();
  const photoMoments = allMoments.filter(m => m.photoId);
  const videoMoments = allMoments.filter(m => m.kind === "video");
  // v148: hero-photo candidate — earliest photo we have so the hero card
  // reads chronologically. Image-only (videos render slow/heavy as a bg).
  const heroPhotoMoment = photoMoments
    .filter(m => m.kind !== "video")
    .slice()
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))[0] || null;

  // v147: stages visited (unique stages with ≥1 attended set)
  const stagesVisited = Array.from(new Set(caughtArtists.map(a => a.stage)))
    .filter(id => STAGES.some(s => s.id === id));   // no stage published yet is not a stage
  const stagesVisitedNames = stagesVisited
    .map(id => STAGES.find(s => s.id === id))
    .filter(Boolean)
    .map(s => s.name);

  // v147: walking distance estimate — sum minutes from WALK_PAIRS for every
  // stage-to-stage transition in chronological attendance, then convert to
  // approximate metres at festival pace (~75 m/min).
  const _artistEpochM = (a) => {
    const dm = CFG?.dayDates?.[a._night];
    if (!dm || !a.start) return 0;
    const [h, m] = a.start.split(":").map(Number);
    return dm.midnightUtc + (h < 6 ? h + 24 : h) * 3600000 + m * 60000;
  };
  const walkSequence = caughtArtists.slice().sort((a, b) => _artistEpochM(a) - _artistEpochM(b));
  let walkingMinutesLo = 0, walkingMinutesHi = 0;
  // WALK_PAIRS is EDC Las Vegas geometry keyed by BARE stage id, and EDC
  // Orlando reuses four of those ids — so this sum only means anything on the
  // festival the table was measured at. Off it every pair misses, the totals
  // stay 0, and the walking card hides itself (the `> 0` guards at the render
  // sites). That is the honest answer, not a distance nobody measured.
  const _walkTableOk = !!(CFG && CFG.id === window.WALK_TABLE_FESTIVAL_ID);
  const WP = _walkTableOk ? (window.WALK_PAIRS || {}) : {};
  const PK = window._pairKey || ((a, b) => a < b ? `${a},${b}` : `${b},${a}`);
  for (let i = 1; i < walkSequence.length; i++) {
    const prev = walkSequence[i - 1].stage;
    const cur  = walkSequence[i].stage;
    if (prev === cur) continue;
    const pair = WP[PK(prev, cur)];
    if (!pair) continue;
    walkingMinutesLo += pair[0];
    walkingMinutesHi += pair[1];
  }
  const walkingMetersLo = Math.round(walkingMinutesLo * 75);
  const walkingMetersHi = Math.round(walkingMinutesHi * 75);

  // v147: B2B sets caught — artist names containing "b2b" or " b2b "
  const b2bSets = caughtArtists.filter(a => /\bb2b\b/i.test(a.name));

  // Set tracking (spec PR 4): sets it timed, counted from attendanceVerdict.
  const tracked = setTrackSummary(typeof activeLineup === "function" ? activeLineup() : ARTISTS, CFG);

  return {
    setsCount,
    totalMin,
    tracked,
    nights: Object.keys(byNight).length,
    busiestNightLabel,
    busiestNightCount,
    topStage, topStageMin,
    topGenre,
    firstSet, lastSet,
    headlinersCaught: headlinersCaught.length,
    headlinerNames,
    sunriseSetsCount: sunriseSets.length,
    hiddenGem, topByPop,
    momentsCount: allMoments.length,
    photosCount:  photoMoments.length,
    videosCount:  videoMoments.length,
    stagesVisitedCount: stagesVisited.length,
    stagesVisitedNames,
    walkingMinutesLo, walkingMinutesHi,
    walkingMetersLo,  walkingMetersHi,
    b2bCount: b2bSets.length,
    b2bNames: b2bSets.map(a => a.name),
    heroPhotoMoment,
    // v148: saved-but-not-attended = the ones you marked then missed.
    // Trim to the most "valuable" — by tier desc, then by chronological order.
    missedSaved: (state.saved || [])
      .map(id => ARTISTS.find(a => a.id === id))
      .filter(a => a && !caughtArtists.some(ca => ca.id === a.id))
      .sort((a, b) => (b.tier || 0) - (a.tier || 0))
      .slice(0, 6),

    // S2: Genre breakdown from caught artists
    genreBreakdown: (() => {
      const counts = {};
      caughtArtists.forEach(a => {
        const g = genreOf(a).toLowerCase();
        if (g) counts[g] = (counts[g] || 0) + 1;
      });
      return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([genre, count]) => ({ genre, count }));
    })(),

    // S4: Festival vibe score — energy heuristic from genres
    vibeScore: (() => {
      const highEnergy = ["dubstep","bass","hardstyle","hardcore","drum and bass","dnb","tech house","techno","riddim","psytrance","hard dance"];
      const chill = ["ambient","downtempo","lofi","acoustic","folk","singer-songwriter","jazz","blues"];
      let energy = 0, total = 0;
      caughtArtists.forEach(a => {
        const g = genreOf(a).toLowerCase();
        if (!g) return;
        total++;
        if (highEnergy.some(k => g.includes(k))) energy++;
        else if (chill.some(k => g.includes(k))) energy -= 0.3;
        else energy += 0.5;
      });
      return total > 0 ? Math.min(100, Math.max(0, Math.round(energy / total * 100))) : null;
    })(),
  };
}

// "EDC LV 2026" already carries its year, "Escape" does not: print the year
// once either way ("YOUR EDC LV 2026 · 2026" was the recap kicker's bug).
function _festivalYearKicker(cfg) {
  const name = String(cfg?.shortName || "FESTIVAL").toUpperCase();
  const year = cfg?.year ? String(cfg.year) : "";
  return !year || new RegExp(`\\b${year}\\b`).test(name) ? name : `${name} · ${year}`;
}

function _fmtHrsMin(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}M`;
  if (m === 0) return `${h}H`;
  return `${h}H ${m}M`;
}

function _aggregateSoundtrack(moments) {
  const songMap = {};
  for (const m of Object.values(moments)) {
    if (!m.artistId || !m.takenAt) continue;
    const { fid, artists } = _momentFestival(m);
    const artist = artists.find(a => a.id === m.artistId);
    if (!artist) continue;
    const cached = _setlistCache[_tracklistKey(artist.name, fid)];
    if (!cached || cached.source !== "1001tracklists") continue;
    const match = _matchSongAtTime(artist, cached, m.takenAt, fid);
    if (!match) continue;
    const key = match.song.toLowerCase();
    if (!songMap[key]) songMap[key] = { song: match.song, count: 0, artists: new Set() };
    songMap[key].count++;
    songMap[key].artists.add(artist.name);
  }
  return Object.values(songMap).sort((a, b) => b.count - a.count);
}

// ── Festival Wrapped — Spotify-style swipeable story ─────────────
function WrappedStory({ recap, onClose }) {
  const [idx, setIdx] = React.useState(0);
  const [plusOpen, setPlusOpen] = React.useState(false);
  const CFG = window.FESTIVAL_CONFIG || {};
  const heroUrl = useMomentPhoto(recap.heroPhotoMoment?.photoId);

  const cards = React.useMemo(() => {
    const c = [];
    // Stages are left out when none was published: "0 stages" is not a fact.
    const n = (v, word) => `${v} ${word}${v === 1 ? "" : "s"}`;
    const stages = recap.stagesVisitedCount > 0 ? n(recap.stagesVisitedCount, "stage") : "";
    c.push({
      bg: "linear-gradient(155deg, #0a0618 0%, #6D28D9 50%, #e85d2e 100%)",
      kicker: _festivalYearKicker(CFG),
      headline: <>Your <em>Wrapped</em></>,
      sub: [n(recap.setsCount, "set"), n(recap.nights, "night"), stages].filter(Boolean).join(" · "),
    });
    if (recap.setsCount > 0) c.push({
      bg: "linear-gradient(155deg, #1a120d 0%, #e85d2e 100%)",
      kicker: "SETS CAUGHT",
      headline: <>{recap.setsCount}</>,
      sub: `across ${[n(recap.nights, "night"), stages].filter(Boolean).join(" and ")}`,
    });
    if (recap.topStage) c.push({
      bg: `linear-gradient(155deg, #0a0618 0%, ${recap.topStage.color} 100%)`,
      kicker: "YOUR HOME STAGE",
      headline: <>{recap.topStage.name}</>,
      sub: `${Math.round(recap.topStageMin / 60 * 10) / 10} hours spent here`,
    });
    if (recap.topGenre) c.push({
      bg: "linear-gradient(155deg, #0a0618 0%, #ec4899 100%)",
      kicker: "TOP GENRE",
      headline: <>{recap.topGenre}</>,
      sub: (recap.genreBreakdown || []).slice(0, 3).map(({ genre, count }) => `${genre}: ${count}`).join(" · "),
    });
    if (recap.totalMin > 0) {
      const mi = recap.walkingMetersHi ? (recap.walkingMetersHi / 1609.34).toFixed(1) : null;
      c.push({
        bg: "linear-gradient(155deg, #1a120d 0%, #22c55e 100%)",
        kicker: "TIME UNDER THE SKY",
        headline: <>{Math.round(recap.totalMin / 60 * 10) / 10}<span style={{ fontSize: "0.5em" }}> hours</span></>,
        sub: mi ? `~${mi} miles walked between stages` : `${n(recap.setsCount, "set")} across ${n(recap.nights, "night")}`,
      });
    }
    if (recap.sunriseSetsCount > 0) c.push({
      bg: "linear-gradient(155deg, #1a120d 0%, #fbbf24 60%, #e85d2e 100%)",
      kicker: "SUNRISE WARRIOR",
      headline: <>{recap.sunriseSetsCount} sunrise set{recap.sunriseSetsCount > 1 ? "s" : ""}</>,
      sub: recap.lastSet ? `Last set ended at ${window.fmt12?.(recap.lastSet.end) || recap.lastSet.end}` : "",
    });
    if (recap.hiddenGem) c.push({
      bg: "linear-gradient(155deg, #0a0618 0%, #7b3d9a 100%)",
      kicker: "YOUR HIDDEN GEM",
      headline: <>{recap.hiddenGem.name}</>,
      sub: `Only ${recap.hiddenGem._pop}% mainstream — you found something special`,
    });
    if (recap.momentsCount > 0) c.push({
      bg: heroUrl
        ? `linear-gradient(155deg, rgba(10,6,24,0.8) 0%, rgba(109,40,217,0.7) 100%), url(${heroUrl}) center/cover`
        : "linear-gradient(155deg, #0a0618 0%, #6D28D9 100%)",
      kicker: "MEMORIES CAPTURED",
      headline: <>{recap.photosCount + recap.videosCount}</>,
      sub: `${recap.photosCount} photos${recap.videosCount ? ` · ${recap.videosCount} videos` : ""} — your festival, preserved`,
    });
    const soundtrack = _aggregateSoundtrack(_readMoments());
    if (soundtrack.length > 0) c.push({
      bg: "linear-gradient(155deg, #0a0618 0%, #1DB954 100%)",
      kicker: "YOUR SOUNDTRACK",
      headline: <>{soundtrack.length} <span style={{ fontSize: "0.5em" }}>songs captured</span></>,
      sub: soundtrack.slice(0, 3).map(s => s.song).join(" · "),
      custom: React.createElement("div", { style: { marginTop: 16, textAlign: "left", width: "100%", maxWidth: 300 } },
        soundtrack.slice(0, 5).map((s, i) => React.createElement("div", {
          key: i,
          className: "mono",
          style: {
            fontSize: 9, letterSpacing: 0.8, padding: "6px 0",
            borderBottom: i < 4 ? "1px solid rgba(var(--ink-rgb),0.1)" : "none",
            display: "flex", justifyContent: "space-between", alignItems: "center",
            color: "var(--ink)",
          },
        },
          React.createElement("span", { style: { fontWeight: 700 } }, `${i + 1}. ${s.song}`),
          React.createElement("span", { style: { color: "var(--text-3)", fontSize: 8 } }, `${s.count} photo${s.count > 1 ? "s" : ""}`)
        ))
      ),
    });
    c.push({
      bg: "linear-gradient(155deg, #0a0618 0%, #6D28D9 50%, #e85d2e 100%)",
      kicker: "THAT'S A WRAP",
      headline: <>See you next year</>,
      sub: [n(recap.setsCount, "set"), stages, recap.momentsCount > 0 ? (recap.momentsCount === 1 ? "1 memory" : `${recap.momentsCount} memories`) : ""].filter(Boolean).join(" · "),
      final: true,
    });
    return c;
  }, [recap, heroUrl]);

  const card = cards[idx] || cards[0];
  const next = () => setIdx(i => Math.min(i + 1, cards.length - 1));
  const prev = () => setIdx(i => Math.max(i - 1, 0));

  const handleTap = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x < rect.width * 0.3) prev();
    else next();
  };

  const handleExport = async () => {
    if (!_isPlusSub()) { setPlusOpen(true); return; }
    try { await _shareRecapCard(recap); } catch {}
  };

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 9999,
      background: "var(--paper)", display: "flex", flexDirection: "column",
    }}>
      {plusOpen && <PlusSheet feature="Wrapped export" onClose={() => setPlusOpen(false)} />}
      <div style={{
        display: "flex", gap: 3, padding: "12px 16px 0",
        position: "absolute", top: 0, left: 0, right: 0, zIndex: 2,
      }}>
        {cards.map((_, i) => (
          <div key={i} style={{
            flex: 1, height: 3, borderRadius: 2,
            background: i <= idx ? "var(--ink)" : "rgba(var(--ink-rgb),0.25)",
            transition: "background 0.3s",
          }} />
        ))}
      </div>

      <button onClick={onClose} aria-label="Close" style={{
        position: "absolute", top: 22, right: 16, zIndex: 3,
        width: 36, height: 36, borderRadius: 36, border: "none",
        background: "rgba(var(--ink-rgb),0.15)", color: "var(--ink)",
        fontSize: 18, cursor: "pointer", backdropFilter: "blur(4px)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>✕</button>

      <div onClick={handleTap} style={{
        flex: 1, display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        padding: "60px 32px 120px",
        background: card.bg,
        transition: "background 0.5s",
        cursor: "pointer", userSelect: "none",
      }}>
        <div className="mono" style={{
          fontSize: 10, letterSpacing: 2, color: "var(--text-3)",
          fontWeight: 700, marginBottom: 24,
        }}>{card.kicker}</div>
        <div className="serif" style={{
          fontSize: card.headline?.props?.children?.toString?.()?.length > 15 ? 38 : 64,
          lineHeight: 0.95, color: "var(--ink)", textAlign: "center",
          letterSpacing: -1, marginBottom: 16,
        }}>{card.headline}</div>
        <div style={{
          fontSize: 14, color: "var(--text-3)", textAlign: "center",
          lineHeight: 1.5, maxWidth: 280,
        }}>{card.sub}</div>
          {card.custom && card.custom}
      </div>

      <div style={{
        position: "absolute", bottom: 0, left: 0, right: 0,
        padding: "20px 24px 40px",
        display: "flex", justifyContent: "center", gap: 12,
      }}>
        {card.final ? (
          <button onClick={onClose} className="mono" style={{
            padding: "12px 32px", borderRadius: 999, border: "none",
            background: "linear-gradient(135deg, var(--signal), var(--signal))",
            color: "var(--on-signal)", fontSize: 10, letterSpacing: 1.4, fontWeight: 700,
            cursor: "pointer", boxShadow: "0 4px 20px rgba(var(--signal-rgb),0.4)",
          }}>CLOSE WRAPPED</button>
        ) : (
          <button onClick={handleExport} className="mono" style={{
            padding: "10px 20px", borderRadius: 999,
            border: "1px solid rgba(var(--ink-rgb),0.2)", background: "rgba(var(--ink-rgb),0.08)",
            color: "var(--text-2)", fontSize: 9, letterSpacing: 1.4, fontWeight: 700,
            cursor: "pointer", backdropFilter: "blur(4px)",
          }}>↗ SHARE CARD{!_isPlusSub() ? " · PLUS" : ""}</button>
        )}
      </div>
    </div>
  );
}

function RecapCard({ accent = "var(--ink)", paper = "var(--paper)", children, mono, kicker, half = false }) {
  // Field Mode: one flat surface for every recap block. The per-card paper
  // and accent colours (purple nights, neon washes) are ignored on purpose:
  // real media supplies colour, the card doesn't.
  return (
    <div className={half ? "vx-half" : undefined} style={{
      borderRadius: 14, padding: half ? 16 : 20, marginBottom: 12,
      background: "var(--paper-2)", color: "var(--ink)",
      display: "flex", flexDirection: "column",
    }}>
      {kicker && (
        <div style={{ fontSize: 11, lineHeight: "14px", fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--text-2)", marginBottom: 12 }}>{kicker}</div>
      )}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        {children}
      </div>
    </div>
  );
}

// v151: in-app rating prompt. Routes through `@capacitor-community/in-app-review`
// on native (SKStoreReviewController — iOS throttles to ~3 prompts/year by
// itself, so we don't have to be clever about timing). Web fallback opens the
// App Store listing in a new tab. Auto-trigger on Recap from the 2nd visit
// onward (1st visit = "let me see what this is"; 2nd = "I like this enough
// to come back") via a localStorage visit counter. Plus a manual link in
// the AccountCard for users who never opens Recap.
// Numeric App Store ID — paste the digits from your App Store listing URL.
// 1) Open https://apps.apple.com/us/app/plursky-live in any browser
// 2) Grab the trailing "/id<NUMBER>" from the URL (10-12 digits)
// 3) Replace null below with the number (no quotes, no slashes)
//
// Once set, the in-app rating prompt's web fallback deep-links straight to
// the listing on web; otherwise it falls back to a generic search. The
// native iOS path (InAppReview, see requestRating) doesn't depend on this
// value — it's only the web-fallback / Account-card link.
const APP_STORE_ID = 6768888507;

// ── Plursky+ paywall ──────────────────────────────────────────────
// Free: 1 static collage per festival (watermarked). Plus: unlimited
// collages, no watermark, GIF, video. $14.99 season pass (one-time,
// primary) or $4.99/mo. The $7.99/yr annual stays defined for the
// buyers who already have it — same `plus` entitlement, no migration —
// but is pulled from the RevenueCat offering, so it no longer sells.
//
// IAP is handled by RevenueCat (@revenuecat/purchases-capacitor).
// On native: RevenueCat manages StoreKit, receipt validation, and
// entitlement checks. On web: falls back to localStorage flag.
//
// Setup: create products in App Store Connect, configure them in
// RevenueCat dashboard, paste your API key below.
const PLUS_KEY = "plursky_plus_active";
const RC_API_KEY = "appl_xXQYsWOMgIpVPdCTxiXmPeyxFId";
const RC_PRODUCT_IDS = {
  festival: "plursky_plus_festival",     // $2.99 non-consumable (deferred — needs festival-scoped entitlement)
  annual:   "plursky_plus_annual",       // $7.99/yr auto-renewable (LEGACY: kept in ASC, pulled from the offering)
  season:   "plursky_season_pass_2026",  // $14.99 non-consumable — PRIMARY
  monthly:  "plursky_plus_monthly",      // $4.99/mo auto-renewable — SECONDARY
};
const RC_ENTITLEMENT = "plus";

// Every RevenueCat await below is wrapped in this. The 2026-09-07 App Review
// rejection (Guideline 2.1(b)) was exactly this shape: the reviewer tapped a
// buy button, one of these promises never settled, and the paywall sat on
// PROCESSING… forever — Apple read it as "the app froze at in-app purchase
// screen and could not proceed". A pending promise must NEVER be a terminal
// state: every wait below is bounded, and the paywall re-enables with an
// error line instead of hanging.
function _withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(
      () => reject(new Error(label + " timed out after " + Math.round(ms / 1000) + "s")), ms)),
  ]);
}

// How we reach the RevenueCat plugin. This used to be
// `await import("@revenuecat/purchases-capacitor")` — and it NEVER ONCE WORKED.
// Plursky has no bundler (CLAUDE.md §5), so nothing rewrites that bare
// specifier; WKWebView resolves it as a RELATIVE URL against
// capacitor://localhost/, gets a 404, and the dynamic import rejects. Every IAP
// entry point died in its own catch before a single call reached native, which
// is why Apple could not complete a purchase (Guideline 2.1(b), 2026-09-07).
// Measured on an iPad simulator that day: with the import, ZERO `Purchases`
// calls crossed the Capacitor bridge; with the accessor below, configure,
// getCustomerInfo and addCustomerInfoUpdateListener all landed and RevenueCat
// returned live CustomerInfo.
//
// Capacitor publishes every native plugin on window.Capacitor.Plugins under the
// jsName its CAP_PLUGIN macro declares — "Purchases", see
// node_modules/@revenuecat/purchases-capacitor/ios/Plugin/PurchasesPlugin.m.
// That needs no module resolution, so it is the only form that works here.
// ⛔ Do not "modernise" this back into an import(). scripts/verify.mjs has a
// gate that fails the build if a bare-specifier dynamic import reappears.
function _rcPlugin() {
  const P = window.Capacitor?.Plugins?.Purchases;
  if (!P) throw new Error("RevenueCat plugin is not registered on the Capacitor bridge");
  return P;
}

// An Error crossing the Capacitor console bridge serialises to `{}`. That is
// literally what we shipped — "[plursky-iap] init failed: {}" — and it is why a
// total IAP outage looked like noise in the log for every build since the
// feature was wired. Log the MESSAGE, never the object.
function _iapMsg(e) {
  if (!e) return "unknown error";
  if (typeof e === "string") return e;
  if (e.message) return e.message;
  if (e.errorMessage) return e.errorMessage;   // RevenueCat's own error shape
  try { return JSON.stringify(e); } catch { return String(e); }
}

let _rcInitialized = false;
let _rcAppUserId = null;
async function _initRevenueCat() {
  if (_rcInitialized || !RC_API_KEY) return;
  if (!window.Capacitor?.isNativePlatform?.()) return;
  try {
    const Purchases = _rcPlugin();
    await _withTimeout(Purchases.configure({ apiKey: RC_API_KEY }), 12000, "RevenueCat configure");
    _rcInitialized = true;
    // First, so a purchase that finishes late unlocks Plus even when one of the
    // reads below times out.
    // CustomerInfoUpdateListener = (customerInfo: CustomerInfo) => void — the
    // listener receives CustomerInfo DIRECTLY. Destructuring `.customerInfo`
    // off it gave undefined, and _syncEntitlements(undefined) calls
    // _setPlusSub(false) — so every push update REVOKED Plus instead of
    // syncing it. Also identical in v9 and v13.
    Purchases.addCustomerInfoUpdateListener((info) => _syncEntitlements(info));
    try { _rcAppUserId = (await _withTimeout(Purchases.getAppUserID(), 5000, "RevenueCat getAppUserID"))?.appUserID || null; } catch {}
    const { customerInfo } = await _withTimeout(Purchases.getCustomerInfo(), 12000, "RevenueCat getCustomerInfo");
    _syncEntitlements(customerInfo);
    if (typeof DEV !== "undefined") console.log("[plursky-iap] RevenueCat initialized");
  } catch (e) { console.warn("[plursky-iap] init failed:", _iapMsg(e)); }
}

function _syncEntitlements(info) {
  const active = info?.entitlements?.active?.[RC_ENTITLEMENT];
  _setPlusRenewal(plusRenewalState(info));
  _setPlusSub(!!active);
}

// ── Save and cancel states (SPEC-212 W4) ──────────────────────
// What an ACTIVE subscriber's Plus row says about renewal, read from the
// entitlement RevenueCat returns. Only a subscription can renew, so only the
// auto-renewing products get renewal words; the Season Pass (no expiry, or
// not a subscription) just stays active.
//   renewing  willRenew true                  → "Monthly · renews Dec 18"
//   ending    willRenew false (they cancelled) → the save message: ends on the
//             date, and how to turn renewal back on, in Apple's own settings
//   billing   Apple flagged a billing issue    → update the payment method
// Nothing here can cancel, delay or hide cancelling: every button opens
// Apple's own subscription page. Pure; the clock is a parameter.
const PLUS_RENEWAL_KEY = "plursky_plus_renewal_v1";   // { state, untilMs, plan } only: no receipt, no ids
const PLUS_MANAGE_URL = "https://apps.apple.com/account/subscriptions";
const _PLUS_RENEWING_PLANS = { [RC_PRODUCT_IDS.monthly]: "Monthly", [RC_PRODUCT_IDS.annual]: "Annual" };
function plusRenewalState(info) {
  const ent = info?.entitlements?.active?.[RC_ENTITLEMENT];
  if (!ent || typeof ent !== "object") return null;
  const plan = _PLUS_RENEWING_PLANS[ent.productIdentifier] || null;
  const until = typeof ent.expirationDate === "string" ? Date.parse(ent.expirationDate) : NaN;
  if (!plan || !Number.isFinite(until)) return { state: "lasting", untilMs: null, plan: null };
  if (ent.billingIssueDetectedAt) return { state: "billing", untilMs: until, plan };
  if (ent.willRenew === false) return { state: "ending", untilMs: until, plan };
  if (ent.willRenew === true) return { state: "renewing", untilMs: until, plan };
  return { state: "lasting", untilMs: null, plan };
}
function _plusRenewal() {
  try {
    const r = JSON.parse(localStorage.getItem(PLUS_RENEWAL_KEY) || "null");
    return r && ["lasting", "renewing", "ending", "billing"].includes(r.state) ? r : null;
  } catch { return null; }
}
function _setPlusRenewal(r) {
  const next = r ? JSON.stringify({ state: r.state, untilMs: Number.isFinite(r.untilMs) ? r.untilMs : null, plan: r.plan || null }) : null;
  let prev = null;
  try {
    prev = localStorage.getItem(PLUS_RENEWAL_KEY);
    if (next) localStorage.setItem(PLUS_RENEWAL_KEY, next); else localStorage.removeItem(PLUS_RENEWAL_KEY);
  } catch {}
  if (prev !== next) { try { window.dispatchEvent(new CustomEvent("plursky-plus-change", { detail: { renewal: true } })); } catch {} }
}
// Pure. The row's words for a renewal state; the date is the store's own.
function plusRenewalCopy(r) {
  const day = ms => { try { return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" }); } catch { return ""; } };
  if (!r || r.state === "lasting" || !Number.isFinite(r.untilMs)) return { line: "Active · thank you", note: null, cta: null };
  if (r.state === "renewing") return { line: `${r.plan} · renews ${day(r.untilMs)}`, note: null, cta: "Manage" };
  if (r.state === "ending") return {
    line: `${r.plan} · ends ${day(r.untilMs)}`,
    note: `Renewal is off, so Plursky+ stops on ${day(r.untilMs)}. To keep it, turn renewal back on in your Apple subscriptions.`,
    cta: "Keep Plursky+",
  };
  return {
    line: `${r.plan} · payment issue`,
    note: "Apple couldn't take the renewal payment. Update your payment method in your Apple subscriptions to keep Plursky+.",
    cta: "Update payment",
  };
}

// There is no StoreKit in the browser, so the web build cannot charge anyone.
// This branch used to just flip Plus on for whoever clicked — fine on a dev
// server, but plursky.com is public, so on the live site the paywall button
// handed out Plus for free. Keep the toggle as a LOCAL testing affordance and
// close it everywhere else. (Same shape as `_appleMusicOriginOk` in
// spotify-api.jsx: a hostname allowlist, checked before the action.)
const _IAP_DEV_HOSTS = ["localhost", "127.0.0.1", "[::1]", "::1", ""];
function _iapDevHost() {
  try {
    const h = location.hostname;
    return _IAP_DEV_HOSTS.includes(h) || h.endsWith(".local");
  } catch { return false; }
}
// True when a purchase can actually be attempted: native (real StoreKit) or a
// local dev host (the test toggle). False on plursky.com — the paywall reads
// this to stop advertising a price it cannot take money for.
function _iapAvailable() {
  return !!window.Capacitor?.isNativePlatform?.() || _iapDevHost();
}

// ── Offer-code redemption (SPEC-183 2b) ──────────────────────
// OFF. While false, the paywall shows no code entry at all. Turning it on is
// Jake's call after his design review, and it only does something once offer
// codes exist in App Store Connect (none do yet). The sheet is Apple's own:
// Apple checks the code, shows the discounted price and takes the payment;
// Plursky never sees or stores the code.
const PROMO_CODE_REDEEM_ON = false;

function _codeRedeemAvailable() {
  return PROMO_CODE_REDEEM_ON && _iapAvailable();
}

// Opens Apple's offer-code sheet, then re-reads the entitlement. A code
// redeemed for Plursky+ shows up there; the customer-info listener also
// catches one that settles after the sheet closes.
async function _redeemOfferCode() {
  if (!PROMO_CODE_REDEEM_ON) return { success: false, unsupported: true };
  if (!window.Capacitor?.isNativePlatform?.()) {
    if (!_iapDevHost()) return { success: false, unsupported: true, error: "Codes can only be redeemed in the iOS app." };
    console.log("[plursky-iap] local dev host: would open Apple's offer-code sheet");
    return { success: false, web: true };
  }
  if (!_rcInitialized) await _initRevenueCat();
  if (!_rcInitialized) return { success: false, error: "RevenueCat not configured" };
  try {
    const Purchases = _rcPlugin();
    // 5 min: the person may be typing a code or switching apps to copy one.
    await _withTimeout(Purchases.presentCodeRedemptionSheet(), 300000, "Offer code sheet");
    const { customerInfo } = await _withTimeout(Purchases.getCustomerInfo(), 15000, "Entitlement check");
    _syncEntitlements(customerInfo);
    return { success: !!customerInfo?.entitlements?.active?.[RC_ENTITLEMENT] };
  } catch (e) {
    console.error("[plursky-iap] offer code error:", _iapMsg(e));
    return { success: false, error: _iapMsg(e) };
  }
}

// `offeringId` names a non-current offering to buy from (the Season Pass
// rescue lives in its own "season_rescue" offering, never in `current`).
async function _purchasePlus(productId, { offeringId } = {}) {
  if (!window.Capacitor?.isNativePlatform?.()) {
    if (!_iapDevHost()) {
      console.warn("[plursky-iap] purchase blocked — web build has no StoreKit");
      return { success: false, unsupported: true, error: "Plursky+ purchases are only available in the iOS app." };
    }
    console.log("[plursky-iap] local dev host — toggling Plus for testing");
    _setPlusSub(true);
    return { success: true, web: true };
  }
  if (!_rcInitialized) await _initRevenueCat();
  if (!_rcInitialized) return { success: false, error: "RevenueCat not configured" };
  try {
    const Purchases = _rcPlugin();
    // getOfferings() resolves to PurchasesOfferings ITSELF ({ all, current }),
    // not to { offerings }. Destructuring `offerings` yielded undefined, so the
    // find() below always ran on undefined and every purchase bailed out at
    // "Product not available". Same signature in v9 and v13 — this was never a
    // version difference, just wrong, and invisible until App Review hit it
    // (the Paid Apps agreement is verified ACTIVE as of 2026-09-07).
    const offerings = await _withTimeout(Purchases.getOfferings(), 15000, "StoreKit offerings lookup");
    const offering = offeringId ? offerings?.all?.[offeringId] : offerings?.current;
    const pkg = offering?.availablePackages?.find(p =>
      p.product?.identifier === productId
    );
    if (!pkg) {
      console.warn("[plursky-iap] product not found:", productId);
      return { success: false, error: "Product not available" };
    }
    // 45s: a presented sheet settles in seconds (approve/cancel/FaceID), so
    // a wait past that IS the 2.1(b) hang — sheet never presented. If we time
    // out while a real purchase completes natively, the customer-info update
    // listener still syncs the entitlement and Plus unlocks on its own.
    const { customerInfo } = await _withTimeout(
      Purchases.purchasePackage({ aPackage: pkg }), 45000, "StoreKit purchase sheet");
    _syncEntitlements(customerInfo);
    const bought = !!customerInfo?.entitlements?.active?.[RC_ENTITLEMENT];
    // A completed purchase is a happy moment: ask once the sheet has closed.
    if (bought) _maybeAskForRating("plus-purchase", 2500);
    return { success: bought };
  } catch (e) {
    if (e?.userCancelled === true || e?.code === "1" || e?.message?.includes("cancelled")) {
      return { success: false, cancelled: true };
    }
    console.error("[plursky-iap] purchase error:", _iapMsg(e));
    return { success: false, error: _iapMsg(e) };
  }
}

// ── Live store prices ─────────────────────────────────────────
// The paywall used to hardcode "$14.99" / "$4.99" as display strings. They
// were correct, but only by coincidence: nothing read the price the store
// actually charges, so an App Store Connect price change — or any non-US
// storefront, where the real price is a different number in a different
// currency — would have shown every user a price we do not charge them.
// RevenueCat already hands us a localised `priceString` per package; these
// read it, and fall back to the previous literals so a failed/absent
// offerings fetch (web build, no network, pre-StoreKit) renders exactly what
// it rendered before.
const PLUS_PRICE_FALLBACK = {
  [RC_PRODUCT_IDS.season]:  "$14.99",
  [RC_PRODUCT_IDS.monthly]: "$4.99",
};

async function _plusPriceStrings() {
  if (!window.Capacitor?.isNativePlatform?.()) return null;
  if (!_rcInitialized) await _initRevenueCat();
  if (!_rcInitialized) return null;
  try {
    const Purchases = _rcPlugin();
    const offerings = await _withTimeout(Purchases.getOfferings(), 10000, "StoreKit price lookup");
    const out = {};
    for (const pkg of offerings?.current?.availablePackages || []) {
      const id = pkg.product?.identifier, price = pkg.product?.priceString;
      if (id && price) out[id] = price;
    }
    return Object.keys(out).length ? out : null;
  } catch (e) {
    console.warn("[plursky-iap] price lookup failed, using fallback copy:", _iapMsg(e));
    return null;
  }
}

// Prices for the paywall. Starts on the fallback literals so the first paint
// is never blank, then swaps in the store's own strings when they land.
function usePlusPrices() {
  const [prices, setPrices] = React.useState(PLUS_PRICE_FALLBACK);
  React.useEffect(() => {
    let dead = false;
    _plusPriceStrings().then(live => {
      if (!dead && live) setPrices({ ...PLUS_PRICE_FALLBACK, ...live });
    });
    return () => { dead = true; };
  }, []);
  return prices;
}

// Field Mode paywall: the store's own price strings ONLY. null until StoreKit
// answers (and always off-native), so the UI never shows a hardcoded price.
function useLivePlusPrices() {
  const [live, setLive] = React.useState(null);
  React.useEffect(() => {
    let dead = false;
    _plusPriceStrings().then(p => { if (!dead && p) setLive(p); });
    return () => { dead = true; };
  }, []);
  return live;
}

async function _restorePurchases() {
  if (!window.Capacitor?.isNativePlatform?.()) return { success: false, error: "Web mode" };
  if (!_rcInitialized) await _initRevenueCat();
  if (!_rcInitialized) return { success: false, error: "RevenueCat not configured" };
  try {
    const Purchases = _rcPlugin();
    const { customerInfo } = await _withTimeout(Purchases.restorePurchases(), 30000, "Restore purchases");
    _syncEntitlements(customerInfo);
    const restored = !!customerInfo?.entitlements?.active?.[RC_ENTITLEMENT];
    return { success: true, restored };
  } catch (e) {
    console.error("[plursky-iap] restore error:", _iapMsg(e));
    return { success: false, error: _iapMsg(e) };
  }
}

// ── Season Pass rescue (ops ruling 2026-09-23) ────────────────
// One inline card offering the Season Pass as a separate $9.99 App Store
// product, shown on the SECOND native paywall view or right after the user
// cancels Apple's sheet for the full-price Season Pass. Never on an error, a
// timeout, a failed lookup, offline, a monthly cancel or the web: a failure
// stays a failure, so breaking checkout never earns a discount.
//
// Fail-closed at every layer. The card renders only when RevenueCat returns
// the "season_rescue" offering, its dashboard metadata sets
// `rescue_enabled: true` (the remote switch: absent or anything else = off),
// and StoreKit returns the promo product with a localized priceString. The
// price on screen and on the button is that string, never a literal. Apple
// presents and charges the real promo product; Plus unlocks only when
// CustomerInfo shows the `plus` entitlement, like every other purchase.
const RESCUE_PRODUCT_ID = "plursky_season_pass_2026_promo";
const RESCUE_OFFERING_ID = "season_rescue";
const RESCUE_STATE_KEY = "plursky_rescue_v1";

// Eligibility is keyed by the RevenueCat App User ID once RevenueCat has
// answered, with an install-scoped record as the fallback. The first time an
// App User ID is known, it adopts the install record, so views counted before
// init still count.
function _rescueScope() { return _rcAppUserId ? "rc:" + _rcAppUserId : "install"; }
function _rescueReadAll() { try { return JSON.parse(localStorage.getItem(RESCUE_STATE_KEY) || "{}") || {}; } catch { return {}; } }
function _rescueState() {
  const all = _rescueReadAll(), scope = _rescueScope();
  return { ...(all[scope] || (scope !== "install" && all.install) || {}) };
}
function _rescueWrite(next) {
  const all = _rescueReadAll();
  all[_rescueScope()] = next;
  try { localStorage.setItem(RESCUE_STATE_KEY, JSON.stringify(all)); } catch {}
  return next;
}
// Called once per purchase-capable NATIVE mount of the Plus SHEET only (lane
// ruling 2026-09-23). Inline gates read the record but never count, or two
// trips to an inline gate would qualify a user who never opened the paywall
// and turn the rescue into a standing price cut. Returns the record.
function _rescueNoteView() {
  const s = _rescueState(), now = Date.now();
  s.firstPaywallAt = s.firstPaywallAt || now;
  s.paywallViewCount = (s.paywallViewCount || 0) + 1;
  if (s.paywallViewCount >= 2 && !s.rescueEligibleAt) { s.rescueEligibleAt = now; s.rescueTrigger = "second_view"; }
  return _rescueWrite(s);
}
// Only a user cancel of the FULL-PRICE Season Pass qualifies.
function _rescueNoteSeasonCancel() {
  const s = _rescueState();
  if (!s.rescueEligibleAt) { s.rescueEligibleAt = Date.now(); s.rescueTrigger = "season_purchase_cancel"; }
  return _rescueWrite(s);
}
function _rescueNotePurchased() { const s = _rescueState(); s.rescuePurchased = true; return _rescueWrite(s); }

// The rescue offer, or null. Null on the web, before RevenueCat, on any error
// or timeout, when the offering or product is missing, when the remote switch
// is off, and when StoreKit gives no price.
async function _rescueOffer() {
  if (!window.Capacitor?.isNativePlatform?.()) return null;
  if (!_rcInitialized) await _initRevenueCat();
  if (!_rcInitialized) return null;
  try {
    const offerings = await _withTimeout(_rcPlugin().getOfferings(), 10000, "Rescue offer lookup");
    const offering = offerings?.all?.[RESCUE_OFFERING_ID];
    if (!offering) return null;
    const live = offering.metadata?.rescue_enabled === true;
    const sandbox = !live && await _rescueSandboxOn();
    if (!live && !sandbox) return null;
    const pkg = (offering.availablePackages || []).find(p => p.product?.identifier === RESCUE_PRODUCT_ID);
    const price = pkg?.product?.priceString;
    return typeof price === "string" && price ? { productId: RESCUE_PRODUCT_ID, price, sandbox } : null;
  } catch (e) {
    console.warn("[plursky-iap] rescue offer unavailable:", _iapMsg(e));
    return null;
  }
}

// Sandbox test override (Jake 2026-09-29, #224 option (a)). It stands in for
// the remote switch ONLY: the offering, the promo product, StoreKit's price,
// both triggers and Apple's sheet are all still real. It needs a native build
// that reports a debug or TestFlight channel (both buy with a sandbox Apple
// ID, so nothing is charged) AND an explicit opt-in on that device, so App
// Review, which also runs on a sandbox receipt, never sees it by default. The
// App Store build, the web, and a build older than the channel method stay
// off whatever the stored key says. Opt in or out by opening
// plursky://?rescueSandbox=1 (or =0) on the test device.
const RESCUE_SANDBOX_KEY = "plursky_rescue_sandbox_v1";
function _rescueSandboxAllowed(channel, stored) {
  if (channel !== "debug" && channel !== "testflight") return false;
  return stored === "1";
}
async function _rescueSandboxChannel() {
  try {
    if (!window.Capacitor?.isNativePlatform?.() || !window.ShazamPlugin) return null;
    const r = await _withTimeout(window.ShazamPlugin.buildChannel(), 3000, "Build channel");
    return (r && r.channel) || null;
  } catch { return null; }                // an older build rejects the unknown method
}
async function _rescueSandboxOn() {
  let stored = null;
  try { stored = localStorage.getItem(RESCUE_SANDBOX_KEY); } catch {}
  if (stored !== "1") return false;
  return _rescueSandboxAllowed(await _rescueSandboxChannel(), stored);
}
// Reads ?rescueSandbox=1|0 off an opened plursky:// URL. Writes nothing
// unless this build is on a sandbox channel. Returns the stored state.
async function _rescueSandboxApplyUrl(rawUrl) {
  let v = null;
  try {
    const u = new URL(rawUrl || "", "capacitor://localhost");
    v = new URLSearchParams(u.search || (u.hash?.startsWith("#?") ? u.hash.slice(1) : "")).get("rescueSandbox");
  } catch {}
  if (v !== "1" && v !== "0") return null;
  const ch = await _rescueSandboxChannel();
  if (ch !== "debug" && ch !== "testflight") return null;
  try { v === "1" ? localStorage.setItem(RESCUE_SANDBOX_KEY, "1") : localStorage.removeItem(RESCUE_SANDBOX_KEY); } catch {}
  return v === "1";
}
if (window.Capacitor?.isNativePlatform?.()) {
  try {
    const capApp = window.Capacitor.Plugins?.App;
    Promise.resolve(capApp?.getLaunchUrl?.()).then(r => r?.url && _rescueSandboxApplyUrl(r.url)).catch(() => {});
    Promise.resolve(capApp?.addListener?.("appUrlOpen", ({ url }) => { _rescueSandboxApplyUrl(url); })).catch(() => {});
  } catch {}
}

// ── Monthly win-back (SPEC-212 W4; channel decision 2026-10-26) ──────────
// A lapsed Monthly subscriber, within 90 days of the lapse, in a US
// storefront, is offered Apple's win-back offer on Monthly. The discount, its
// length and every price on screen come from the App Store through RevenueCat
// (the offer's own priceString and cycles, the package's priceString), never
// from a literal: the numbers Jake sets in App Store Connect are the numbers
// shown. Apple also enforces eligibility and territory on its side; this gate
// only decides whether to ASK, and fails closed at every layer:
//   - not native, RevenueCat not up, any error or timeout       -> no card
//   - the remote switch (current offering metadata
//     `winback_enabled: true`) absent or anything else           -> no card
//   - storefront unknown (a build older than the native method)  -> no card
//   - Apple returns no eligible offer, or one with no price      -> no card
// Annual is never asked about (its offer is held, SPEC-212 W4.1).
const WINBACK_MAX_LAPSE_DAYS = 90;
const WINBACK_STOREFRONTS = ["USA"];   // ISO 3166-1 alpha-3, as StoreKit's Storefront.countryCode reports it
const WINBACK_PRODUCT_ID = RC_PRODUCT_IDS.monthly;

// Pure. Who the app may ask Apple about. `customerInfo` is RevenueCat's
// CustomerInfo; `storefront` the alpha-3 country code or null. The reason is
// for tests and the local audit log only, never shown.
function winBackEligibility(customerInfo, storefront, nowMs) {
  const DAY = 86400000;
  if (!customerInfo || typeof customerInfo !== "object") return { eligible: false, reason: "no-customer-info" };
  if (customerInfo.entitlements?.active?.[RC_ENTITLEMENT]) return { eligible: false, reason: "active" };
  const raw = customerInfo.allExpirationDates?.[WINBACK_PRODUCT_ID];
  const exp = typeof raw === "string" ? Date.parse(raw) : NaN;
  if (!Number.isFinite(exp)) return { eligible: false, reason: "never-monthly" };
  if (exp > nowMs) return { eligible: false, reason: "not-lapsed" };
  const lapsedDays = (nowMs - exp) / DAY;
  if (lapsedDays > WINBACK_MAX_LAPSE_DAYS) return { eligible: false, reason: "lapsed-too-long", lapsedDays };
  if (typeof storefront !== "string" || !storefront) return { eligible: false, reason: "unknown-storefront", lapsedDays };
  if (!WINBACK_STOREFRONTS.includes(storefront.toUpperCase())) return { eligible: false, reason: "storefront", lapsedDays };
  return { eligible: true, reason: "lapsed", lapsedDays };
}

// Pure. The card's words, from the store's own strings only. Null when the
// store did not give everything the sentence needs.
function winBackCopy(offer) {
  if (!offer || typeof offer.offerPrice !== "string" || !offer.offerPrice
    || typeof offer.regularPrice !== "string" || !offer.regularPrice
    || !Number.isInteger(offer.cycles) || offer.cycles < 1) return null;
  const n = offer.cycles, unit = offer.periodUnit === "MONTH" && offer.periodNumberOfUnits === 1 ? "month" : null;
  if (!unit) return null;   // the decided offer is monthly; anything else is not this card's to word
  return {
    headline: "Welcome back to Plursky+",
    line: `${offer.offerPrice}/${unit} for ${n} ${unit}${n === 1 ? "" : "s"}, then ${offer.regularPrice}/${unit}. Cancel anytime.`,
    cta: `Resubscribe for ${offer.offerPrice}/${unit}`,
  };
}

// Pure. True once the festival's close (endMs, the end of its last night) has
// passed: the moment the recap card can say the whole weekend is ready.
function recapHookFestivalOver(cfg, nowMs) {
  const end = cfg && cfg.endMs;
  return Number.isFinite(end) && Number.isFinite(nowMs) && nowMs >= end;
}

// The storefront's country code from the native build (StoreKit 2
// Storefront.current), or null: web, a build older than the method, a
// rejection or a timeout all read as unknown, which the gate treats as no.
async function _winBackStorefront() {
  try {
    if (!window.Capacitor?.isNativePlatform?.() || typeof window.ShazamPlugin?.storefront !== "function") return null;
    const r = await _withTimeout(window.ShazamPlugin.storefront(), 3000, "Storefront");
    return (r && typeof r.countryCode === "string" && r.countryCode) || null;
  } catch { return null; }
}

// The live offer, or null. Holds the package and Apple's offer object so the
// purchase applies exactly what was shown.
async function _winBackOffer(nowMs = Date.now()) {
  if (!window.Capacitor?.isNativePlatform?.()) return null;
  if (!_rcInitialized) await _initRevenueCat();
  if (!_rcInitialized) return null;
  try {
    const Purchases = _rcPlugin();
    const offerings = await _withTimeout(Purchases.getOfferings(), 10000, "Win-back offering lookup");
    const current = offerings?.current;
    if (current?.metadata?.winback_enabled !== true) return null;
    const { customerInfo } = await _withTimeout(Purchases.getCustomerInfo(), 10000, "Win-back customer info");
    const elig = winBackEligibility(customerInfo, await _winBackStorefront(), nowMs);
    if (!elig.eligible) return null;
    const pkg = (current.availablePackages || []).find(p => p.product?.identifier === WINBACK_PRODUCT_ID);
    const regularPrice = pkg?.product?.priceString;
    if (!pkg || typeof regularPrice !== "string" || !regularPrice) return null;
    const res = await _withTimeout(Purchases.getEligibleWinBackOffersForPackage({ aPackage: pkg }), 10000, "Win-back eligibility");
    const wb = (res?.eligibleWinBackOffers || [])[0];
    if (!wb) return null;
    const offer = { productId: WINBACK_PRODUCT_ID, offerId: wb.identifier || null, offerPrice: wb.priceString,
      regularPrice, cycles: wb.cycles, periodUnit: wb.periodUnit, periodNumberOfUnits: wb.periodNumberOfUnits };
    return winBackCopy(offer) ? { ...offer, pkg, winBackOffer: wb } : null;
  } catch (e) {
    console.warn("[plursky-iap] win-back offer unavailable:", _iapMsg(e));
    return null;
  }
}

// Buys Monthly with the shown offer. Same bounds and cancel shape as
// _purchasePlus; Plus unlocks only through the `plus` entitlement.
async function _purchaseWinBack(offer) {
  if (!offer?.pkg || !offer?.winBackOffer) return { success: false, error: "Offer not available" };
  try {
    const { customerInfo } = await _withTimeout(
      _rcPlugin().purchasePackageWithWinBackOffer({ aPackage: offer.pkg, winBackOffer: offer.winBackOffer }), 45000, "StoreKit purchase sheet");
    _syncEntitlements(customerInfo);
    return { success: !!customerInfo?.entitlements?.active?.[RC_ENTITLEMENT] };
  } catch (e) {
    if (e?.userCancelled === true || e?.code === "1" || e?.message?.includes("cancelled")) return { success: false, cancelled: true };
    console.error("[plursky-iap] win-back purchase error:", _iapMsg(e));
    return { success: false, error: _iapMsg(e) };
  }
}

// Narrow event adapter. Events go to a capped local audit log and a DOM
// event; on the web, analytics.js listens to that event and sends two of
// them (paywall view, purchase start). The iOS app sends nothing. Only allowlisted keys with primitive values survive: no
// receipt, transaction or customer payload can reach it by construction.
const PLUS_EVENT_KEY = "plursky_plus_events";
const _PLUS_EVENT_PROPS = ["entry_feature", "view_number", "is_native", "storefront", "rescue_eligible",
  "rescue_trigger", "product_id", "displayed_price", "trigger", "discount_product_id", "result"];
function _plusEvent(name, props = {}) {
  const clean = {};
  for (const k of _PLUS_EVENT_PROPS) {
    const v = props[k];
    if (v === null || ["string", "number", "boolean"].includes(typeof v)) clean[k] = v ?? null;
  }
  const ev = { name, at: Date.now(), ...clean };
  try {
    const log = JSON.parse(localStorage.getItem(PLUS_EVENT_KEY) || "[]");
    log.push(ev);
    localStorage.setItem(PLUS_EVENT_KEY, JSON.stringify(log.slice(-200)));
  } catch {}
  try { window.dispatchEvent(new CustomEvent("plursky:plus-event", { detail: ev })); } catch {}
  return ev;
}

function _isPlusSub() { try { return localStorage.getItem(PLUS_KEY) === "1"; } catch { return false; } }
// Entitlement is REACTIVE: RevenueCat usually answers after the first paint
// (and a restore or a lapse can land at any time), so a screen that read
// _isPlusSub() once kept showing the old answer — a restored subscriber saw
// early access locked until the next launch. Announce every real change;
// screens that gate on Plus subscribe to "plursky-plus-change".
function _setPlusSub(v) {
  let prev = null;
  try { prev = localStorage.getItem(PLUS_KEY); localStorage.setItem(PLUS_KEY, v ? "1" : "0"); } catch {}
  if (prev !== (v ? "1" : "0")) {
    try { window.dispatchEvent(new CustomEvent("plursky-plus-change", { detail: { active: !!v } })); } catch {}
  }
}

// The Me tab's row for an active subscriber, with the save and cancel states
// (plusRenewalCopy). Reactive: RevenueCat answers after the first paint, and
// a cancel or a billing issue can land at any time. The button is a plain
// link to Apple's own subscription page; nothing here cancels or blocks it.
function PlusActiveRow() {
  const [, bump] = React.useReducer(x => x + 1, 0);
  React.useEffect(() => {
    window.addEventListener("plursky-plus-change", bump);
    return () => window.removeEventListener("plursky-plus-change", bump);
  }, []);
  const r = _plusRenewal();
  const copy = plusRenewalCopy(r);
  const save = !!r && (r.state === "ending" || r.state === "billing");
  const seen = React.useRef(null);
  React.useEffect(() => {
    if (!save || seen.current === r.state) return;
    seen.current = r.state;
    _plusEvent("plus_save_view", { trigger: r.state });
  }, [save, r && r.state]);
  return (
    <div data-plus-active={r ? r.state : "lasting"} style={{
      width: "100%", padding: "14px 16px", marginBottom: 14,
      background: "var(--s2)", boxShadow: "var(--e1)",
      borderRadius: "var(--rad-md)", color: "var(--ink)", textAlign: "left", boxSizing: "border-box",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span aria-hidden="true" style={{
          width: 30, height: 30, borderRadius: "50%", flexShrink: 0,
          background: "var(--signal)",
          display: "flex", alignItems: "center", justifyContent: "center",
          color: "var(--on-signal)", fontSize: 16, fontWeight: 700, lineHeight: 1,
        }}>+</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="duo-headline">Plursky+</div>
          <div data-plus-active-line className="duo-label duo-ink3" style={{ marginTop: 4, overflowWrap: "anywhere" }}>{copy.line}</div>
        </div>
        {!save && <span aria-hidden="true" className="mono" style={{ fontSize: 10, letterSpacing: 1.2, color: "var(--success)", fontWeight: 700 }}>✓</span>}
      </div>
      {copy.note && (
        <div data-plus-save-note style={{ font: "400 14px/1.43 var(--f-ui)", color: "var(--ink-2)", marginTop: 10 }}>{copy.note}</div>
      )}
      {copy.cta && (
        <a data-plus-manage href={PLUS_MANAGE_URL} target="_blank" rel="noopener noreferrer"
          onClick={() => { if (save) _plusEvent("plus_save_tap", { trigger: r.state }); }}
          style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 44, marginTop: 10,
            padding: "8px 16px", boxSizing: "border-box", maxWidth: "100%", textAlign: "center", borderRadius: 22,
            textDecoration: "none", fontFamily: "var(--f-ui)", fontSize: 14, fontWeight: 650,
            border: save ? "none" : "1px solid var(--line-2)",
            background: save ? "var(--acc)" : "transparent", color: save ? "var(--on-acc)" : "var(--ink)",
          }}>{copy.cta}</a>
      )}
    </div>
  );
}

// Initialize RevenueCat on first load (non-blocking)
try { _initRevenueCat(); } catch {}

// The paywall as a sheet, opened at the point of intent (#115): a locked chip,
// a locked export, a locked early-access festival. Portalled to <body> so no
// caller's transform (the tilt cards), overflow or z-index (Wrapped is 9999)
// can clip or bury it. Clicks stop here — a portal still bubbles React events
// through its owner, and the switcher's backdrop would close on them.
// alignItems flex-start + margin "auto 0" on the card, NOT centre: a centred
// child taller than the window overflows BOTH ways and its top is
// unreachable. On 2026-09-07 that cut RESTORE PURCHASE (Guideline 3.1.1) in
// half in an iPhone-compat window on iPad; this scrolls instead.
function PlusSheet({ feature, onClose }) {
  useEscapeToClose(onClose);
  const stop = e => e.stopPropagation();
  // Benefits first, then a plain StoreKit screen. The step lives here so the
  // payoff shows only on the first screen and the second one stays plain.
  const [step, setStep] = React.useState("benefits");
  const payoff = React.useMemo(() => _payoffMoments(), []);
  // The locked output is the user's own: their first caught set's hero card,
  // else the festival's top act. Muted, not hidden.
  const previewArtist = React.useMemo(() => {
    try {
      const a = Object.values(window.getAllAttended?.() || {}).flat().map(id => ARTISTS.find(x => x.id === id)).find(Boolean);
      if (a) return a;
    } catch {}
    const pool = (typeof activeLineup === "function" ? activeLineup() : ARTISTS) || [];
    return [...pool].sort((a, b) => (b.tier || 0) - (a.tier || 0))[0] || null;
  }, []);
  return ReactDOM.createPortal(
    <div onClick={e => { stop(e); onClose(); }} style={{
      position: "fixed", inset: 0, zIndex: 10000, background: "var(--scrim)",
      display: "flex", flexDirection: "column", overflowY: "auto", WebkitOverflowScrolling: "touch",
      animation: "fadeIn .2s",
    }}>
      {/* margin-top:auto seats a short sheet at the bottom and lets a tall one
          scroll from its top. Never centred: a centred sheet taller than the
          window clipped RESTORE (Guideline 3.1.1) on 2026-09-07. */}
      <div role="dialog" aria-modal="true" aria-label="Plursky+" onClick={stop} style={{
        // Capped and centred on a wide window, like the other bottom sheets;
        // a phone (<560px) is unchanged.
        marginTop: "auto", width: "100%", maxWidth: 560, alignSelf: "center", boxSizing: "border-box", flexShrink: 0, position: "relative",
        background: "var(--paper-3)", color: "var(--ink)", borderRadius: "14px 14px 0 0",
        padding: "8px 20px calc(24px + env(safe-area-inset-bottom, 0px))",
      }}>
        <div aria-hidden="true" style={{ display: "flex", justifyContent: "center" }}>
          <div style={{ width: 36, height: 5, borderRadius: 3, background: "var(--line-2)" }} />
        </div>
        <button onClick={onClose} aria-label="Close" style={{ ...fieldIconBtn, position: "absolute", top: 8, right: 8 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6 L18 18 M18 6 L6 18"/></svg>
        </button>
        {step === "plans" && (
          <button onClick={() => setStep("benefits")} aria-label="Back" style={{ ...fieldIconBtn, position: "absolute", top: 8, left: 8 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18 L9 12 L15 6"/></svg>
          </button>
        )}
        {step === "benefits"
          ? (payoff.moments.length
              ? <RecapPayoff moments={payoff.moments} total={payoff.total} />
              : previewArtist && <LockedCardPreview artist={previewArtist} />)
          : <div style={{ height: 40 }} />}
        <PlusGate feature={feature} layout="sheet" step={step} onStep={setStep} />
      </div>
    </div>,
    sheetHost()
  );
}

// The user's own photos for the paywall payoff: the active festival's (the
// same scoping as the Memories screen), newest first, photos only (a video
// blob is not an <img>). Capped at six: a taste of the recap, not the recap.
function _payoffMoments() {
  try {
    const all = Object.values(_activeMoments(_readMoments()) || {}).flat()
      .filter(m => m && m.photoId && m.kind !== "video");
    const moments = [...all].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 6);
    return { moments, total: all.length };
  } catch { return { moments: [], total: 0 }; }
}

function _PayoffFrame({ moment, on }) {
  const url = useMomentPhoto(moment.photoId);
  if (!url) return null;
  return (
    <img src={url} alt="" aria-hidden="true" style={{
      position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover",
      opacity: on ? 1 : 0, transform: on ? "scale(1.04)" : "scale(1)",
      transition: "opacity 0.6s ease, transform 2.4s ease-out",
    }} />
  );
}

// What Plursky+ keeps, shown before any price: the user's own night, playing.
// Crossfades through the moments; with reduced motion it holds on the newest.
function RecapPayoff({ moments, total }) {
  const [i, setI] = React.useState(0);
  React.useEffect(() => {
    if (moments.length < 2) return;
    let reduce = false;
    try { reduce = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch {}
    if (reduce) return;
    const t = setInterval(() => setI(n => (n + 1) % moments.length), 2400);
    return () => clearInterval(t);
  }, [moments.length]);
  const cfg = window.FESTIVAL_CONFIG || {};
  let sets = 0;
  try { sets = getAttendedCount?.() || 0; } catch {}
  const line = `${total} moment${total === 1 ? "" : "s"}${sets ? ` · ${sets} set${sets === 1 ? "" : "s"} caught` : ""}`;
  return (
    <div role="img" aria-label={`Your ${cfg.shortName || "festival"} recap: ${line}`} style={{
      position: "relative", width: "100%", height: 260, borderRadius: 16, overflow: "hidden",
      background: "var(--paper-2)", margin: "40px 0 20px",
    }}>
      {moments.map((m, k) => <_PayoffFrame key={m.id || k} moment={m} on={k === i} />)}
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: "var(--media-scrim)" }} />
      {moments.length > 1 && (
        <div aria-hidden="true" style={{ position: "absolute", top: 12, left: 12, right: 12, display: "flex", gap: 4 }}>
          {moments.map((m, k) => (
            <span key={k} style={{ flex: 1, height: 3, borderRadius: 2, background: "var(--media-ink)", opacity: k === i ? 1 : 0.35, transition: "opacity 0.3s" }} />
          ))}
        </div>
      )}
      <div style={{ position: "absolute", left: 16, right: 16, bottom: 14 }}>
        <div style={{ fontSize: 11, lineHeight: "14px", fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--media-ink-2)" }}>
          Your {cfg.shortName || "festival"} recap
        </div>
        <div style={{ marginTop: 4, fontSize: 22, lineHeight: "28px", fontWeight: 700, color: "var(--media-ink)" }}>{line}</div>
      </div>
    </div>
  );
}

function LockedCardPreview({ artist }) {
  const [url, setUrl] = React.useState(null);
  // "none": the artist has no licensed photo, so the card would be a plain dark
  // block under "Your card, locked" (walkthrough W16). Show no preview then.
  const [none, setNone] = React.useState(false);
  React.useEffect(() => {
    let live = true, u = null;
    (async () => {
      let c = null;
      try {
        const src = typeof _heroCardSource === "function" ? await _heroCardSource(artist) : true;
        try { src?.revoke?.(); } catch {}
        if (!src) { if (live) setNone(true); return; }
        c = await _renderHeroCard(artist);
      } catch {}
      if (!live || !c) { if (live) setNone(true); return; }
      const b = await new Promise(r => c.toBlob(r, "image/png"));
      if (!live || !b) return;
      u = URL.createObjectURL(b);
      setUrl(u);
    })();
    return () => { live = false; if (u) try { URL.revokeObjectURL(u); } catch {} };
  }, [artist && artist.id]);
  if (none) return <div style={{ height: 40 }} />;
  return (
    <div style={{ position: "relative", width: "100%", height: 220, borderRadius: 16, overflow: "hidden", background: "var(--paper-2)", margin: "36px 0 20px" }}>
      {url && <img src={url} alt="" aria-hidden="true" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 78%" }} />}
      <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: "var(--paper)", opacity: 0.35 }} />
      {/* Top-left, clear of the card's own name and metadata at the bottom. */}
      <div style={{ position: "absolute", left: 14, top: 12, fontSize: 11, lineHeight: "14px", fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--ink)" }}>
        🔒 Your card, locked
      </div>
    </div>
  );
}

// Guarded: supabase.jsx can fail to load (offline first boot, blocked CDN), and
// a missing logger must never turn a completed purchase into an error.
function _pwEvent(event, fields, waitMs) {
  try { return typeof logPaywallEvent === "function" ? logPaywallEvent(event, fields, waitMs) : false; }
  catch { return false; }
}

function PlusGate({ children, feature, layout = "inline", step = "plans", onStep }) {
  // Hook first: an early `return children` above a useState is a conditional
  // hook call, which React only tolerates while the condition never flips.
  const [busy, setBusy] = React.useState(false);
  // Which product is mid-purchase. `busy` still disables BOTH buttons; this
  // only decides which one reads PROCESSING, so two buttons can't both claim
  // to be processing the same tap. Null during restore (disabled, not labelled).
  const [pending, setPending] = React.useState(null);
  // Visible failure line — a hung purchase used to die silently on
  // PROCESSING… (the 2.1(b) rejection). Now every failure path lands here,
  // in words, with the buttons back live.
  const [buyError, setBuyError] = React.useState(null);
  const live = useLivePlusPrices();
  const [plan, setPlan] = React.useState(RC_PRODUCT_IDS.season);
  // Season Pass rescue: the eligibility record and, once eligible, the live
  // offer (null = fail closed, no card). Only a native SHEET mount counts as a
  // view; an inline gate reads the stored record, so a user who already
  // qualified still sees the card there.
  const [rescue, setRescue] = React.useState(null);
  const [rescueOffer, setRescueOffer] = React.useState(null);
  const rescueSeen = React.useRef(false);
  const plusNow = _isPlusSub();
  const nativeBuy = !plusNow && !!window.Capacitor?.isNativePlatform?.();
  React.useEffect(() => {
    if (plusNow) return;
    const counts = nativeBuy && layout === "sheet";
    const rec = !nativeBuy ? null : counts ? _rescueNoteView() : _rescueState();
    if (rec) setRescue(rec);
    _plusEvent("plus_paywall_view", {
      entry_feature: feature || null, view_number: counts ? rec.paywallViewCount : null, is_native: nativeBuy,
      storefront: null, rescue_eligible: !!rec?.rescueEligibleAt, rescue_trigger: rec?.rescueTrigger || null,
    });
  }, []);
  React.useEffect(() => {
    if (!nativeBuy || !rescue?.rescueEligibleAt || rescue.rescuePurchased) return;
    let dead = false;
    _rescueOffer().then(o => { if (!dead) setRescueOffer(o); });
    return () => { dead = true; };
  }, [rescue?.rescueEligibleAt]);
  // Monthly win-back (SPEC-212 W4): null until the store answers, and null
  // for good on any failure. While it shows, the Season Pass rescue does not:
  // one discount at a time.
  const [winBack, setWinBack] = React.useState(null);
  const winBackSeen = React.useRef(false);
  React.useEffect(() => {
    if (!nativeBuy) return;
    let dead = false;
    _winBackOffer().then(o => { if (!dead) setWinBack(o); });
    return () => { dead = true; };
  }, []);
  const winBackCopyNow = winBack ? winBackCopy(winBack) : null;
  const showWinBack = nativeBuy && !!winBackCopyNow && (!(layout === "sheet" && typeof onStep === "function") || step === "plans");
  React.useEffect(() => {
    if (!showWinBack || winBackSeen.current) return;
    winBackSeen.current = true;
    _plusEvent("plus_winback_view", { product_id: winBack.productId, displayed_price: winBack.offerPrice });
  }, [showWinBack]);
  const rescueTrigger = rescue?.rescueTrigger || null;
  const showRescue = !showWinBack && nativeBuy && !!rescue?.rescueEligibleAt && !rescue.rescuePurchased && !!rescueOffer && (!(layout === "sheet" && typeof onStep === "function") || step === "plans");
  React.useEffect(() => {
    if (!showRescue || rescueSeen.current) return;
    rescueSeen.current = true;
    _plusEvent("plus_inline_rescue_view", { trigger: rescueTrigger, discount_product_id: rescueOffer.productId, displayed_price: rescueOffer.price });
  }, [showRescue]);
  // Funnel event (SPEC-183 E1): once per mount, only when the paywall is what
  // renders. A no-op while PAYWALL_EVENTS_ON is false.
  React.useEffect(() => {
    if (!_isPlusSub()) _pwEvent("offer_shown", { surface: feature });
  }, []);
  if (plusNow) return children;
  const canBuy = _iapAvailable();

  const handlePurchase = async (productId, { rescue: isRescue = false } = {}) => {
    const target = productId || RC_PRODUCT_IDS.season;
    const shown = isRescue ? rescueOffer?.price : (live && live[target]) || null;
    const trig = isRescue ? rescueTrigger : null;
    setBusy(true); setPending(target); setBuyError(null);
    _plusEvent("plus_purchase_start", { product_id: target, displayed_price: shown || null, rescue_trigger: trig });
    let outcome = "error";
    try {
      // Master bound at the UI layer (50s > the 45s sheet bound inside):
      // even a future unbounded await anywhere in _purchasePlus can never
      // freeze this screen again.
      const result = await _withTimeout(
        _purchasePlus(target, isRescue ? { offeringId: RESCUE_OFFERING_ID } : undefined), 50000, "Purchase");
      outcome = result.success ? "success" : result.cancelled ? "cancel"
        : /timed out/i.test(result.error || "") ? "timeout" : "error";
      _plusEvent("plus_purchase_result", { result: outcome, product_id: target, rescue_trigger: trig });
      if (result.success) {
        if (isRescue) _rescueNotePurchased();
        _plusEvent("plus_entitlement_active", { product_id: target, rescue_trigger: trig });
        // Short wait so the row leaves before the reload; never longer.
        await _pwEvent("offer_accept", { surface: feature, productId: target }, 1500);
        window.location.reload(); return;
      }
      if (result.cancelled) _pwEvent("offer_decline", { surface: feature, productId: target });
      // Only a user cancel of the FULL-PRICE Season Pass opens the rescue.
      if (result.cancelled && !isRescue && target === RC_PRODUCT_IDS.season && nativeBuy)
        setRescue(_rescueNoteSeasonCancel());
      if (!result.cancelled && !result.unsupported)
        setBuyError(result.error || "Purchase could not be completed.");
    } catch (e) {
      if (outcome === "error") _plusEvent("plus_purchase_result", {
        result: /timed out/i.test(e?.message || "") ? "timeout" : "error", product_id: target, rescue_trigger: trig });
      setBuyError(e?.message || "Purchase could not be completed.");
    } finally {
      setBusy(false); setPending(null);
    }
  };

  const handleWinBack = async () => {
    setBusy(true); setPending("winback"); setBuyError(null);
    _plusEvent("plus_purchase_start", { product_id: winBack.productId, displayed_price: winBack.offerPrice, trigger: "winback" });
    try {
      const result = await _withTimeout(_purchaseWinBack(winBack), 50000, "Purchase");
      const outcome = result.success ? "success" : result.cancelled ? "cancel" : /timed out/i.test(result.error || "") ? "timeout" : "error";
      _plusEvent("plus_purchase_result", { result: outcome, product_id: winBack.productId, trigger: "winback" });
      if (result.success) {
        _plusEvent("plus_entitlement_active", { product_id: winBack.productId, trigger: "winback" });
        window.location.reload(); return;
      }
      if (!result.cancelled) setBuyError(result.error || "Purchase could not be completed.");
    } catch (e) {
      setBuyError(e?.message || "Purchase could not be completed.");
    } finally {
      setBusy(false); setPending(null);
    }
  };

  const handleRedeem = async () => {
    setBusy(true); setBuyError(null);
    try {
      const result = await _redeemOfferCode();
      if (result.success) { window.location.reload(); return; }
      if (result.error) setBuyError(result.error);
    } catch (e) {
      setBuyError(e?.message || "The code could not be redeemed.");
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    setBusy(true); setBuyError(null);
    try {
      const result = await _restorePurchases();
      if (result.restored) { window.location.reload(); return; }
      if (result.success) alert("No previous Plursky+ purchase found for this Apple ID.");
      else setBuyError(result.error || "Restore could not be completed.");
    } catch (e) {
      setBuyError(e?.message || "Restore could not be completed.");
    } finally {
      setBusy(false);
    }
  };

  // Four benefits, each a shipped capability (checked against the gates that
  // enforce them, #115 audit 2026-12-09): export quality + share allowance,
  // backup, card/recap access, and the two planning features (Offline map
  // packs in map.jsx OfflinePacksSheet, Schedule Watch in lineup.jsx). Early
  // festival access stays OFF this list while no festival is previewOnly:
  // naming a perk nobody can use is the untruthful copy #115 set out to fix.
  const _PLUS_BENEFITS = [
    ["Full-quality exports", "1080p, no watermark, unlimited shares"],
    ["Cloud backup", "Your photos and clips, restored on any device"],
    ["Every card and recap", "Set-card exports, premium recap styles and all Hidden Gems"],
    ["Offline maps + schedule alerts", "Festival maps saved for no signal, and a heads-up when a set you saved moves"],
  ];

  // Both layers occupy the SAME grid cell, so this box is as tall as whichever
  // is taller — the blurred feature preview or the paywall. It used to be the
  // preview alone: children set the height, the paywall sat on top at
  // position:absolute inset:0, and overflow:hidden cropped whatever did not
  // fit. Every overlay caller passes <div style={{height:460}}/>, so any
  // paywall taller than that magic number was centred and CHOPPED AT BOTH
  // ENDS — on 2026-09-07 that cut RESTORE PURCHASE, the last control, in half.
  // That is the required restore mechanism for a non-consumable (Guideline
  // 3.1.1), and #98's new error line had just made the column taller still.
  // Nothing about it was device-specific: a fixed 460 cannot hold content that
  // grows. Do NOT "simplify" this back to one absolute layer — the two inline
  // callers (hidden gems, trading-cards export) pass REAL children whose
  // height must still drive the box, so neither layer can be the sole sizer.
  // A grid cell takes the max, which is the only rule that serves both.
  const isNative = !!window.Capacitor?.isNativePlatform?.();
  const priceOf = (id) => (live && live[id]) || null;
  // Guideline 3.1.2 disclosures, verbatim with only the store price swapped in.
  const PLANS = [
    { id: RC_PRODUCT_IDS.season, name: "Season Pass", sub: "One time · no subscription", unit: "",
      legal: (p) => `Season Pass · ${p ? p + " " : ""}one-time purchase. No subscription, nothing auto-renews.`, cta: "Get the Season Pass" },
    { id: RC_PRODUCT_IDS.monthly, name: "Monthly", sub: "Renews monthly", unit: " / month",
      legal: (p) => `Plursky+ · ${p ? p + "/month" : "monthly"}, auto-renews until cancelled. Payment is charged to your Apple ID; manage or cancel anytime in Settings.`, cta: "Start Monthly" },
  ];
  const selected = PLANS.find(p => p.id === plan) || PLANS[0];
  // On the phone, purchase waits for the App Store's price so nobody is ever
  // charged without having seen it on this screen.
  const waitingForPrice = isNative && !priceOf(selected.id);
  const sheet = layout === "sheet";
  // Two screens only where a purchase can happen: the sheet, on StoreKit.
  // The inline gates and the web build keep everything on one screen.
  const twoStep = sheet && canBuy && typeof onStep === "function";
  const showBenefits = !twoStep || step === "benefits";
  const showPlans = !twoStep || step === "plans";
  const quiet = { minHeight: 44, display: "inline-flex", alignItems: "center", padding: "0 8px", color: "var(--text-2)", fontSize: 15, background: "transparent", border: "none", cursor: "pointer", fontFamily: "inherit" };
  const content = (
    <div style={{ width: "100%", padding: sheet ? 0 : "20px 16px", color: "var(--ink)", textAlign: "left" }}>
      <div style={{ fontSize: 11, lineHeight: "14px", fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--text-2)" }}>
        {/* "everything in Plursky+" would read "Plursky+ · unlocks everything
            in Plursky+" (walkthrough W16): name the product once. */}
        Plursky+{feature ? ` · unlocks ${feature.replace(/\s+in Plursky\+$/i, "")}` : ""}
      </div>
      <h2 style={{ margin: "6px 0 0", fontSize: sheet ? 28 : 22, lineHeight: sheet ? "34px" : "28px", fontWeight: 700 }}>{showBenefits ? "Keep the full weekend." : "Choose a plan"}</h2>
      {showBenefits && <div style={{ marginTop: 12 }}>
        {_PLUS_BENEFITS.map(([title, sub]) => (
          <div key={title} style={{ display: "flex", gap: 12, padding: "8px 0" }}>
            <span aria-hidden="true" style={{ fontSize: 15, lineHeight: "21px", fontWeight: 700 }}>✓</span>
            <div>
              <div style={{ fontSize: 15, lineHeight: "21px", fontWeight: 600 }}>{title}</div>
              <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>{sub}</div>
            </div>
          </div>
        ))}
      </div>}
      {twoStep && step === "benefits" && (
        <FieldButton onClick={() => onStep("plans")} style={{ marginTop: 20 }}>See plans</FieldButton>
      )}
      {showPlans && buyError && (
        <div role="alert" style={{ marginTop: 12, fontSize: 13, lineHeight: "18px", color: "var(--warn)" }}>
          {buyError} You are only charged when Apple confirms — nothing was charged for this attempt.
        </div>
      )}
      {!showPlans ? null : canBuy ? (<>
        {showWinBack && (
          <section data-winback aria-label="Win-back offer" style={{
            marginTop: 16, padding: "14px 14px 12px", borderRadius: 14,
            background: "var(--paper-2)", border: "1.5px solid var(--signal)",
          }}>
            <div style={{ fontSize: 11, lineHeight: "14px", fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--signal)" }}>
              Monthly · returning member
            </div>
            <div data-winback-headline style={{ marginTop: 4, fontSize: 17, lineHeight: "22px", fontWeight: 700 }}>
              {winBackCopyNow.headline}
            </div>
            <div data-winback-line style={{ marginTop: 2, fontSize: 13, lineHeight: "18px", color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>
              {winBackCopyNow.line}
            </div>
            <FieldButton data-winback-buy onClick={handleWinBack} disabled={busy} style={{ marginTop: 12 }}>
              {pending === "winback" ? "Processing…" : winBackCopyNow.cta}
            </FieldButton>
            <p style={{ margin: "8px 0 0", fontSize: 12, lineHeight: "17px", color: "var(--text-2)" }}>
              Auto-renews monthly at {winBack.regularPrice} after the offer until you cancel in Settings.
            </p>
          </section>
        )}
        {showRescue && (
          <section aria-label="Festival launch price" style={{
            marginTop: 16, padding: "14px 14px 12px", borderRadius: 14,
            background: "var(--paper-2)", border: "1.5px solid var(--signal)",
          }}>
            <div style={{ fontSize: 11, lineHeight: "14px", fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--signal)" }}>
              Festival launch price
            </div>
            {rescueOffer.sandbox && (
              <div style={{ marginTop: 4, fontSize: 11, lineHeight: "14px", fontWeight: 600, color: "var(--text-2)" }}>
                Sandbox test · remote switch is off
              </div>
            )}
            <div style={{ marginTop: 4, fontSize: 17, lineHeight: "22px", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
              Season Pass · {rescueOffer.price} one time
            </div>
            <div style={{ marginTop: 2, fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>
              Keep the full weekend. No subscription, nothing auto-renews.
            </div>
            <FieldButton onClick={() => handlePurchase(RESCUE_PRODUCT_ID, { rescue: true })} disabled={busy} style={{ marginTop: 12 }}>
              {pending === RESCUE_PRODUCT_ID ? "Processing…" : `Get Season Pass for ${rescueOffer.price}`}
            </FieldButton>
            <p style={{ margin: "8px 0 0", fontSize: 12, lineHeight: "17px", color: "var(--text-2)" }}>
              Season Pass · {rescueOffer.price} one-time purchase. No subscription, nothing auto-renews.
            </p>
          </section>
        )}
        <div role="radiogroup" aria-label="Choose a plan" style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 16 }}>
          {PLANS.map(p => {
            const on = p.id === plan, price = priceOf(p.id);
            return (
              <button key={p.id} role="radio" aria-checked={on} onClick={() => {
                setPlan(p.id);
                _plusEvent("plus_plan_select", { product_id: p.id, displayed_price: price, rescue_eligible: !!rescue?.rescueEligibleAt });
              }} disabled={busy} style={{
                // Wraps so a long store price (or 200% text) drops to its own line instead of
                // running over the plan name.
                display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, minHeight: 64, padding: "12px 14px",
                borderRadius: 14, background: "var(--paper-2)", color: "var(--ink)", textAlign: "left",
                border: on ? "1.5px solid var(--signal)" : "1px solid var(--line-2)",
                cursor: busy ? "wait" : "pointer", fontFamily: "inherit",
              }}>
                <span aria-hidden="true" style={{
                  width: 22, height: 22, borderRadius: 11, flexShrink: 0,
                  border: on ? "none" : "1.5px solid var(--line-2)", background: on ? "var(--signal)" : "transparent",
                  color: "var(--on-signal)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800,
                }}>{on ? "✓" : ""}</span>
                {/* No minWidth:0: the name may not shrink below its longest word, so a
                    wide font or 200% text wraps the price to its own line (the row's
                    flexWrap) instead of running the name under it; overflowWrap only
                    for a single word wider than the row. */}
                <span data-plan-name style={{ flex: "1 1 120px", overflowWrap: "anywhere" }}>
                  <span style={{ display: "block", fontSize: 17, lineHeight: "22px", fontWeight: 600 }}>{p.name}</span>
                  <span style={{ display: "block", fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>{p.sub}</span>
                </span>
                <span data-plan-price style={{ marginLeft: "auto", maxWidth: "100%", textAlign: "right", overflowWrap: "anywhere", fontSize: 17, lineHeight: "22px", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                  {price ? `${price}${p.unit}` : <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text-2)" }}>{isNative ? "Loading…" : "App Store price"}</span>}
                </span>
              </button>
            );
          })}
        </div>
        <FieldButton onClick={() => handlePurchase(selected.id)} disabled={busy || waitingForPrice} style={{ marginTop: 16 }}>
          {pending && pending !== RESCUE_PRODUCT_ID && pending !== "winback" ? "Processing…" : waitingForPrice ? "Loading App Store price…" : selected.cta}
        </FieldButton>
        {PLANS.map(p => (
          <p key={p.id} style={{ margin: "10px 0 0", fontSize: 12, lineHeight: "17px", color: "var(--text-2)" }}>{p.legal(priceOf(p.id))}</p>
        ))}
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
          <button onClick={handleRestore} disabled={busy} style={quiet}>Restore purchases</button>
          {_codeRedeemAvailable() && <button onClick={handleRedeem} disabled={busy} style={quiet} data-redeem-code="">Redeem code</button>}
          {/* With the code entry the four links split two and two at every
              width (Restore · Redeem / Terms · Privacy), never "Privacy"
              alone on a second line (#398 review, 2026-11-07). */}
          {_codeRedeemAvailable() && <span aria-hidden="true" data-redeem-break="" style={{ flexBasis: "100%", height: 0 }} />}
          <a href="./terms.html" target="_blank" rel="noopener" style={{ ...quiet, textDecoration: "underline" }}>Terms</a>
          <a href="./privacy.html" target="_blank" rel="noopener" style={{ ...quiet, textDecoration: "underline" }}>Privacy</a>
        </div>
      </>) : (
        /* Web build: no StoreKit, so there is nothing to charge. Don't show a
           price next to a button that cannot take money — point at the app
           instead. RESTORE is hidden too; `_restorePurchases` already
           returns "Web mode" off-native, so it could only ever fail here. */
        <div style={{ marginTop: 16 }}>
          <p style={{ margin: "0 0 12px", fontSize: 15, lineHeight: "21px", color: "var(--text-2)" }}>Plursky+ is available in the iOS app.</p>
          <a href={_appStoreUrl()} target="_blank" rel="noopener" style={{
            display: "flex", alignItems: "center", justifyContent: "center", minHeight: 52, borderRadius: 14,
            background: "var(--signal)", color: "var(--on-signal)", fontSize: 17, fontWeight: 600, textDecoration: "none",
          }}>Get the app</a>
          <div style={{ display: "flex", justifyContent: "center", marginTop: 8 }}>
            <a href="./terms.html" target="_blank" rel="noopener" style={{ ...quiet, textDecoration: "underline" }}>Terms</a>
            <a href="./privacy.html" target="_blank" rel="noopener" style={{ ...quiet, textDecoration: "underline" }}>Privacy</a>
          </div>
        </div>
      )}
    </div>
  );
  // The sheet supplies its own chrome and the locked preview.
  if (sheet) return content;
  return (
    <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", display: "grid" }}>
      <div aria-hidden="true" style={{ gridArea: "1 / 1", filter: "blur(3px)", pointerEvents: "none", opacity: 0.3 }}>{children}</div>
      <div style={{ gridArea: "1 / 1", display: "flex", flexDirection: "column", justifyContent: "center", background: "var(--paper-3)" }}>
        {content}
      </div>
    </div>
  );
}
// P1: Export rate limiter — 5/day free, unlimited Plus
const DAILY_SHARE_LIMIT = 5;
function _getShareCount() {
  try {
    const raw = JSON.parse(localStorage.getItem("plursky_share_count") || "{}");
    const today = new Date().toISOString().slice(0, 10);
    return raw.date === today ? (raw.count || 0) : 0;
  } catch { return 0; }
}
function _incShareCount() {
  const today = new Date().toISOString().slice(0, 10);
  const count = _getShareCount() + 1;
  try { localStorage.setItem("plursky_share_count", JSON.stringify({ date: today, count })); } catch {}
  return count;
}
function _canShare() {
  if (_isPlusSub()) return { allowed: true, remaining: Infinity };
  const used = _getShareCount();
  return { allowed: used < DAILY_SHARE_LIMIT, remaining: DAILY_SHARE_LIMIT - used };
}
function _showShareLimitToast() {
  let el = document.getElementById("plursky-share-limit");
  if (el) return;
  el = document.createElement("div");
  el.id = "plursky-share-limit";
  el.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:9999;padding:14px 20px;text-align:center;font-family:'Geist Mono',monospace;font-size:11px;letter-spacing:1.2px;font-weight:700;color:var(--on-signal);background:var(--signal);";
  el.textContent = "📸 DAILY SHARE LIMIT REACHED · UPGRADE TO PLURSKY+ FOR UNLIMITED";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

// P2: Resolution gate — free=540, Plus=1080
function _exportScale() { return _isPlusSub() ? 1 : 0.5; }
function _exportW() { return Math.round(1080 * _exportScale()); }
function _exportH(baseH) { return Math.round((baseH || 1350) * _exportScale()); }

// P3: Festival archive — snapshot recaps per festival
function _archiveRecap(festivalId, recap) {
  try {
    const key = "plursky_recap_archive";
    const archive = JSON.parse(localStorage.getItem(key) || "{}");
    archive[festivalId] = { ...recap, archivedAt: Date.now() };
    localStorage.setItem(key, JSON.stringify(archive));
  } catch {}
}
function _getRecapArchive() {
  try { return JSON.parse(localStorage.getItem("plursky_recap_archive") || "{}"); } catch { return {}; }
}

// P4: Priority preview gate
function _canAccessFestival(festivalEntry) {
  if (festivalEntry.available) return true;
  if (festivalEntry.previewOnly && _isPlusSub()) return true;
  return false;
}

// P5: Custom accent color — Plus-only
function _getCustomAccent() {
  if (!_isPlusSub()) return null;
  try { return localStorage.getItem("plursky_custom_accent") || null; } catch { return null; }
}
function _setCustomAccent(hex) {
  try { localStorage.setItem("plursky_custom_accent", hex); } catch {}
}

function _appStoreUrl() {
  if (APP_STORE_ID) return `https://apps.apple.com/app/plursky-live/id${APP_STORE_ID}`;
  return "https://apps.apple.com/search?term=plursky%20live";
}
async function requestRating() {
  try {
    const native = window.Capacitor?.Plugins?.InAppReview;
    if (native?.requestReview && window.Capacitor?.isNativePlatform?.()) {
      await native.requestReview();
      return { ok: true, source: "native" };
    }
  } catch (e) { /* fall through to web */ }
  try { window.open(_appStoreUrl(), "_blank", "noopener"); return { ok: true, source: "web" }; }
  catch { return { ok: false }; }
}
// One throttle for every rating ask (recap, 10th saved set, Plus purchase).
// iOS shows at most 3 prompts a year and may show none; this keeps the app's
// own asks at least RATING_ASK_GAP_MS apart so no moment stacks on another.
// The automatic ask is the native review sheet or nothing: it never goes
// through requestRating(), whose App Store fallback is for the manual "Rate"
// tap only, so a missing plugin never opens a store tab after a save,
// purchase or recap. A missing plugin spends no throttle, and a rejected
// request gives the throttle back.
const RATING_ASK_GAP_MS = 120 * 24 * 3600 * 1000;
function _nativeReviewPlugin() {
  const p = window.Capacitor?.Plugins?.InAppReview;
  return window.Capacitor?.isNativePlatform?.() && typeof p?.requestReview === "function" ? p : null;
}
function _maybeAskForRating(reason, delayMs = 1500) {
  try {
    const plugin = _nativeReviewPlugin();
    if (!plugin) return false;
    const prevAt = localStorage.getItem("plursky_rating_prompted_at");
    const prevReason = localStorage.getItem("plursky_rating_prompted_reason");
    const last = parseInt(prevAt || "0", 10);
    if (last && Date.now() - last < RATING_ASK_GAP_MS) return false;
    const stamp = String(Date.now());
    localStorage.setItem("plursky_rating_prompted_at", stamp);
    localStorage.setItem("plursky_rating_prompted_reason", String(reason));
    const giveBack = () => {
      try {
        if (localStorage.getItem("plursky_rating_prompted_at") !== stamp) return;
        if (prevAt === null) localStorage.removeItem("plursky_rating_prompted_at"); else localStorage.setItem("plursky_rating_prompted_at", prevAt);
        if (prevReason === null) localStorage.removeItem("plursky_rating_prompted_reason"); else localStorage.setItem("plursky_rating_prompted_reason", prevReason);
      } catch {}
    };
    setTimeout(() => { Promise.resolve().then(() => plugin.requestReview()).catch(giveBack); }, delayMs);
    return true;
  } catch { return false; }
}
function _maybeAutoRatingPromptOnRecap() {
  try {
    const key = "plursky_recap_visits_v1";
    const visits = parseInt(localStorage.getItem(key) || "0", 10) + 1;
    localStorage.setItem(key, String(visits));
    if (visits < 2) return;                                            // wait for 2nd visit
    // Small delay so the user is past the hero card animation before iOS pops
    _maybeAskForRating("recap", 1500);
  } catch {}
}


// ── "Your Festival Year" card (v226 · integrations #6) ──────────────
// Wrapped-style cross-festival annual aggregate. Modeled on Goodreads
// "Year in Books" (annual stat card) + Opal "Let's recap" (dark card,
// single share-story CTA). Only renders once there's ≥1 ARCHIVED festival
// with data — with just the active festival it would duplicate the
// weekend recap above it. Free for everyone; the exported card carries
// the Plursky watermark (the free-tier differentiator).
function FestivalYearCard({ yearData }) {
  const [sharing, setSharing] = React.useState(false);
  if (!yearData || yearData.archivedCount < 1 || yearData.totalFestivals < 2) return null;
  const yd = yearData;
  const shareYear = async () => {
    if (sharing) return;
    setSharing(true);
    try { await window._shareFestivalYearCard?.(yd); } catch {}
    setSharing(false);
  };
  return (
    <RecapCard kicker={`YOUR FESTIVAL YEAR · ${yd.year}`} paper="#0a0618" accent="#fff" mono="rgba(247,237,224,0.5)">
      <div className="serif" style={{ fontSize: 28, lineHeight: 1.05, color: "var(--ink)", letterSpacing: -0.3 }}>
        {yd.totalFestivals} festivals. One{" "}
        <span style={{ fontStyle: "italic", color: "var(--signal-ink)" }}>year</span>.
      </div>
      <div className="mono" style={{ fontSize: 10, letterSpacing: 1.2, color: "var(--text-3)", marginTop: 8 }}>
        {yd.totalSets} SETS · {yd.totalMoments} MEMORIES{yd.totalMin > 0 ? ` · ${_fmtHrsMin(yd.totalMin).toUpperCase()} ON DANCEFLOORS` : ""}
      </div>

      {/* Per-festival rows — FestivalArchiveList's visual language, dark */}
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 14 }}>
        {yd.festivals.map(f => (
          <div key={f.id} style={{
            display: "flex", alignItems: "center", gap: 10,
            padding: "9px 12px", borderRadius: 12,
            background: "rgba(var(--ink-rgb),0.06)", border: "1px solid rgba(var(--ink-rgb),0.1)",
          }}>
            <div style={{
              width: 34, height: 34, borderRadius: 10, flexShrink: 0,
              background: "linear-gradient(135deg, var(--ember), var(--signal))",
              display: "flex", alignItems: "center", justifyContent: "center",
              color: "var(--on-signal)", fontWeight: 800, fontSize: 12,
            }}>
              {(f.brand || f.name || "?").slice(0, 2).toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="serif" style={{ fontSize: 15, lineHeight: 1.1, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {f.name}
              </div>
              <div className="mono" style={{ fontSize: 8, letterSpacing: 1, color: "var(--text-3)", marginTop: 2 }}>
                {f.sets} SETS · {f.moments} MEMORIES{f.archived ? "" : " · LIVE"}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Top artists across all festivals */}
      {yd.topArtists.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--text-3)", fontWeight: 700, marginBottom: 6 }}>
            YOUR ARTISTS OF THE YEAR
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {yd.topArtists.slice(0, 3).map(a => (
              <span key={a.name} className="mono" style={{
                padding: "4px 10px", borderRadius: 999,
                background: "rgba(var(--signal-rgb),0.15)", border: "1px solid rgba(var(--signal-rgb),0.3)",
                color: "var(--ink)", fontSize: 9, letterSpacing: 1, fontWeight: 700,
              }}>★ {a.name.toUpperCase()}{a.count > 1 ? ` ×${a.count}` : ""}</span>
            ))}
          </div>
        </div>
      )}

      <button
        onClick={shareYear}
        disabled={sharing}
        className="mono"
        style={{
          width: "100%", marginTop: 14, padding: "13px",
          background: sharing ? "rgba(var(--signal-rgb),0.4)" : "linear-gradient(135deg, var(--signal), var(--signal))",
          color: "var(--ink)", border: "none", borderRadius: 12,
          cursor: sharing ? "wait" : "pointer",
          fontSize: 10, letterSpacing: 1.4, fontWeight: 700,
        }}>{sharing ? "⏳ RENDERING…" : "📤 SHARE YOUR YEAR"}</button>
    </RecapCard>
  );
}

// ── Festival Archive list — shown when user has past festival snapshots
function FestivalArchiveList({ archive }) {
  if (!archive?.length) return null;
  const sorted = [...archive].sort((a, b) => (b.archivedAt || "").localeCompare(a.archivedAt || ""));
  // Field Mode rows: real festival art (or its emoji), name, and the recap
  // status in words. The old "TAP TO VIEW · COMING SOON" promised a tap that
  // does nothing, so it is gone.
  return (
    <section style={{ marginTop: 24 }}>
      <h3 style={{ margin: "0 0 4px", fontSize: 11, lineHeight: "14px", fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--text-2)" }}>
        Past festivals · {archive.length}
      </h3>
      {sorted.map(f => {
        const entry = (window.FESTIVALS_REGISTRY || []).find(e => e.config.id === f.id) || null;
        return (
          <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 72, padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <FestivalThumb entry={entry} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 17, lineHeight: "22px", fontWeight: 600 }}>{f.name || f.id}</div>
              <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>
                {[f.dates, `${f.totalAttended || 0} caught`, `${f.totalMoments || 0} memories`].filter(Boolean).join(" · ")}
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}

// Magnifying rail for the Recap trading cards ONLY (Jake's ruling, 2026-09-11).
// As the row scrolls, the card nearest the centre lifts and grows slightly and
// its neighbours step down, so the selected card reads better before export.
// The scale is a transform on each slot, so layout and tap targets never move,
// and it is capped at MAG_MAX / MAG_MIN. Spacers let the first and last cards
// reach the centre. Transforms are written in a rAF, not through state, so
// scrolling never re-renders the recap. Under reduced motion it is a plain
// snap-scrolling row. The bottom tab bar is deliberately NOT a dock.
const MAG_MAX = 1.08, MAG_MIN = 0.92;
function MagnifyRail({ cardWidth = 90, gap = 8, children }) {
  const railRef = React.useRef(null);
  const reduce = React.useMemo(() => { try { return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches; } catch { return false; } }, []);
  const count = React.Children.count(children);
  React.useEffect(() => {
    const rail = railRef.current;
    if (!rail || reduce) return;
    let raf = 0;
    const paint = () => {
      raf = 0;
      const mid = rail.scrollLeft + rail.clientWidth / 2;
      for (const slot of rail.querySelectorAll("[data-mag-slot]")) {
        const d = Math.min(1, Math.abs(slot.offsetLeft + slot.offsetWidth / 2 - mid) / (slot.offsetWidth + gap));
        const k = 1 - d;   // 1 = centred, 0 = one card or more away
        slot.style.transform = `translateY(${(-4 * k).toFixed(2)}px) scale(${(MAG_MIN + (MAG_MAX - MAG_MIN) * k).toFixed(3)})`;
      }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(paint); };
    paint();
    rail.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      rail.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reduce, count, gap]);
  const centre = (e) => { try { e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: reduce ? "auto" : "smooth" }); } catch {} };
  const spacer = <div aria-hidden="true" style={{ flex: `0 0 calc(50% - ${cardWidth / 2 + gap}px)` }} />;
  return (
    <div ref={railRef} className="no-scrollbar" style={{
      position: "relative", display: "flex", gap, overflowX: "auto", marginBottom: 10, padding: "12px 0",
      scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch",
    }}>
      {spacer}
      {React.Children.map(children, (c) => (
        <div data-mag-slot="" tabIndex={0} onFocus={centre} style={{
          flexShrink: 0, scrollSnapAlign: "center",
          transformOrigin: "50% 60%", willChange: reduce ? undefined : "transform",
        }}>{c}</div>
      ))}
      {spacer}
    </div>
  );
}

// Tilt for the Recap trading cards ONLY (Jake, 2026-09-11: "tilt on trading
// cards only"). The card leans toward the finger or cursor, up to 12° on each
// axis, with a soft sheen that follows the point, and springs back on release.
// It uses the default touch-action, so a swipe still scrolls the card row: the
// browser cancels the pointer and the card settles. Flat under reduced motion.
function TiltCard({ style, children }) {
  const ref = React.useRef(null);
  const [t, setT] = React.useState(null);   // { rx, ry, gx, gy } while pressed/hovered
  const reduce = React.useMemo(() => { try { return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches; } catch { return false; } }, []);
  const lean = (e) => {
    if (reduce) return;
    const r = ref.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    setT({ rx: (0.5 - py) * 24, ry: (px - 0.5) * 24, gx: px * 100, gy: py * 100 });
  };
  const settle = () => setT(null);
  return (
    <div style={{ perspective: 520, flexShrink: 0 }}>
      <div ref={ref} data-tilt-card=""
        onPointerMove={lean} onPointerDown={lean}
        onPointerLeave={settle} onPointerUp={settle} onPointerCancel={settle}
        style={{
          ...style, position: "relative", overflow: "hidden",
          transform: t ? `rotateX(${t.rx.toFixed(2)}deg) rotateY(${t.ry.toFixed(2)}deg) scale(1.04)` : "none",
          transition: t ? "transform 70ms linear" : "transform 480ms cubic-bezier(.2,1.5,.4,1)",
          willChange: "transform",
        }}>
        {children}
        <div aria-hidden="true" style={{
          position: "absolute", top: 0, right: 0, bottom: 0, left: 0, pointerEvents: "none", borderRadius: "inherit",
          background: t ? `radial-gradient(circle at ${t.gx}% ${t.gy}%, rgba(var(--ink-rgb),0.5), rgba(var(--ink-rgb),0) 58%)` : "none",
          mixBlendMode: "soft-light", opacity: t ? 1 : 0, transition: "opacity 220ms",
        }} />
      </div>
    </div>
  );
}

// ── Hero cards (Field Mode) ─────────────────────────────────────────
// One card per set caught, full width at 4:5. Each preview is the PNG that
// _renderHeroCard draws, so sharing or saving it produces exactly what is on
// screen. Cards render lazily around the visible page. MagnifyRail and
// TiltCard above are kept (recoverable) but no longer used here.
function HeroCards({ state }) {
  const artists = React.useMemo(() => {
    const attended = window.getAllAttended?.() || {};
    const seen = new Set();
    return Object.values(attended).flat()
      .map(id => ARTISTS.find(a => a.id === id))
      .filter(a => a && !seen.has(a.id) && seen.add(a.id));
  }, []);
  const [page, setPage] = React.useState(0);
  const [cards, setCards] = React.useState({});   // artist id → { url, canvas }
  const urls = React.useRef([]);
  React.useEffect(() => () => urls.current.forEach(u => { try { URL.revokeObjectURL(u); } catch {} }), []);
  React.useEffect(() => {
    let live = true;
    const want = [page, page + 1, page - 1]
      .filter(i => i >= 0 && i < artists.length)
      .map(i => artists[i]).filter(a => !cards[a.id]);
    (async () => {
      for (const a of want) {
        const canvas = await _renderHeroCard(a).catch(() => null);
        if (!live || !canvas) continue;
        const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
        if (!live || !blob) continue;
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        setCards(prev => ({ ...prev, [a.id]: { url, canvas } }));
      }
    })();
    return () => { live = false; };
  }, [page, artists]);
  if (!artists.length) return null;
  const cur = artists[Math.min(page, artists.length - 1)];
  const ready = cards[cur.id];
  const fname = (a) => `plursky-${window.FESTIVAL_CONFIG?.id || "festival"}-${a.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.png`;
  const onScroll = (e) => {
    const el = e.currentTarget;
    const p = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
    if (p !== page) setPage(Math.max(0, Math.min(artists.length - 1, p)));
  };
  return (
    <section aria-label="Your set cards">
      <h2 style={{ margin: 0, fontSize: 20, lineHeight: "25px", fontWeight: 600 }}>Your set cards</h2>
      <p style={{ margin: "4px 0 12px", fontSize: 15, lineHeight: "21px", color: "var(--text-2)" }}>
        {artists.length} {artists.length === 1 ? "card" : "cards"}, one for every set you caught.
      </p>
      <div onScroll={onScroll} className="no-scrollbar" role="group" aria-roledescription="carousel" aria-label="Set cards" style={{
        display: "flex", overflowX: "auto", scrollSnapType: "x mandatory", borderRadius: 16,
      }}>
        {artists.map((a, i) => (
          <div key={a.id} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${artists.length}: ${a.name}`} style={{
            flex: "0 0 100%", maxWidth: "100%", aspectRatio: "4 / 5", scrollSnapAlign: "center",
            borderRadius: 16, overflow: "hidden", background: "var(--paper-3)",
          }}>
            {cards[a.id] && <img src={cards[a.id].url} alt={`${a.name} set card`} data-hero-preview={a.id} style={{ width: "100%", height: "100%", display: "block" }} />}
          </div>
        ))}
      </div>
      {artists.length > 1 && (artists.length <= 12 ? (
        <div aria-hidden="true" style={{ display: "flex", justifyContent: "center", gap: 6, padding: "12px 0 0" }}>
          {artists.map((a, i) => <span key={a.id} style={{ width: 6, height: 6, borderRadius: 3, background: i === page ? "var(--signal)" : "var(--line-2)" }} />)}
        </div>
      ) : (
        <div style={{ textAlign: "center", padding: "12px 0 0", fontSize: 13, lineHeight: "18px", color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>
          {page + 1} of {artists.length}
        </div>
      ))}
      <div style={{ marginTop: 16 }}>
        <PlusGate feature="trading cards export">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <FieldButton disabled={!ready} onClick={async () => { if (ready) await _shareCanvasAsImage(ready.canvas, { filename: fname(cur), title: cur.name }); }}>Share card</FieldButton>
            <FieldButton kind="secondary" disabled={!ready} onClick={async () => { if (ready) await _saveCanvasImage(ready.canvas, { filename: fname(cur), title: cur.name }); }}>Save</FieldButton>
            <button onClick={async () => { try { await window._shareFestivalPassport?.(state); } catch {} }} style={{ ...fieldIconBtn, width: "100%", color: "var(--text-2)", fontSize: 15, fontWeight: 500 }}>
              Export full collection
            </button>
          </div>
        </PlusGate>
      </div>
    </section>
  );
}

// Its own component because it has hooks and only shows from three moments on:
// inline, the third moment arriving changed RecapScreen's hook count and crashed it.
function _RecapVideoCard({ recap, CFG }) {
  const [vidTemplate, setVidTemplate] = React.useState("highlight");
  const [vidPlusOpen, setVidPlusOpen] = React.useState(false);
  const [vidFormat, setVidFormat] = React.useState("story");
  const [vidState, setVidState] = React.useState("idle");
  const [trackQuery, setTrackQuery] = React.useState("");
  const [trackResults, setTrackResults] = React.useState([]);
  const [selectedTrack, setSelectedTrack] = React.useState(null);
  const [previewAudio, setPreviewAudio] = React.useState(null);
  const [searching, setSearching] = React.useState(false);

  const searchTracks = async (q) => {
    if (!q || q.length < 2) { setTrackResults([]); return; }
    setSearching(true);
    try {
      const token = localStorage.getItem("spotify_token");
      if (token) {
        const res = await fetch(`https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=6`, { headers: { Authorization: `Bearer ${token}` } });
        if (res.ok) {
          const d = await res.json();
          setTrackResults((d.tracks?.items || []).filter(t => t.preview_url).slice(0, 5));
        }
      } else {
        // No iTunes fallback: its previews may only promote store
        // content next to a store badge (see _previewPlayable).
        setTrackResults([]);
      }
    } catch {}
    setSearching(false);
  };

  const togglePreview = (url) => {
    if (previewAudio) { previewAudio.pause(); setPreviewAudio(null); }
    if (previewAudio?.src === url) return;
    const a = new Audio(url);
    a.play().catch(() => {});
    setPreviewAudio(a);
  };

  return (
    <RecapCard kicker="RECAP VIDEO" paper="#1a120d" accent="#fff">
      <div className="serif" style={{ fontSize: 28, lineHeight: 1.05, color: "var(--ink)", letterSpacing: -0.3 }}>
        Turn your memories into a{" "}
        <span style={{ fontStyle: "italic", color: "var(--signal-ink)" }}>video</span>.
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
        {["highlight", "diary", "ditl"].map(t => {
          const locked = t !== "highlight" && !_isPlusSub();
          return (
            <button key={t} onClick={() => locked ? setVidPlusOpen(true) : setVidTemplate(t)} className="mono" style={{
              padding: "5px 10px", borderRadius: 999, cursor: "pointer", border: "none",
              background: vidTemplate === t ? "var(--signal)" : "rgba(var(--ink-rgb),0.1)",
              color: vidTemplate === t ? "var(--ink)" : locked ? "rgba(var(--ink-rgb),0.25)" : "rgba(var(--ink-rgb),0.5)",
              fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
              opacity: locked ? 0.6 : 1,
            }}>{t === "highlight" ? "HIGHLIGHT REEL" : t === "diary" ? "🔒 FESTIVAL DIARY" : "🔒 DAY IN THE LIFE"}{locked ? "" : ""}</button>
          );
        })}
      </div>
      {vidPlusOpen && <PlusSheet feature={typeof vidPlusOpen === "string" ? vidPlusOpen : "premium video styles"} onClose={() => setVidPlusOpen(false)} />}
      <div className="mono" style={{ fontSize: 9, color: "var(--text-3)", marginTop: 8, letterSpacing: 1 }}>
        {vidTemplate === "highlight" ? "Fast cuts synced to the beat — your best moments, drop by drop." : vidTemplate === "diary" ? "Slow, cinematic. Your weekend told as a story." : "Morning to sunrise — one continuous timeline."}
      </div>

      {/* Export format — story-first, modeled on Riveo/Lapse export
          pickers (ratio chips above the export CTA). 9:16 lands in
          IG Stories / TikTok; 4:5 is the classic feed cut. */}
      <div style={{ display: "flex", gap: 6, marginTop: 12, alignItems: "center" }}>
        {[["story", "STORY 9:16"], ["feed", "FEED 4:5"]].map(([f, label]) => (
          <button key={f} onClick={() => setVidFormat(f)} className="mono" style={{
            padding: "5px 10px", borderRadius: 999, cursor: "pointer",
            border: vidFormat === f ? "1px solid var(--signal)" : "1px solid rgba(var(--ink-rgb),0.15)",
            background: vidFormat === f ? "rgba(var(--signal-rgb),0.35)" : "transparent",
            color: vidFormat === f ? "var(--ink)" : "rgba(var(--ink-rgb),0.5)",
            fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
          }}>{label}</button>
        ))}
        <span className="mono" style={{ fontSize: 8, color: "var(--text-3)", letterSpacing: 1 }}>
          {vidFormat === "story" ? "FOR IG STORIES · TIKTOK" : "FOR THE FEED"}
        </span>
      </div>

      {/* Track picker — Plus-only custom music */}
      <div style={{ marginTop: 14 }}>
        <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--text-3)", marginBottom: 6 }}>
          {selectedTrack ? "SOUNDTRACK" : _isPlusSub() ? "PICK A SONG (OPTIONAL)" : "🔒 CUSTOM SOUNDTRACK · PLURSKY+"}
        </div>
        {!_isPlusSub() && !selectedTrack ? (
          // A button, not a note: a locked control must open the offer
          // at the point of intent (#115), never dead-end.
          <button data-plus-soundtrack onClick={() => setVidPlusOpen("custom soundtrack")} className="mono" style={{ display: "block", width: "100%", minHeight: 44, padding: "8px 12px", borderRadius: 10, background: "rgba(var(--ink-rgb),0.04)", border: "1px solid rgba(var(--ink-rgb),0.08)", color: "var(--text-2)", fontSize: 10, textAlign: "center", cursor: "pointer", fontFamily: "inherit" }}>
            Pick your own soundtrack with Plursky+ ›
          </button>
        ) : selectedTrack ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 10, background: "rgba(var(--signal-rgb),0.2)" }}>
            {selectedTrack.album?.images?.[0]?.url && (
              <img src={selectedTrack.album.images[0].url} alt="" style={{ width: 32, height: 32, borderRadius: 6 }} />
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{selectedTrack.name}</div>
              <div className="mono" style={{ fontSize: 9, color: "var(--text-3)" }}>{selectedTrack.artists?.[0]?.name}</div>
            </div>
            <button onClick={() => { setSelectedTrack(null); if (previewAudio) { previewAudio.pause(); setPreviewAudio(null); } }} aria-label="Remove song" className="mono" style={{
              background: "none", border: "none", color: "var(--text-3)", cursor: "pointer", fontSize: 14, padding: "4px",
            }}>×</button>
          </div>
        ) : !localStorage.getItem("spotify_token") ? (
          // Song search runs on Spotify, which is no longer offered
          // as a connection; say so rather than show a dead box.
          <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--text-3)" }}>SONG SEARCH IS OFF FOR NOW</div>
        ) : (
          <>
            <input
              type="text" value={trackQuery}
              onChange={e => { setTrackQuery(e.target.value); searchTracks(e.target.value); }}
              placeholder="Search for a song…"
              style={{
                width: "100%", padding: "8px 12px", borderRadius: 10,
                background: "rgba(var(--ink-rgb),0.08)", border: "1px solid rgba(var(--ink-rgb),0.1)",
                color: "var(--ink)", fontFamily: "Geist Mono, monospace", fontSize: 10,
                outline: "none",
              }}
            />
            {trackResults.length > 0 && (
              <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                {trackResults.map((tr, i) => (
                  <button key={i} onClick={() => { setSelectedTrack(tr); setTrackResults([]); setTrackQuery(""); togglePreview(tr.preview_url); }} style={{
                    display: "flex", alignItems: "center", gap: 8, padding: "6px 8px", borderRadius: 8,
                    background: "rgba(var(--ink-rgb),0.05)", border: "none", cursor: "pointer", textAlign: "left", width: "100%",
                  }}>
                    {tr.album?.images?.[0]?.url && <img src={tr.album.images[0].url} alt="" style={{ width: 28, height: 28, borderRadius: 4 }} />}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tr.name}</div>
                      <div className="mono" style={{ fontSize: 8, color: "var(--text-3)" }}>{tr.artists?.[0]?.name}</div>
                    </div>
                    <div className="mono" style={{ fontSize: 8, color: "var(--signal-ink)" }}>▶</div>
                  </button>
                ))}
              </div>
            )}
            {searching && <div className="mono" style={{ fontSize: 9, color: "var(--text-3)", marginTop: 4 }}>Searching…</div>}
          </>
        )}
      </div>

      <button
        disabled={vidState === "rendering"}
        onClick={async () => {
          if (previewAudio) { previewAudio.pause(); setPreviewAudio(null); }
          setVidState("rendering");
          const all = [];
          try {
            const raw = JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}");
            for (const n of Object.keys(raw)) for (const m of (raw[n] || [])) all.push(m);
          } catch {}
          let audioUrl = selectedTrack?.preview_url || null;
          // #8: prefer a song you ACTUALLY heard (Shazam-confirmed in
          // your moments) as the recap soundtrack — your real festival
          // audio over a generic top track.
          if (!audioUrl) {
            try {
              const mine = (window._collectMomentSongs?.() || [])[0];
              if (mine) { const r = await fetchPreviewUrl(`${mine.artist} ${mine.title}`.trim()); audioUrl = r?.url; }
            } catch {}
          }
          if (!audioUrl && recap.topByPop?.name) {
            try { const r = await fetchPreviewUrl(recap.topByPop.name); audioUrl = r?.url; } catch {}
          }
          await window._shareRecapVideo?.({
            moments: all, audioUrl, template: vidTemplate, format: vidFormat, recap,
            title: "My Weekend",
            subtitle: `${(CFG.shortName || "FESTIVAL").toUpperCase()} · ${CFG.dates || ""}`,
            accent: "#6D28D9",
          });
          setVidState("idle");
        }}
        className="mono"
        style={{
          width: "100%", marginTop: 14, padding: "13px",
          background: vidState === "rendering" ? "rgba(var(--signal-rgb),0.4)" : "linear-gradient(135deg, var(--signal), var(--signal))",
          color: "var(--ink)", border: "none", borderRadius: 12, cursor: vidState === "rendering" ? "wait" : "pointer",
          fontSize: 10, letterSpacing: 1.4, fontWeight: 700,
        }}>{vidState === "rendering" ? "RENDERING…" : "CREATE RECAP VIDEO"}</button>
    </RecapCard>
  );
}

// Recap before anything is in it. Once saved sets have played it asks which of
// them you saw, right here, so a recap needs no photos at all.
function RecapStart({ state, setState, onDone }) {
  const nights = caughtSetsAsk(state.saved);
  const [count, setCount] = React.useState(() => getAttendedCount());
  React.useEffect(() => {
    const refresh = () => setCount(getAttendedCount());
    window.addEventListener("plursky-attended-change", refresh);
    return () => window.removeEventListener("plursky-attended-change", refresh);
  }, []);
  if (!nights.length) {
    return (
      <div className="mem-first recap-first" data-recap-empty>
        <h2>Your recap starts here</h2>
        <p>Save the acts you want to see. After they play, mark the ones you caught here and your recap fills in.</p>
        <FieldButton data-recap-lineup onClick={() => setState(s => ({ ...s, tab: "lineup", artist: null, _navStack: [] }))}>Open the lineup</FieldButton>
      </div>
    );
  }
  return (
    <div data-recap-start style={{ padding: "12px 0 24px" }}>
      <h2 className="duo-headline" style={{ margin: "0 0 4px" }}>Which sets did you see?</h2>
      <p className="duo-body-s duo-ink2" style={{ margin: 0 }}>Tap each one. No photos needed.</p>
      {nights.map(d => (
        <section key={d.n} style={{ marginTop: 16 }}>
          <h3 className="duo-body-s" style={{ margin: 0, fontWeight: 650 }}>{FESTIVAL_CONFIG.dayDates?.[d.n]?.name || `Day ${d.n}`}</h3>
          <AttendanceReview night={d.n} savedNightArtists={d.sets} />
        </section>
      ))}
      {count > 0 && (
        <div style={{ marginTop: 16 }}>
          <FieldButton data-recap-see onClick={onDone}>See my recap</FieldButton>
        </div>
      )}
    </div>
  );
}

function RecapScreen({ state, setState }) {
  const recap = React.useMemo(() => _computeRecap(state), [state]);
  // v226 (#6): cross-festival annual aggregate — null-safe so a recap
  // with no archive renders exactly as before.
  const yearData = React.useMemo(() => {
    try { return _computeFestivalYear(); } catch { return null; }
  }, [state]);
  const CFG   = window.FESTIVAL_CONFIG || {};
  const fmt12 = window.fmt12 || ((t) => t);
  const [wrappedOpen, setWrappedOpen] = React.useState(false);
  // The paywall for the free extras' "remove the watermark" line (#115).
  const [extrasPlusOpen, setExtrasPlusOpen] = React.useState(false);
  const [accentPlusOpen, setAccentPlusOpen] = React.useState(false);
  const [archivePlusOpen, setArchivePlusOpen] = React.useState(false);

  const back = () => window._popNav ? window._popNav() : setState(s => ({ ...s, tab: "me" }));

  // v151: ask for an iOS rating on 2nd+ Recap visit. iOS handles cool-off
  // (3 prompts / year) so we don't need to be cute about it.
  React.useEffect(() => {
    if (recap.setsCount > 0 || recap.momentsCount > 0) {
      _maybeAutoRatingPromptOnRecap();
      _archiveRecap(CFG.id, recap);
    }
  }, []);

  // v148: async-load the hero photo blob from IndexedDB so we can paint it
  // as the hero card background. Falls back to the gradient when no photo.
  const heroPhotoUrl = useMomentPhoto(recap.heroPhotoMoment?.photoId);
  // No photo of their own yet: the festival's picture, under a heavier shade.
  const heroArt = festivalPhotoFor(String(CFG.id || "").replace(/-\d{4}$/, ""), +String(CFG.id || "").slice(-4) || null)?.src || null;

  // v148: crew highlights — pull last 100 crew_messages for the user's
  // current crew code (if any) and derive simple stats. One round-trip,
  // results cached in component state.
  const [crewStats, setCrewStats] = React.useState(null);
  React.useEffect(() => {
    let cancelled = false;
    try {
      const code = localStorage.getItem("plursky_group_code");
      if (!code || typeof window.sbCrewFetchMessages !== "function") return;
      window.sbCrewFetchMessages(code, 100).then(rows => {
        if (cancelled) return;
        if (!rows?.length) { setCrewStats({ total: 0, code }); return; }
        const counts = {};
        rows.forEach(r => {
          const name = r.sender_name || "Friend";
          counts[name] = (counts[name] || 0) + 1;
        });
        const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
        setCrewStats({
          total: rows.length,
          uniqueSenders: Object.keys(counts).length,
          topSender: top ? { name: top[0], count: top[1] } : null,
          code,
        });
      }).catch(() => {});
    } catch {}
    return () => { cancelled = true; };
  }, []);

  // Acts with a reviewed photo get a tile, the rest a name.
  const headFaces = (recap.headlinerNames || []).filter(n => getPermanentArtistImage(n));
  const headRest = (recap.headlinerNames || []).filter(n => !headFaces.includes(n));

  // Empty-state guard — nothing to recap (for the current festival).
  // Still show past festival archives if any exist.
  if (recap.setsCount === 0 && recap.momentsCount === 0) {
    const archive = (typeof _readArchive === "function") ? _readArchive() : {};
    const archived = Object.values(archive).filter(f => f.id !== CFG.id);
    return (
      <ScreenFrame bg="var(--paper)">
        <div style={{ padding: "8px 20px", display: "flex", alignItems: "center", gap: 10 }}>
          <button onClick={back} aria-label="Back" style={{
            background: "transparent", border: "none", padding: 0, cursor: "pointer",
            fontSize: 22, color: "var(--ink)", lineHeight: 1, width: 44, height: 44,
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
          }}>←</button>
          <TopBar title="Recap" sub={CFG.shortName?.toUpperCase()} tight />
        </div>
        <ScrollBody style={{ padding: "10px 20px 94px" }}>
          {/* A fresh state object recomputes the recap. Only the button does it:
              ticking one set must not swap the list away mid-way. */}
          <RecapStart state={state} setState={setState} onDone={() => { _archiveRecap(CFG.id, _computeRecap(state)); setState(s => ({ ...s })); }} />
          {/* #6 (v226): a past-festival user with an empty current festival
              still gets their year recap above the archive list */}
          <FestivalYearCard yearData={yearData} />
          {archived.length > 0 && <FestivalArchiveList archive={archived} />}
        </ScrollBody>
      </ScreenFrame>
    );
  }

  return (
    <ScreenFrame bg="var(--paper)">
      <div style={{ padding: "8px 20px", display: "flex", alignItems: "center", gap: 10, background: "var(--paper)" }}>
        <button onClick={back} aria-label="Back" style={{
          background: "transparent", border: "none", padding: 0, cursor: "pointer",
          fontSize: 22, color: "var(--ink)", lineHeight: 1, width: 44, height: 44,
          display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
        }}>←</button>
        <TopBar title="Recap" sub={(CFG.shortName || "Festival").toUpperCase() + " · YOUR WEEKEND"} tight />
      </div>
      <ScrollBody style={{ padding: "14px 16px 94px" }}>
        {/* HERO ─ totals · share button bottom-right */}
        <div style={{
          borderRadius: 22, padding: "26px 22px", marginBottom: 14,
          background: heroPhotoUrl
            ? `linear-gradient(155deg, rgba(var(--shade-rgb),0.72) 0%, rgba(var(--shade-rgb),0.45) 55%, rgba(var(--signal-rgb),0.35) 130%), url(${heroPhotoUrl}) center/cover`
            : heroArt
            ? `linear-gradient(180deg, rgba(10,10,10,0.5) 0%, rgba(10,10,10,0.72) 45%, rgba(10,10,10,0.88) 100%), url(${heroArt}) center/cover var(--media-ground)`
            : "linear-gradient(155deg, var(--media-ground) 0%, var(--media-ground) 55%, rgba(var(--signal-rgb),0.5) 130%)",
          // A media card in both modes, photo or not: dark ground, and every
          // word on it in media ink. Theme ink (--ink, --text-2) follows the
          // mode and went dark-on-dark in Light (#275 QA).
          color: "var(--media-ink)",
          position: "relative",
          overflow: "hidden",
        }}>
          <button
            onClick={async () => { await _shareRecapCard(recap); }}
            aria-label="Share recap"
            style={{
              position: "absolute", top: 16, right: 16,
              padding: "7px 12px", borderRadius: 999,
              background: "var(--media-badge)", color: "var(--media-ink)",
              border: "1px solid var(--media-ink-2)", cursor: "pointer",
              fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.3, fontWeight: 700,
              backdropFilter: "blur(8px)",
            }}>↗ SHARE</button>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div data-recap-kicker className="mono" style={{ fontSize: 9, letterSpacing: 1.6, color: "var(--media-ink-2)", fontWeight: 700, marginBottom: 10 }}>
              YOUR {_festivalYearKicker(CFG)}
            </div>
          </div>
          <div className="serif" style={{ fontSize: 42, lineHeight: 0.95, letterSpacing: -0.5, marginBottom: 18 }}>
            That was <span style={{ fontStyle: "italic", color: "var(--media-flare)" }}>your</span> weekend.
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <div>
              <div className="serif" style={{ fontSize: 36, lineHeight: 1 }}>{recap.setsCount}</div>
              <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, fontWeight: 700, color: "var(--media-ink-2)", marginTop: 3 }}>SETS CAUGHT</div>
            </div>
            {/* No published set times, no hours to add up. */}
            {recap.totalMin > 0 && (
              <div>
                <div className="serif" style={{ fontSize: 36, lineHeight: 1 }}>{_fmtHrsMin(recap.totalMin)}</div>
                <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, fontWeight: 700, color: "var(--media-ink-2)", marginTop: 3 }}>ON DANCEFLOORS</div>
              </div>
            )}
            <div>
              <div className="serif" style={{ fontSize: 36, lineHeight: 1 }}>{recap.nights}</div>
              <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, fontWeight: 700, color: "var(--media-ink-2)", marginTop: 3 }}>NIGHTS</div>
            </div>
            <div>
              <div className="serif" style={{ fontSize: 36, lineHeight: 1 }}>{recap.headlinersCaught}</div>
              <div className="mono" style={{ fontSize: 9, letterSpacing: 1.3, fontWeight: 700, color: "var(--media-ink-2)", marginTop: 3 }}>HEADLINERS</div>
            </div>
          </div>
          {recap.tracked && recap.tracked.full + recap.tracked.partial > 0 && (
            <div data-recap-set-track style={{ fontSize: 14, lineHeight: 1.43, color: "var(--media-ink-2)", marginTop: 14 }}>
              Set tracking timed {[
                recap.tracked.full ? `${recap.tracked.full} full set${recap.tracked.full === 1 ? "" : "s"}` : "",
                recap.tracked.partial ? `${recap.tracked.partial} part set${recap.tracked.partial === 1 ? "" : "s"}` : "",
              ].filter(Boolean).join(" and ")}, while Plursky was open.
            </div>
          )}
        </div>

        {/* WRAPPED CTA */}
        {recap.setsCount > 0 && (
          <button onClick={() => setWrappedOpen(true)} style={{
            width: "100%", padding: "16px 20px", marginBottom: 14,
            borderRadius: 16, border: "none", cursor: "pointer",
            background: "var(--signal)",
            color: "var(--on-signal)", display: "flex", alignItems: "center", justifyContent: "space-between",
          }}>
            <div style={{ textAlign: "left" }}>
              <div className="serif" style={{ fontSize: 20, lineHeight: 1.1 }}>
                Your <em>Wrapped</em>
              </div>
              <div className="mono" style={{ fontSize: 8, letterSpacing: 1.4, color: "var(--on-signal)", marginTop: 3, fontWeight: 700 }}>
                SWIPE THROUGH YOUR FESTIVAL STORY
              </div>
            </div>
            <span style={{ fontSize: 22 }}>→</span>
          </button>
        )}

        {/* YOUR SOUNDTRACK */}
        {(() => {
          const soundtrack = _aggregateSoundtrack(_readMoments());
          if (!soundtrack.length) return null;
          return (
            <RecapCard kicker="YOUR SOUNDTRACK">
              <div className="serif" style={{ fontSize: 28, lineHeight: 1.1, letterSpacing: -0.4, marginBottom: 10 }}>
                <span style={{ color: "var(--spotify)" }}>{soundtrack.length}</span> songs were playing when you took photos
              </div>
              <div style={{ marginTop: 8 }}>
                {soundtrack.slice(0, 5).map((s, i) => (
                  <div key={i} style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                    padding: "7px 0",
                    borderBottom: i < Math.min(soundtrack.length, 5) - 1 ? "1px solid var(--line)" : "none",
                  }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="mono" style={{
                        fontSize: 9, fontWeight: 700, letterSpacing: 0.6,
                        overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                      }}>
                        {i + 1}. {s.song}
                      </div>
                      <div className="mono" style={{ fontSize: 8, color: "var(--muted)", letterSpacing: 0.8, marginTop: 1 }}>
                        {[...s.artists].join(", ")}
                      </div>
                    </div>
                    <div className="mono" style={{
                      fontSize: 8, letterSpacing: 0.8, color: "var(--spotify)", fontWeight: 700, flexShrink: 0, marginLeft: 8,
                    }}>
                      {s.count} {s.count === 1 ? "PHOTO" : "PHOTOS"}
                    </div>
                  </div>
                ))}
              </div>
              {soundtrack.length > 0 && (
                <button onClick={() => {
                  const q = soundtrack.slice(0, 10).map(s => s.song).join(" ");
                  window.open(`https://open.spotify.com/search/${encodeURIComponent(q)}`, "_blank");
                }} style={{
                  marginTop: 12, width: "100%", padding: "10px 16px",
                  borderRadius: 20, border: "none", cursor: "pointer",
                  background: "var(--spotify)", color: "var(--on-spotify)", fontWeight: 700,
                  fontSize: 10, letterSpacing: 1,
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                }}>
                  <span style={{ fontSize: 14 }}>♫</span> FIND ON SPOTIFY
                </button>
              )}
            </RecapCard>
          );
        })()}

        <div className="vx-pairs">
        {/* TOP STAGE */}
        {recap.topStage && (
          <RecapCard half kicker="YOUR HEADQUARTERS">
            <div className="serif" style={{ fontSize: 21, lineHeight: 1.14, letterSpacing: -0.4, marginBottom: 8 }}>
              You lived at <span style={{ fontStyle: "italic", color: "var(--signal-ink)" }}>{recap.topStage.name}</span>
            </div>
            <div className="mono" style={{ fontSize: 10, letterSpacing: 1, color: "var(--muted)", marginTop: 6, fontWeight: 600 }}>
              {_fmtHrsMin(recap.topStageMin)} of your weekend was right here
            </div>
          </RecapCard>
        )}

        {/* BUSIEST NIGHT */}
        {recap.busiestNightCount > 0 && (
          <RecapCard half kicker="BUSIEST NIGHT">
            <div className="serif" style={{ fontSize: 21, lineHeight: 1.14, letterSpacing: -0.4 }}>
              <span style={{ fontStyle: "italic", color: "var(--ember-ink)" }}>{recap.busiestNightLabel}</span> was your peak —
              {" "}{recap.busiestNightCount} {recap.busiestNightCount === 1 ? "set" : "sets"} in one night.
            </div>
          </RecapCard>
        )}

        {/* TOP GENRE */}
        {recap.topGenre && (
          <RecapCard half kicker="THE SOUND OF YOUR WEEKEND" paper="var(--paper)">
            <div className="serif" style={{ fontSize: 21, lineHeight: 1.14, letterSpacing: -0.4 }}>
              You went deep on{" "}
              <span style={{ fontStyle: "italic", color: "var(--horizon)" }}>{recap.topGenre}</span>.
            </div>
          </RecapCard>
        )}

        {/* FIRST + LAST */}
        {recap.firstSet && recap.lastSet && (
          <RecapCard kicker="BOOKENDS">
            <div className="serif" style={{ fontSize: 20, lineHeight: 1.15, marginBottom: 14, display: "flex", alignItems: "center", gap: 14 }}>
              <DuoAvatar name={recap.firstSet.name} size={60} />
              <span style={{ minWidth: 0 }}>You opened with <span style={{ color: "var(--ember-ink)" }}>{recap.firstSet.name}</span>
              <span style={{ color: "var(--muted)", fontSize: 16 }}> · {fmt12(recap.firstSet.start)}</span></span>
            </div>
            <div className="serif" style={{ fontSize: 20, lineHeight: 1.15, display: "flex", alignItems: "center", gap: 14 }}>
              <DuoAvatar name={recap.lastSet.name} size={60} />
              <span style={{ minWidth: 0 }}>and closed with <span style={{ color: "var(--ember-ink)" }}>{recap.lastSet.name}</span>
              <span style={{ color: "var(--muted)", fontSize: 16 }}> · {fmt12(recap.lastSet.start)}</span></span>
            </div>
          </RecapCard>
        )}

        {/* SUNRISE */}
        {recap.sunriseSetsCount > 0 && (
          <RecapCard half kicker="STAYED UP">
            <div className="serif" style={{ fontSize: 21, lineHeight: 1.14, letterSpacing: -0.4 }}>
              {recap.sunriseSetsCount === 1 ? "One sunrise set" : `${recap.sunriseSetsCount} sunrise sets`}.{" "}
              <span style={{ color: "var(--flare)", fontStyle: "italic" }}>Respect.</span>
            </div>
          </RecapCard>
        )}

        {/* HIDDEN GEM */}
        {recap.hiddenGem && (
          <RecapCard half kicker="HIDDEN GEM" paper="var(--paper)">
            <div className="serif" style={{ fontSize: 21, lineHeight: 1.14, letterSpacing: -0.3 }}>
              Most under-the-radar artist you saw:{" "}
              <span style={{ fontStyle: "italic", color: "var(--horizon)" }}>{recap.hiddenGem.name}</span>.
            </div>
            <div className="mono" style={{ fontSize: 10, letterSpacing: 1, color: "var(--muted)", marginTop: 10, fontWeight: 600 }}>
              SPOTIFY POPULARITY {recap.hiddenGem._pop} / 100
            </div>
          </RecapCard>
        )}

        {/* STAGES VISITED */}
        {recap.stagesVisitedCount > 0 && (
          <RecapCard kicker={`STAGES VISITED · ${recap.stagesVisitedCount} OF ${(window.STAGES || []).length}`}>
            <div className="serif" style={{ fontSize: 28, lineHeight: 1.05, letterSpacing: -0.3, marginBottom: 10 }}>
              {recap.stagesVisitedCount === (window.STAGES || []).length
                ? <>Every <span style={{ fontStyle: "italic", color: "var(--ember-ink)" }}>stage</span>. Completionist.</>
                : <>You set foot at <span style={{ fontStyle: "italic", color: "var(--ember-ink)" }}>{recap.stagesVisitedCount}</span> of {(window.STAGES || []).length} stages.</>}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 8 }}>
              {recap.stagesVisitedNames.map(name => (
                <span key={name} className="mono" style={{
                  padding: "4px 9px", borderRadius: 999,
                  background: "var(--paper)", border: "1px solid var(--line-2)",
                  color: "var(--ink)", fontSize: 9, letterSpacing: 1.1, fontWeight: 700,
                }}>{name.toUpperCase()}</span>
              ))}
            </div>
          </RecapCard>
        )}

        {/* WALKING DISTANCE */}
        {recap.walkingMinutesHi > 0 && (
          <RecapCard half kicker="DISTANCE COVERED">
            <div className="serif" style={{ fontSize: 21, lineHeight: 1.14, letterSpacing: -0.3 }}>
              You walked roughly{" "}
              <span style={{ fontStyle: "italic", color: "var(--horizon)" }}>
                {recap.walkingMetersHi >= 1000
                  ? `${(recap.walkingMetersLo / 1000).toFixed(1)}–${(recap.walkingMetersHi / 1000).toFixed(1)} km`
                  : `${recap.walkingMetersLo}–${recap.walkingMetersHi} m`}
              </span>{" "}
              between stages.
            </div>
            <div className="mono" style={{ fontSize: 10, letterSpacing: 1, color: "var(--muted)", marginTop: 10, fontWeight: 600 }}>
              ~{recap.walkingMinutesLo}–{recap.walkingMinutesHi} MIN WALKING TOTAL
            </div>
          </RecapCard>
        )}

        </div>

        {/* B2B SETS */}
        {recap.b2bCount > 0 && (
          <RecapCard kicker={`B2B SETS · ${recap.b2bCount}`}>
            <div className="serif" style={{ fontSize: 28, lineHeight: 1.05, letterSpacing: -0.3, marginBottom: 8 }}>
              You caught {recap.b2bCount === 1 ? "a" : recap.b2bCount} <span style={{ fontStyle: "italic", color: "var(--ember-ink)" }}>back-to-back</span> collab{recap.b2bCount === 1 ? "" : "s"}.
            </div>
            <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.45 }}>
              {recap.b2bNames.join(" · ")}
            </div>
          </RecapCard>
        )}

        {/* HEADLINERS */}
        {recap.headlinersCaught > 0 && (
          <RecapCard kicker={`HEADLINERS CAUGHT · ${recap.headlinersCaught}`}>
            {headFaces.length > 0 && (
              <div className="vx-grid3" data-recap-headliners style={{ marginBottom: headRest.length ? 12 : 0 }}>
                {headFaces.map(n => <VxFaceTile key={n} name={n} onClick={() => { const a = ARTISTS.find(x => x.name === n); if (a) setState(s => ({ ...s, artist: a.id })); }} />)}
              </div>
            )}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
              {headRest.map(n => (
                <span key={n} className="mono" style={{
                  padding: "6px 11px", borderRadius: 999,
                  background: "var(--ink)", color: "var(--paper)",
                  fontSize: 10, letterSpacing: 1.2, fontWeight: 700,
                }}>★ {n.toUpperCase()}</span>
              ))}
            </div>
          </RecapCard>
        )}

        {/* MEMORIES */}
        {recap.momentsCount > 0 && (
          <RecapCard kicker="MEMORIES" paper="var(--paper)">
            <div className="serif" style={{ fontSize: 32, lineHeight: 1.0, letterSpacing: -0.4 }}>
              <span style={{ color: "var(--ember-ink)" }}>{recap.momentsCount}</span>{" "}
              {recap.momentsCount === 1 ? "moment" : "moments"} captured.
            </div>
            <div className="mono" style={{ fontSize: 10, letterSpacing: 1, color: "var(--muted)", marginTop: 10, fontWeight: 600 }}>
              {recap.photosCount} PHOTO{recap.photosCount === 1 ? "" : "S"}
              {recap.videosCount > 0 ? ` · ${recap.videosCount} VIDEO${recap.videosCount === 1 ? "" : "S"}` : ""}
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
              <button onClick={() => setState(s => ({ ...s, tab: "memories" }))} style={{
                padding: "8px 14px", borderRadius: 999,
                background: "var(--ink)", color: "var(--paper)", border: "none",
                fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 700,
                cursor: "pointer",
              }}>OPEN MEMORIES →</button>
              <button
                onClick={async () => {
                  // Grab every moment from localStorage, hand to the weekend
                  // collage builder which picks 6 best across nights.
                  const all = [];
                  try {
                    const raw = JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}");
                    for (const n of Object.keys(raw)) {
                      for (const m of (raw[n] || [])) all.push(m);
                    }
                  } catch {}
                  await window._shareWeekendCollage?.(all);
                }}
                style={{
                  padding: "8px 14px", borderRadius: 999,
                  background: "var(--ember)", color: "var(--on-ember)", border: "none",
                  fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 700,
                  cursor: "pointer",
                }}>SHARE WEEKEND</button>
              <button
                onClick={async () => {
                  const all = [];
                  try {
                    const raw = JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}");
                    for (const n of Object.keys(raw)) {
                      for (const m of (raw[n] || [])) all.push(m);
                    }
                  } catch {}
                  await window._shareWeekendCollage?.(all, "gif");
                }}
                style={{
                  padding: "8px 14px", borderRadius: 999,
                  background: "var(--signal)", color: "var(--on-signal)", border: "none",
                  fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 700,
                  cursor: "pointer",
                }}>GIF</button>
            </div>
          </RecapCard>
        )}

        {/* RECAP VIDEO */}
        {recap.momentsCount >= 3 && <_RecapVideoCard recap={recap} CFG={CFG} />}

        {/* S2: GENRE BREAKDOWN */}
        {recap.genreBreakdown?.length > 0 && (
          <RecapCard kicker="YOUR GENRE MIX" paper="var(--paper)">
            <div className="serif" style={{ fontSize: 24, lineHeight: 1.05, letterSpacing: -0.3, marginBottom: 12 }}>
              Your festival was <span style={{ fontStyle: "italic", color: "var(--ember-ink)" }}>{recap.genreBreakdown[0]?.genre || "eclectic"}</span>.
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {recap.genreBreakdown.map(({ genre, count }, i) => {
                const maxCount = recap.genreBreakdown[0]?.count || 1;
                return (
                  <div key={genre} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--muted)", width: 120, textAlign: "right", flexShrink: 0, fontWeight: 600 }}>
                      {genre.toUpperCase()}
                    </div>
                    <div style={{ flex: 1, height: 18, borderRadius: 9, background: "var(--paper-2)", overflow: "hidden" }}>
                      <div style={{
                        width: `${Math.max(8, Math.round(count / maxCount * 100))}%`, height: "100%",
                        borderRadius: 9, background: i === 0 ? "var(--ember)" : i === 1 ? "var(--signal)" : "var(--line-2)",
                        transition: "width .3s",
                      }} />
                    </div>
                    <div className="mono" style={{ fontSize: 10, fontWeight: 700, color: "var(--ink)", width: 20, textAlign: "right" }}>{count}</div>
                  </div>
                );
              })}
            </div>
          </RecapCard>
        )}

        {/* S4: FESTIVAL VIBE SCORE */}
        {recap.vibeScore != null && (
          <RecapCard kicker="FESTIVAL VIBE" paper="var(--paper)">
            <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
              <div style={{ position: "relative", width: 80, height: 80, flexShrink: 0 }}>
                <svg width="80" height="80" viewBox="0 0 80 80">
                  <circle cx="40" cy="40" r="34" fill="none" stroke="var(--line)" strokeWidth="6" />
                  <circle cx="40" cy="40" r="34" fill="none" stroke={recap.vibeScore >= 70 ? "var(--ember)" : recap.vibeScore >= 40 ? "var(--signal)" : "var(--success)"} strokeWidth="6"
                    strokeDasharray={`${recap.vibeScore * 2.136} 213.6`} strokeLinecap="round"
                    transform="rotate(-90 40 40)" />
                </svg>
                <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{recap.vibeScore}</span>
                </div>
              </div>
              <div>
                <div className="serif" style={{ fontSize: 24, lineHeight: 1.1 }}>
                  {recap.vibeScore >= 80 ? "Peak energy." : recap.vibeScore >= 60 ? "High octane." : recap.vibeScore >= 40 ? "Balanced vibe." : "Laid back."}
                </div>
                <div className="mono" style={{ fontSize: 9, color: "var(--muted)", marginTop: 4, letterSpacing: 1 }}>
                  {recap.vibeScore >= 70 ? "YOU CHASED THE DROPS ALL WEEKEND" : recap.vibeScore >= 40 ? "MIX OF ENERGY + CHILL" : "YOU FOUND THE QUIET CORNERS"}
                </div>
              </div>
            </div>
          </RecapCard>
        )}

        {/* AI SET RECOMMENDER — HIDDEN GEMS */}
        {(() => {
          let discoveries = [];
          try {
            const raw = localStorage.getItem("spotify_matched_v1");
            const spotifyArtists = JSON.parse(localStorage.getItem("spotify_top_artists_v1") || "null");
            const matched = raw ? JSON.parse(raw) : [];
            if (spotifyArtists?.length) discoveries = getDiscoveries(spotifyArtists, matched, state.saved, 5);
          } catch {}
          if (!discoveries.length) return null;
          const freeLimit = 2;
          const showAll = _isPlusSub();
          const visible = showAll ? discoveries : discoveries.slice(0, freeLimit);
          return (
            <RecapCard kicker="HIDDEN GEMS — AI PICKS FOR YOU" paper="var(--night)" accent="#fff">
              <div className="serif" style={{ fontSize: 22, lineHeight: 1.1, color: "var(--ink)", marginBottom: 12 }}>
                Artists you'd <em style={{ color: "var(--signal-ink)" }}>love</em>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {visible.map((a, i) => {
                  const stage = STAGES.find(s => s.id === a.stage);
                  const isSaved = (state.saved || []).includes(a.id);
                  return (
                    <div key={a.id} style={{
                      display: "flex", alignItems: "center", gap: 10,
                      padding: "10px 12px", borderRadius: 10,
                      background: "rgba(var(--ink-rgb),0.06)", border: "1px solid rgba(var(--ink-rgb),0.08)",
                    }}>
                      <div style={{
                        width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                        background: "var(--signal)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 12, color: "var(--on-signal)", fontWeight: 700,
                      }}>{i + 1}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.name}</div>
                        <div className="mono" style={{ fontSize: 8, letterSpacing: 1, color: "var(--text-3)", marginTop: 2 }}>
                          {a._reason || (stage?.name || "")} · {FESTIVAL_CONFIG.dayDates?.[a.day]?.short || ""} {window.fmt12?.(a.start) || a.start}
                        </div>
                      </div>
                      <button onClick={() => {
                        if (isSaved) return;
                        setState(s => ({ ...s, saved: [...new Set([...s.saved, a.id])] }));
                        try { window.plurskyHaptic?.("LIGHT"); } catch {}
                      }} className="mono" style={{
                        padding: "5px 10px", borderRadius: 999, flexShrink: 0,
                        background: isSaved ? "rgba(var(--signal-rgb),0.3)" : "rgba(var(--signal-rgb),0.2)",
                        border: isSaved ? "1px solid rgba(var(--signal-rgb),0.5)" : "1px solid rgba(var(--signal-rgb),0.4)",
                        color: isSaved ? "var(--signal-ink)" : "var(--signal-ink)",
                        fontSize: 8, letterSpacing: 1.2, fontWeight: 700, cursor: "pointer",
                      }}>{isSaved ? "✓ SAVED" : "+ SAVE"}</button>
                    </div>
                  );
                })}
                {!showAll && discoveries.length > freeLimit && (
                  <PlusGate feature="all hidden gems">
                    <div style={{ padding: 20, textAlign: "center" }}>
                      <div className="mono" style={{ fontSize: 10, color: "var(--text-3)", letterSpacing: 1.2 }}>
                        +{discoveries.length - freeLimit} MORE PICKS WAITING
                      </div>
                    </div>
                  </PlusGate>
                )}
              </div>
            </RecapCard>
          );
        })()}

        {/* CREW COMPATIBILITY */}
        {crewStats?.total > 0 && (
          <RecapCard kicker="CREW COMPATIBILITY" paper="var(--paper)">
            <div className="serif" style={{ fontSize: 22, lineHeight: 1.1, marginBottom: 12 }}>
              Your crew <em style={{ color: "var(--ember-ink)" }}>vibe check</em>
            </div>
            <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>
              {crewStats.total} messages sent in crew chat{crewStats.topChatter ? ` · ${crewStats.topChatter[0]} was the most active` : ""}.
            </div>
            {/* The "Crew Showdown" export needs a SECOND person to compare
                against (myName, myState, otherName, otherArtistIds), which only
                exists in the crew screen. _shareCrewComparison is correctly
                wired there (supabase.jsx); a one-arg call from here threw on
                myState.saved and silently did nothing, so the button is gone. */}
          </RecapCard>
        )}

        {/* SET CARDS: one hero card per set caught; the preview is the export. */}
        {recap.setsCount > 0 && (
          <div style={{ margin: "8px 0 24px" }}>
            <HeroCards state={state} />
          </div>
        )}

        {/* SETLIST MEMORIES */}
        {recap.momentsCount > 0 && recap.setsCount > 0 && (
          <RecapCard kicker="SETLIST MEMORIES" paper="var(--paper)">
            <div className="serif" style={{ fontSize: 22, lineHeight: 1.1, marginBottom: 6 }}>
              What was <em style={{ color: "var(--ember-ink)" }}>playing</em>?
            </div>
            <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>
              Your photos are matched to the actual setlist — showing which song was playing when you took each shot. Open any moment in Memories to see the track.
            </div>
            <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--success)", fontWeight: 700, marginTop: 10 }}>
              ✓ LIVE · POWERED BY SETLIST.FM
            </div>
          </RecapCard>
        )}

        {/* Extra share cards. NOT Plus-exclusive: every one exports free with
            a watermark, and Plus removes it (#115 "keep preview model"), so
            the kicker must not say "exclusive". */}
        {recap.momentsCount > 0 && (
          <RecapCard kicker="MORE TO SHARE" paper="#1a120d" accent="#fff">
            <div className="serif" style={{ fontSize: 24, lineHeight: 1.1, color: "var(--ink)", letterSpacing: -0.3 }}>
              Your weekend, <span style={{ fontStyle: "italic", color: "var(--signal-ink)" }}>elevated</span>.
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
              <button onClick={async () => {
                const all = []; try { const raw = JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}"); for (const n of Object.keys(raw)) for (const m of (raw[n] || [])) all.push(m); } catch {}
                await window._shareFestivalDNA?.(all);
              }} className="mono" style={{
                padding: "12px", background: "var(--signal)", color: "var(--on-signal)",
                border: "none", borderRadius: 10, cursor: "pointer", fontSize: 10, letterSpacing: 1.4, fontWeight: 700,
              }}>FESTIVAL DNA — YOUR UNIQUE COLOR BARCODE</button>
              <button onClick={() => window._shareFestivalPassport?.(state)} className="mono" style={{
                padding: "12px", background: "rgba(var(--ink-rgb),0.08)", color: "var(--ink)",
                border: "1px solid rgba(var(--ink-rgb),0.15)", borderRadius: 10, cursor: "pointer",
                fontSize: 10, letterSpacing: 1.4, fontWeight: 700,
              }}>FESTIVAL PASSPORT — STAGE STAMPS</button>
              <button onClick={async () => {
                const all = []; try { const raw = JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}"); for (const n of Object.keys(raw)) for (const m of (raw[n] || [])) all.push(m); } catch {}
                await window._shareFilmStrip?.(all);
              }} className="mono" style={{
                padding: "12px", background: "rgba(var(--ink-rgb),0.08)", color: "var(--ink)",
                border: "1px solid rgba(var(--ink-rgb),0.15)", borderRadius: 10, cursor: "pointer",
                fontSize: 10, letterSpacing: 1.4, fontWeight: 700,
              }}>FILM STRIP — RETRO PHOTO REEL</button>
            </div>
            {!_isPlusSub() && (
              <button data-plus-extras onClick={() => setExtrasPlusOpen(true)} className="mono" style={{
                display: "block", width: "100%", minHeight: 44, marginTop: 6, padding: "0 8px", background: "none", border: "none",
                color: "var(--text-2)", fontSize: 9, textAlign: "center", letterSpacing: 1.2, cursor: "pointer", fontFamily: "inherit",
              }}>FREE WITH WATERMARK · REMOVE IT WITH PLURSKY+ ›</button>
            )}
            {extrasPlusOpen && <PlusSheet feature="watermark-free exports" onClose={() => setExtrasPlusOpen(false)} />}
          </RecapCard>
        )}

        {/* P5: CUSTOM ACCENT (Plus-only). A free user sees the same card with
            the swatches muted; the row is one button that opens the paywall
            (#115: a locked control is a door, never a hidden feature). The
            accent reaches _shareCollage (collage + GIF), not video exports. */}
        {(() => {
          const SWATCHES = ["#e85d2e","#6D28D9","#ec4899","#2563eb","#22c55e","#f97316","#1a120d","#14b8a6","#fbbf24"];
          const plus = _isPlusSub();
          const current = _getCustomAccent();
          return (
            <RecapCard kicker="YOUR STYLE" paper="var(--paper)">
              <div className="serif" style={{ fontSize: 22, lineHeight: 1.1, letterSpacing: -0.3 }}>
                Pick your <span style={{ fontStyle: "italic", color: current || "var(--ember-ink)" }}>accent color</span>.
              </div>
              <div className="mono" style={{ fontSize: 9, color: "var(--muted)", marginTop: 4, letterSpacing: 1 }}>
                Colors your collage and GIF shares.
              </div>
              {plus ? (
                <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                  {SWATCHES.map(c => (
                    <button key={c} aria-label={`Accent ${c}`} onClick={() => { _setCustomAccent(c); setState(s => ({ ...s })); }} style={{
                      width: 32, height: 32, borderRadius: 32, background: c, border: current === c ? "3px solid var(--ink)" : "2px solid var(--line)",
                      cursor: "pointer", boxShadow: current === c ? "0 0 0 2px var(--paper), 0 0 0 4px var(--ink)" : "none",
                    }} />
                  ))}
                  <button onClick={() => { _setCustomAccent(""); setState(s => ({ ...s })); }} className="mono" style={{
                    height: 32, padding: "0 10px", borderRadius: 32, background: "var(--paper-2)", border: "1px solid var(--line-2)",
                    cursor: "pointer", fontSize: 8, letterSpacing: 1, color: "var(--muted)", fontWeight: 700,
                  }}>RESET</button>
                </div>
              ) : (
                <button data-plus-accent onClick={() => setAccentPlusOpen(true)} style={{
                  display: "block", width: "100%", marginTop: 12, padding: 0, background: "none", border: "none",
                  textAlign: "left", cursor: "pointer", fontFamily: "inherit", color: "inherit",
                }}>
                  <span aria-hidden="true" style={{ display: "flex", gap: 8, flexWrap: "wrap", opacity: 0.4 }}>
                    {SWATCHES.map(c => <span key={c} style={{ width: 32, height: 32, borderRadius: 32, background: c, border: "2px solid var(--line)", boxSizing: "border-box" }} />)}
                  </span>
                  <span className="mono" style={{ display: "flex", alignItems: "center", minHeight: 44, fontSize: 9, letterSpacing: 1.2, color: "var(--text-2)" }}>
                    PICK YOUR OWN WITH PLURSKY+ ›
                  </span>
                </button>
              )}
              {accentPlusOpen && <PlusSheet feature="custom accent colors" onClose={() => setAccentPlusOpen(false)} />}
            </RecapCard>
          );
        })()}

        {/* #6 (v226): YOUR FESTIVAL YEAR — cross-festival annual recap */}
        <FestivalYearCard yearData={yearData} />

        {/* P3: FESTIVAL ARCHIVE (Plus-only). Every recap visit saves a snapshot
            for every user (_archiveRecap; the free Memories Recaps filter reads
            it too), so a free user with past recaps is told they are kept and
            gets a door to see them (#115), never a silent store. */}
        {(() => {
          const archive = _getRecapArchive();
          const archiveEntries = Object.entries(archive).filter(([id]) => id !== FESTIVAL_CONFIG.id);
          if (!archiveEntries.length) return null;
          if (!_isPlusSub()) {
            const n = archiveEntries.length;
            return (
              <RecapCard kicker="PAST FESTIVALS" paper="var(--paper)">
                <div className="serif" style={{ fontSize: 22, lineHeight: 1.1, letterSpacing: -0.3 }}>
                  {n} past festival {n === 1 ? "recap is" : "recaps are"} <span style={{ fontStyle: "italic", color: "var(--horizon)" }}>saved</span>.
                </div>
                <button data-plus-archive onClick={() => setArchivePlusOpen(true)} className="mono" style={{
                  display: "flex", alignItems: "center", width: "100%", minHeight: 44, marginTop: 4, padding: 0, background: "none", border: "none",
                  color: "var(--text-2)", fontSize: 9, letterSpacing: 1.2, textAlign: "left", cursor: "pointer", fontFamily: "inherit",
                }}>SEE YOUR ARCHIVE WITH PLURSKY+ ›</button>
                {archivePlusOpen && <PlusSheet feature="your festival archive" onClose={() => setArchivePlusOpen(false)} />}
              </RecapCard>
            );
          }
          return (
            <RecapCard kicker="PAST FESTIVALS" paper="var(--paper)">
              <div className="serif" style={{ fontSize: 22, lineHeight: 1.1, letterSpacing: -0.3, marginBottom: 10 }}>
                Your festival <span style={{ fontStyle: "italic", color: "var(--horizon)" }}>archive</span>.
              </div>
              {archiveEntries.map(([id, r]) => (
                <div key={id} style={{ padding: "10px 12px", borderRadius: 10, background: "var(--paper-2)", border: "1px solid var(--line)", marginBottom: 6 }}>
                  <div className="serif" style={{ fontSize: 16 }}>{(() => { try { const e = FESTIVALS_REGISTRY.find(f => f.config.id === id); if (e && e.config.name) return e.config.name; } catch {} return id.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()); })()}</div>
                  <div className="mono" style={{ fontSize: 9, color: "var(--muted)", marginTop: 2 }}>
                    {r.setsCount || 0} sets · {r.momentsCount || 0} memories · {r.stagesVisitedCount || 0} stages
                  </div>
                </div>
              ))}
            </RecapCard>
          );
        })()}



        {/* DISCOVERY — saved but didn't catch */}
        {recap.missedSaved.length > 0 && (
          <RecapCard kicker={`MISSED · ${recap.missedSaved.length}`}>
            <div className="serif" style={{ fontSize: 28, lineHeight: 1.05, letterSpacing: -0.3, marginBottom: 10 }}>
              You saved {recap.missedSaved.length} sets you didn't make it to.
            </div>
            <div className="mono" style={{ fontSize: 10, letterSpacing: 1, color: "var(--muted)", marginBottom: 10, fontWeight: 600 }}>
              CATCH THEM NEXT YEAR
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {recap.missedSaved.map(a => {
                const stage = (window.STAGES || []).find(s => s.id === a.stage);
                return (
                  <button key={a.id}
                    onClick={() => setState(s => ({ ...s, artist: a.id }))}
                    style={{
                      display: "flex", alignItems: "center", gap: 8,
                      padding: "7px 10px", borderRadius: 8,
                      background: "var(--paper)", border: "1px solid var(--line)",
                      cursor: "pointer", textAlign: "left",
                    }}>
                    <div style={{ width: 3, alignSelf: "stretch", background: "var(--line-2)", borderRadius: 2, flexShrink: 0 }}/>
                    <span style={{ fontSize: 13, color: "var(--ink)", fontWeight: 500, flex: 1 }}>{a.name}</span>
                    <span className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--muted)", fontWeight: 600 }}>
                      {stage?.short || ""}
                    </span>
                  </button>
                );
              })}
            </div>
          </RecapCard>
        )}

        {/* CREW HIGHLIGHTS */}
        {crewStats && crewStats.total > 0 && (
          <RecapCard kicker={`CREW · ${crewStats.code}`}>
            <div className="serif" style={{ fontSize: 28, lineHeight: 1.05, letterSpacing: -0.3, marginBottom: 10 }}>
              Your crew sent <span style={{ fontStyle: "italic", color: "var(--ember-ink)" }}>{crewStats.total}</span> messages this weekend.
            </div>
            {crewStats.topSender && (
              <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.5 }}>
                Loudest in the group chat:{" "}
                <strong style={{ color: "var(--ink)" }}>{crewStats.topSender.name}</strong>
                {" "}({crewStats.topSender.count} messages).
              </div>
            )}
            {crewStats.uniqueSenders > 1 && (
              <div className="mono" style={{ fontSize: 10, letterSpacing: 1, color: "var(--muted)", marginTop: 10, fontWeight: 600 }}>
                {crewStats.uniqueSenders} VOICES · 1 PLUR
              </div>
            )}
          </RecapCard>
        )}

        {/* OUTRO */}
        <RecapCard
          kicker="UNTIL NEXT YEAR"
          paper="linear-gradient(155deg, var(--paper) 0%, rgba(245,154,54,0.18) 100%)"
        >
          <div className="serif" style={{ fontSize: 32, lineHeight: 1, letterSpacing: -0.4 }}>
            See you under the <span style={{ fontStyle: "italic", color: "var(--ember-ink)" }}>electric sky</span>.
          </div>
          <div className="mono" style={{ fontSize: 10, letterSpacing: 1.2, color: "var(--muted)", marginTop: 10, fontWeight: 600 }}>
            PLURSKY · {CFG.year || ""}
          </div>
        </RecapCard>
        <PhotoCreditLink />
      </ScrollBody>
      {wrappedOpen && <WrappedStory recap={recap} onClose={() => setWrappedOpen(false)} />}
    </ScreenFrame>
  );
}

/* ─── NowPlayingBar ──────────────────────────────────────────────── */
// ── Live Set Check-in (TestFlight trial) ──────────────────────────────────
// One tap: a fresh GPS fix, then up to 12 s of foreground listening through
// the existing native ShazamPlugin.identify(), then a review of what will be
// saved. Nothing is written before SAVE, and what is written is metadata
// only: no audio, no raw coordinates.
//
// Who played is decided by the clock + a trusted stage, or by the user.
// Shazam names the RECORD, and in a DJ set that is usually someone else's
// track, so its artist is never mapped onto the festival lineup.
const LIVE_CHECKIN_TRIAL_KEY = "plursky_live_checkin_trial_v1";
const _CHECKIN_GPS = { maxAgeMs: 10000, maxAccM: 100, maxDistM: 200, minMarginM: 35 };

// On only in a native build that reports a debug or TestFlight channel. The
// App Store build, the web, and any native build older than the channel
// method stay off whatever the stored key says; inside the trial "0" opts out.
function _liveCheckinTrialAllowed(channel, stored) {
  if (channel !== "debug" && channel !== "testflight") return false;
  return stored !== "0";
}
let _liveTrialPromise = null;
function _liveCheckinTrialOn() {
  if (!_liveTrialPromise) _liveTrialPromise = (async () => {
    try {
      if (!window.Capacitor?.isNativePlatform?.() || !window.ShazamPlugin) return false;
      const r = await window.ShazamPlugin.buildChannel();
      let stored = null;
      try { stored = localStorage.getItem(LIVE_CHECKIN_TRIAL_KEY); } catch {}
      return _liveCheckinTrialAllowed(r && r.channel, stored);
    } catch { return false; }            // an older build rejects the unknown method
  })();
  return _liveTrialPromise;
}

function _checkinShift(cfg) {
  const w = cfg && cfg.weekendStartMs;
  return w && typeof w.W1 === "number" && typeof w.W2 === "number" && w.W2 > w.W1 ? w.W2 - w.W1 : 0;
}
// Every [startMs, endMs) an act occupies on the festival's own clock. A
// weekend-tagged act plays its own weekend; an untagged act on a two-weekend
// festival plays both, so it gets a window on each and the clock alone says
// which one a check-in is in. _wallMs owns the after-midnight and DST rules.
function _checkinActWindows(cfg, a) {
  const base = cfg && cfg.dayDates && a && a.start && a.end ? cfg.dayDates[a.day] : null;
  if (!base) return [];
  const shift = _checkinShift(cfg);
  const days = a.weekend === "W2" ? [_shiftDayDate(base, shift)]
             : a.weekend === "W1" || !shift ? [base]
             : [base, _shiftDayDate(base, shift)];
  const out = [];
  for (const d of days) {
    const s = _wallMs(d, a.start, cfg.tz), e = _wallMs(d, a.end, cfg.tz);
    if (s != null && e != null && e > s) out.push([s, e]);
  }
  return out;
}
// The festival night an instant belongs to: 11:00 on day N to 06:00 the next
// morning (photo-tag's window, so daytime festivals count), on either weekend.
function _checkinNight(cfg, ms) {
  if (!cfg || !cfg.dayDates) return null;
  const shift = _checkinShift(cfg);
  for (const n of Object.keys(cfg.dayDates).map(Number)) {
    const base = cfg.dayDates[n];
    for (const d of shift ? [base, _shiftDayDate(base, shift)] : [base]) {
      if (d && ms >= d.midnightUtc + 11 * 3600000 && ms < d.midnightUtc + 30 * 3600000) return n;
    }
  }
  return null;
}
function _checkinActive(cfg, artists, ms) {
  return (artists || []).filter(a => _checkinActWindows(cfg, a).some(([s, e]) => ms >= s && ms < e));
}

// One GPS fix → a trusted stage, or the reason there isn't one: the shared
// stage fix gate (data.jsx) on Check-in's rules.
function _checkinGps(anchors, fix, atMs, rules = _CHECKIN_GPS) {
  return stageFixGate(anchors, fix, atMs, rules);
}

// The whole proposal, pure: which night, which sets are on, which stage the
// fix trusts, and — only when exactly one set fits — which set. basis says
// how it was reached: "gps-schedule", "schedule-only" (no trusted stage, but
// one set on festival-wide) or "choose" (the user has to pick).
function resolveLiveCheckin({ cfg, artists, anchors, atMs, fix }) {
  const active = _checkinActive(cfg, artists, atMs);
  const gps = _checkinGps(anchors, fix, atMs);
  const stageId = gps.status === "trusted" ? gps.stageId : null;
  let artistId = null, basis = "choose", reason = null;
  if (stageId) {
    const here = active.filter(a => a.stage === stageId);
    if (here.length === 1) { artistId = here[0].id; basis = "gps-schedule"; }
    else reason = here.length ? "several-at-stage" : "no-set-at-stage";
  } else if (active.length === 1) {
    artistId = active[0].id; basis = "schedule-only";
  } else reason = active.length ? "several-active" : "no-active-set";
  const night = active.length ? active[0].day : _checkinNight(cfg, atMs);
  return { night, active, gps, stageId, artistId, basis, reason };
}

// CHANGE SET: on the resolved night, each stage's set at the tap plus the one
// just before and just after it — never the whole lineup. The trusted stage
// comes first, then stages with a set on now.
function _checkinChoices(cfg, artists, atMs, night, firstStage) {
  const byStage = new Map();
  for (const a of artists || []) {
    if (a.day !== night || !a.stage) continue;
    const w = _checkinActWindows(cfg, a)
      .map(([s, e]) => ({ s, e, gap: atMs < s ? s - atMs : atMs >= e ? atMs - e : 0 }))
      .sort((x, y) => x.gap - y.gap)[0];
    if (!w || w.gap > 18 * 3600000) continue;        // the other weekend's slot
    if (!byStage.has(a.stage)) byStage.set(a.stage, []);
    byStage.get(a.stage).push({ act: a, s: w.s, e: w.e, now: w.gap === 0 });
  }
  const groups = [];
  for (const [stageId, rows] of byStage) {
    rows.sort((x, y) => x.s - y.s);
    let i = rows.findIndex(r => r.now);
    const pick = i >= 0 ? rows.slice(Math.max(0, i - 1), i + 2)
      : (() => { const next = rows.findIndex(r => r.s > atMs); return next < 0 ? rows.slice(-1) : rows.slice(Math.max(0, next - 1), next + 1); })();
    groups.push({ stageId, live: pick.some(r => r.now), rows: pick });
  }
  return groups.sort((x, y) => (y.stageId === firstStage) - (x.stageId === firstStage) || y.live - x.live);
}

// Festival-local wall clock, "YYYY-MM-DD HH:MM:SS" — the shape every other
// moment's takenAt has, and what momentWeekend reads.
function _checkinTakenAt(cfg, ms) {
  if (cfg && cfg.tz && typeof Intl !== "undefined") {
    try {
      const p = {};
      for (const x of new Intl.DateTimeFormat("en-CA", { timeZone: cfg.tz, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms))) p[x.type] = x.value;
      return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
    } catch {}
  }
  return new Date(ms + ((cfg && cfg.utcOffsetHours) || 0) * 3600000).toISOString().replace("T", " ").slice(0, 19);
}

// The saved moment. sel is what the review showed when SAVE was tapped:
// { artistId, stageId, source } with source "gps-schedule" | "schedule-only"
// | "manual". song is _listenOnce's result; only its song fields are kept.
function _checkinMoment({ cfg, res, sel, song, startedAt, now, rand }) {
  const t = now == null ? Date.now() : now;
  const artistId = (sel && sel.artistId) || null;
  const act = artistId ? (res.active.find(a => a.id === artistId) || null) : null;
  const matched = !!(song && song.outcome === "matched" && song.title);
  const round = v => (v == null || !Number.isFinite(v) ? null : Math.round(v));
  const tagSource = !artistId ? "live-manual-or-unresolved"
    : sel.source === "manual" ? "live-manual"
    : sel.source === "schedule-only" ? "live-schedule-only" : "live-gps-schedule";
  return {
    id: `live_${t}_${((rand || Math.random)()).toString(36).slice(2, 8)}`,
    festivalId: cfg.id,
    festivalStampSource: "live-checkin",
    night: (sel && sel.night) || (act && act.day) || res.night,
    artistId,
    text: "",
    kind: "checkin",
    createdAt: t,
    takenAt: _checkinTakenAt(cfg, startedAt),
    takenAtSource: "live-checkin",
    importedAt: new Date(t).toISOString(),
    tagSource,
    autoTagged: !!artistId && sel.source !== "manual",
    needsRetag: !artistId,
    stageId: (sel && sel.stageId) || null,
    // What the resolver offered, so the trial can count corrections.
    proposedArtistId: res.artistId || null,
    proposedStageId: res.stageId || null,
    locationSource: res.gps.status === "trusted" ? "gps-live" : "none",
    gpsStatus: res.gps.status,
    gpsAccM: round(res.gps.accM),
    gpsDistanceM: round(res.gps.distM),
    gpsStageMarginM: round(res.gps.marginM),
    songCapture: matched ? {
      title: song.title, artist: song.artist || "",
      appleMusicID: song.appleMusicID || "", artworkURL: song.artworkURL || "",
      source: "live-shazam",
      song: song.artist ? `${song.artist} — ${song.title}` : song.title,   // recap reads .song
    } : null,
    shazamOutcome: matched ? "matched" : (song && song.outcome) || "no-match",
    matchDurationMs: song && Number.isFinite(song.ms) ? song.ms : null,
    photoId: null,
    nativePath: null,
    hasGps: false,
  };
}

// One native listen, normalised. The 14 s guard outlasts the native 12 s
// window, and cancels native on the way out so the mic can't outlive it.
async function _listenOnce() {
  const t0 = Date.now();
  if (!window.Capacitor?.isNativePlatform?.() || !window.ShazamPlugin) return { outcome: "unavailable", ms: 0 };
  let timer;
  try {
    const guard = new Promise(res => { timer = setTimeout(() => res({ timedOut: true }), 14000); });
    const r = await Promise.race([window.ShazamPlugin.identify(), guard]);
    const ms = Date.now() - t0;
    if (r && r.timedOut) { try { await window.ShazamPlugin.cancel(); } catch {} return { outcome: "timeout", ms }; }
    const reason = r && r.debug && r.debug.reason;
    if (r && r.matched && r.title) return { outcome: "matched", title: r.title, artist: r.artist || "", appleMusicID: r.appleMusicID || "", artworkURL: r.artworkURL || "", ms };
    if (r && r.cancelled) return { outcome: "cancelled", reason, ms };
    if (reason === "mic-denied") return { outcome: "mic-denied", ms };
    return { outcome: navigator.onLine === false ? "offline" : "no-match", ms };
  } catch (e) {
    return { outcome: e && e.code === "BUSY" ? "busy" : "error", ms: Date.now() - t0 };
  } finally { clearTimeout(timer); }
}

function _checkinFix() {
  return new Promise(res => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(
      p => res({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, timestamp: p.timestamp }),
      e => res(e && e.code === 1 ? { denied: true } : null),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 8000 });
  });
}

// idle → locating → listening → review → saved. Cancel, or the page going to
// the background before review, drops the attempt and saves nothing.
function useLiveCheckin() {
  const [st, setSt] = React.useState({ phase: "idle" });
  const attempt = React.useRef(0);
  const cancel = React.useCallback(() => {
    attempt.current++;
    try { window.ShazamPlugin?.cancel?.().catch?.(() => {}); } catch {}
    setSt({ phase: "idle" });
  }, []);
  const start = async () => {
    const id = ++attempt.current;
    const cfg = window.FESTIVAL_CONFIG || {};
    const startedAt = Date.now();
    setSt({ phase: "locating", startedAt });
    const fix = await _checkinFix();
    if (attempt.current !== id) return;
    setSt({ phase: "listening", startedAt, listenAt: Date.now() });
    const song = await _listenOnce();
    if (attempt.current !== id) return;
    if (song.outcome === "cancelled" || song.outcome === "busy") {
      setSt({ phase: "idle" });
      if (song.reason === "backgrounded" || song.reason === "interrupted") window.plurskyToast?.("Check-in stopped — the mic turns off when you leave the app");
      return;
    }
    const artists = ((window._DATA_SETS || {})[cfg.id] || {}).artists || window.ARTISTS || [];
    const anchors = typeof resolvedStageAnchors === "function" ? resolvedStageAnchors(cfg) : [];
    const res = resolveLiveCheckin({ cfg, artists, anchors, atMs: startedAt, fix });
    const act = res.artistId ? res.active.find(a => a.id === res.artistId) : null;
    const sel = { artistId: res.artistId, stageId: res.stageId || (act && act.stage) || null, source: res.basis, night: res.night };
    setSt({ phase: "review", startedAt, res, song, sel, cfg, artists });
  };
  const pick = (sel) => setSt(s => (s.phase === "review" ? { ...s, sel } : s));
  const save = () => {
    if (st.phase !== "review") return null;
    const m = _checkinMoment({ cfg: st.cfg, res: st.res, sel: st.sel, song: st.song, startedAt: st.startedAt });
    if (!m.night) return null;
    const all = _readMoments();
    all[m.night] = [...(all[m.night] || []), m];
    _writeMoments(all);
    try { localStorage.setItem("plursky_live_checkin_seen_v1", "1"); } catch {}
    window.plurskyHaptic?.("MEDIUM");
    setSt({ phase: "saved", night: m.night });
    return m;
  };
  // Leaving the app while locating or listening ends the attempt (native
  // stops the mic on its own too; this covers the locating step).
  React.useEffect(() => {
    if (st.phase !== "locating" && st.phase !== "listening") return;
    const onHide = () => { if (document.hidden) cancel(); };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [st.phase, cancel]);
  React.useEffect(() => {
    if (st.phase !== "saved") return;
    const t = setTimeout(() => setSt({ phase: "idle" }), 5000);
    return () => clearTimeout(t);
  }, [st.phase]);
  return { st, start, cancel, pick, save };
}

const _CHECKIN_GPS_NOTE = {
  denied: "Location is off, so the stage isn't known.",
  none: "No GPS fix, so the stage isn't known.",
  stale: "The GPS fix was too old to place you at a stage.",
  coarse: "GPS was too rough to place you at a stage.",
  outside: "You're not close enough to a stage to place you.",
  ambiguous: "Two stages are too close to call.",
  "no-anchors": "This festival has no stage positions yet.",
};
const _CHECKIN_SONG_TEXT = {
  "no-match": "No song match", offline: "Song match unavailable", "mic-denied": "Microphone is off — no song",
  timeout: "No song match", error: "No song match", unavailable: "Song match needs the iPhone app",
};

function LiveCheckinSheet({ st, onPick, onSave, onCancel }) {
  useEscapeToClose(onCancel);
  const { cfg, res, song, sel } = st;
  const [choosing, setChoosing] = React.useState(res.basis === "choose" && res.active.length > 1);
  const stages = ((window._DATA_SETS || {})[cfg.id] || {}).stages || window.STAGES || [];
  const stageOf = id => stages.find(s => s.id === id) || null;
  const act = sel.artistId ? st.artists.find(a => a.id === sel.artistId) : null;
  const stage = stageOf(sel.stageId || (act && act.stage));
  const f12 = t => (typeof fmt12 === "function" ? fmt12(t) : t);
  const tz = cfg.tz;
  const clock = new Date(st.startedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", ...(tz ? { timeZone: tz } : {}) });
  const mustChoose = res.basis === "choose" && res.active.length > 1 && sel.source !== "manual";
  const basisText = sel.source === "manual" ? "You chose the set"
    : res.basis === "gps-schedule" ? "GPS + schedule"
    : res.basis === "schedule-only" ? "Schedule only" : "Choose set";
  const gpsNote = res.gps.status === "trusted" ? null : _CHECKIN_GPS_NOTE[res.gps.status];
  const mono = { fontFamily: "'Geist Mono', monospace", letterSpacing: 1.2, fontWeight: 700 };
  const btn = (label, onClick, primary, disabled) => (
    <button key={label} onClick={onClick} disabled={disabled} data-checkin-action={label} style={{
      ...mono, fontSize: 10, minHeight: 40, padding: "0 14px", borderRadius: 999, flexShrink: 0,
      cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.4 : 1,
      border: primary ? "none" : "1px solid var(--line-2)",
      background: primary ? "var(--ink)" : "transparent", color: primary ? "var(--paper)" : "var(--ink)",
    }}>{label}</button>
  );
  const line = (label, value, extra) => (
    <div style={{ padding: "9px 0", borderTop: "1px solid var(--line)" }} {...extra}>
      <div style={{ ...mono, fontSize: 8, color: "var(--muted)" }}>{label}</div>
      <div style={{ fontSize: 14, color: "var(--ink)", marginTop: 2, lineHeight: 1.35, overflowWrap: "anywhere" }}>{value}</div>
    </div>
  );
  const groups = choosing ? _checkinChoices(cfg, st.artists, st.startedAt, res.night, res.stageId) : [];
  const choose = (a) => { onPick({ artistId: a ? a.id : null, stageId: a ? a.stage : (res.stageId || null), source: "manual", night: a ? a.day : res.night }); setChoosing(false); };

  return ReactDOM.createPortal(
    <div onClick={onCancel} style={{ position: "fixed", inset: 0, zIndex: 9000, background: "rgba(var(--shade-rgb),0.45)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div role="dialog" aria-modal="true" aria-label="Check in to this set" data-checkin-basis={res.basis} onClick={e => e.stopPropagation()} style={{
        width: "100%", maxWidth: 480, maxHeight: "86vh", boxSizing: "border-box", display: "flex", flexDirection: "column",
        background: "var(--paper)", borderRadius: "18px 18px 0 0",
      }}>
        <div style={{ overflowY: "auto", padding: "16px 18px 8px" }}>
          <div style={{ ...mono, fontSize: 9, color: "var(--ember-ink)" }}>CHECK IN · {(cfg.shortName || cfg.brand || cfg.name || "").toUpperCase()}</div>
          <div style={{ fontFamily: "'Instrument Serif', serif", fontSize: 22, color: "var(--ink)", marginTop: 3, lineHeight: 1.15 }}>
            {act ? act.name : stage ? stage.name : "Which set are you at?"}
          </div>
          <div data-checkin-confidence style={{ fontSize: 12, color: "var(--ink)", opacity: 0.6, marginTop: 4, lineHeight: 1.4 }}>
            {basisText}{gpsNote ? ` · ${gpsNote}` : ""}
          </div>
          {line("SET", act
            ? `${act.name} · ${stageOf(act.stage)?.name || "Stage TBA"} · ${f12(act.start)}–${f12(act.end)}`
            : stage ? `${stage.name} · No scheduled set found` : mustChoose ? "Pick the set you're at" : "No set chosen", { "data-checkin-set": sel.artistId || "" })}
          {line("SONG", song.outcome === "matched" ? `♫ ${song.title}${song.artist ? ` — ${song.artist}` : ""}` : (_CHECKIN_SONG_TEXT[song.outcome] || "No song match"), { "data-checkin-song": song.outcome })}
          {line("TIME", clock)}
          {choosing && (
            <div data-checkin-choices>
              {groups.map(g => (
                <div key={g.stageId} style={{ marginTop: 12 }}>
                  <div style={{ ...mono, fontSize: 9, color: stageOf(g.stageId)?.color || "var(--muted)" }}>{(stageOf(g.stageId)?.name || g.stageId).toUpperCase()}</div>
                  {g.rows.map(r => (
                    <button key={r.act.id} data-checkin-choice={r.act.id} onClick={() => choose(r.act)} style={{
                      display: "flex", width: "100%", alignItems: "baseline", gap: 8, textAlign: "left", cursor: "pointer",
                      padding: "9px 0", border: "none", borderTop: "1px solid var(--line)", background: "transparent", color: "var(--ink)",
                    }}>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: r.act.id === sel.artistId ? 700 : 500, overflowWrap: "anywhere" }}>{r.act.name}</span>
                      <span style={{ ...mono, fontSize: 8, flexShrink: 0, color: r.now ? "var(--ember-ink)" : "var(--muted)" }}>{r.now ? "ON NOW · " : ""}{f12(r.act.start)}–{f12(r.act.end)}</span>
                    </button>
                  ))}
                </div>
              ))}
              {!groups.length && <div style={{ fontSize: 12, color: "var(--ink)", opacity: 0.6, marginTop: 10 }}>No sets are scheduled around now.</div>}
              <button data-checkin-choice="" onClick={() => choose(null)} style={{
                ...mono, fontSize: 9, marginTop: 12, padding: "10px 0", width: "100%", textAlign: "left", cursor: "pointer",
                border: "none", borderTop: "1px solid var(--line)", background: "transparent", color: "var(--muted)",
              }}>NOT SURE · SAVE WITHOUT A SET</button>
            </div>
          )}
        </div>
        <div style={{ padding: "10px 18px calc(14px + env(safe-area-inset-bottom))", borderTop: "1px solid var(--line)" }}>
          <div style={{ fontSize: 11, color: "var(--ink)", opacity: 0.55, marginBottom: 8, lineHeight: 1.4 }}>
            Saves the song, set, stage, time and location confidence. Never the audio.
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
            {btn("CANCEL", onCancel)}
            {!choosing && btn("CHANGE SET", () => setChoosing(true))}
            {btn("SAVE CHECK-IN", onSave, true, mustChoose || !res.night)}
          </div>
        </div>
      </div>
    </div>,
    sheetHost()
  );
}

function NowPlayingBar() {
  const [liveState, setLiveState] = React.useState({ stage: null, artist: null, song: null, listening: false, usersHere: 0 });
  const [captured, setCaptured] = React.useState(false);
  const CFG = window.FESTIVAL_CONFIG || {};
  const [trial, setTrial] = React.useState(false);
  React.useEffect(() => { let on = true; _liveCheckinTrialOn().then(v => { if (on) setTrial(!!v); }); return () => { on = false; }; }, []);
  // Every live test below reads the clock at render, so the bar ticks for
  // everyone, not only the trial: sets start and end without a GPS fix.
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 60000);
    return () => clearInterval(t);
  }, []);
  const trialLive = trial && _checkinNight(CFG, Date.now()) != null;
  const checkin = useLiveCheckin();

  const debugLive = React.useMemo(() => {
    try { return localStorage.getItem("plursky-debug-live") === "true"; } catch { return false; }
  }, []);

  // Live = a set is on somewhere at this festival, from NOW.liveIds: real
  // dates, the festival's zone, the user's weekend. This was a fixed
  // 19:00-05:30 window over the base dayDates, memoised once at mount, so the
  // bar never showed at a daytime set (ACL runs from noon), never on ACL
  // Weekend 2 (the base dates are Weekend 1), and froze at mount time.
  const isFestivalLive = debugLive || NOW.liveIds.length > 0;

  // GPS watch for current stage (debug: simulate first stage + first artist on night 1)
  React.useEffect(() => {
    if (!isFestivalLive) return;

    if (debugLive) {
      const stages = window.STAGES || [];
      const artists = (typeof activeLineup === "function") ? activeLineup() : (window.ARTISTS || []);
      const debugStage = stages[0];
      const debugArtist = artists.find(a => a.stage === debugStage?.id && a.day === 1) || artists[0];
      if (debugStage) {
        setLiveState(s => ({ ...s, stage: debugStage, artist: debugArtist || null }));
      }
      return;
    }

    let watchId;
    // Crowd anchors where measured — same reason as chrome.jsx's
    // detectCurrentArtist: at a 200 m threshold, a poster pin 438 m off meant
    // presence never fired for anyone standing at kinetic.
    const anchors = (typeof resolvedStageAnchors === "function")
      ? resolvedStageAnchors(CFG) : (CFG.gpsAnchors || []);
    if (!anchors.length || !navigator.geolocation) return;

    watchId = navigator.geolocation.watchPosition((pos) => {
      const { latitude: lat, longitude: lng } = pos.coords;
      const dists = anchors.map(a => ({ stageId: a.stageId, dist: _haversineMeters(lat, lng, a.lat, a.lng) }));
      const nearest = dists.sort((a, b) => a.dist - b.dist)[0];
      if (!nearest || nearest.dist > 200) { setLiveState(s => ({ ...s, stage: null, artist: null })); return; }

      const stageObj = (window.STAGES || []).find(s => s.id === nearest.stageId);
      // The fix only names the stage; the effect below names the set.
      // This fix stays on the device. The headcount joins only the stage I
      // declared to my crew (supabase.jsx _syncStageHeadcount), never this.
      setLiveState(s => (s.stage?.id === stageObj?.id ? s : { ...s, stage: stageObj }));
    }, null, { enableHighAccuracy: true, maximumAge: 10000 });

    return () => {
      if (watchId) navigator.geolocation.clearWatch(watchId);
    };
  }, [isFestivalLive, debugLive]);

  // The set on at that stage, re-read every tick as well as on a new fix: a
  // user standing still gets no fix when one set ends and the next begins.
  // Same test as detectCurrentArtist: the weekend's lineup and isSetLive. The
  // old match read the DEVICE clock against base dates, off-zone and blind to
  // Weekend 2.
  React.useEffect(() => {
    if (debugLive) return;
    const sid = liveState.stage?.id;
    const a = sid ? activeLineup().find(x => x.stage === sid && isSetLive(x)) || null : null;
    setLiveState(s => (s.artist?.id === a?.id ? s : { ...s, artist: a }));
  }, [tick, liveState.stage?.id, debugLive]);

  // Listen for presence count updates
  React.useEffect(() => {
    const onPresence = (e) => {
      if (e.detail?.stageId === liveState.stage?.id) {
        setLiveState(s => ({ ...s, usersHere: e.detail.count }));
      }
    };
    window.addEventListener("plursky-presence", onPresence);
    return () => window.removeEventListener("plursky-presence", onPresence);
  }, [liveState.stage?.id]);

  // Pre-fetch tracklist for the current artist so estimatedSong can read it
  const [tracklistReady, setTracklistReady] = React.useState(0);
  React.useEffect(() => {
    if (!liveState.artist?.name) return;
    _getTracklistForArtist(liveState.artist.name).then(() => setTracklistReady(n => n + 1));
  }, [liveState.artist?.name]);

  // Estimated song from tracklist position (debug: pick track from mid-set)
  const estimatedSong = React.useMemo(() => {
    if (!liveState.artist) return null;
    const cached = _setlistCache[_tracklistKey(liveState.artist.name)];
    if (!cached) return null;
    if (debugLive && cached.source === "1001tracklists" && cached.tracks?.length) {
      const t = cached.tracks[Math.floor(cached.tracks.length / 3)];
      const display = t.artist ? `${t.artist} — ${t.title}` : t.title;
      return { song: display, source: "1001tracklists", confidence: "likely (debug)", url: cached.url };
    }
    if (debugLive && cached.source === "setlist.fm" && cached.songs?.length) {
      return { song: cached.songs[Math.floor(cached.songs.length / 3)], source: "setlist.fm", confidence: "estimated (debug)" };
    }
    // Now as an instant. A UTC ISO string read back as local wall time was off
    // by the zone offset everywhere except UTC.
    return _matchSongAtTime(liveState.artist, cached, Date.now());
  }, [liveState.artist, debugLive, tracklistReady]);

  const [listenProgress, setListenProgress] = React.useState(0);

  const handleShazam = async () => {
    setLiveState(s => ({ ...s, listening: true }));
    setListenProgress(0);
    try {
      // Path 1: Native iOS ShazamKit — the ONLY working recognizer on device
      // (the web recognizer below is a 404 in production). So on native we treat
      // ShazamKit's answer as FINAL — success, honest no-match, or timeout — and
      // never fall through to the dead web path (which only wasted 8s recording
      // and then lied with "couldn't identify"). Timeout is 14s: native auto-
      // stops listening at 12s, so a 10s JS guard was ABORTING matches that were
      // about to land. The guard must outlast the native listen window.
      if (window.Capacitor?.isNativePlatform?.() && window.ShazamPlugin) {
        const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 14000));
        const progressId = setInterval(() => setListenProgress(p => Math.min(p + 7, 95)), 1000);
        try {
          const result = await Promise.race([window.ShazamPlugin.identify(), timeout]);
          clearInterval(progressId);
          // Native now reports a denied microphone instead of listening to
          // silence for 12 s and calling it a no-match.
          if (result?.debug?.reason === "mic-denied") {
            setListenProgress(0);
            setLiveState(s => ({ ...s, listening: false }));
            window.plurskyToast?.("Microphone is off for Plursky — turn it on in Settings to identify songs");
            return;
          }
          if (result?.title) {
            setLiveState(s => ({ ...s, song: { song: `${result.artist} — ${result.title}`, source: "shazam", confidence: "exact" }, listening: false }));
            setListenProgress(100);
            return;
          }
          // Native listened and found nothing in Apple's catalog — routine for
          // live DJ sets, mashups, and unreleased IDs. Be honest; if we have a
          // tracklist estimate, offer it rather than leaving them empty-handed.
          clearInterval(progressId);
          setListenProgress(0);
          if (estimatedSong) {
            setLiveState(s => ({ ...s, song: estimatedSong, listening: false }));
            window.plurskyToast?.("No exact match (live/unreleased?) — showing the set estimate");
          } else {
            setLiveState(s => ({ ...s, listening: false }));
            window.plurskyToast?.("No match — live & unreleased sets often aren't in Shazam's catalog");
          }
          return;
        } catch {
          clearInterval(progressId);
          setListenProgress(0);
          setLiveState(s => ({ ...s, listening: false }));
          window.plurskyToast?.("Shazam timed out — move closer to a speaker and try again");
          return;
        }
      }
      // Path 2: Web / non-native. There is no deployed web recognizer today
      // (`recognize-song` 404s), so do not record 8 seconds of mic audio and
      // then pretend recognition failed. Web can only show the schedule estimate;
      // exact Shazam is native-device only.
      if (estimatedSong) {
        setLiveState(s => ({ ...s, song: estimatedSong, listening: false }));
        setListenProgress(0);
        window.plurskyToast?.("Exact Shazam needs the iPhone build — showing the set estimate");
        return;
      }
      setLiveState(s => ({ ...s, listening: false }));
      setListenProgress(0);
      window.plurskyToast?.("Exact Shazam works in the iPhone build, not on web");
      return;
    } catch {
      setLiveState(s => ({ ...s, listening: false }));
    }
    setListenProgress(0);
  };

  const handleCapture = () => {
    const song = liveState.song || estimatedSong;
    const momentId = `cap_${Date.now()}`;
    const night = liveState.artist?.day || 1;
    const all = _readMoments();
    all[night] = [...(all[night] || []), {
      id: momentId,
      night,
      artistId: liveState.artist?.id || null,
      // The festival's wall clock, like every other takenAt (was a UTC string).
      takenAt: _checkinTakenAt(window.FESTIVAL_CONFIG, Date.now()),
      tagSource: "live_capture",
      createdAt: Date.now(),
      songCapture: song ? { song: song.song, source: song.source || "live" } : null,
      // Live "Capture this moment" has no photo, so no real GPS coordinates.
      // hasGps must reflect that we have no parsedGps (was hardcoded true,
      // which only inflated hero-scoring by +10 for these text captures).
      hasGps: false,
    }];
    _writeMoments(all);
    setCaptured(true);
    window.plurskyHaptic?.("MEDIUM");
    setTimeout(() => setCaptured(false), 2000);
  };

  // Outside the trial this is the bar as it always was: live hours AND a
  // stage from GPS. In the trial it also shows with no stage, because a
  // check-in still works on the schedule alone.
  if (!trialLive && (!isFestivalLive || !liveState.stage)) return null;

  const displaySong = liveState.song || estimatedSong;
  const stageColor = "var(--signal-ink)";
  const cs = checkin.st;
  let checkinSeen = false;
  try { checkinSeen = localStorage.getItem("plursky_live_checkin_seen_v1") === "1"; } catch {}

  return (
    <div style={{
      position: "fixed", bottom: 64, left: 8, right: 8, zIndex: 900,
      borderRadius: 16, overflow: "hidden",
      background: "rgba(var(--shade-rgb),0.92)",
      backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)",
      boxShadow: `0 8px 32px rgba(var(--shade-rgb),0.4), inset 0 0 0 1px rgba(var(--ink-rgb),0.08), 0 0 20px rgba(var(--signal-rgb),0.2)`,
      padding: "10px 14px",
      animation: "song-fade-in 0.4s ease-out",
    }}>
      {/* Set progress ring — SVG arc showing how far through the set */}
      {liveState.artist && (() => {
        const nowMin = typeof toNightMin === "function" && NOW?.time ? toNightMin(NOW.time) : 0;
        const startMin = typeof toNightMin === "function" ? toNightMin(liveState.artist.start) : 0;
        const endMin = typeof toNightMin === "function" ? toNightMin(liveState.artist.end) : 1;
        const total = Math.max(1, endMin - startMin);
        const elapsed = Math.max(0, nowMin - startMin);
        const pct = Math.min(1, elapsed / total);
        const minsLeft = Math.max(0, Math.round(total - elapsed));
        return (
          <div style={{
            position: "absolute", top: 0, left: 0, right: 0, height: 3, overflow: "hidden", borderRadius: "16px 16px 0 0",
          }}>
            <div style={{
              width: `${pct * 100}%`, height: "100%",
              background: "var(--signal)",
              borderRadius: "0 3px 3px 0",
              transition: "width 30s linear",
              boxShadow: "0 0 8px rgba(var(--signal-rgb),0.6)",
            }}/>
            {minsLeft > 0 && minsLeft <= 10 && (
              <div className="mono" style={{
                position: "absolute", right: 6, top: 5, fontSize: 8, letterSpacing: 1,
                color: stageColor, fontWeight: 800, textShadow: "0 1px 4px rgba(var(--shade-rgb),0.8)",
              }}>{minsLeft}M LEFT</div>
            )}
          </div>
        );
      })()}

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {/* Pulsing live dot + stage info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
            <div style={{
              width: 6, height: 6, borderRadius: 6, background: "var(--alert)",
              animation: "pulse 2s infinite",
            }} />
            <span className="mono" style={{
              fontSize: 8, letterSpacing: 1.4, fontWeight: 700, color: stageColor,
            }}>LIVE · {(liveState.stage?.name || CFG.shortName || CFG.brand || "").toUpperCase()}{liveState.usersHere > 1 ? ` · ${liveState.usersHere} HERE` : ""}</span>
          </div>

          {liveState.artist && (
            <div className="serif" style={{
              fontSize: 14, color: "var(--ink)", lineHeight: 1.2,
              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            }}>{liveState.artist.name}</div>
          )}

          {displaySong && (
            <div className="mono" style={{
              fontSize: 8, letterSpacing: 0.6, color: "var(--text-3)",
              marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
              display: "flex", alignItems: "center", gap: 4,
            }}>
              <span style={{ color: stageColor, fontSize: 9 }}>♫</span>
              {displaySong.song}
            </div>
          )}
        </div>

        {trialLive ? (
          cs.phase === "locating" || cs.phase === "listening" ? (
            <button onClick={checkin.cancel} data-checkin-phase={cs.phase} style={{
              height: 36, borderRadius: 36, cursor: "pointer", padding: "0 14px",
              border: "1px solid rgba(var(--ink-rgb),0.35)", background: "transparent",
              color: "var(--ink)", fontWeight: 700, fontSize: 9, letterSpacing: 1.2, fontFamily: "Geist Mono, monospace",
            }}>CANCEL</button>
          ) : cs.phase === "saved" ? (
            <button data-checkin-phase="saved" onClick={() => window._pushNav?.({ tab: "memories", memoriesNight: cs.night, memoriesView: "night", artist: null })} style={{
              height: 36, borderRadius: 36, border: "none", cursor: "pointer", padding: "0 14px",
              background: "var(--success)", color: "var(--on-success)", fontWeight: 700, fontSize: 9, letterSpacing: 1.2, fontFamily: "Geist Mono, monospace",
            }}>✓ SAVED · VIEW</button>
          ) : (
            <button data-checkin-phase="idle" onClick={checkin.start} disabled={cs.phase === "review"} style={{
              minHeight: 36, borderRadius: 36, border: "none", cursor: "pointer", padding: "0 14px",
              background: "linear-gradient(135deg, var(--signal), var(--signal))", color: "var(--on-signal)",
              fontWeight: 700, fontSize: 9, letterSpacing: 1.2, fontFamily: "Geist Mono, monospace", flexShrink: 0,
            }}>CHECK IN TO THIS SET</button>
          )
        ) : (<>
        {/* What's Playing button */}
        <button onClick={handleShazam} disabled={liveState.listening} style={{
          width: 36, height: 36, borderRadius: 36, border: "none", cursor: "pointer",
          background: liveState.listening ? "rgba(var(--signal-rgb),0.27)" : "rgba(var(--signal-rgb),0.13)",
          color: stageColor, fontSize: 16,
          display: "flex", alignItems: "center", justifyContent: "center",
          animation: liveState.listening ? "pulse 1s infinite" : "none",
          transition: "background 0.2s",
        }} title="What's playing?">
          {liveState.listening ? "..." : "🎵"}
        </button>

        {/* Capture button */}
        <button onClick={handleCapture} style={{
          height: 36, borderRadius: 36, border: "none", cursor: "pointer",
          padding: "0 14px",
          background: captured ? "var(--success)" : "linear-gradient(135deg, var(--signal), var(--signal))",
          color: "var(--ink)", fontWeight: 700, fontSize: 9, letterSpacing: 1.2,
          display: "flex", alignItems: "center", gap: 5,
          transition: "all 0.3s",
          fontFamily: "Geist Mono, monospace",
        }}>
          {captured ? "✓ SAVED" : "CAPTURE"}
        </button>
        </>)}
      </div>
      {trialLive && (cs.phase === "locating" || cs.phase === "listening") && <_CheckinStatus st={cs}/>}
      {trialLive && cs.phase === "idle" && !checkinSeen && (
        <div data-checkin-firstuse style={{ fontSize: 10, lineHeight: 1.4, color: "var(--text-3)", marginTop: 8 }}>
          Listens for up to 12 seconds to identify the track. Saves the song, set, stage, time, and location confidence — never the audio.
        </div>
      )}
      {trialLive && cs.phase === "review" && (
        <LiveCheckinSheet st={cs} onPick={checkin.pick} onCancel={checkin.cancel} onSave={checkin.save}/>
      )}
    </div>
  );
}

// The visible mic indicator while a check-in is running: what it's doing and
// how long listening can still take.
function _CheckinStatus({ st }) {
  const [, setN] = React.useState(0);
  React.useEffect(() => { const t = setInterval(() => setN(n => n + 1), 1000); return () => clearInterval(t); }, []);
  const left = st.phase === "listening" ? Math.max(0, 12 - Math.floor((Date.now() - (st.listenAt || Date.now())) / 1000)) : null;
  return (
    <div data-checkin-status={st.phase} role="status" className="mono" style={{
      display: "flex", alignItems: "center", gap: 6, marginTop: 8,
      fontSize: 9, letterSpacing: 1.2, fontWeight: 700, color: "var(--ink)",
    }}>
      <span style={{ width: 8, height: 8, borderRadius: 8, background: st.phase === "listening" ? "var(--alert)" : "rgba(var(--ink-rgb),0.5)", animation: "pulse 1s infinite" }}/>
      {st.phase === "listening" ? `🎙 LISTENING · UP TO ${left}S` : "FINDING YOUR STAGE…"}
    </div>
  );
}

Object.assign(window, {
  NowPlayingBar,
  SpotifyScreen, MeScreen, MemoriesScreen, RecapScreen,
  archiveFestival, HomeMemoriesStrip, PackListCard,
  _isPlusSub, _setPlusSub, PlusGate, _purchasePlus, _restorePurchases, RC_PRODUCT_IDS, _canShare, _getCustomAccent, _setCustomAccent, _archiveRecap, _getRecapArchive, _canAccessFestival,
  _getTracklistForArtist,
  // Spotify/Apple-Music API moved to spotify-api.jsx (startSpotifyAuth,
  // ensureSpotifyProfile, getSpotifyProfileSync, createAppleMusicPlaylist,
  // fetchPreviewUrl). recap/share engine moved to recap-engine.jsx
  // (_renderCollage/_shareRecapVideo/_share*Collage/DNA/Passport/etc.).
});
