function SpotifyScreen({
  state,
  setState
}) {
  var connected = state.spotifyConnected;
  var [spotifyArtists, setSpotifyArtists] = React.useState(null);
  var [saveFlash, setSaveFlash] = React.useState(false);
  var [playlistCount, setPlaylistCount] = React.useState(null);
  var [showAllArtists, setShowAllArtists] = React.useState(false);
  var [scanProgress, setScanProgress] = React.useState("");
  var [amConnected, setAmConnected] = React.useState(() => !!localStorage.getItem("am_user_token"));
  var [amArtists, setAmArtists] = React.useState(null);
  var [amLoading, setAmLoading] = React.useState(false);
  var [amError, setAmError] = React.useState("");
  React.useEffect(() => {
    if (!connected) {
      setSpotifyArtists([]);
      setPlaylistCount(null);
      setScanProgress("");
      return;
    }
    fetchSpotifyTopArtists(msg => setScanProgress(msg)).then(artists => {
      setScanProgress("");
      if (artists === null) {
        setState({
          ...state,
          spotifyConnected: false
        });
      } else {
        setSpotifyArtists(artists);
        setPlaylistCount(artists._playlistCount ?? null);
        try {
          var ids = matchLineupArtists(artists).map(a => a._realId || a.id);
          localStorage.setItem('spotify_matched_ids_v1', JSON.stringify(ids));
        } catch {}
      }
    });
  }, [connected]);
  React.useEffect(() => {
    var sync = e => {
      try {
        setAmConnected(!!localStorage.getItem("am_user_token"));
      } catch {}
      setAmError(e.detail?.problem || "");
    };
    window.addEventListener("plursky:applemusic", sync);
    return () => window.removeEventListener("plursky:applemusic", sync);
  }, []);
  React.useEffect(() => {
    if (!amConnected) {
      setAmArtists(null);
      return;
    }
    fetchAppleMusicArtists().then(artists => {
      if (artists === null) {
        setAmConnected(false);
      } else setAmArtists(artists);
    });
  }, [amConnected]);
  React.useEffect(() => {
    if (APPLE_DEV_TOKEN && !amConnected && !_amNative()) {
      _ensureMusicKitConfigured().catch(() => {});
    }
  }, []);
  var handleAmConnect = async () => {
    if (!APPLE_DEV_TOKEN) return;
    setAmLoading(true);
    setAmError("");
    var result = await connectAppleMusic();
    setAmLoading(false);
    if (result.ok) {
      setAmConnected(true);
      setAmError(result.warning || "");
    } else setAmError(result.error || "Connection failed");
  };
  var handleAmDisconnect = () => {
    disconnectAppleMusic();
    setAmError("");
    setAmConnected(false);
    setAmArtists(null);
  };
  var amMatched = amArtists ? matchLineupArtists(amArtists) : [];
  var matched = matchLineupArtists(spotifyArtists);
  var {
    topGenres,
    stageRecs
  } = spotifyArtists?.length ? analyzeGenres(spotifyArtists) : {
    topGenres: [],
    stageRecs: []
  };
  var maxCount = topGenres[0]?.count || 1;
  var discoveries = spotifyArtists?.length ? getDiscoveries(spotifyArtists, matched, state.saved, 8) : [];
  var fallback = ARTISTS.filter(a => a.tier === 3).slice(0, 8);
  var bigNames = useBigNames(6);
  var faces = matched.length || connected && spotifyArtists === null ? [] : bigNames || [];
  var tiles = faces.length === 6 ? faces : faces.slice(0, 3);
  var showTiles = tiles.length >= 3;
  var recs = matched.length ? matched : showTiles || !bigNames ? [] : fallback;
  var handleSaveAll = () => {
    setState(s => ({
      ...s,
      saved: [...new Set([...s.saved, ...matched.map(a => a._realId || a.id)])]
    }));
    setSaveFlash(true);
    setTimeout(() => setSaveFlash(false), 2200);
  };
  return React.createElement(ScreenFrame, {
    bg: "var(--paper)"
  }, React.createElement("div", {
    style: {
      padding: "8px 0"
    }
  }, React.createElement(TopBar, {
    title: "Music",
    sub: "SOUNDTRACK",
    tight: true
  })), React.createElement(ScrollBody, {
    "data-duo-music": true,
    style: {
      padding: "10px 20px 94px"
    }
  }, (connected || savedInLineup(state.saved).length > 0 || (window._collectMomentSongs?.() || []).length > 0) && React.createElement("div", {
    style: {
      borderRadius: 20,
      padding: 20,
      background: "var(--paper-2)",
      color: "var(--ink)",
      marginBottom: 20,
      position: "relative",
      overflow: "hidden"
    }
  }, React.createElement(SoundtrackBand, {
    saved: state.saved
  }), connected && React.createElement("svg", {
    width: "36",
    height: "36",
    viewBox: "0 0 24 24",
    style: {
      position: "absolute",
      top: 16,
      right: 16
    }
  }, React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "11",
    fill: "var(--spotify)"
  }), React.createElement("path", {
    d: "M6 10 Q12 8 18 11",
    stroke: "var(--paper)",
    strokeWidth: "1.6",
    strokeLinecap: "round",
    fill: "none"
  }), React.createElement("path", {
    d: "M7 13 Q12 11.5 17 14",
    stroke: "var(--paper)",
    strokeWidth: "1.4",
    strokeLinecap: "round",
    fill: "none"
  }), React.createElement("path", {
    d: "M8 15.8 Q12 14.5 16 16.5",
    stroke: "var(--paper)",
    strokeWidth: "1.2",
    strokeLinecap: "round",
    fill: "none"
  })), React.createElement("div", {
    className: "duo-label duo-ink2",
    style: {
      marginBottom: 8,
      maxWidth: "calc(100% - 48px)"
    }
  }, connected ? "SPOTIFY CONNECTED" : "YOUR SOUNDTRACK"), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 24,
      lineHeight: 1.05,
      letterSpacing: -0.3,
      marginBottom: 10,
      maxWidth: "78%"
    }
  }, connected ? React.createElement(React.Fragment, null, "Your lineup is ", React.createElement("span", {
    style: {
      fontStyle: "italic"
    }
  }, "personalised")) : React.createElement(React.Fragment, null, "Your saved sets, as a ", React.createElement("span", {
    style: {
      fontStyle: "italic"
    }
  }, "playlist"))), React.createElement("div", {
    style: {
      fontSize: 14,
      opacity: 0.75,
      lineHeight: 1.5,
      marginBottom: 16
    }
  }, connected ? matched.length ? `${matched.length} artists match · scanned top, recent, liked songs${playlistCount > 0 ? ` + ${playlistCount} playlist${playlistCount === 1 ? "" : "s"}` : ""}.` : spotifyArtists === null ? "Loading your taste…" : "No direct matches — showing genre-based picks below." : "Turn the sets you saved, and the songs found in your moments, into an Apple Music playlist."), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      flexWrap: "wrap"
    }
  }, connected && matched.length > 0 && React.createElement("button", {
    onClick: handleSaveAll,
    style: {
      background: saveFlash ? "var(--signal)" : "var(--spotify)",
      color: saveFlash ? "var(--on-signal)" : "var(--on-spotify)",
      border: "none",
      borderRadius: 999,
      padding: "10px 16px",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 600,
      transition: "background 0.3s"
    }
  }, saveFlash ? `Saved ${matched.length} artists` : `Save all ${matched.length} artists`), savedInLineup(state.saved).length > 0 && React.createElement(AppleMusicPlaylistButton, {
    state: state
  }), (window._collectMomentSongs?.() || []).length > 0 && React.createElement(AppleMusicPlaylistButton, {
    state: state,
    soundtrack: true
  }), connected && React.createElement("button", {
    onClick: () => disconnectSpotify(setState, state),
    style: {
      background: "rgba(var(--spotify-rgb),0.2)",
      color: "var(--ink)",
      border: "1px solid rgba(var(--spotify-rgb),0.5)",
      borderRadius: 999,
      padding: "10px 16px",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 500,
      transition: "all 0.3s var(--ease-spring)",
      animation: spotifyArtists === null ? "savePop 1.2s ease-in-out infinite" : undefined
    }
  }, spotifyArtists === null ? "Loading…" : "Disconnect Spotify"))), connected && React.createElement(FollowedNudge, {
    state: state,
    setState: setState
  }), APPLE_DEV_TOKEN && React.createElement("div", {
    style: {
      borderRadius: 20,
      padding: 20,
      background: amConnected ? "var(--paper)" : "var(--paper-2)",
      border: `1px solid ${amConnected ? "rgba(var(--alert-rgb),0.25)" : "var(--line)"}`,
      color: "var(--ink)",
      marginBottom: 14,
      position: "relative",
      overflow: "hidden"
    }
  }, React.createElement("svg", {
    width: "36",
    height: "36",
    viewBox: "0 0 24 24",
    style: {
      position: "absolute",
      top: 16,
      right: 16
    }
  }, React.createElement("rect", {
    width: "24",
    height: "24",
    rx: "6",
    fill: "var(--apple-music)"
  }), React.createElement("path", {
    d: "M16.5 7.5 L10 9 L10 15",
    stroke: "var(--on-apple-music)",
    strokeWidth: "1.5",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    fill: "none"
  }), React.createElement("circle", {
    cx: "8.5",
    cy: "15",
    r: "1.5",
    fill: "var(--on-apple-music)"
  }), React.createElement("circle", {
    cx: "15",
    cy: "13",
    r: "1.5",
    fill: "var(--on-apple-music)"
  })), React.createElement("div", {
    className: "duo-label duo-ink2",
    style: {
      marginBottom: 8,
      maxWidth: "calc(100% - 48px)"
    }
  }, amConnected ? "APPLE MUSIC CONNECTED" : "CONNECT APPLE MUSIC"), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22,
      lineHeight: 1.05,
      letterSpacing: -0.3,
      marginBottom: 8,
      maxWidth: "78%"
    }
  }, amConnected ? React.createElement(React.Fragment, null, amMatched.length, " festival ", React.createElement("span", {
    style: {
      fontStyle: "italic"
    }
  }, amMatched.length === 1 ? "match" : "matches"), " found") : React.createElement(React.Fragment, null, "Match the lineup to ", React.createElement("span", {
    style: {
      fontStyle: "italic"
    }
  }, "Apple Music"))), !amConnected && React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      fontSize: 14,
      color: "var(--text-2)",
      lineHeight: 1.5,
      marginBottom: 14
    }
  }, "Scan your Apple Music library to find which artists you already know and love."), amError && React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--alert)",
      marginBottom: 8
    }
  }, amError), React.createElement("button", {
    onClick: handleAmConnect,
    disabled: amLoading,
    style: {
      background: "var(--apple-music)",
      color: "var(--on-apple-music)",
      border: "none",
      borderRadius: 999,
      padding: "10px 18px",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 600
    }
  }, amLoading ? "Connecting…" : "Connect Apple Music")), amConnected && amError && React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--text-2)",
      lineHeight: 1.5,
      marginBottom: 12
    }
  }, amError), amConnected && React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      flexWrap: "wrap"
    }
  }, amMatched.length > 0 && React.createElement("button", {
    onClick: () => {
      setState(s => ({
        ...s,
        saved: [...new Set([...s.saved, ...amMatched.map(a => a.id)])]
      }));
    },
    style: {
      background: "var(--apple-music)",
      color: "var(--on-apple-music)",
      border: "none",
      borderRadius: 999,
      padding: "10px 16px",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 600
    }
  }, amMatched.length === 1 ? "Save 1 artist" : `Save all ${amMatched.length} artists`), React.createElement("button", {
    onClick: handleAmDisconnect,
    style: {
      background: "rgba(var(--ink-rgb),0.12)",
      color: "var(--ink)",
      border: "1px solid rgba(var(--ink-rgb),0.28)",
      borderRadius: 999,
      padding: "10px 16px",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2
    }
  }, "Disconnect")), amConnected && amArtists === null && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.2,
      opacity: 0.6
    }
  }, "LOADING LIBRARY…")), connected && spotifyArtists !== null && React.createElement("div", {
    style: {
      borderRadius: 16,
      padding: "14px 16px",
      marginBottom: 20,
      background: "var(--paper-2)",
      border: "1px solid var(--line)"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 8
    }
  }, React.createElement("div", null, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 20,
      lineHeight: 1,
      letterSpacing: -0.3
    }
  }, "Harmony score"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      marginTop: 3
    }
  }, "YOUR SPOTIFY VS THE LINEUP")), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 42,
      lineHeight: 1,
      letterSpacing: -1.5
    }
  }, Math.round(matched.length / ARTISTS.length * 100), React.createElement("span", {
    style: {
      fontSize: 22,
      opacity: 0.45
    }
  }, "%"))), React.createElement("div", {
    style: {
      height: 6,
      background: "var(--line)",
      borderRadius: 6,
      overflow: "hidden",
      marginBottom: 8
    }
  }, React.createElement("div", {
    style: {
      width: `${Math.round(matched.length / ARTISTS.length * 100)}%`,
      height: "100%",
      background: "var(--signal)",
      borderRadius: 6,
      transition: "width 0.8s ease"
    }
  })), React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--muted)",
      lineHeight: 1.5
    }
  }, matched.length, " of ", ARTISTS.length, " artists match your Spotify — scanned across top, recent, liked & playlists.")), connected && topGenres.length > 0 && React.createElement("div", {
    style: {
      marginBottom: 22
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22,
      letterSpacing: -0.3,
      marginBottom: 3
    }
  }, "Your music DNA"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      marginBottom: 14
    }
  }, "FROM YOUR SPOTIFY TOP 50 ARTISTS"), topGenres.map(({
    genre,
    count
  }) => {
    var pct = Math.round(count / maxCount * 100);
    var barColor = "var(--ember)";
    var _loop = function (sid) {
      if (keywords.some(k => genre.includes(k))) {
        barColor = STAGES.find(s => s.id === sid)?.color || barColor;
        return 1;
      }
    };
    for (var [sid, keywords] of Object.entries(STAGE_GENRES)) {
      if (_loop(sid)) break;
    }
    return React.createElement("div", {
      key: genre,
      style: {
        marginBottom: 10
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        marginBottom: 5
      }
    }, React.createElement("span", {
      style: {
        fontSize: 13,
        textTransform: "capitalize",
        color: "var(--ink)"
      }
    }, genre), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 10,
        letterSpacing: 0.8,
        color: "var(--muted)"
      }
    }, pct, "%")), React.createElement("div", {
      style: {
        height: 5,
        background: "var(--line)",
        borderRadius: 5,
        overflow: "hidden"
      }
    }, React.createElement("div", {
      style: {
        width: `${pct}%`,
        height: "100%",
        background: barColor,
        borderRadius: 5,
        transition: "width 0.7s ease"
      }
    })));
  })), connected && stageRecs.length > 0 && React.createElement("div", {
    style: {
      marginBottom: 22
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22,
      letterSpacing: -0.3,
      marginBottom: 3
    }
  }, "Best stages for you"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      marginBottom: 14
    }
  }, "BASED ON YOUR GENRE TASTE"), stageRecs.map(({
    stage,
    pct
  }) => React.createElement("div", {
    key: stage.id,
    style: {
      padding: "12px 14px",
      borderRadius: 12,
      marginBottom: 8,
      background: "var(--paper-2)",
      borderLeft: "3px solid var(--line-2)"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 6
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 18,
      lineHeight: 1
    }
  }, stage.name), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.2,
      color: "var(--signal-ink)",
      fontWeight: 700
    }
  }, pct, "% MATCH")), React.createElement("div", {
    style: {
      height: 3,
      background: "var(--line)",
      borderRadius: 3,
      overflow: "hidden",
      marginBottom: 6
    }
  }, React.createElement("div", {
    style: {
      width: `${pct}%`,
      height: "100%",
      background: "var(--signal)",
      borderRadius: 3
    }
  })), stage.desc && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1,
      color: "var(--muted)"
    }
  }, stage.desc.toUpperCase())))), showTiles ? React.createElement("section", {
    "data-music-faces": true,
    "aria-labelledby": "music-faces-h"
  }, React.createElement("h2", {
    id: "music-faces-h",
    className: "duo-title",
    style: {
      margin: "0 0 10px",
      fontSize: 22
    }
  }, "Big names here"), React.createElement("div", {
    className: tiles.length === 6 ? "vx-mosaic" : "vx-grid3"
  }, tiles.map((a, i) => React.createElement(VxFaceTile, {
    key: a.id,
    big: i === 0 && tiles.length === 6,
    name: a.name,
    sub: bigNameGenre(a),
    onClick: () => setState(s => ({
      ...s,
      artist: a.id
    }))
  })))) : (recs.length > 0 || connected && spotifyArtists === null) && React.createElement(React.Fragment, null, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22,
      letterSpacing: -0.3,
      marginBottom: 3
    }
  }, connected && matched.length ? "Your matches" : connected && spotifyArtists === null ? "Loading your matches" : "Top picks for you"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      marginBottom: 14
    }
  }, connected && matched.length ? "FROM YOUR SPOTIFY · TAP TO VIEW" : connected && spotifyArtists === null ? scanProgress ? `SCANNING · ${scanProgress}` : "SCANNING YOUR LIBRARY…" : "HEADLINERS · TAP + TO SAVE")), connected && spotifyArtists === null && React.createElement("div", {
    style: {
      marginBottom: 14
    }
  }, [1, 2, 3, 4].map(i => React.createElement("div", {
    key: i,
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "10px 0",
      borderBottom: "1px solid var(--line)"
    }
  }, React.createElement("div", {
    className: "skel",
    style: {
      width: 48,
      height: 48,
      borderRadius: 48,
      flexShrink: 0
    }
  }), React.createElement("div", {
    style: {
      flex: 1
    }
  }, React.createElement("div", {
    className: "skel",
    style: {
      width: `${50 + i * 10}%`,
      height: 14,
      marginBottom: 6
    }
  }), React.createElement("div", {
    className: "skel",
    style: {
      width: "40%",
      height: 9
    }
  })), React.createElement("div", {
    className: "skel",
    style: {
      width: 34,
      height: 34,
      borderRadius: 34,
      flexShrink: 0
    }
  })))), recs.map(a => {
    var realId = a._realId || a.id;
    var stg = STAGES.find(s => s.id === a.stage);
    var isSaved = state.saved.includes(realId);
    return React.createElement("div", {
      key: a.id,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 0",
        borderBottom: "1px solid var(--line)"
      }
    }, React.createElement(ArtistSwatch, {
      artist: a,
      size: 48
    }), React.createElement("div", {
      role: "button",
      tabIndex: 0,
      "aria-label": a.name,
      style: {
        flex: 1,
        minWidth: 0,
        cursor: "pointer"
      },
      onKeyDown: e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.currentTarget.click();
        }
      },
      onClick: () => setState({
        ...state,
        artist: realId
      })
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 18,
        lineHeight: 1.1
      }
    }, a.name), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.2,
        color: "var(--muted)",
        marginTop: 2,
        textTransform: "uppercase"
      }
    }, stg?.name || "Stage TBA", " · DAY ", a.day, " · ", setTimeLabel(a))), React.createElement("button", {
      onClick: () => toggleSave(state, setState, realId),
      className: "hit",
      "aria-pressed": isSaved,
      "aria-label": isSaved ? `Remove ${a.name} from your lineup` : `Save ${a.name}`,
      style: {
        width: 34,
        height: 34,
        borderRadius: 34,
        background: isSaved ? "var(--ember)" : "transparent",
        color: isSaved ? "var(--ink)" : "var(--ink)",
        border: isSaved ? "none" : "1px solid var(--line-2)",
        cursor: "pointer",
        fontSize: 18,
        fontWeight: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }
    }, isSaved ? "✓" : "+"));
  }), connected && discoveries.length > 0 && React.createElement(React.Fragment, null, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22,
      letterSpacing: -0.3,
      marginTop: 24,
      marginBottom: 3
    }
  }, "Recommended for you"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      marginBottom: 14
    }
  }, "ARTISTS THAT MATCH YOUR TASTE · NOT IN YOUR TOP YET"), discoveries.map(a => {
    var stg = STAGES.find(s => s.id === a.stage);
    var isSaved = state.saved.includes(a.id);
    return React.createElement("div", {
      key: a.id,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 0",
        borderBottom: "1px solid var(--line)"
      }
    }, React.createElement(ArtistSwatch, {
      artist: a,
      size: 48
    }), React.createElement("div", {
      role: "button",
      tabIndex: 0,
      "aria-label": a.name,
      style: {
        flex: 1,
        minWidth: 0,
        cursor: "pointer"
      },
      onKeyDown: e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.currentTarget.click();
        }
      },
      onClick: () => setState({
        ...state,
        artist: a.id
      })
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 18,
        lineHeight: 1.1
      }
    }, a.name), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.2,
        color: "var(--muted)",
        marginTop: 2,
        textTransform: "uppercase"
      }
    }, stg?.name || "Stage TBA", " · DAY ", a.day, " · ", setTimeLabel(a)), a._reason && React.createElement("div", {
      style: {
        fontSize: 10,
        fontStyle: "italic",
        color: "var(--horizon)",
        marginTop: 3,
        lineHeight: 1.3
      }
    }, a._reason)), React.createElement("button", {
      onClick: () => toggleSave(state, setState, a.id),
      className: "hit",
      "aria-pressed": isSaved,
      "aria-label": isSaved ? `Remove ${a.name} from your lineup` : `Save ${a.name}`,
      style: {
        width: 34,
        height: 34,
        borderRadius: 34,
        background: isSaved ? "var(--ember)" : "transparent",
        color: isSaved ? "var(--ink)" : "var(--ink)",
        border: isSaved ? "none" : "1px solid var(--line-2)",
        cursor: "pointer",
        fontSize: 18,
        fontWeight: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }
    }, isSaved ? "✓" : "+"));
  })), connected && spotifyArtists !== null && spotifyArtists.length > 0 && React.createElement("div", {
    style: {
      marginTop: 28,
      marginBottom: 8
    }
  }, React.createElement("button", {
    onClick: () => setShowAllArtists(v => !v),
    style: {
      width: "100%",
      textAlign: "left",
      background: "none",
      border: "none",
      padding: 0,
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between"
    }
  }, React.createElement("div", null, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22,
      letterSpacing: -0.3
    }
  }, "Your scanned artists"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      marginTop: 3
    }
  }, spotifyArtists.length, " ARTISTS FROM YOUR SPOTIFY")), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      color: "var(--muted)",
      letterSpacing: 1
    }
  }, showAllArtists ? "▲ HIDE" : "▼ SHOW")), showAllArtists && React.createElement("div", {
    style: {
      marginTop: 14
    }
  }, [...spotifyArtists].sort((a, b) => a.name.localeCompare(b.name)).map((a, i) => {
    var srcLabel = a._source === "top" ? "TOP" : a._source === "recent" ? "RECENT" : a._source === "saved" ? "LIKED" : "PLAYLIST";
    var srcColor = a._source === "top" ? "var(--ember)" : a._source === "recent" ? "var(--horizon)" : a._source === "saved" ? "#34d399" : "var(--muted)";
    var isEdc = ARTISTS.some(e => e.name.toLowerCase() === a.name.toLowerCase());
    return React.createElement("div", {
      key: a.id || i,
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "7px 0",
        borderBottom: "1px solid var(--line)"
      }
    }, React.createElement("div", {
      style: {
        fontSize: 14,
        color: isEdc ? "var(--ink)" : "var(--muted)",
        fontWeight: isEdc ? 500 : 400
      }
    }, a.name, isEdc && React.createElement("span", {
      style: {
        fontSize: 10,
        color: "var(--ember-ink)",
        marginLeft: 6
      }
    }, "· ✓")), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1,
        color: srcColor
      }
    }, srcLabel));
  }))), React.createElement(PhotoCreditLink, {
    style: {
      paddingTop: 20
    }
  })));
}
function safetyLinks() {
  var c = window.FESTIVAL_CONFIG || {};
  var own = (window.PLURSKY_FESTIVAL_SAFETY || {})[String(c.id || "").replace(/-\d{4}$/, "")] || {
    kind: "none"
  };
  var site = (c.officialEvent || {}).website;
  var rows = [];
  if (own.kind === "safety") {
    rows.push({
      id: "guide",
      icon: "shield",
      title: "Health & safety",
      sub: "Medical help and staying safe, from the festival itself.",
      href: own.url
    });
  } else if (own.kind === "guide") {
    rows.push({
      id: "guide",
      icon: "shield",
      title: "Festival guide",
      sub: "Entry and visitor information, from the festival itself.",
      href: own.url
    });
  } else if (site) {
    rows.push({
      id: "guide",
      icon: "shield",
      title: "Official site",
      sub: "Check here for entry and safety details before you go.",
      href: site
    });
  }
  if (own.ground) {
    rows.push({
      id: "ground",
      icon: "people",
      title: "Ground Control",
      sub: "The team in purple shirts. Flag them down if you or a friend needs a hand.",
      href: "https://www.insomniac.com/ground-control-and-hx/"
    });
  }
  if ((window.AMENITIES || []).some(a => a.type === "med")) {
    rows.push({
      id: "medical",
      icon: "med",
      title: "Medical",
      sub: "Find the medical tents on the festival map.",
      tab: "map"
    });
  }
  rows.push({
    id: "dancesafe",
    icon: "info",
    title: "DanceSafe",
    sub: "Drug information and harm reduction. Independent nonprofit.",
    href: "https://dancesafe.org/"
  });
  return rows;
}
function SafetyIcon({
  kind,
  color
}) {
  var stroke = color || "currentColor";
  if (kind === "shield") return React.createElement("svg", {
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: stroke,
    strokeWidth: "1.6",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M12 3 L20 6 V12 C20 17 16 20.5 12 22 C8 20.5 4 17 4 12 V6 Z"
  }), React.createElement("path", {
    d: "M9 12 L11 14 L15 10"
  }));
  if (kind === "info") return React.createElement("svg", {
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: stroke,
    strokeWidth: "1.6",
    strokeLinecap: "round"
  }, React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "9"
  }), React.createElement("path", {
    d: "M12 11 V16"
  }), React.createElement("circle", {
    cx: "12",
    cy: "8",
    r: "0.7",
    fill: stroke
  }));
  if (kind === "people") return React.createElement("svg", {
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: stroke,
    strokeWidth: "1.6",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("circle", {
    cx: "9",
    cy: "8",
    r: "3.5"
  }), React.createElement("path", {
    d: "M2.5 20 a6.5 6.5 0 0 1 13 0"
  }), React.createElement("path", {
    d: "M16 4.8 a3.5 3.5 0 0 1 0 6.4"
  }), React.createElement("path", {
    d: "M18 14 a6.5 6.5 0 0 1 3.5 6"
  }));
  if (kind === "med") return React.createElement("svg", {
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: stroke,
    strokeWidth: "1.6",
    strokeLinecap: "round"
  }, React.createElement("rect", {
    x: "4",
    y: "6",
    width: "16",
    height: "14",
    rx: "2"
  }), React.createElement("path", {
    d: "M12 10 V16"
  }), React.createElement("path", {
    d: "M9 13 H15"
  }));
  return null;
}
function SoundtrackBand({
  saved
}) {
  var mine = new Set(savedInLineup(saved));
  var faces = ARTISTS.flatMap(a => {
    var rec = mine.has(a.id) && getPermanentArtistImage(a.name);
    return rec ? [{
      id: a.id,
      rec
    }] : [];
  }).slice(0, 5);
  return React.createElement("div", {
    className: "vx-band",
    "data-soundtrack-band": faces.length >= 3 ? faces.length : 0,
    "aria-hidden": "true"
  }, faces.length >= 3 ? faces.map(({
    id,
    rec
  }) => React.createElement("span", {
    key: id
  }, React.createElement("img", {
    src: rec.url,
    alt: "",
    loading: "lazy",
    decoding: "async",
    style: artistFaceStyle(rec)
  }))) : React.createElement("span", null, React.createElement("img", {
    src: "./night-speakers.webp",
    alt: "",
    loading: "lazy",
    decoding: "async"
  })));
}
function SafetyCards({
  state,
  setState
}) {
  var links = safetyLinks().filter(it => it.id !== "medical" || state && setState);
  return React.createElement("div", {
    className: "vx-safety"
  }, links.map(item => {
    var onClick = item.href ? () => window.open(item.href, "_blank", "noopener") : () => setState({
      ...state,
      tab: item.tab
    });
    return (React.createElement("button", {
        key: item.id,
        onClick: onClick,
        className: "duo-card",
        style: {
          position: "relative",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: 10,
          padding: 14,
          border: "none",
          cursor: "pointer",
          textAlign: "left",
          color: "var(--ink)",
          fontFamily: "inherit"
        }
      }, React.createElement("div", {
        className: "duo-well",
        style: {
          width: 36,
          height: 36,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0
        }
      }, React.createElement(SafetyIcon, {
        kind: item.icon,
        color: item.id === "medical" ? "var(--clash)" : "var(--acc-ink)"
      })), React.createElement("div", {
        style: {
          minWidth: 0
        }
      }, React.createElement("div", {
        className: "duo-headline"
      }, item.title), React.createElement("div", {
        className: "duo-body-s duo-ink2",
        style: {
          marginTop: 2,
          fontWeight: 400
        }
      }, item.sub)), item.href && React.createElement("svg", {
        "aria-hidden": "true",
        width: "13",
        height: "13",
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "var(--ink-3)",
        strokeWidth: "2",
        style: {
          position: "absolute",
          top: 16,
          right: 14
        }
      }, React.createElement("path", {
        d: "M7 17 L17 7"
      }), React.createElement("path", {
        d: "M9 7 H17 V15"
      })))
    );
  }));
}
var PACK_ITEMS = [{
  id: "hydra",
  label: "Hydration pack / Camelbak",
  emoji: "💧"
}, {
  id: "ear",
  label: "Earplugs",
  emoji: "🎧"
}, {
  id: "sun",
  label: "Sunscreen + lip balm",
  emoji: "☀️"
}, {
  id: "boots",
  label: "Comfortable boots / sneakers",
  emoji: "👟"
}, {
  id: "jacket",
  label: "Light jacket (60°F at sunrise)",
  emoji: "🧥"
}, {
  id: "power",
  label: "Phone charger / battery pack",
  emoji: "🔋"
}, {
  id: "cash",
  label: "Cash + ID + bank card",
  emoji: "💳"
}, {
  id: "bandana",
  label: "Bandana / dust mask",
  emoji: "🌪️"
}, {
  id: "kandi",
  label: "Kandi + totem (foldable)",
  emoji: "🌈"
}, {
  id: "snacks",
  label: "Snacks + gum",
  emoji: "🍭"
}];
function PackListCard() {
  var [checked, setChecked] = React.useState(() => {
    try {
      return JSON.parse(localStorage.getItem(`${FESTIVAL_CONFIG.id}_pack_v1`) || "{}");
    } catch {
      return {};
    }
  });
  var [custom, setCustom] = React.useState(() => {
    try {
      return JSON.parse(localStorage.getItem("pack_custom_v1") || "[]");
    } catch {
      return [];
    }
  });
  var [draft, setDraft] = React.useState("");
  var saveChecked = next => {
    setChecked(next);
    try {
      localStorage.setItem(`${FESTIVAL_CONFIG.id}_pack_v1`, JSON.stringify(next));
    } catch {}
  };
  var saveCustom = next => {
    setCustom(next);
    try {
      localStorage.setItem("pack_custom_v1", JSON.stringify(next));
    } catch {}
  };
  var toggle = id => saveChecked({
    ...checked,
    [id]: !checked[id]
  });
  var addItem = () => {
    var label = draft.trim();
    if (!label) return;
    var id = "c_" + Date.now();
    saveCustom([...custom, {
      id,
      label,
      emoji: "📝"
    }]);
    setDraft("");
  };
  var removeCustom = id => {
    saveCustom(custom.filter(it => it.id !== id));
    var next = {
      ...checked
    };
    delete next[id];
    saveChecked(next);
  };
  var allItems = [...PACK_ITEMS, ...custom];
  var done = allItems.filter(i => checked[i.id]).length;
  var itemRow = (it, isLast, isCustom) => React.createElement("div", {
    key: it.id,
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "0 4px",
      minHeight: 48,
      borderBottom: isLast ? "none" : "1px solid var(--line)"
    }
  }, React.createElement("button", {
    onClick: () => toggle(it.id),
    role: "checkbox",
    "aria-checked": !!checked[it.id],
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      flex: 1,
      minHeight: 48,
      background: "transparent",
      border: "none",
      cursor: "pointer",
      textAlign: "left",
      padding: 0
    }
  }, React.createElement("span", {
    style: {
      width: 22,
      height: 22,
      borderRadius: "var(--rad-xs)",
      background: checked[it.id] ? "var(--acc)" : "transparent",
      border: `1.5px solid ${checked[it.id] ? "var(--acc)" : "var(--line-2)"}`,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--on-acc)",
      fontSize: 12,
      fontWeight: 700,
      flexShrink: 0,
      transition: "all .15s"
    }
  }, checked[it.id] ? "✓" : ""), React.createElement("span", {
    style: {
      fontSize: 14,
      opacity: 0.7,
      width: 22,
      textAlign: "center"
    }
  }, it.emoji), React.createElement("span", {
    className: "duo-body-s",
    style: {
      flex: 1,
      fontWeight: 400,
      fontSize: 15,
      color: checked[it.id] ? "var(--ink-2)" : "var(--ink)",
      textDecoration: checked[it.id] ? "line-through" : "none",
      transition: "color .15s"
    }
  }, it.label)), isCustom && React.createElement("button", {
    onClick: () => removeCustom(it.id),
    "aria-label": "Remove item",
    style: {
      background: "transparent",
      border: "none",
      cursor: "pointer",
      color: "var(--ink-2)",
      fontSize: 18,
      lineHeight: 1,
      minWidth: 44,
      minHeight: 44,
      flexShrink: 0
    }
  }, "×"));
  return React.createElement("div", {
    className: "duo-card",
    style: {
      marginTop: 20,
      padding: 16
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      marginBottom: 6
    }
  }, React.createElement("div", {
    className: "duo-headline"
  }, "Pack list"), React.createElement("div", {
    className: "duo-data-s",
    style: {
      color: done === allItems.length ? "var(--acc-ink)" : "var(--ink-2)"
    }
  }, done, "/", allItems.length, " ", done === allItems.length && "✓")), PACK_ITEMS.map((it, i) => itemRow(it, i === allItems.length - 1 && custom.length === 0, false)), custom.map((it, i) => itemRow(it, i === custom.length - 1, true)), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      marginTop: 12,
      paddingTop: 12,
      borderTop: "1px solid var(--line)"
    }
  }, React.createElement("input", {
    type: "text",
    value: draft,
    onChange: e => setDraft(e.target.value),
    onKeyDown: e => e.key === "Enter" && addItem(),
    placeholder: "Add an item…",
    "aria-label": "Add an item",
    className: "duo-input",
    style: {
      flex: 1,
      padding: "0 14px",
      background: "var(--s3)",
      boxShadow: "none"
    }
  }), React.createElement("button", {
    onClick: addItem,
    className: "duo-btn",
    style: {
      background: draft.trim() ? "var(--acc)" : "var(--s3)",
      color: draft.trim() ? "var(--on-acc)" : "var(--ink-2)",
      minHeight: 44,
      padding: "0 16px",
      cursor: draft.trim() ? "pointer" : "default"
    }
  }, "Add")));
}
var _FESTIVAL_BADGE_PACKS = {
  "edc-lv-2026": ctx => [{
    id: "sunrise",
    icon: "☀",
    name: "Sunrise Survivor",
    desc: "Save a set running past 2 AM",
    earned: ctx.savedArtists.some(a => (window.toNightMin?.(a.start) || 0) >= 18 * 60)
  }, {
    id: "trance-fam",
    icon: "△",
    name: "Trance Family",
    desc: "Save 3+ Quantum Valley sets",
    earned: ctx.byStage("quantum") >= 3
  }, {
    id: "house-heads",
    icon: "⬡",
    name: "House Heads HQ",
    desc: "Save 3+ Neon Garden sets",
    earned: ctx.byStage("neon") >= 3
  }, {
    id: "techno-vault",
    icon: "▣",
    name: "Techno Vault",
    desc: "Save 3+ Circuit Grounds sets",
    earned: ctx.byStage("circuit") >= 3
  }, {
    id: "bass-faithful",
    icon: "◆",
    name: "Bass Faithful",
    desc: "Save 3+ Basspod or Wasteland sets",
    earned: ctx.byStage("basspod") + ctx.byStage("waste") >= 3
  }, {
    id: "thirty-years",
    icon: "✺",
    name: "30 Years Crew",
    desc: "Part of EDC's 30th year",
    earned: true
  }],
  "acl-2026": ctx => [{
    id: "closing-time",
    icon: "☾",
    name: "Closing Time",
    desc: "Save a headline-hour set (8 PM+)",
    earned: ctx.savedArtists.some(a => (window.toNightMin?.(a.start) || 0) >= 12 * 60)
  }, {
    id: "amex-front",
    icon: "△",
    name: "Amex Front Row",
    desc: "Save 3+ American Express sets",
    earned: ctx.byStage("amex") >= 3
  }, {
    id: "tmobile-faithful",
    icon: "⬡",
    name: "West Side Regular",
    desc: "Save 3+ T-Mobile Stage sets",
    earned: ctx.byStage("tmobile") >= 3
  }, {
    id: "crate-digger",
    icon: "▣",
    name: "Crate Digger",
    desc: "Save 3+ BMI or Tito's sets",
    earned: ctx.byStage("bmi") + ctx.byStage("titos") >= 3
  }, {
    id: "three-day",
    icon: "◆",
    name: "Three-Day Texan",
    desc: "Save a set on all 3 days",
    earned: new Set(ctx.savedArtists.map(a => a.day)).size >= 3
  }, {
    id: "zilker-crew",
    icon: "✺",
    name: "Zilker Crew",
    desc: "Two weekends in the park",
    earned: true
  }],
  "electric-forest-2027": ctx => [{
    id: "canopy-after-dark",
    icon: "☾",
    name: "Canopy After Dark",
    desc: "Save a set running past midnight",
    earned: ctx.savedArtists.some(a => (window.toNightMin?.(a.start) || 0) >= 24 * 60)
  }, {
    id: "ranch-hand",
    icon: "△",
    name: "Ranch Hand",
    desc: "Save 3+ Ranch Arena sets",
    earned: ctx.byStage("ranch") >= 3
  }, {
    id: "sherwood-spirit",
    icon: "⬡",
    name: "Sherwood Spirit",
    desc: "Save 3+ Sherwood Court sets",
    earned: ctx.byStage("sherwood") >= 3
  }, {
    id: "tripolee-tribe",
    icon: "▣",
    name: "Tripolee Tribe",
    desc: "Save 3+ Tripolee sets",
    earned: ctx.byStage("tripolee") >= 3
  }, {
    id: "hideout-regular",
    icon: "◆",
    name: "Hideout Regular",
    desc: "Save 3+ Honeybee Hideout or Carousel Club sets",
    earned: ctx.byStage("honeybee") + ctx.byStage("carousel") >= 3
  }, {
    id: "four-day-forester",
    icon: "✦",
    name: "Four-Day Forester",
    desc: "Save a set on all 4 days",
    earned: new Set(ctx.savedArtists.map(a => a.day)).size >= 4
  }, {
    id: "forest-family",
    icon: "✺",
    name: "Forest Family",
    desc: "Part of Forest Family 2027",
    earned: true
  }]
};
function _computeBadges(saved) {
  var ARTISTS = window.ARTISTS || [];
  var STAGES = window.STAGES || [];
  var savedArtists = (saved || []).map(id => ARTISTS.find(a => a.id === id)).filter(Boolean);
  var stageCount = new Set(savedArtists.map(a => a.stage)).size;
  var headlinerCount = savedArtists.filter(a => a.tier === 3).length;
  var byStage = stageId => savedArtists.filter(a => a.stage === stageId).length;
  var totalMin = savedArtists.reduce((acc, a) => {
    var s = window.toNightMin?.(a.start) || 0;
    var e = window.toNightMin?.(a.end) || 0;
    return acc + Math.max(0, e - s);
  }, 0);
  var nStages = STAGES.length || 9;
  var core = [{
    id: "first-save",
    icon: "✦",
    name: "First Save",
    desc: "Save your first set",
    earned: savedArtists.length >= 1
  }, {
    id: "all-stages",
    icon: "◉",
    name: `All ${nStages} Stages`,
    desc: "Save a set from every stage",
    earned: stageCount >= nStages
  }, {
    id: "five-stages",
    icon: "◍",
    name: "Five Stages",
    desc: "Save sets across 5+ stages",
    earned: stageCount >= 5
  }, {
    id: "headliner",
    icon: "★",
    name: "Headliner Hunter",
    desc: "Save 3+ headliner sets",
    earned: headlinerCount >= 3
  }, {
    id: "ten-deep",
    icon: "▤",
    name: "Ten Deep",
    desc: "10+ saved sets across the run",
    earned: savedArtists.length >= 10
  }, {
    id: "twenty-deep",
    icon: "▥",
    name: "Twenty Deep",
    desc: "20+ saved sets across the run",
    earned: savedArtists.length >= 20
  }, {
    id: "marathon",
    icon: "⌬",
    name: "Marathon",
    desc: "6+ hours of saved music",
    earned: totalMin >= 360
  }];
  var ctx = {
    savedArtists,
    byStage,
    stageCount,
    headlinerCount,
    totalMin
  };
  var pack = _FESTIVAL_BADGE_PACKS[window.FESTIVAL_CONFIG?.id];
  var flavored = pack ? pack(ctx) : window.FESTIVAL_CONFIG?.mainStageId ? [{
    id: "main-stage",
    icon: "◆",
    name: "Main Stage Regular",
    desc: "Save 3+ main-stage sets",
    earned: byStage(window.FESTIVAL_CONFIG.mainStageId) >= 3
  }] : [];
  return [...core, ...flavored];
}
function BadgesSection({
  state
}) {
  var BADGES = _computeBadges(state.saved);
  var earned = BADGES.filter(b => b.earned);
  var locked = BADGES.filter(b => !b.earned);
  var row = (b, on) => React.createElement("div", {
    key: b.id,
    className: on ? "duo-card" : "duo-well",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "12px 14px",
      minHeight: 60
    }
  }, React.createElement("div", {
    "aria-hidden": "true",
    style: {
      width: 36,
      height: 36,
      borderRadius: "50%",
      flexShrink: 0,
      background: on ? "var(--acc)" : "transparent",
      color: on ? "var(--on-acc)" : "var(--ink-2)",
      boxShadow: on ? "none" : "inset 0 0 0 1.5px var(--line-2)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 17
    }
  }, b.icon), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-headline",
    style: {
      color: on ? "var(--ink)" : "var(--ink-2)"
    }
  }, b.name), React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      marginTop: 2,
      fontWeight: 400
    }
  }, on ? "Earned" : "Locked", " · ", b.desc)));
  return React.createElement("div", {
    style: {
      marginBottom: 14
    }
  }, React.createElement("div", {
    className: "duo-data-s duo-ink2",
    style: {
      marginBottom: 8
    }
  }, earned.length, " of ", BADGES.length, " earned"), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 8
    }
  }, earned.map(b => row(b, true)), locked.map(b => row(b, false))));
}
function HistoryRecordsSection({
  state,
  setState
}) {
  var [view, setView] = React.useState("history");
  var days = Object.keys(window.FESTIVAL_CONFIG?.dayDates || {}).map(Number).sort((a, b) => a - b);
  var nights = days.map(n => {
    var dayDate = window.FESTIVAL_CONFIG.dayDates[n] || {};
    var savedThisDay = (state.saved || []).map(id => window.ARTISTS.find(a => a.id === id)).filter(a => a && a.day === n);
    var totalMin = savedThisDay.reduce((acc, a) => {
      var s = window.toNightMin?.(a.start) || 0;
      var e = window.toNightMin?.(a.end) || 0;
      return acc + Math.max(0, e - s);
    }, 0);
    var stageCounts = {};
    savedThisDay.forEach(a => {
      stageCounts[a.stage] = (stageCounts[a.stage] || 0) + 1;
    });
    var topStageId = Object.keys(stageCounts).sort((x, y) => stageCounts[y] - stageCounts[x])[0];
    var topStage = topStageId ? window.STAGES.find(s => s.id === topStageId) : null;
    return {
      n,
      label: dayDate.short || `DAY ${n}`,
      name: dayDate.name || "",
      count: savedThisDay.length,
      totalMin,
      topStage,
      ..._nightWindowFlags(n)
    };
  });
  var records = (() => {
    var out = [];
    var allSaved = (state.saved || []).map(id => window.ARTISTS.find(a => a.id === id)).filter(Boolean);
    if (allSaved.length === 0) return out;
    var peakNight = nights.slice().sort((a, b) => b.count - a.count)[0];
    if (peakNight && peakNight.count > 0) {
      out.push({
        label: "BUSIEST NIGHT",
        value: `${peakNight.label} · ${peakNight.count}`,
        accent: peakNight.topStage?.color || "var(--ember)"
      });
    }
    var stageAll = {};
    allSaved.forEach(a => {
      stageAll[a.stage] = (stageAll[a.stage] || 0) + 1;
    });
    var topId = Object.keys(stageAll).sort((x, y) => stageAll[y] - stageAll[x])[0];
    var topStage = topId ? window.STAGES.find(s => s.id === topId) : null;
    if (topStage) {
      out.push({
        label: "TOP STAGE",
        value: `${topStage.name} · ${stageAll[topId]}×`,
        accent: topStage.color
      });
    }
    var longest = allSaved.slice().sort((x, y) => {
      var xLen = (window.toNightMin?.(y.end) || 0) - (window.toNightMin?.(y.start) || 0);
      var yLen = (window.toNightMin?.(x.end) || 0) - (window.toNightMin?.(x.start) || 0);
      return xLen - yLen;
    })[0];
    if (longest) {
      var len = (window.toNightMin?.(longest.end) || 0) - (window.toNightMin?.(longest.start) || 0);
      if (len > 0) {
        out.push({
          label: "LONGEST SET",
          value: `${actDisplayName(longest.name)} · ${Math.floor(len / 60) ? `${Math.floor(len / 60)}h ` : ""}${len % 60}m`,
          accent: window.STAGES.find(s => s.id === longest.stage)?.color || "var(--horizon)"
        });
      }
    }
    return out;
  })();
  return React.createElement("div", {
    style: {
      marginBottom: 14
    }
  }, React.createElement("div", {
    className: "duo-seg",
    role: "radiogroup",
    "aria-label": "History or records",
    style: {
      display: "inline-flex",
      marginBottom: 10
    }
  }, ["history", "records"].map(k => {
    var on = view === k;
    return React.createElement("button", {
      key: k,
      role: "radio",
      "aria-checked": on,
      onClick: () => setView(k),
      className: "duo-body-s",
      style: {
        minHeight: 36,
        padding: "0 14px",
        borderRadius: "var(--rad-pill)",
        border: "none",
        background: on ? "var(--s1)" : "transparent",
        boxShadow: on ? "var(--e1)" : "none",
        color: on ? "var(--ink)" : "var(--ink-2)",
        fontWeight: 650,
        cursor: "pointer"
      }
    }, k === "history" ? "History" : "Records");
  })), view === "history" && React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 8
    }
  }, nights.map(n => React.createElement("button", {
    key: n.n,
    onClick: () => setState && setState(s => ({
      ...s,
      tab: "memories",
      memoriesNight: n.n
    })),
    className: "duo-card" + (n.isLive ? " duo-lift" : ""),
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "12px 12px 12px 16px",
      minHeight: 60,
      border: "none",
      cursor: "pointer",
      textAlign: "left",
      width: "100%",
      color: "var(--ink)"
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      flexWrap: "wrap"
    }
  }, React.createElement("span", {
    className: "duo-headline",
    style: {
      color: n.count === 0 && !n.isLive ? "var(--ink-2)" : "var(--ink)"
    }
  }, n.name || `Night ${n.n}`), n.isLive && typeof DuoLive === "function" && React.createElement(DuoLive, null)), n.count === 0 ? React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      marginTop: 2
    }
  }, "No sets saved yet") : React.createElement("div", {
    className: "duo-data-s duo-ink2",
    style: {
      marginTop: 3,
      display: "flex",
      gap: 6,
      flexWrap: "wrap"
    }
  }, React.createElement("span", null, n.count, " ", n.count === 1 ? "set" : "sets"), n.totalMin > 0 && React.createElement("span", null, "· ", Math.floor(n.totalMin / 60) ? `${Math.floor(n.totalMin / 60)}h ` : "", n.totalMin % 60, "m")), n.topStage && React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      marginTop: 1,
      fontWeight: 400
    }
  }, "Mostly ", n.topStage.name)), React.createElement("span", {
    className: "duo-label",
    style: {
      flexShrink: 0,
      color: n.isPast ? "var(--ink-3)" : "var(--acc-ink)"
    }
  }, n.isPast ? "Done" : n.isLive ? "Tonight" : "Upcoming"), React.createElement("svg", {
    "aria-hidden": "true",
    width: "12",
    height: "12",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--ink-3)",
    strokeWidth: "2.2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: {
      flexShrink: 0
    }
  }, React.createElement("path", {
    d: "M9 18 L15 12 L9 6"
  }))))), view === "records" && React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 8
    }
  }, records.length === 0 ? React.createElement("div", {
    className: "duo-card",
    style: {
      padding: "18px 16px",
      textAlign: "center"
    }
  }, React.createElement("div", {
    className: "duo-headline",
    style: {
      marginBottom: 4
    }
  }, "No records yet"), React.createElement("div", {
    className: "duo-body-s duo-ink2"
  }, "Save sets to unlock superlatives.")) : records.map((r, i) => React.createElement("div", {
    key: i,
    className: "duo-card",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "12px 16px",
      minHeight: 52
    }
  }, React.createElement("div", {
    className: "duo-label duo-ink3",
    style: {
      width: 118,
      flexShrink: 0
    }
  }, r.label), React.createElement("div", {
    className: "duo-body-s duo-name",
    style: {
      flex: 1,
      minWidth: 0,
      color: "var(--ink)"
    }
  }, r.value)))));
}
var MOMENTS_KEY = "plursky_moments_v1";
function _readMoments() {
  try {
    return JSON.parse(localStorage.getItem(MOMENTS_KEY) || "{}");
  } catch {
    return {};
  }
}
var _momentSyncTimer = null;
function _writeMoments(all) {
  localStorage.setItem(MOMENTS_KEY, JSON.stringify(all));
  try {
    if (typeof _scanDiagLog === "function") _scanDiagLog("write", all, new Error().stack);
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent("plursky-moments-change"));
  } catch {}
  try {
    clearTimeout(_momentSyncTimer);
    _momentSyncTimer = setTimeout(() => {
      try {
        window.sbPushMoments?.()?.catch?.(() => {});
      } catch {}
    }, 2500);
  } catch {}
}
function _countMoments() {
  var all = _activeMoments(_readMoments());
  return Object.values(all).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
}
function _activeMoments(all) {
  var cur = window.FESTIVAL_CONFIG?.id;
  if (!cur) return all || {};
  var last = null;
  try {
    last = localStorage.getItem("plursky_last_festival_id");
  } catch {}
  var out = {};
  for (var night of Object.keys(all || {})) {
    var arr = all[night];
    if (!Array.isArray(arr)) continue;
    var kept = arr.filter(m => m && (m.festivalId ? m.festivalId === cur : !last || last === cur));
    if (kept.length) out[night] = kept;
  }
  return out;
}
var _memDbP = null;
function _openMemDB() {
  if (_memDbP) return _memDbP;
  _memDbP = new Promise((resolve, reject) => {
    var req = indexedDB.open("plursky_memories", 1);
    req.onupgradeneeded = e => {
      var db = e.target.result;
      if (!db.objectStoreNames.contains("photos")) {
        db.createObjectStore("photos", {
          keyPath: "id"
        });
      }
    };
    req.onsuccess = e => resolve(e.target.result);
    req.onerror = e => reject(e.target.error);
  });
  return _memDbP;
}
async function _putPhoto(id, blob) {
  var db = await _openMemDB();
  return new Promise((resolve, reject) => {
    var tx = db.transaction("photos", "readwrite");
    tx.objectStore("photos").put({
      id,
      blob,
      createdAt: Date.now()
    });
    tx.oncomplete = () => resolve();
    tx.onerror = e => reject(e.target.error);
  });
}
async function _getPhoto(id) {
  var db = await _openMemDB();
  return new Promise((resolve, reject) => {
    var tx = db.transaction("photos", "readonly");
    var r = tx.objectStore("photos").get(id);
    r.onsuccess = () => resolve(r.result?.blob || null);
    r.onerror = e => reject(e.target.error);
  });
}
async function _allPhotoKeys() {
  var db = await _openMemDB();
  return new Promise(resolve => {
    try {
      var tx = db.transaction("photos", "readonly");
      var r = tx.objectStore("photos").getAllKeys();
      r.onsuccess = () => resolve(Array.isArray(r.result) ? r.result : []);
      r.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}
async function _deletePhoto(id) {
  var db = await _openMemDB();
  return new Promise((resolve, reject) => {
    var tx = db.transaction("photos", "readwrite");
    tx.objectStore("photos").delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = e => reject(e.target.error);
  });
}
function _compressMomentImage(file) {
  return new Promise((resolve, reject) => {
    var reader = new FileReader();
    reader.onload = e => {
      var img = new Image();
      img.onload = () => {
        var maxEdge = 720;
        var scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
        var w = Math.round(img.width * scale);
        var h = Math.round(img.height * scale);
        var canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        canvas.toBlob(blob => {
          if (blob) resolve(blob);else reject(new Error("blob conversion failed"));
        }, "image/jpeg", 0.78);
      };
      img.onerror = () => reject(new Error("image load failed"));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error("file read failed"));
    reader.readAsDataURL(file);
  });
}
var _MAX_VIDEO_BYTES = 200 * 1024 * 1024;
function _videoDuration(blob) {
  return new Promise(resolve => {
    try {
      var url = URL.createObjectURL(blob);
      var v = document.createElement("video");
      v.preload = "metadata";
      var done = d => {
        try {
          URL.revokeObjectURL(url);
        } catch {}
        resolve(Number.isFinite(d) && d > 0 ? d : null);
      };
      v.onloadedmetadata = () => done(v.duration);
      v.onerror = () => done(null);
      v.src = url;
      setTimeout(() => done(null), 8000);
    } catch {
      resolve(null);
    }
  });
}
var _POSTER_MAX_EDGE = 640;
var _POSTER_TIMEOUT_MS = 8000;
var _BLACK_MAX_LUMA = 40;
function _frameState(v) {
  try {
    var c = document.createElement("canvas");
    c.width = c.height = 24;
    var g = c.getContext("2d");
    g.drawImage(v, 0, 0, 24, 24);
    var d = g.getImageData(0, 0, 24, 24).data;
    var painted = false;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      painted = true;
      if (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] > _BLACK_MAX_LUMA) return "ok";
    }
    return painted ? "black" : "unpainted";
  } catch {
    return "ok";
  }
}
var _POSTER_PAINT_RETRIES = 6,
  _POSTER_PAINT_WAIT_MS = 50;
function _videoPosterBlob(blob) {
  return new Promise(resolve => {
    var url = null,
      v = null,
      settled = false,
      timer = null;
    var done = out => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        if (v) {
          v.removeAttribute("src");
          v.load();
        }
      } catch {}
      try {
        if (url) URL.revokeObjectURL(url);
      } catch {}
      resolve(out);
    };
    timer = setTimeout(() => done(null), _POSTER_TIMEOUT_MS);
    try {
      url = URL.createObjectURL(blob);
      v = document.createElement("video");
      v.preload = "auto";
      v.muted = true;
      v.setAttribute("muted", "");
      v.playsInline = true;
      v.setAttribute("playsinline", "");
      var draw = () => {
        try {
          var w0 = v.videoWidth,
            h0 = v.videoHeight;
          if (!w0 || !h0) return done(null);
          var scale = Math.min(1, _POSTER_MAX_EDGE / Math.max(w0, h0));
          var c = document.createElement("canvas");
          c.width = Math.round(w0 * scale);
          c.height = Math.round(h0 * scale);
          c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
          c.toBlob(b => done(b || null), "image/jpeg", 0.75);
        } catch {
          done(null);
        }
      };
      var times = [],
        at = 0;
      var seek = () => {
        try {
          v.currentTime = times[at];
        } catch {
          draw();
        }
      };
      v.onloadedmetadata = () => {
        var dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 4;
        times = [Math.min(0.6, Math.max(0.05, dur * 0.1)), dur * 0.25, dur * 0.5, dur * 0.75].filter((t, i, a) => t < dur && (i === 0 || t > a[i - 1] + 0.05));
        if (v.readyState >= 2) seek();else v.onloadeddata = seek;
      };
      var judge = tries => {
        if (settled) return;
        var st = _frameState(v);
        if (st === "unpainted" && tries < _POSTER_PAINT_RETRIES) return setTimeout(() => judge(tries + 1), _POSTER_PAINT_WAIT_MS);
        if (st === "ok") return draw();
        if (++at < times.length) return seek();
        done(null);
      };
      v.onseeked = () => judge(0);
      v.onerror = () => done(null);
      v.src = url;
    } catch {
      done(null);
    }
  });
}
async function _processMomentMedia(file) {
  if (/^image\//.test(file.type)) {
    return {
      blob: await _compressMomentImage(file),
      kind: "image"
    };
  }
  if (/^video\//.test(file.type)) {
    if (file.size > _MAX_VIDEO_BYTES) {
      throw new Error(`Video too large (${Math.round(file.size / 1048576)} MB > 200 MB cap)`);
    }
    var duration = await _videoDuration(file);
    var poster = await _videoPosterBlob(file);
    return {
      blob: file,
      kind: "video",
      duration,
      poster
    };
  }
  throw new Error("Unsupported file type: " + file.type);
}
function _metaFromFile(file, exifMeta) {
  var out = {
    date: exifMeta?.date || null,
    lat: exifMeta?.lat ?? null,
    lng: exifMeta?.lng ?? null,
    takenAtSource: exifMeta?.timestampSource || (exifMeta?.date ? /^video\//.test(file?.type || "") ? "video" : "exif" : "none"),
    locationSource: exifMeta?.locationSource || (exifMeta?.lat != null && exifMeta?.lng != null ? /^video\//.test(file?.type || "") ? "video-gps" : "exif-gps" : "none")
  };
  if (!out.date) {
    var fileDate = _parseFilenameDate(file?.name);
    if (fileDate) {
      out.date = fileDate;
      out.takenAtSource = "filename";
    }
  }
  if (!out.date && file?.lastModified) {
    var ageMs = Date.now() - file.lastModified;
    if (ageMs >= 30 * 1000) {
      var d = new Date(file.lastModified);
      var _fileDate = {
        yr: d.getFullYear(),
        mo: d.getMonth() + 1,
        dy: d.getDate(),
        hh: d.getHours(),
        mm: d.getMinutes(),
        ss: d.getSeconds()
      };
      if (_someFestivalClaimsCaptureTime(_fileDate)) {
        out.date = _fileDate;
        out.takenAtSource = "file-lastModified";
      }
    }
  }
  if (out.date && file?.lastModified) {
    var capMs = new Date(out.date.yr, out.date.mo - 1, out.date.dy, out.date.hh, out.date.mm, out.date.ss || 0).getTime();
    var deltaMs = Math.abs(capMs - file.lastModified);
    if (isFinite(deltaMs) && deltaMs <= _DATE_UNVERIFIED_WINDOW_MS) {
      out.dateUnverified = true;
      out.dateUnverifiedDeltaS = Math.round(deltaMs / 1000);
    }
  }
  return out;
}
function _momentTakenAtToDateParts(takenAt) {
  var m = String(takenAt || "").match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return {
    yr: +m[1],
    mo: +m[2],
    dy: +m[3],
    hh: +m[4],
    mm: +m[5],
    ss: +(m[6] || 0)
  };
}
function _momentDatePartsToTakenAt(date) {
  if (!date) return null;
  return `${date.yr}-${String(date.mo).padStart(2, "0")}-${String(date.dy).padStart(2, "0")} ${String(date.hh).padStart(2, "0")}:${String(date.mm).padStart(2, "0")}`;
}
function _mediaFingerprintParts(fp) {
  var parts = String(fp || "").split("_");
  if (parts.length < 3) return null;
  var size = parts[1];
  var basename = parts.slice(2).join("_").toLowerCase();
  if (!/^\d+$/.test(size) || !basename) return null;
  return {
    size,
    basename
  };
}
function _fingerprintContentKey(fp) {
  var m = /^([0-9a-z]+)_(\d+)_/.exec(String(fp || ""));
  return m ? `${m[1]}_${m[2]}` : null;
}
async function _blobSha256Hex(blob) {
  var subtle = typeof crypto !== "undefined" ? crypto.subtle : null;
  if (!subtle || !blob) return null;
  var d = await subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, "0")).join("");
}
async function _blobsEqual(a, b) {
  if (!a || !b || a.size !== b.size) return false;
  var step = 4 * 1048576;
  for (var o = 0; o < a.size; o += step) {
    var [x, y] = await Promise.all([a.slice(o, o + step).arrayBuffer(), b.slice(o, o + step).arrayBuffer()]);
    var u = new Uint8Array(x),
      v = new Uint8Array(y);
    if (u.length !== v.length) return false;
    for (var i = 0; i < u.length; i++) if (u[i] !== v[i]) return false;
  }
  return true;
}
async function _confirmSameMedia(m, file, fileSha) {
  try {
    if (m?._contentSha256 && fileSha) return m._contentSha256 === fileSha;
    var stored = m?.photoId ? await _getPhoto(m.photoId) : null;
    if (!stored) return false;
    if (await _blobsEqual(stored, file)) return true;
    if (!/^image\//.test(file?.type || "")) return false;
    return await _blobsEqual(stored, await _compressMomentImage(file));
  } catch {
    return false;
  }
}
function _findArchivedVideoMomentForFingerprint(fp) {
  var cur = window.FESTIVAL_CONFIG?.id;
  if (!cur || !fp) return null;
  var target = _mediaFingerprintParts(fp);
  if (!target) return null;
  try {
    var archive = JSON.parse(localStorage.getItem("plursky_festival_archive_v1") || "{}");
    var archivedMoments = archive?.[cur]?.moments || {};
    var matches = [];
    for (var arr of Object.values(archivedMoments)) {
      if (!Array.isArray(arr)) continue;
      for (var m of arr) {
        if (!m || m.kind !== "video" || !m.takenAt) continue;
        var parts = _mediaFingerprintParts(m._fingerprint);
        if (parts && parts.size === target.size && parts.basename === target.basename) matches.push(m);
      }
    }
    return matches.length === 1 ? matches[0] : null;
  } catch {
    return null;
  }
}
function _recoverVideoMetaFromArchive(file, fp, meta) {
  if (!/^video\//.test(file?.type || "")) return null;
  var archiveMoment = _findArchivedVideoMomentForFingerprint(fp);
  var recoveredDate = _momentTakenAtToDateParts(archiveMoment?.takenAt);
  if (!archiveMoment || !recoveredDate) return null;
  var captureTimeIsClaimed = meta?.date || meta?.rawUtcMs != null ? _someFestivalClaimsCaptureTime(meta.date, meta.rawUtcMs) : false;
  if (captureTimeIsClaimed && meta?.takenAtSource !== "file-lastModified" && meta?.takenAtSource !== "none") return null;
  return {
    meta: {
      ...(meta || {}),
      date: recoveredDate,
      takenAtSource: "archive-recovered"
    },
    moment: archiveMoment
  };
}
function _fmtMomentTime(ts) {
  var d = new Date(ts);
  var h = d.getHours();
  var m = d.getMinutes();
  var ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m.toString().padStart(2, "0")} ${ampm}`;
}
var _POSTER_PREFIX = "ps_";
function _posterKey(momentId) {
  return _POSTER_PREFIX + momentId;
}
var _posterTried = new Set();
var _posterPatchQueue = new Map();
var _posterPatchTimer = null;
function _queuePosterPatch(momentId, posterId) {
  _posterPatchQueue.set(momentId, posterId);
  clearTimeout(_posterPatchTimer);
  _posterPatchTimer = setTimeout(() => {
    var q = _posterPatchQueue;
    _posterPatchQueue = new Map();
    try {
      var all = _readMoments();
      var changed = false;
      for (var night of Object.keys(all)) {
        var arr = Array.isArray(all[night]) ? all[night] : [];
        all[night] = arr.map(m => {
          var pid = m && q.get(m.id);
          if (!pid || m.posterId === pid) return m;
          changed = true;
          return {
            ...m,
            posterId: pid
          };
        });
      }
      if (changed) _writeMoments(all);
    } catch {}
  }, 1500);
}
var _posterSweepDone = false;
async function _sweepOrphanPosters() {
  if (_posterSweepDone) return 0;
  _posterSweepDone = true;
  try {
    var keys = (await _allPhotoKeys()).filter(k => typeof k === "string" && k.startsWith(_POSTER_PREFIX));
    if (!keys.length) return 0;
    for (var i = 0; i < localStorage.length; i++) if (/^plursky_aside_v1~.*~plursky_moments_v1~$/.test(localStorage.key(i))) return 0;
    var live = new Set();
    var all = _readMoments();
    for (var night of Object.keys(all)) {
      for (var m of all[night] || []) if (m && m.id) live.add(_posterKey(m.id));
    }
    var freed = 0;
    for (var k of keys) {
      if (live.has(k)) continue;
      try {
        await _deletePhoto(k);
        freed++;
      } catch {}
    }
    return freed;
  } catch {
    return 0;
  }
}
var _MEDIA_NONE = "none",
  _MEDIA_LOADING = "loading",
  _MEDIA_READY = "ready";
var _MEDIA_UNAVAILABLE = "unavailable",
  _MEDIA_OFFLINE = "offline",
  _MEDIA_ERROR = "error";
function useMomentMedia(photoId, enabled = true) {
  var [st, setSt] = React.useState(() => ({
    url: null,
    status: photoId && enabled ? _MEDIA_LOADING : _MEDIA_NONE
  }));
  var [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    if (!photoId || !enabled) {
      setSt({
        url: null,
        status: _MEDIA_NONE
      });
      return;
    }
    var cancelled = false;
    var objectUrl = null;
    setSt(s => s.status === _MEDIA_LOADING && !s.url ? s : {
      url: null,
      status: _MEDIA_LOADING
    });
    var settle = next => {
      if (!cancelled) setSt(next);
    };
    _getPhoto(photoId).then(async blob => {
      if (cancelled) return;
      if (!blob) {
        var announceOffline = () => {
          try {
            window.dispatchEvent(new CustomEvent("plursky-media-offline"));
          } catch {}
        };
        if (typeof window.sbDownloadMomentMedia !== "function") {
          var _st = typeof navigator !== "undefined" && navigator.onLine === false ? _MEDIA_OFFLINE : _MEDIA_UNAVAILABLE;
          if (_st === _MEDIA_OFFLINE) announceOffline();
          settle({
            url: null,
            status: _st
          });
          return;
        }
        var cloud = null;
        try {
          cloud = await window.sbDownloadMomentMedia(photoId);
        } catch {
          announceOffline();
          settle({
            url: null,
            status: _MEDIA_OFFLINE
          });
          return;
        }
        if (cancelled) return;
        if (!cloud) {
          settle({
            url: null,
            status: _MEDIA_UNAVAILABLE
          });
          return;
        }
        try {
          await _putPhoto(photoId, cloud);
        } catch {}
        blob = cloud;
      }
      if (cancelled) return;
      objectUrl = URL.createObjectURL(blob);
      settle({
        url: objectUrl,
        status: _MEDIA_READY
      });
    }).catch(() => settle({
      url: null,
      status: _MEDIA_ERROR
    }));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoId, enabled, attempt]);
  var retry = React.useCallback(() => setAttempt(a => a + 1), []);
  var offline = st.status === _MEDIA_OFFLINE;
  React.useEffect(() => {
    if (!offline) return;
    var back = () => setAttempt(a => a + 1);
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [offline]);
  return {
    url: st.url,
    status: st.status,
    retry
  };
}
function useMomentPhoto(photoId, enabled = true) {
  return useMomentMedia(photoId, enabled).url;
}
var _posterInflight = new Map();
var _posterQueue = [];
var _posterBusy = false,
  _lastScrollAt = 0;
try {
  window.addEventListener("scroll", () => {
    _lastScrollAt = Date.now();
  }, {
    capture: true,
    passive: true
  });
} catch {}
function _posterIdle(fn) {
  return new Promise((resolve, reject) => {
    _posterQueue.push({
      fn,
      resolve,
      reject
    });
    _posterPump();
  });
}
function _posterPump() {
  if (_posterBusy || !_posterQueue.length) return;
  _posterBusy = true;
  var later = () => typeof requestIdleCallback === "function" ? requestIdleCallback(go, {
    timeout: 3000
  }) : setTimeout(go, 250);
  function go() {
    if (Date.now() - _lastScrollAt < 400) {
      later();
      return;
    }
    var job = _posterQueue.shift();
    Promise.resolve().then(job.fn).then(job.resolve, job.reject).finally(() => {
      _posterBusy = false;
      _posterPump();
    });
  }
  later();
}
function _ensurePoster(moment) {
  var id = moment && moment.id;
  if (!id) return Promise.resolve(null);
  if (_posterInflight.has(id)) return _posterInflight.get(id);
  var key = _posterKey(id);
  var job = (async () => {
    var blob = await _getPhoto(key).catch(() => null);
    if (blob) return blob;
    if (_posterTried.has(id)) return null;
    blob = await _posterIdle(async () => {
      var media = moment.photoId ? await _getPhoto(moment.photoId).catch(() => null) : null;
      return media ? _videoPosterBlob(media) : null;
    });
    if (!blob) {
      _posterTried.add(id);
      return null;
    }
    try {
      await _putPhoto(key, blob);
      _queuePosterPatch(id, key);
    } catch {
      return blob;
    }
    return blob;
  })();
  _posterInflight.set(id, job);
  job.catch(() => {}).then(() => _posterInflight.delete(id));
  return job;
}
function useMomentThumb(moment, enabled = true) {
  var isVideo = moment && moment.kind === "video";
  var id = moment && moment.id || null;
  var [posterUrl, setPosterUrl] = React.useState(null);
  var [noPoster, setNoPoster] = React.useState(false);
  React.useEffect(() => {
    if (!enabled || !isVideo || !id) {
      setPosterUrl(null);
      setNoPoster(false);
      return;
    }
    var dead = false,
      objUrl = null;
    _ensurePoster(moment).then(blob => {
      if (dead) return;
      if (!blob) {
        setNoPoster(true);
        return;
      }
      objUrl = URL.createObjectURL(blob);
      setPosterUrl(objUrl);
    }).catch(() => {
      if (!dead) setNoPoster(true);
    });
    return () => {
      dead = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [enabled, isVideo, id]);
  var photo = useMomentMedia(!isVideo ? moment && moment.photoId || null : null, enabled);
  var status = !enabled || !moment || !moment.photoId ? _MEDIA_NONE : isVideo ? posterUrl ? _MEDIA_READY : noPoster ? _MEDIA_UNAVAILABLE : _MEDIA_LOADING : photo.status;
  return {
    url: posterUrl || photo.url,
    isPoster: !!posterUrl,
    noPoster: isVideo && noPoster && !posterUrl,
    status,
    retry: photo.retry
  };
}
function _ThumbMedia({
  moment,
  thumb,
  showLength = true
}) {
  var fill = {
    width: "100%",
    height: "100%",
    display: "block"
  };
  var termBox = React.useRef(null),
    termWord = React.useRef(null);
  var termStatus = thumb && !thumb.url ? thumb.status : null;
  React.useLayoutEffect(() => {
    var box = termBox.current,
      word = termWord.current;
    if (!box || !word) return;
    var glyph = box.firstChild;
    var fit = () => {
      word.style.letterSpacing = "";
      word.style.display = "";
      var bs = getComputedStyle(box);
      var roomW = box.clientWidth - (parseFloat(bs.paddingLeft) || 0) - (parseFloat(bs.paddingRight) || 0);
      var roomH = box.clientHeight - (parseFloat(bs.paddingTop) || 0) - (parseFloat(bs.paddingBottom) || 0);
      var fits = () => word.scrollWidth <= roomW && (glyph ? glyph.offsetHeight : 0) + 2 + word.offsetHeight <= roomH;
      if (fits()) return;
      word.style.letterSpacing = "0";
      if (fits()) return;
      word.style.display = "none";
    };
    fit();
    if (typeof ResizeObserver !== "function") return;
    var ro = new ResizeObserver(fit);
    ro.observe(box);
    if (glyph) ro.observe(glyph);
    return () => ro.disconnect();
  }, [termStatus]);
  var label = _momentMediaLabel(moment);
  if (thumb && thumb.url) return React.createElement("img", {
    src: thumb.url,
    alt: label,
    loading: "lazy",
    decoding: "async",
    style: {
      ...fill,
      objectFit: "cover"
    }
  });
  if (moment && moment.kind === "video" && thumb && thumb.noPoster) {
    return React.createElement("div", {
      role: "img",
      "aria-label": label,
      style: {
        ...fill,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        paddingBottom: 6,
        boxSizing: "border-box",
        background: "var(--paper-3)",
        color: "var(--text-2)"
      }
    }, showLength && React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 0.8,
        fontWeight: 700
      }
    }, moment.duration ? _fmtClock(moment.duration) : "VIDEO"));
  }
  var st = thumb && thumb.status;
  if (st === _MEDIA_UNAVAILABLE || st === _MEDIA_OFFLINE || st === _MEDIA_ERROR) {
    var copy = st === _MEDIA_OFFLINE ? {
      glyph: "☁",
      line: "Offline"
    } : st === _MEDIA_ERROR ? {
      glyph: "!",
      line: "Error"
    } : {
      glyph: "✕",
      line: "Missing"
    };
    return React.createElement("div", {
      ref: termBox,
      role: "img",
      "aria-label": `${label} — ${st === _MEDIA_OFFLINE ? "unavailable offline, retry when connected" : st === _MEDIA_ERROR ? "could not be read" : "media unavailable"}`,
      style: {
        ...fill,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        boxSizing: "border-box",
        padding: "4px 2px",
        overflow: "hidden",
        background: "var(--paper-3)",
        color: "var(--text-2)",
        textAlign: "center"
      }
    }, React.createElement("span", {
      "aria-hidden": "true",
      style: {
        fontSize: 13,
        lineHeight: 1
      }
    }, copy.glyph), React.createElement("span", {
      ref: termWord,
      className: "mono",
      style: {
        fontSize: 8,
        lineHeight: 1.2,
        letterSpacing: 0.6,
        fontWeight: 700,
        whiteSpace: "nowrap"
      }
    }, copy.line));
  }
  return React.createElement("div", {
    className: "skel",
    style: fill
  });
}
function _momentMediaLabel(m) {
  if (!m) return "";
  var fid = m.festivalId || window.FESTIVAL_CONFIG && window.FESTIVAL_CONFIG.id;
  var a = m.artistId ? _artistsForFestival(fid).find(x => x.id === m.artistId) : null;
  var reg = (window.FESTIVALS_REGISTRY || []).find(e => e.config && e.config.id === fid);
  var d = reg && reg.config.dayDates && reg.config.dayDates[m.night];
  return [m.kind === "video" ? "Video" : "Photo", m.kind === "video" && m.duration ? _fmtClock(m.duration) : null, a ? a.name : "Untagged", d ? d.name : m.night ? `Night ${m.night}` : null].filter(Boolean).join(", ");
}
var _stopLivePlayer = null;
function useSolePlayer(live, stop) {
  var stopRef = React.useRef(stop);
  stopRef.current = stop;
  React.useEffect(() => {
    if (!live) return;
    var mine = () => stopRef.current();
    if (_stopLivePlayer) {
      try {
        _stopLivePlayer();
      } catch {}
    }
    _stopLivePlayer = mine;
    return () => {
      if (_stopLivePlayer === mine) _stopLivePlayer = null;
    };
  }, [live]);
}
function _TapToPlayVideo({
  moment,
  height = "min(300px, 40vh)",
  style
}) {
  var [playing, setPlaying] = React.useState(false);
  var [ref, onScreen] = useNearViewport("0px");
  React.useEffect(() => {
    if (!onScreen) setPlaying(false);
  }, [onScreen]);
  useSolePlayer(playing, () => setPlaying(false));
  var thumb = useMomentThumb(moment, !playing);
  var src = useMomentPhoto(playing ? moment.photoId : null);
  return React.createElement("div", {
    ref: ref,
    style: {
      position: "relative",
      width: "100%",
      height,
      borderRadius: 10,
      overflow: "hidden",
      background: "var(--paper)",
      ...style
    }
  }, playing && src ? React.createElement("video", {
    src: src,
    controls: true,
    autoPlay: true,
    playsInline: true,
    onEnded: () => setPlaying(false),
    style: {
      width: "100%",
      height: "100%",
      objectFit: "contain",
      display: "block"
    }
  }) : React.createElement("button", {
    onClick: () => setPlaying(true),
    "aria-label": `Play ${_momentMediaLabel(moment).replace(/^Video/, "video")}`,
    style: {
      width: "100%",
      height: "100%",
      padding: 0,
      border: "none",
      background: "none",
      cursor: "pointer",
      position: "relative",
      display: "block"
    }
  }, React.createElement(_ThumbMedia, {
    moment: moment,
    thumb: thumb,
    showLength: false
  }), React.createElement("span", {
    "aria-hidden": "true",
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      pointerEvents: "none"
    }
  }, React.createElement("span", {
    style: {
      width: 52,
      height: 52,
      borderRadius: 52,
      background: "rgba(var(--shade-rgb),0.5)",
      color: "var(--media-ink)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 19,
      paddingLeft: 3
    }
  }, "▶")), React.createElement(_VideoBadge, {
    seconds: moment.duration,
    style: {
      position: "absolute",
      bottom: 8,
      right: 8
    }
  })));
}
function useNearViewport(rootMargin = "600px 0px") {
  var ref = React.useRef(null);
  var [near, setNear] = React.useState(false);
  React.useEffect(() => {
    var el = ref.current;
    if (!el) return;
    if (!window.IntersectionObserver) {
      setNear(true);
      return;
    }
    var obs = new IntersectionObserver(entries => {
      setNear(entries[entries.length - 1].isIntersecting);
    }, {
      rootMargin
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [rootMargin]);
  return [ref, near];
}
function _onWifi() {
  try {
    var c = navigator.connection;
    if (c && c.type && !["wifi", "ethernet", "unknown"].includes(c.type)) return false;
  } catch {}
  return true;
}
var _BACKUP_SOFT_CAP = 1024 * 1024 * 1024;
var _BACKUP_HARD_CAP = 2 * 1024 * 1024 * 1024;
function _autoBackupOn() {
  try {
    return localStorage.getItem("plursky_autobackup") !== "0";
  } catch {
    return true;
  }
}
function _setAutoBackup(v) {
  try {
    localStorage.setItem("plursky_autobackup", v ? "1" : "0");
  } catch {}
}
function _fmtSize(b) {
  if (!b) return "0 MB";
  var mb = b / 1048576;
  return mb >= 1024 ? (mb / 1024).toFixed(1) + " GB" : Math.max(1, Math.round(mb)) + " MB";
}
function _backedUpBytes(all) {
  var b = 0;
  for (var n of Object.keys(all)) for (var m of all[n] || []) if (m.backedUp) b += m.backedUpBytes || 0;
  return b;
}
async function _backupMyWeekend(onProgress) {
  if (typeof window.sbUploadMomentMedia !== "function") return {
    error: "offline"
  };
  var user = window.sbGetUser ? await window.sbGetUser() : null;
  if (!user) return {
    error: "signin"
  };
  var all = _accountMoments(_readMoments());
  var usedBytes = _backedUpBytes(all);
  var pending = [];
  for (var n of Object.keys(all)) for (var m of all[n] || []) {
    if (m.photoId && !m.backedUp) pending.push(m);
  }
  var done = 0,
    failed = 0,
    capped = false;
  var succeeded = {};
  var gpsHeld = 0;
  for (var _m of pending) {
    if (!_stillTheirs(user.id)) return {
      error: "signin"
    };
    var blob = await _getPhoto(_m.photoId).catch(() => null);
    if (!blob) {
      failed++;
      onProgress?.({
        done,
        failed,
        total: pending.length
      });
      continue;
    }
    if (usedBytes + blob.size > _BACKUP_HARD_CAP) {
      capped = true;
      break;
    }
    if (_m.kind === "video" || /^video\//.test(blob.type || "")) {
      var clean = await _stripVideoGps(blob);
      if (!clean) {
        gpsHeld++;
        onProgress?.({
          done,
          failed,
          total: pending.length
        });
        continue;
      }
      blob = clean.blob;
    }
    var ok = await window.sbUploadMomentMedia(_m.photoId, blob);
    if (ok) {
      succeeded[_m.id] = blob.size;
      usedBytes += blob.size;
      done++;
    } else failed++;
    onProgress?.({
      done,
      failed,
      total: pending.length
    });
  }
  var ids = Object.keys(succeeded);
  if (ids.length) {
    var cur = _readMoments();
    for (var _n of Object.keys(cur)) cur[_n] = (cur[_n] || []).map(x => succeeded[x.id] != null ? {
      ...x,
      backedUp: true,
      backedUpBytes: succeeded[x.id]
    } : x);
    _writeMoments(cur);
  }
  return {
    done,
    failed,
    total: pending.length,
    capped,
    usedBytes,
    gpsHeld
  };
}
function _HomeMemoryThumb({
  moment,
  onClick
}) {
  var thumb = useMomentThumb(moment),
    {
      url
    } = thumb;
  var artist = moment.artistId ? ARTISTS.find(a => a.id === moment.artistId) : null;
  return React.createElement("button", {
    onClick: onClick,
    style: {
      flexShrink: 0,
      width: 96,
      height: 128,
      borderRadius: 14,
      border: "1px solid var(--line)",
      overflow: "hidden",
      position: "relative",
      background: url ? "var(--paper)" : "var(--paper-2)",
      cursor: "pointer",
      padding: 0
    }
  }, React.createElement(_ThumbMedia, {
    moment: moment,
    thumb: thumb,
    showLength: false
  }), moment.kind === "video" && React.createElement(_VideoBadge, {
    seconds: moment.duration,
    style: {
      position: "absolute",
      top: 6,
      right: 6
    }
  }), React.createElement("div", {
    style: {
      position: "absolute",
      bottom: 0,
      left: 0,
      right: 0,
      background: "var(--media-scrim)",
      padding: "20px 8px 8px"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 12,
      lineHeight: "16px",
      color: "var(--media-ink)",
      fontWeight: 600,
      textAlign: "left",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis"
    }
  }, artist ? artist.name : `Night ${moment.night}`)));
}
function _readRecapSeen() {
  try {
    return JSON.parse(localStorage.getItem("plursky_recap_seen_v1") || "{}");
  } catch {
    return {};
  }
}
function _markRecapSeen(night, count) {
  try {
    var m = _readRecapSeen();
    m[night] = count;
    localStorage.setItem("plursky_recap_seen_v1", JSON.stringify(m));
  } catch {}
}
function HomeMemoriesStrip({
  state,
  setState
}) {
  var [rawAll, setAll] = React.useState(() => {
    try {
      return _readMoments();
    } catch {
      return {};
    }
  });
  var all = React.useMemo(() => _activeMoments(rawAll), [rawAll]);
  var [reel, setReel] = React.useState(null);
  React.useEffect(() => {
    var refresh = () => {
      try {
        setAll(_readMoments());
      } catch {}
    };
    window.addEventListener("plursky-moments-change", refresh);
    return () => window.removeEventListener("plursky-moments-change", refresh);
  }, []);
  var recent = React.useMemo(() => {
    var flat = [];
    Object.values(all).forEach(arr => {
      if (Array.isArray(arr)) flat.push(...arr);
    });
    return flat.filter(m => m.photoId).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 10);
  }, [all]);
  var reelData = React.useMemo(() => {
    if (!recent.length) return null;
    var night = recent[0].night || NOW.day || 1;
    var ms = (all[night] || []).filter(m => m.photoId).sort((a, b) => {
      var ta = a.takenAt || "",
        tb = b.takenAt || "";
      if (ta && tb) return ta.localeCompare(tb);
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    var DAYS = window.DAYS || [];
    var dm = DAYS.find(d => d.n === night);
    var label = dm ? dm.label.charAt(0) + dm.label.slice(1).toLowerCase() + " night" : `Night ${night}`;
    return {
      moments: ms,
      label,
      night
    };
  }, [all, recent]);
  var [seen, setSeen] = React.useState(_readRecapSeen);
  var recapReady = React.useMemo(() => {
    if (!reelData || reelData.moments.length < 3) return null;
    if (reelData.moments.length <= (seen[reelData.night] || 0)) return null;
    return reelData;
  }, [reelData, seen]);
  var playRecap = data => {
    _markRecapSeen(data.night, data.moments.length);
    setSeen(_readRecapSeen());
    setReel(data);
  };
  var dismissRecap = () => {
    if (recapReady) {
      _markRecapSeen(recapReady.night, recapReady.moments.length);
      setSeen(_readRecapSeen());
    }
  };
  var HIGHLIGHT_CAP = 6;
  var highlightReel = React.useMemo(() => {
    if (!recapReady) return null;
    var best = recapReady.moments.slice().sort((a, b) => _heroScore(b) - _heroScore(a)).slice(0, HIGHLIGHT_CAP).sort((a, b) => {
      var ta = a.takenAt || "",
        tb = b.takenAt || "";
      return ta && tb ? ta.localeCompare(tb) : (a.createdAt || 0) - (b.createdAt || 0);
    });
    return {
      ...recapReady,
      moments: best
    };
  }, [recapReady]);
  var morningAfter = (() => {
    try {
      var h = parseInt((window.NOW?.time || "").split(":")[0], 10);
      var tonight = window.NOW?.night || window.NOW?.day || 0;
      return h >= 4 && h <= 15 && !!recapReady && recapReady.night < tonight;
    } catch {
      return false;
    }
  })();
  var plusActive = _isPlusSub();
  var weekendReady = plusActive && !!recapReady && recapHookFestivalOver(window.FESTIVAL_CONFIG, Date.now());
  var [winBack, setWinBack] = React.useState(null);
  var [plusOpen, setPlusOpen] = React.useState(false);
  var recapNight = recapReady ? recapReady.night : null;
  React.useEffect(() => {
    if (recapNight == null || plusActive) {
      setWinBack(null);
      return;
    }
    var alive = true;
    _winBackOffer().then(o => {
      var copy = o ? winBackCopy(o) : null;
      if (!alive) return;
      setWinBack(copy);
      if (copy) _plusEvent("plus_winback_view", {
        product_id: o.productId,
        displayed_price: o.offerPrice,
        trigger: "recap"
      });
    }).catch(() => {});
    return () => {
      alive = false;
    };
  }, [recapNight, plusActive]);
  var playHighlights = () => {
    if (!recapReady || !highlightReel) return;
    _markRecapSeen(recapReady.night, recapReady.moments.length);
    setSeen(_readRecapSeen());
    setReel(highlightReel);
  };
  if (recent.length === 0) return null;
  var total = recent.length;
  var go = night => (window._pushNav || (n => setState({
    ...state,
    ...n
  })))({
    tab: "memories",
    memoriesNight: night,
    artist: null
  });
  var canRecap = reelData && reelData.moments.length >= 2;
  return React.createElement("section", {
    "data-animate": true,
    style: {
      margin: "0 -20px 24px"
    }
  }, reel && React.createElement(MemoryReel, {
    moments: reel.moments,
    nightLabel: reel.label,
    night: reel.night,
    festival: window.FESTIVAL_CONFIG?.shortName || window.FESTIVAL_CONFIG?.name || "",
    onClose: () => setReel(null),
    onOpenArtist: id => setState({
      ...state,
      tab: "lineup",
      artist: id
    }),
    onMakeVideo: () => setState({
      ...state,
      tab: "recap",
      artist: null
    })
  }), React.createElement(FieldSectionHeader, {
    title: "Your memories",
    action: React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center"
      }
    }, canRecap && !recapReady && React.createElement("button", {
      onClick: () => playRecap(reelData),
      style: {
        ...fieldIconBtn,
        width: "auto",
        gap: 6,
        padding: "0 10px",
        color: "var(--signal-ink)",
        fontSize: 15,
        fontWeight: 600
      }
    }, React.createElement("svg", {
      "aria-hidden": "true",
      width: "12",
      height: "12",
      viewBox: "0 0 24 24",
      fill: "currentColor"
    }, React.createElement("path", {
      d: "M6 4 L20 12 L6 20 Z"
    })), "Play"), React.createElement("button", {
      onClick: () => go(NOW.day),
      style: {
        ...fieldIconBtn,
        width: "auto",
        padding: "0 4px",
        color: "var(--text-2)",
        fontSize: 15,
        fontWeight: 500
      }
    }, "See all"))
  }), recapReady && (() => {
    var clips = (highlightReel || recapReady).moments;
    var vids = clips.filter(m => m.kind === "video").length;
    return React.createElement("div", {
      style: {
        padding: "4px 20px 12px"
      }
    }, React.createElement("button", {
      onClick: playHighlights,
      style: {
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 0 12px 12px",
        borderRadius: 14,
        cursor: "pointer",
        border: "none",
        textAlign: "left",
        background: "var(--paper-2)",
        color: "var(--ink)"
      }
    }, React.createElement("span", {
      "aria-hidden": "true",
      style: {
        width: 44,
        height: 44,
        flexShrink: 0,
        borderRadius: 22,
        background: "var(--signal)",
        color: "var(--on-signal)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }
    }, React.createElement("svg", {
      width: "16",
      height: "16",
      viewBox: "0 0 24 24",
      fill: "currentColor"
    }, React.createElement("path", {
      d: "M8 5 L19 12 L8 19 Z"
    }))), React.createElement("span", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("span", {
      style: {
        display: "block",
        fontSize: 11,
        lineHeight: "14px",
        fontWeight: 600,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        color: "var(--text-2)"
      }
    }, weekendReady ? "Your weekend is ready" : morningAfter ? "Last night in 15s" : "Recap ready"), React.createElement("span", {
      style: {
        display: "block",
        fontSize: 17,
        lineHeight: "22px",
        fontWeight: 600,
        marginTop: 2
      }
    }, morningAfter ? `Your ${recapReady.label}, recapped` : `Your ${recapReady.label}`), React.createElement("span", {
      style: {
        display: "block",
        fontSize: 13,
        lineHeight: "18px",
        color: "var(--text-2)",
        marginTop: 2
      }
    }, clips.length, " best ", clips.length === 1 ? "clip" : "clips", vids ? ` · ${vids} ${vids === 1 ? "video" : "videos"}` : "")), React.createElement("span", {
      onClick: e => {
        e.stopPropagation();
        dismissRecap();
      },
      role: "button",
      "aria-label": "Dismiss",
      style: {
        width: 44,
        height: 44,
        flexShrink: 0,
        color: "var(--text-2)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }
    }, React.createElement("svg", {
      width: "16",
      height: "16",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2",
      strokeLinecap: "round"
    }, React.createElement("path", {
      d: "M6 6 L18 18 M18 6 L6 18"
    })))), winBack && React.createElement("button", {
      "data-recap-winback": true,
      onClick: () => setPlusOpen(true),
      style: {
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 8,
        minHeight: 44,
        padding: "8px 0 0",
        border: "none",
        background: "none",
        cursor: "pointer",
        textAlign: "left",
        color: "var(--ink)"
      }
    }, React.createElement("span", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("span", {
      style: {
        display: "block",
        fontSize: 15,
        lineHeight: "20px",
        fontWeight: 600
      }
    }, winBack.headline), React.createElement("span", {
      style: {
        display: "block",
        fontSize: 13,
        lineHeight: "18px",
        color: "var(--text-2)",
        marginTop: 2
      }
    }, winBack.line)), React.createElement("svg", {
      "aria-hidden": "true",
      width: "14",
      height: "14",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2",
      strokeLinecap: "round",
      style: {
        flexShrink: 0,
        color: "var(--text-2)"
      }
    }, React.createElement("path", {
      d: "M9 6 L15 12 L9 18"
    }))));
  })(), plusOpen && React.createElement(PlusSheet, {
    feature: "everything in Plursky+",
    onClose: () => setPlusOpen(false)
  }), React.createElement(FieldMediaRow, null, recent.map(m => React.createElement(_HomeMemoryThumb, {
    key: m.id,
    moment: m,
    onClick: () => go(m.night || NOW.day)
  }))));
}
var _setlistCache = {};
var _tracklistKey = (artistName, festId) => `${festId || window.FESTIVAL_CONFIG?.id || "edc-lv-2026"}:${String(artistName || "").toLowerCase().replace(/\W+/g, "_")}`;
function _songFestivalCfg(festId) {
  var cur = window.FESTIVAL_CONFIG || {};
  if (!festId || cur.id === festId) return cur;
  var ds = (window._DATA_SETS || {})[festId];
  return ds && ds.config || cur;
}
function _festWallClockMs(takenAt, cfg) {
  if (typeof takenAt === "number") return takenAt;
  var t = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(takenAt || "");
  if (!t) return NaN;
  var naive = Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4], +t[5], +(t[6] || 0));
  if (cfg && cfg.tz && typeof _utcOffsetMs === "function") {
    try {
      var ms = naive;
      for (var i = 0; i < 2; i++) ms = naive - _utcOffsetMs(cfg.tz, ms);
      return ms;
    } catch {}
  }
  if (cfg && typeof cfg.utcOffsetHours === "number") return naive - cfg.utcOffsetHours * 3600000;
  return Date.parse(String(takenAt).replace(" ", "T"));
}
var _songConfidenceLabel = c => c === "exact" ? "EXACT" : c === "synced" ? "SYNCED" : c === "likely" ? "LIKELY" : "~EST";
async function _getSupabaseTracklist(artistName, festId) {
  try {
    festId = festId || window.FESTIVAL_CONFIG?.id || "edc-lv-2026";
    var url = `https://pzoijbqsbbwyuyjinjtj.supabase.co/rest/v1/tracklists?artist_name=eq.${encodeURIComponent(artistName)}&festival_id=eq.${encodeURIComponent(festId)}&select=tracks,source,source_url`;
    var res = await fetch(url, {
      headers: {
        "apikey": window.SUPABASE_ANON || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB6b2lqYnFzYmJ3eXV5amluanRqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MTU3NzkwNDUsImV4cCI6MjAzMTM1NTA0NX0.aYMVriNmLAlkCN4DI1HGrj7VH9MNUxbYg8I1kpGl3Ow",
        "Accept": "application/json"
      }
    });
    if (!res.ok) return null;
    var rows = await res.json();
    if (!rows?.length || !rows[0].tracks?.length) return null;
    return {
      source: rows[0].source || "1001tracklists",
      tracks: rows[0].tracks,
      url: rows[0].source_url
    };
  } catch {
    return null;
  }
}
function _festivalLocalities(cfg) {
  var out = new Set();
  var loc = String(cfg.location || "");
  if (loc.includes("·")) out.add(loc.split("·").pop().split(",")[0].trim().toLowerCase());
  String(cfg.venue?.address || "").split(",").slice(1).map(x => x.trim().toLowerCase()).filter(x => x && !/\d/.test(x)).forEach(x => out.add(x));
  out.delete("");
  return out;
}
function _setlistIsEdition(sl, cfg) {
  var d = /^(\d{2})-(\d{2})-(\d{4})$/.exec(sl?.eventDate || "");
  if (!d || !Object.values(cfg.dayDates || {}).some(x => x.y === +d[3] && x.m === +d[2] - 1 && x.d === +d[1])) return false;
  var word = (hay, n) => new RegExp(`(^|\\W)${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|\\W)`).test(hay);
  var venue = (sl.venue?.name || "").toLowerCase();
  var named = [cfg.locationShort, cfg.venue?.name].map(s => String(s || "").trim().toLowerCase()).filter(s => s.length >= 3).some(n => word(venue, n));
  var city = String(sl.venue?.city?.name || "").trim().toLowerCase();
  return named && city.length >= 3 && _festivalLocalities(cfg).has(city);
}
async function _getSetlistFmData(artistName, festId) {
  try {
    var cfg = _songFestivalCfg(festId);
    if (!cfg || festId && cfg.id !== festId) return null;
    var setlists = await window.fetchSetlists?.(artistName);
    if (!setlists?.length) return null;
    var target = setlists.find(sl => _setlistIsEdition(sl, cfg));
    if (!target) return null;
    var songs = (target.sets?.set || []).flatMap(s => (s.song || []).map(song => song.name)).filter(Boolean);
    if (!songs.length) return null;
    return {
      source: "setlist.fm",
      songs,
      venue: target.venue?.name
    };
  } catch {
    return null;
  }
}
async function _getTracklistForArtist(artistName, festId) {
  var fid = festId || window.FESTIVAL_CONFIG?.id || "edc-lv-2026";
  var key = _tracklistKey(artistName, fid);
  if (_setlistCache[key]) return _setlistCache[key];
  var tl = await _getSupabaseTracklist(artistName, fid);
  if (tl) {
    _setlistCache[key] = tl;
    return tl;
  }
  var sl = await _getSetlistFmData(artistName, fid);
  if (sl) {
    _setlistCache[key] = sl;
    return sl;
  }
  _setlistCache[key] = null;
  return null;
}
function _matchSongAtTime(artist, trackData, photoTakenAt, festId) {
  if (!photoTakenAt || !artist || !trackData) return null;
  var CFG = _songFestivalCfg(festId);
  var dm = CFG.dayDates?.[artist.day];
  if (!dm) return null;
  var setStartMs = _wallMs(dm, artist.start, CFG.tz);
  if (setStartMs == null) return null;
  var photoMs = _festWallClockMs(photoTakenAt, CFG);
  if (isNaN(photoMs)) return null;
  var elapsedMs = photoMs - setStartMs;
  var clockApplies = !!(CFG.setClocks?.[artist.id] && CFG.setClocks[artist.id].tracklistUrl === trackData.url);
  if (elapsedMs < 0 && !clockApplies) return null;
  if (trackData.source === "1001tracklists" && trackData.tracks?.length) {
    var tracks = trackData.tracks;
    var cueAt = ms => {
      var i = 0;
      for (var k = 0; k < tracks.length; k++) {
        if (tracks[k].timeMs <= ms) i = k;else break;
      }
      return i;
    };
    var show = t => t.artist ? `${t.artist} — ${t.title}` : t.title;
    var clock = CFG.setClocks?.[artist.id];
    if (clock && clock.tracklistUrl && clock.tracklistUrl === trackData.url && typeof clock.wallZeroMs === "number") {
      var pos = photoMs - clock.wallZeroMs;
      var last = tracks[tracks.length - 1].timeMs;
      var end = Math.min(last + 8 * 60000, clock.recordingMs || Infinity);
      if (pos >= 0 && pos >= tracks[0].timeMs && pos < end) {
        var i = cueAt(pos);
        var nearCue = [tracks[i], tracks[i + 1]].some(t => t && Math.abs(t.timeMs - pos) < 15000);
        return {
          song: show(tracks[i]),
          source: "1001tracklists",
          confidence: nearCue ? "likely" : "synced",
          url: trackData.url,
          posMs: pos
        };
      }
    }
    if (elapsedMs < 0) return null;
    return {
      song: show(tracks[cueAt(elapsedMs)]),
      source: "1001tracklists",
      confidence: "likely",
      url: trackData.url
    };
  }
  if (elapsedMs < 0) return null;
  if (trackData.source === "setlist.fm" && trackData.songs?.length) {
    var setEndMs = _wallMs(dm, artist.end, CFG.tz);
    if (setEndMs == null) return null;
    var setDuration = setEndMs - setStartMs;
    if (setDuration <= 0 || elapsedMs > setDuration) return null;
    var idx = Math.min(Math.floor(elapsedMs / setDuration * trackData.songs.length), trackData.songs.length - 1);
    return {
      song: trackData.songs[idx],
      source: "setlist.fm",
      confidence: "estimated"
    };
  }
  return null;
}
function useSetlistSong(artist, takenAt, festId) {
  var [result, setResult] = React.useState(null);
  React.useEffect(() => {
    if (!artist || !takenAt) return;
    var cancelled = false;
    _getTracklistForArtist(artist.name, festId).then(data => {
      if (cancelled || !data) return;
      var r = _matchSongAtTime(artist, data, takenAt, festId);
      if (r) setResult(r);
    });
    return () => {
      cancelled = true;
    };
  }, [artist?.id, takenAt, festId]);
  return result;
}
var _DATE_UNVERIFIED_WINDOW_MS = 2 * 60 * 1000;
var _TAG_SOURCE_LABEL = {
  exif: {
    text: "AUTO · EXIF",
    tone: "ok"
  },
  filetime: {
    text: "AUTO · FILE TIME",
    tone: "ok"
  },
  "exif-night-only": {
    text: "EXIF NIGHT · PICK A SET",
    tone: "warn"
  },
  "filetime-night-only": {
    text: "FILE TIME · PICK A SET",
    tone: "warn"
  },
  off_stage: {
    text: "📍 BETWEEN SETS",
    tone: "info"
  },
  off_venue: {
    text: "📍 AWAY FROM THE FESTIVAL",
    tone: "info"
  },
  "stage-neighbor": {
    text: "NEARBY SET · VERIFY",
    tone: "warn"
  },
  fallback: {
    text: "FALLBACK · RETAG",
    tone: "warn"
  },
  "song-recovered": {
    text: "RECOVERED · SONG",
    tone: "ok"
  },
  manual: {
    text: "MANUAL",
    tone: "ok"
  },
  "video-metadata": {
    text: "AUTO · VIDEO TIME",
    tone: "ok"
  },
  "video-night-only": {
    text: "VIDEO NIGHT · PICK A SET",
    tone: "warn"
  },
  "archive-recovered": {
    text: "RECOVERED · ARCHIVE",
    tone: "ok"
  },
  photokit: {
    text: "AUTO · PHOTO LIBRARY",
    tone: "ok"
  },
  "photokit-night-only": {
    text: "LIBRARY NIGHT · PICK A SET",
    tone: "warn"
  },
  unknown: {
    text: "MARKED UNKNOWN",
    tone: "info"
  },
  "live-gps-schedule": {
    text: "LIVE · GPS + SCHEDULE",
    tone: "ok"
  },
  "live-schedule-only": {
    text: "LIVE · SCHEDULE ONLY",
    tone: "ok"
  },
  "live-manual": {
    text: "LIVE · YOU PICKED",
    tone: "ok"
  },
  "live-manual-or-unresolved": {
    text: "LIVE · PICK A SET",
    tone: "warn"
  }
};
function _momentCaptureMs(m) {
  if (m.takenAt) {
    var t = Date.parse(m.takenAt.replace(" ", "T"));
    if (!isNaN(t)) return t;
  }
  return m.createdAt || 0;
}
function _siblingSuggestionFor(moment, allMoments) {
  if (moment.artistId) return null;
  var nightMoments = allMoments[moment.night] || [];
  var myTime = _momentCaptureMs(moment);
  if (!myTime) return null;
  var WINDOW_MS = 30 * 60 * 1000;
  var counts = new Map();
  for (var m of nightMoments) {
    if (!m.artistId || m.id === moment.id) continue;
    var theirTime = _momentCaptureMs(m);
    if (!theirTime) continue;
    if (Math.abs(theirTime - myTime) > WINDOW_MS) continue;
    counts.set(m.artistId, (counts.get(m.artistId) || 0) + 1);
  }
  if (counts.size === 0) return null;
  var bestId = null,
    bestCount = 0;
  for (var [id, n] of counts) {
    if (n > bestCount) {
      bestId = id;
      bestCount = n;
    }
  }
  return {
    artistId: bestId,
    count: bestCount
  };
}
function BulkRetagRow({
  moments,
  savedNightArtists,
  onUpdate
}) {
  var [confirmId, setConfirmId] = React.useState(null);
  var apply = artistId => {
    try {
      window.plurskyHaptic?.("MEDIUM");
    } catch {}
    for (var m of moments) {
      onUpdate?.(m, {
        artistId,
        tagSource: "manual",
        autoTagged: false
      });
    }
    setConfirmId(null);
  };
  return React.createElement("div", {
    style: {
      margin: "8px 0 10px",
      padding: "9px 10px",
      background: "var(--paper-2)",
      border: "1px dashed var(--line-2)",
      borderRadius: "var(--rad-sm)"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--ink-2)",
      fontWeight: 700,
      marginBottom: 6
    }
  }, "⚡ BULK · TAG ALL ", moments.length, " AS"), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      flexWrap: "wrap"
    }
  }, savedNightArtists.slice().sort((a, b) => (a.start || "").localeCompare(b.start || "")).map(a => {
    var stage = STAGES.find(s => s.id === a.stage);
    var isConfirming = confirmId === a.id;
    return React.createElement("button", {
      key: a.id,
      onClick: () => isConfirming ? apply(a.id) : setConfirmId(a.id),
      className: "mono",
      style: {
        padding: "5px 10px",
        borderRadius: 999,
        background: isConfirming ? "var(--signal)" : "var(--paper-2)",
        color: isConfirming ? "var(--on-signal)" : "var(--ink)",
        border: isConfirming ? "none" : "1px solid var(--line-2)",
        fontSize: 9,
        letterSpacing: 1,
        fontWeight: 700,
        cursor: "pointer",
        whiteSpace: "nowrap"
      }
    }, isConfirming ? `TAP AGAIN TO TAG ${moments.length}` : a.name.toUpperCase());
  }), confirmId && React.createElement("button", {
    onClick: () => setConfirmId(null),
    className: "mono",
    style: {
      background: "transparent",
      border: "none",
      color: "var(--ink-2)",
      cursor: "pointer",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      padding: "5px 8px"
    }
  }, "CANCEL")));
}
function _blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    var fr = new FileReader();
    fr.onload = () => {
      var s = String(fr.result);
      var i = s.indexOf(",");
      resolve(i >= 0 ? s.slice(i + 1) : s);
    };
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
}
var _SONG_FAIL_TEXT = {
  "no-match": "No match — try a louder clip",
  "missing-file": "This clip’s file isn’t on this phone",
  "unavailable": "Song ID isn’t available here",
  "no-audio": "This clip has no sound to match",
  "audio-failed": "Couldn’t read this clip’s sound",
  "service-error": "Shazam couldn’t be reached — try again",
  "timeout": "Shazam took too long — try again",
  "too-large": "This clip is too long to check here",
  "recognizer-error": "Song ID hit an unexpected error — try again later"
};
var _SONG_NATIVE_REASON = {
  "missing-file": "missing-file",
  "no-audio": "no-audio",
  "audio-failed": "audio-failed",
  "service-error": "service-error",
  "timeout": "timeout",
  "no-match": "no-match",
  "busy": "service-error",
  "no-audio-track-or-reader": "no-audio",
  "no-pcm-appended": "audio-failed",
  "match-timeout": "timeout",
  "did-not-find": "no-match",
  "empty-match": "no-match"
};
var _SONG_BLOB_MAX_BYTES = 60 * 1024 * 1024;
var _SONG_CALL_TIMEOUT_MS = 30000;
function _songFail(reason) {
  return {
    matched: false,
    reason: _SONG_FAIL_TEXT[reason] ? reason : "recognizer-error"
  };
}
async function _songCall(run, rejectReason) {
  var timer;
  try {
    var r = await Promise.race([Promise.resolve().then(run), new Promise(res => {
      timer = setTimeout(() => res({
        __timeout: true
      }), _SONG_CALL_TIMEOUT_MS);
    })]);
    if (r?.__timeout) return _songFail("timeout");
    if (r?.matched && r.title) return {
      matched: true,
      title: r.title,
      artist: r.artist || "",
      source: "video-shazam"
    };
    var code = r && typeof r === "object" && r.matched === false && r.debug && typeof r.debug.reason === "string" ? r.debug.reason : null;
    return _songFail(code && Object.prototype.hasOwnProperty.call(_SONG_NATIVE_REASON, code) && _SONG_NATIVE_REASON[code] || "recognizer-error");
  } catch (e) {
    var msg = String(e?.message || e || "");
    return _songFail(/missing file path|no such file|not found|doesn.t exist/i.test(msg) ? "missing-file" : rejectReason);
  } finally {
    clearTimeout(timer);
  }
}
async function identifySongFromVideo(moment, onProgress) {
  if (!moment?.photoId || moment.kind !== "video") return _songFail("missing-file");
  var SP = window.ShazamPlugin;
  if (!(window.Capacitor?.isNativePlatform?.() && SP && (SP.identifyFile || SP.identifyBase64))) return _songFail("unavailable");
  onProgress?.("listening");
  if (moment.nativePath && SP.identifyFile) {
    onProgress?.("matching");
    var r = await _songCall(() => SP.identifyFile({
      path: moment.nativePath
    }), "missing-file");
    if (r.reason !== "missing-file") return r;
  }
  if (!SP.identifyBase64) return _songFail("missing-file");
  var blob = await _getPhoto(moment.photoId).catch(() => null);
  if (!blob || !blob.size) return _songFail("missing-file");
  if (blob.size > _SONG_BLOB_MAX_BYTES) return _songFail("too-large");
  var base64;
  try {
    base64 = await _blobToBase64(blob);
  } catch {
    return _songFail("audio-failed");
  }
  var ext = (blob.type || "").includes("quicktime") ? "mov" : "mp4";
  onProgress?.("matching");
  return _songCall(() => SP.identifyBase64({
    data: base64,
    ext
  }), "audio-failed");
}
function _soleSlotForArtist(artistId) {
  if (!artistId) return null;
  var all = typeof ARTISTS !== "undefined" ? ARTISTS : window.ARTISTS || [];
  var slots = all.filter(a => a.id === artistId);
  return slots.length === 1 ? slots[0] : null;
}
function _lineupArtistsFromShazam(shazamArtist) {
  if (!shazamArtist) return [];
  var norm = String(shazamArtist).toLowerCase().trim();
  var all = typeof ARTISTS !== "undefined" ? ARTISTS : window.ARTISTS || [];
  var seen = new Set(),
    out = [];
  for (var a of all) {
    var an = String(a.name || "").toLowerCase();
    if (!an) continue;
    if (an === norm || an.includes(norm) || norm.includes(_b2bParts(an)[0] || an)) {
      if (seen.has(a.id)) continue;
      seen.add(a.id);
      out.push(a);
    }
  }
  return out;
}
function _slotsForShazamArtist(shazamArtist) {
  var out = [];
  var _loop2 = function (a) {
    var all = typeof ARTISTS !== "undefined" ? ARTISTS : window.ARTISTS || [];
    for (var slot of all.filter(x => x.id === a.id)) out.push(slot);
  };
  for (var a of _lineupArtistsFromShazam(shazamArtist)) {
    _loop2(a);
  }
  return out;
}
function _songRecoveryFor(moment, matchedArtist, shazamArtistRaw) {
  if (!moment || !matchedArtist) return null;
  if (!moment.dateUnverified && moment.tagSource !== "fallback") return null;
  var slots = shazamArtistRaw ? _slotsForShazamArtist(shazamArtistRaw) : _soleSlotForArtist(matchedArtist.id) ? [_soleSlotForArtist(matchedArtist.id)] : [];
  if (slots.length !== 1) return null;
  var slot = slots[0];
  if (!slot || slot.day == null) return null;
  if (String(slot.day) === String(moment.night) && moment.artistId === slot.id) return null;
  var name = (typeof ARTISTS !== "undefined" ? ARTISTS : window.ARTISTS || []).find(a => a.id === slot.id)?.name || matchedArtist.name;
  return {
    artistId: slot.id,
    night: slot.day,
    stage: slot.stage,
    name
  };
}
function _lineupArtistFromShazam(shazamArtist) {
  if (!shazamArtist) return null;
  var norm = shazamArtist.toLowerCase().trim();
  return ARTISTS.find(a => {
    var an = a.name.toLowerCase();
    return an === norm || an.includes(norm) || norm.includes(_b2bParts(an)[0] || an);
  }) || null;
}
function _FavStar({
  favorite,
  onToggle,
  tone
}) {
  var dark = tone === "dark";
  return React.createElement("button", {
    onClick: e => {
      e.stopPropagation();
      try {
        window.plurskyHaptic?.(favorite ? "LIGHT" : "MEDIUM");
      } catch {}
      onToggle?.(!favorite);
    },
    "aria-label": favorite ? "Remove from favorites" : "Mark as favorite",
    "aria-pressed": favorite,
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      border: "none",
      cursor: "pointer",
      lineHeight: 1,
      background: dark ? "rgba(var(--ink-rgb),0.14)" : "transparent",
      width: dark ? 36 : "auto",
      height: dark ? 36 : "auto",
      borderRadius: dark ? 36 : 999,
      padding: dark ? 0 : "3px 5px",
      fontSize: dark ? 17 : 13,
      color: favorite ? "var(--signal-ink)" : dark ? "rgba(var(--ink-rgb),0.7)" : "var(--muted)",
      transition: "color .15s ease, transform .15s ease",
      transform: favorite ? "scale(1.06)" : "scale(1)"
    }
  }, favorite ? "★" : "☆");
}
function _FavBadge({
  style
}) {
  return React.createElement("span", {
    "aria-hidden": "true",
    style: {
      position: "absolute",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      width: 20,
      height: 20,
      borderRadius: 20,
      fontSize: 11,
      lineHeight: 1,
      background: "rgba(var(--shade-rgb),0.5)",
      color: "var(--signal-ink)",
      textShadow: "0 1px 2px rgba(var(--shade-rgb),0.5)",
      pointerEvents: "none",
      ...style
    }
  }, "★");
}
function MomentLightbox({
  moments,
  index,
  onClose,
  onIndexChange,
  onArtistClick,
  onUpdate,
  onRecoverNight,
  onDelete,
  showNight = false
}) {
  var m = moments[index];
  var photoUrl = useMomentPhoto(m?.photoId);
  var mf = _momentFestival(m);
  var artist = m?.artistId ? mf.artists.find(a => a.id === m.artistId) || null : null;
  var stage = artist ? mf.stages.find(s => s.id === artist.stage) || null : null;
  var estimatedSong = useSetlistSong(artist, m?.takenAt);
  var song = m?.confirmedSong ? {
    song: m.confirmedSong
  } : estimatedSong;
  var touch = React.useRef({
    x: 0
  });
  var [idState, setIdState] = React.useState("idle");
  var [idFail, setIdFail] = React.useState(null);
  var [mismatch, setMismatch] = React.useState(null);
  var [recovery, setRecovery] = React.useState(null);
  var [sharing, setSharing] = React.useState(false);
  var [retagging, setRetagging] = React.useState(false);
  var [retagQuery, setRetagQuery] = React.useState("");
  var [confirmDelete, setConfirmDelete] = React.useState(false);
  React.useEffect(() => {
    setIdState("idle");
    setMismatch(null);
    setRecovery(null);
    setRetagging(false);
    setRetagQuery("");
    setConfirmDelete(false);
  }, [index]);
  var retagOptions = React.useMemo(() => _retagOptionsFor(m, retagQuery), [m, retagQuery]);
  var runIdentify = async () => {
    setIdState("listening");
    var result = await identifySongFromVideo(m, p => setIdState(p));
    if (!result?.matched) {
      setIdFail(result?.reason || "no-match");
      setIdState("fail");
      setTimeout(() => setIdState("idle"), 4000);
      return;
    }
    setIdState("done");
    var confirmed = result.artist ? `${result.artist} — ${result.title}` : result.title;
    onUpdate?.(m, {
      confirmedSong: confirmed,
      confirmedTitle: result.title,
      confirmedArtist: result.artist || "",
      songSource: "video-shazam"
    });
    var matchedArtist = _lineupArtistFromShazam(result.artist);
    var creditIsAmbiguous = _lineupArtistsFromShazam(result.artist).length > 1;
    if (matchedArtist && !creditIsAmbiguous && matchedArtist.id !== m.artistId && matchedArtist.day === m.night) {
      setMismatch(matchedArtist);
    } else if (matchedArtist && onRecoverNight) {
      var rec = _songRecoveryFor(m, matchedArtist, result.artist);
      if (rec) setRecovery(rec);
    }
    var heardId = matchedArtist?.id || m.artistId;
    if (heardId && m.night != null && typeof markAttended === "function") {
      try {
        markAttended(m.night, heardId, "shazam");
      } catch {}
    }
    try {
      window.plurskyHaptic?.("MEDIUM");
    } catch {}
  };
  useEscapeToClose(onClose);
  React.useEffect(() => {
    var onKey = e => {
      if (e.key === "ArrowRight" && index < moments.length - 1) onIndexChange(index + 1);
      if (e.key === "ArrowLeft" && index > 0) onIndexChange(index - 1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, moments.length]);
  if (!m) return null;
  var prettyTime = (() => {
    if (!m.takenAt) return null;
    var hit = /^\d{4}-\d{2}-\d{2} (\d{1,2}):(\d{2})/.exec(String(m.takenAt));
    if (!hit) return null;
    var h = +hit[1],
      mm = +hit[2];
    var ap = h >= 12 ? "PM" : "AM";
    var h12 = h % 12 || 12;
    return `${h12}:${String(mm).padStart(2, "0")} ${ap}`;
  })();
  var onTouchStart = e => {
    touch.current.x = e.touches[0].clientX;
  };
  var onTouchEnd = e => {
    var dx = e.changedTouches[0].clientX - touch.current.x;
    if (dx < -50 && index < moments.length - 1) onIndexChange(index + 1);
    if (dx > 50 && index > 0) onIndexChange(index - 1);
  };
  return React.createElement("div", {
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 200,
      background: "var(--paper)",
      display: "flex",
      flexDirection: "column",
      animation: "fadeIn .2s",
      paddingTop: "env(safe-area-inset-top, 0px)"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "12px 16px",
      flexShrink: 0
    }
  }, React.createElement("button", {
    onClick: onClose,
    "aria-label": "Close",
    style: {
      width: 36,
      height: 36,
      borderRadius: 36,
      border: "none",
      background: "rgba(var(--ink-rgb),0.14)",
      color: "var(--ink)",
      fontSize: 18,
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, "✕"), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12
    }
  }, React.createElement("span", {
    className: "duo-label",
    style: {
      color: "var(--text-2)"
    }
  }, index + 1, " / ", moments.length), onUpdate && React.createElement(_FavStar, {
    favorite: !!m.favorite,
    tone: "dark",
    onToggle: v => onUpdate(m, {
      favorite: v
    })
  }))), React.createElement("div", {
    onTouchStart: onTouchStart,
    onTouchEnd: onTouchEnd,
    style: {
      flex: 1,
      position: "relative",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden"
    }
  }, photoUrl ? m.kind === "video" ? React.createElement(_LightboxVideo, {
    key: m.id,
    src: photoUrl
  }) : React.createElement("img", {
    src: photoUrl,
    alt: "",
    style: {
      maxWidth: "100%",
      maxHeight: "100%",
      objectFit: "contain"
    }
  }) : React.createElement("div", {
    className: "skel-dark",
    style: {
      width: "80%",
      height: "60%",
      borderRadius: 12
    }
  }), index > 0 && React.createElement("button", {
    onClick: () => onIndexChange(index - 1),
    "aria-label": "Previous",
    style: {
      position: "absolute",
      left: 10,
      top: "50%",
      transform: "translateY(-50%)",
      width: 40,
      height: 40,
      borderRadius: 40,
      zIndex: 3,
      background: "rgba(var(--ink-rgb),0.16)",
      backdropFilter: "blur(6px)",
      WebkitBackdropFilter: "blur(6px)",
      border: "none",
      cursor: "pointer",
      color: "var(--ink)",
      fontSize: 22,
      lineHeight: 1,
      paddingBottom: 3,
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, "‹"), index < moments.length - 1 && React.createElement("button", {
    onClick: () => onIndexChange(index + 1),
    "aria-label": "Next",
    style: {
      position: "absolute",
      right: 10,
      top: "50%",
      transform: "translateY(-50%)",
      width: 40,
      height: 40,
      borderRadius: 40,
      zIndex: 3,
      background: "rgba(var(--ink-rgb),0.16)",
      backdropFilter: "blur(6px)",
      WebkitBackdropFilter: "blur(6px)",
      border: "none",
      cursor: "pointer",
      color: "var(--ink)",
      fontSize: 22,
      lineHeight: 1,
      paddingBottom: 3,
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, "›")), React.createElement("div", {
    style: {
      padding: "16px 20px calc(20px + env(safe-area-inset-bottom, 0px))",
      flexShrink: 0
    }
  }, artist ? React.createElement("button", {
    onClick: () => {
      onArtistClick?.(artist.id);
      onClose();
    },
    style: {
      background: "transparent",
      border: "none",
      padding: 0,
      textAlign: "left",
      cursor: "pointer",
      display: "block"
    }
  }, React.createElement("div", {
    className: "duo-title duo-name",
    style: {
      color: "var(--ink)",
      marginBottom: 4
    }
  }, artist.name)) : React.createElement("div", {
    className: "duo-headline",
    style: {
      color: "var(--text-3)",
      fontStyle: "italic",
      marginBottom: 6
    }
  }, "Untagged moment"), song?.song && React.createElement("div", {
    className: "duo-body-s",
    style: {
      color: "var(--acc-ink)",
      fontWeight: 650,
      marginBottom: 4
    }
  }, "♫ ", song.song, m.confirmedSong && React.createElement("span", {
    style: {
      color: "var(--ink-2)",
      fontWeight: 400,
      marginLeft: 6
    }
  }, "· Shazamed")), React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      fontWeight: 400
    }
  }, [showNight ? _momentNightName(m, mf.cfg) : null, stage?.name, prettyTime, m.location?.label].filter(Boolean).join(" · ")), m.kind === "video" && !m.confirmedSong && React.createElement("button", {
    onClick: runIdentify,
    disabled: idState !== "idle" && idState !== "fail",
    style: {
      marginTop: 12,
      padding: "12px 16px",
      borderRadius: "var(--rad-md)",
      width: "100%",
      minHeight: 56,
      background: idState === "fail" ? "var(--s3)" : "var(--acc)",
      border: "none",
      color: idState === "fail" ? "var(--ink)" : "var(--on-acc)",
      boxShadow: idState === "fail" ? "none" : "var(--glow)",
      font: "650 15px/1.3 var(--f-ui)",
      textAlign: "left",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      opacity: idState !== "idle" && idState !== "fail" ? 0.85 : 1
    }
  }, React.createElement("span", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 9
    }
  }, React.createElement("span", {
    style: {
      fontSize: 18,
      lineHeight: 1
    }
  }, idState === "listening" ? "●" : "🎵"), React.createElement("span", {
    style: {
      textAlign: "left"
    }
  }, React.createElement("span", {
    style: {
      display: "block"
    }
  }, idState === "idle" ? "Shazam this video" : idState === "listening" ? "Listening to your video…" : idState === "matching" ? "Matching with Shazam…" : idState === "fail" ? _SONG_FAIL_TEXT[idFail] || _SONG_FAIL_TEXT["no-match"] : "Identified"), React.createElement("span", {
    style: {
      display: "block",
      marginTop: 2,
      fontSize: 13,
      fontWeight: 400,
      opacity: 1
    }
  }, "Proves the song from the clip’s audio"))), React.createElement("span", {
    style: {
      fontSize: 18
    }
  }, "→")), React.createElement("button", {
    onClick: () => setRetagging(r => !r),
    className: "duo-link",
    style: {
      marginTop: 2,
      padding: 0,
      textAlign: "left",
      fontSize: 15
    }
  }, retagging ? "Cancel" : artist ? "Wrong act? Fix it" : "Tag this moment"), retagging && React.createElement("input", {
    type: "search",
    value: retagQuery,
    onChange: e => setRetagQuery(e.target.value),
    placeholder: `Search ${mf.cfg?.shortName || mf.cfg?.name || "this festival"}'s lineup`,
    "aria-label": `Search ${mf.cfg?.shortName || mf.cfg?.name || "this festival"}'s lineup`,
    autoComplete: "off",
    autoCorrect: "off",
    autoCapitalize: "none",
    spellCheck: false,
    "data-retag-search": "",
    style: {
      marginTop: 8,
      width: "100%",
      boxSizing: "border-box",
      minHeight: 44,
      padding: "0 12px",
      borderRadius: "var(--rad-sm)",
      border: "1px solid rgba(var(--ink-rgb),0.24)",
      background: "rgba(var(--ink-rgb),0.06)",
      color: "var(--ink)",
      fontSize: 16,
      fontFamily: "inherit"
    }
  }), retagging && retagQuery.trim() && !retagOptions.length && React.createElement("div", {
    style: {
      marginTop: 6,
      fontSize: 13,
      color: "var(--text-2)"
    }
  }, "No act matches “", retagQuery.trim(), "”."), retagging && React.createElement("div", {
    className: "no-scrollbar",
    style: {
      marginTop: 8,
      maxHeight: 176,
      overflowY: "auto",
      display: "flex",
      flexDirection: "column",
      gap: 6
    }
  }, retagOptions.map(a => {
    var st = mf.stages.find(s => s.id === a.stage);
    var on = a.id === m.artistId;
    return React.createElement("button", {
      key: a.id,
      onClick: () => {
        onUpdate?.(m, _retagPatch({
          artistId: a.id
        }));
        setRetagging(false);
        try {
          window.plurskyHaptic?.("LIGHT");
        } catch {}
      },
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "8px 10px",
        borderRadius: "var(--rad-sm)",
        background: on ? "rgba(var(--ink-rgb),0.18)" : "rgba(var(--ink-rgb),0.06)",
        border: `1px solid ${on ? "var(--ink)" : "rgba(var(--ink-rgb),0.14)"}`,
        cursor: "pointer",
        textAlign: "left"
      }
    }, React.createElement("span", {
      style: {
        width: 8,
        height: 8,
        borderRadius: 8,
        background: st?.color || "var(--paper-3)",
        flexShrink: 0
      }
    }), React.createElement("span", {
      style: {
        flex: 1,
        minWidth: 0,
        color: "var(--ink)",
        fontSize: 13,
        fontWeight: 600,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis"
      }
    }, a.name), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 0.6,
        color: "var(--text-3)",
        flexShrink: 0
      }
    }, st?.short || "", " · ", window.fmt12?.(a.start) || a.start));
  })), React.createElement("button", {
    onClick: async () => {
      if (sharing) return;
      setSharing(true);
      try {
        window.plurskyHaptic?.("LIGHT");
      } catch {}
      var fcfg = _momentFestival(m).cfg || {};
      var res = await _shareMoment(m, {
        artistName: artist?.name,
        songLabel: song?.song || null,
        stageColor: stage?.color,
        subLabel: [stage?.name, prettyTime].filter(Boolean).join(" · "),
        timeLabel: prettyTime,
        festival: fcfg.shortName || fcfg.name
      }).catch(() => ({
        ok: false,
        reason: "encode_fail"
      }));
      setSharing(false);
      var why = _shareMomentFailText(res);
      if (why) window.plurskyToast?.(why, {
        error: true
      });
    },
    disabled: sharing,
    style: {
      marginTop: 14,
      minHeight: 48,
      padding: "0 16px",
      borderRadius: "var(--rad-md)",
      width: "100%",
      background: "var(--signal)",
      color: "var(--on-signal)",
      border: "none",
      fontSize: 15,
      lineHeight: "20px",
      fontWeight: 600,
      cursor: "pointer",
      fontFamily: "inherit",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
      opacity: sharing ? 0.6 : 1
    }
  }, sharing ? "Preparing…" : "Share this moment"), onDelete && React.createElement("button", {
    onClick: () => {
      if (!confirmDelete) {
        setConfirmDelete(true);
        return;
      }
      setConfirmDelete(false);
      onDelete(m);
    },
    style: {
      marginTop: 8,
      minHeight: 44,
      padding: "0 16px",
      borderRadius: "var(--rad-md)",
      width: "100%",
      background: confirmDelete ? "rgba(var(--warn-rgb, 220,38,38),0.16)" : "transparent",
      color: confirmDelete ? "var(--warn)" : "rgba(var(--ink-rgb),0.7)",
      border: "none",
      fontSize: 15,
      lineHeight: "20px",
      fontWeight: 600,
      cursor: "pointer",
      fontFamily: "inherit"
    }
  }, confirmDelete ? "Tap again to delete from Plursky" : "Delete this moment"), mismatch && React.createElement("button", {
    onClick: () => {
      onUpdate?.(m, {
        artistId: mismatch.id,
        tagSource: "video-shazam",
        autoTagged: false
      });
      setMismatch(null);
    },
    style: {
      marginTop: 8,
      padding: "10px 12px",
      borderRadius: "var(--rad-sm)",
      width: "100%",
      background: "rgba(var(--signal-rgb),0.15)",
      border: "1px solid rgba(var(--signal-rgb),0.45)",
      color: "var(--signal-ink)",
      cursor: "pointer",
      textAlign: "left"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      marginBottom: 2
    }
  }, "AUDIO SAYS ", mismatch.name.toUpperCase()), React.createElement("div", {
    style: {
      fontSize: 12,
      lineHeight: 1.4
    }
  }, "This video's song is ", mismatch.name, "'s — retag this moment to them? (You were probably at ", STAGES.find(s => s.id === mismatch.stage)?.name || "their stage", ".)")), recovery && React.createElement("button", {
    onClick: () => {
      onRecoverNight?.(m, recovery);
      setRecovery(null);
    },
    style: {
      marginTop: 8,
      padding: "10px 12px",
      borderRadius: "var(--rad-sm)",
      width: "100%",
      background: "rgba(var(--signal-rgb),0.15)",
      border: "1px solid rgba(var(--signal-rgb),0.45)",
      color: "var(--ink)",
      cursor: "pointer",
      textAlign: "left"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      marginBottom: 2
    }
  }, "RECOVER FROM SONG · NIGHT ", recovery.night), React.createElement("div", {
    style: {
      fontSize: 12,
      lineHeight: 1.4
    }
  }, "This clip's date was unverified, but its song is ", recovery.name, "'s and they played once — night ", recovery.night, STAGES.find(s => s.id === recovery.stage)?.name ? ` at ${STAGES.find(s => s.id === recovery.stage)?.name}` : "", ". File it there?")), moments.length > 1 && React.createElement("div", {
    className: "no-scrollbar",
    style: {
      display: "flex",
      gap: 5,
      overflowX: "auto",
      marginTop: 14,
      scrollbarWidth: "none"
    }
  }, moments.map((mm, i) => React.createElement(_LightboxThumb, {
    key: mm.id,
    moment: mm,
    active: i === index,
    onClick: () => onIndexChange(i)
  })))));
}
function _fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  var m = Math.floor(sec / 60),
    s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
function _VideoBadge({
  seconds,
  style
}) {
  return React.createElement("span", {
    className: "mono",
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 3,
      background: "var(--media-badge)",
      color: "var(--media-ink)",
      fontSize: 11,
      lineHeight: "14px",
      fontWeight: 600,
      padding: "2px 7px",
      borderRadius: 999,
      pointerEvents: "none",
      ...style
    }
  }, React.createElement("span", {
    style: {
      fontSize: 8
    }
  }, "▶"), seconds ? _fmtClock(seconds) : "VIDEO");
}
function _LightboxVideo({
  src
}) {
  var ref = React.useRef(null);
  var [playing, setPlaying] = React.useState(false);
  var [cur, setCur] = React.useState(0);
  var [dur, setDur] = React.useState(0);
  var [muted, setMuted] = React.useState(() => {
    try {
      return localStorage.getItem("plursky_lb_muted_v1") === "1";
    } catch {
      return false;
    }
  });
  var [flash, setFlash] = React.useState(false);
  React.useEffect(() => {
    if (ref.current) ref.current.muted = muted;
  }, [muted]);
  useSolePlayer(playing, () => {
    try {
      ref.current && ref.current.pause();
    } catch {}
  });
  var toggle = () => {
    var v = ref.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});else v.pause();
    setFlash(true);
    setTimeout(() => setFlash(false), 450);
    try {
      window.plurskyHaptic?.("LIGHT");
    } catch {}
  };
  var seek = e => {
    var v = ref.current;
    if (!v || !dur) return;
    var rect = e.currentTarget.getBoundingClientRect();
    var cx = e.touches ? e.touches[0].clientX : e.clientX;
    v.currentTime = Math.max(0, Math.min(1, (cx - rect.left) / rect.width)) * dur;
  };
  var pct = dur ? cur / dur * 100 : 0;
  var stop = e => e.stopPropagation();
  return React.createElement("div", {
    style: {
      position: "relative",
      width: "100%",
      height: "100%",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, React.createElement("video", {
    ref: ref,
    src: src,
    autoPlay: true,
    playsInline: true,
    muted: muted,
    onClick: toggle,
    onTimeUpdate: () => {
      var v = ref.current;
      if (v) setCur(v.currentTime);
    },
    onLoadedMetadata: () => {
      var v = ref.current;
      if (v) setDur(v.duration || 0);
    },
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    style: {
      maxWidth: "100%",
      maxHeight: "100%",
      display: "block"
    }
  }), (!playing || flash) && React.createElement("div", {
    style: {
      position: "absolute",
      pointerEvents: "none",
      width: 66,
      height: 66,
      borderRadius: 66,
      background: "rgba(var(--shade-rgb),0.5)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--media-ink)",
      fontSize: 26,
      paddingLeft: playing ? 0 : 4,
      transition: "opacity .2s",
      opacity: 1
    }
  }, playing ? "❚❚" : "▶"), React.createElement("button", {
    onClick: e => {
      stop(e);
      setMuted(mm => {
        var nx = !mm;
        try {
          localStorage.setItem("plursky_lb_muted_v1", nx ? "1" : "0");
        } catch {}
        return nx;
      });
    },
    "aria-label": muted ? "Unmute" : "Mute",
    style: {
      position: "absolute",
      top: 12,
      right: 12,
      width: 38,
      height: 38,
      borderRadius: 38,
      background: "rgba(var(--shade-rgb),0.5)",
      border: "none",
      color: "var(--media-ink)",
      fontSize: 15,
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, muted ? "🔇" : "🔊"), React.createElement("div", {
    onClick: stop,
    onTouchStart: stop,
    onTouchEnd: stop,
    style: {
      position: "absolute",
      left: 14,
      right: 14,
      bottom: 12
    }
  }, React.createElement("div", {
    onClick: seek,
    onTouchMove: seek,
    onTouchStart: seek,
    style: {
      height: 5,
      borderRadius: 5,
      background: "rgba(var(--ink-rgb),0.28)",
      position: "relative",
      cursor: "pointer"
    }
  }, React.createElement("div", {
    style: {
      position: "absolute",
      left: 0,
      top: 0,
      bottom: 0,
      width: `${pct}%`,
      background: "var(--ink)",
      borderRadius: 5
    }
  }), React.createElement("div", {
    style: {
      position: "absolute",
      left: `${pct}%`,
      top: "50%",
      transform: "translate(-50%,-50%)",
      width: 12,
      height: 12,
      borderRadius: 12,
      background: "var(--ink)",
      boxShadow: "0 1px 3px rgba(var(--shade-rgb),0.5)"
    }
  })), React.createElement("div", {
    className: "mono",
    style: {
      display: "flex",
      justifyContent: "space-between",
      marginTop: 5,
      fontSize: 8,
      letterSpacing: 1,
      color: "var(--text-2)",
      fontWeight: 700
    }
  }, React.createElement("span", null, _fmtClock(cur)), React.createElement("span", null, _fmtClock(dur)))));
}
function _imgFromBlob(blob) {
  return new Promise((resolve, reject) => {
    var url = URL.createObjectURL(blob);
    var img = new Image();
    img.onload = () => resolve({
      img,
      revoke: () => {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      }
    });
    img.onerror = () => {
      try {
        URL.revokeObjectURL(url);
      } catch {}
      reject(new Error("img"));
    };
    img.src = url;
  });
}
function _drawCover(ctx, src, dx, dy, dw, dh, face = null) {
  var sW = src.width || src.videoWidth,
    sH = src.height || src.videoHeight;
  if (!sW || !sH) return;
  var ir = sW / sH,
    r = dw / dh;
  var sw, sh, sx, sy;
  if (ir > r) {
    sh = sH;
    sw = sh * r;
    sx = (sW - sw) / 2;
    sy = 0;
  } else {
    sw = sW;
    sh = sw / r;
    sx = 0;
    sy = (sH - sh) / 2;
  }
  if (face) {
    sx = Math.min(sW - sw, Math.max(0, (face[0] + face[2] / 2) * sW - sw / 2));
    sy = Math.min(sH - sh, Math.max(0, (face[1] + face[3] / 2) * sH - sh * 0.38));
  }
  ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
}
var _SHARE_PREP_MS = 8000;
async function _shareMomentSource(moment) {
  if (moment.kind === "video") {
    var frame = await _getPhoto(_posterKey(moment.id)).catch(() => null);
    if (!frame) {
      var clip = moment.photoId ? await _getPhoto(moment.photoId).catch(() => null) : null;
      if (!clip) return {
        reason: "no_photo"
      };
      frame = await _videoPosterBlob(clip);
    }
    if (!frame) return {
      source: null
    };
    try {
      var r = await _imgFromBlob(frame);
      return {
        source: r.img,
        revoke: r.revoke
      };
    } catch {
      return {
        source: null
      };
    }
  }
  var blob = moment.photoId ? await _getPhoto(moment.photoId).catch(() => null) : null;
  if (!blob) return {
    reason: "no_photo"
  };
  try {
    var _r = await _imgFromBlob(blob);
    return {
      source: _r.img,
      revoke: _r.revoke
    };
  } catch {
    return {
      source: null
    };
  }
}
async function _shareMoment(moment, meta, {
  prepMs = _SHARE_PREP_MS
} = {}) {
  var fname = `plursky-${(meta.artistName || "moment").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
  var timer = null;
  var deadline = Date.now() + prepMs;
  var timeout = new Promise(res => {
    timer = setTimeout(() => res({
      reason: "timeout"
    }), prepMs);
  });
  var prep = _renderMomentShareCard(moment, meta).catch(() => ({
    reason: "encode_fail"
  }));
  var ready = await Promise.race([prep, timeout]);
  clearTimeout(timer);
  if (!ready || ready.reason) return {
    ok: false,
    reason: ready && ready.reason || "encode_fail"
  };
  return _shareBlobAsImage(ready.png, {
    filename: fname,
    title: meta.artistName ? `${meta.artistName} — Plursky` : "Plursky",
    deadline
  });
}
function _shareMomentFailText(res) {
  if (!res) return "Couldn't share this moment. Try again.";
  if (res.ok) {
    var native = !!window.Capacitor?.isNativePlatform?.();
    return res.mode === "download" && native ? "Couldn't open the share sheet. Try again." : null;
  }
  if (res.reason === "no_photo") return "This moment's photo or clip isn't on this phone.";
  if (res.reason === "timeout") return "The share card took too long to make. Try again.";
  return "Couldn't make the share card. Try again.";
}
async function _renderMomentShareCard(moment, meta) {
  var got = await _shareMomentSource(moment);
  if (got.reason) return got;
  var source = got.source,
    revoke = got.revoke || null;
  try {
    await (document.fonts?.ready || Promise.resolve());
  } catch {}
  var W = 1080,
    H = 1920,
    HERO = 1320;
  var cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  var ctx = cv.getContext("2d");
  ctx.fillStyle = "#0d0a08";
  ctx.fillRect(0, 0, W, H);
  if (source) _drawCover(ctx, source, 0, 0, W, HERO);else {
    ctx.fillStyle = "#1a120d";
    ctx.fillRect(0, 0, W, HERO);
  }
  if (revoke) revoke();
  var g = ctx.createLinearGradient(0, HERO - 360, 0, HERO);
  g.addColorStop(0, "rgba(13,10,8,0)");
  g.addColorStop(1, "#0d0a08");
  ctx.fillStyle = g;
  ctx.fillRect(0, HERO - 360, W, 360);
  var accent = meta.stageColor || "#e85d2e";
  var y = HERO + 30;
  ctx.textAlign = "left";
  if (meta.timeLabel) {
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = '700 30px "Geist Mono", monospace';
    ctx.fillText(meta.timeLabel.toUpperCase(), 80, y);
    y += 70;
  }
  ctx.fillStyle = "#fff";
  ctx.font = '92px "Instrument Serif", serif';
  var name = meta.artistName || "A moment";
  if (ctx.measureText(name).width > W - 160) {
    while (ctx.measureText(name + "…").width > W - 160 && name.length) name = name.slice(0, -1);
    name += "…";
  }
  ctx.fillText(name, 80, y + 70);
  y += 130;
  if (meta.songLabel) {
    ctx.fillStyle = accent;
    ctx.font = '700 34px "Geist Mono", monospace';
    var s = "♫ " + meta.songLabel;
    if (ctx.measureText(s).width > W - 160) {
      while (ctx.measureText(s + "…").width > W - 160 && s.length) s = s.slice(0, -1);
      s += "…";
    }
    ctx.fillText(s, 80, y);
    y += 56;
  }
  if (meta.subLabel) {
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = '600 26px "Geist Mono", monospace';
    ctx.fillText(meta.subLabel.toUpperCase(), 80, y);
  }
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff";
  ctx.font = '800 40px "Geist Mono", monospace';
  ctx.fillText("PLURSKY", 80, H - 70);
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.font = '600 26px "Geist Mono", monospace';
  ctx.textAlign = "right";
  ctx.fillText((meta.festival || "").toUpperCase() + "  ·  PLURSKY.COM", W - 80, H - 72);
  var png = await new Promise(res => cv.toBlob(res, "image/png", 0.92));
  if (!png) return {
    reason: "encode_fail"
  };
  return {
    png
  };
}
function _LightboxThumb({
  moment,
  active,
  onClick
}) {
  var thumb = useMomentThumb(moment),
    {
      url
    } = thumb;
  return React.createElement("button", {
    onClick: onClick,
    "aria-label": "View moment",
    style: {
      flexShrink: 0,
      width: 44,
      height: 44,
      borderRadius: 8,
      padding: 0,
      cursor: "pointer",
      border: active ? "2px solid var(--ink)" : "2px solid transparent",
      opacity: active ? 1 : 0.5,
      overflow: "hidden",
      background: "var(--paper)",
      transition: "opacity 0.15s",
      position: "relative"
    }
  }, React.createElement(_ThumbMedia, {
    moment: moment,
    thumb: thumb,
    showLength: false
  }), moment.kind === "video" && React.createElement("span", {
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--ink)",
      fontSize: 10,
      textShadow: "0 1px 2px rgba(var(--shade-rgb),0.6)",
      pointerEvents: "none"
    }
  }, "▶"));
}
function MomentCard({
  moment,
  idx,
  total,
  onDelete,
  onArtistClick,
  onUpdate,
  savedArtistIds,
  groupMoments,
  onOpenLightbox
}) {
  var [cardRef, near] = useNearViewport();
  var photoUrl = useMomentPhoto(moment.photoId, near && moment.kind !== "video");
  var artist = moment.artistId ? ARTISTS.find(a => a.id === moment.artistId) : null;
  var stage = artist ? STAGES.find(s => s.id === artist.stage) : null;
  var nowPlaying = useSetlistSong(artist, moment.takenAt, moment.festivalId);
  var [editing, setEditing] = React.useState(false);
  var tagInfo = (() => {
    var base = _TAG_SOURCE_LABEL[moment.tagSource] || null;
    if (moment.tagSource === "off_stage" && moment.location) {
      return {
        text: `${moment.location.icon} ${moment.location.label.toUpperCase()}`,
        tone: "info"
      };
    }
    return base;
  })();
  var [allMoments, setAllMoments] = React.useState(() => {
    try {
      return _readMoments();
    } catch {
      return {};
    }
  });
  React.useEffect(() => {
    var refresh = () => {
      try {
        setAllMoments(_readMoments());
      } catch {}
    };
    window.addEventListener("plursky-moments-change", refresh);
    return () => window.removeEventListener("plursky-moments-change", refresh);
  }, []);
  var suggestion = React.useMemo(() => _siblingSuggestionFor(moment, allMoments), [moment.id, moment.artistId, moment.night, moment.createdAt, allMoments]);
  var suggestedArtist = suggestion ? ARTISTS.find(a => a.id === suggestion.artistId) : null;
  var suggestedStage = suggestedArtist ? STAGES.find(s => s.id === suggestedArtist.stage) : null;
  var [showAll, setShowAll] = React.useState(false);
  var nightArtists = momentLineup(moment).filter(a => a.day === moment.night);
  var savedNightArtists = nightArtists.filter(a => (savedArtistIds || []).includes(a.id));
  var pickerArtists = showAll ? nightArtists : savedNightArtists.length ? savedNightArtists : nightArtists;
  var setArtist = id => {
    try {
      window.plurskyHaptic?.("LIGHT");
    } catch {}
    onUpdate?.(moment, {
      artistId: id,
      tagSource: "manual",
      autoTagged: false
    });
    setEditing(false);
  };
  var moveToNight = n => {
    if (n === moment.night) return;
    try {
      window.plurskyHaptic?.("LIGHT");
    } catch {}
    onUpdate?.(moment, {
      night: n,
      artistId: null,
      tagSource: "manual",
      autoTagged: false
    });
  };
  return React.createElement("div", {
    ref: cardRef,
    "data-moment-card": "",
    style: {
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      border: "none",
      borderRadius: "var(--rad-md)",
      padding: 12,
      marginBottom: 10
    }
  }, moment.photoId && (moment.kind === "video" ? React.createElement(_TapToPlayVideo, {
    moment: moment,
    style: {
      marginBottom: moment.text ? 10 : 8
    }
  }) : photoUrl ? React.createElement("img", {
    src: photoUrl,
    alt: "",
    onClick: () => onOpenLightbox?.(groupMoments || [moment], idx || 0),
    style: {
      width: "100%",
      borderRadius: "var(--rad-sm)",
      display: "block",
      marginBottom: moment.text ? 10 : 8,
      cursor: "pointer"
    }
  }) : React.createElement("div", {
    style: {
      width: "100%",
      aspectRatio: "4/3",
      borderRadius: "var(--rad-sm)",
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      border: "none",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      marginBottom: moment.text ? 10 : 8
    }
  }, React.createElement("span", {
    className: "duo-label",
    style: {
      color: "var(--ink-3)"
    }
  }, "LOADING…"))), moment.text && React.createElement("div", {
    className: "duo-headline",
    style: {
      color: "var(--ink)",
      overflowWrap: "anywhere"
    }
  }, moment.text), moment.kind === "checkin" && (() => {
    var st = stage || (moment.stageId ? STAGES.find(s => s.id === moment.stageId) : null);
    var sc = moment.songCapture;
    var none = {
      offline: "Song match unavailable",
      "mic-denied": "No song · microphone off"
    }[moment.shazamOutcome] || "No song match";
    return React.createElement("div", {
      "data-checkin-card": true,
      style: {
        display: "flex",
        flexDirection: "column",
        gap: 3
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.2,
        fontWeight: 700,
        color: st ? st.color : "var(--ink-2)"
      }
    }, "✓ CHECKED IN", st ? ` · ${st.name.toUpperCase()}` : ""), React.createElement("div", {
      style: {
        fontSize: 13,
        color: "var(--ink)",
        opacity: sc ? 1 : 0.55,
        overflowWrap: "anywhere"
      }
    }, sc ? `♫ ${sc.title || sc.song}${sc.title && sc.artist ? ` — ${sc.artist}` : ""}` : none));
  })(), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 6,
      marginTop: 8
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 6,
      flexWrap: "wrap",
      flex: 1,
      minWidth: 0
    }
  }, artist ? React.createElement("button", {
    onClick: () => onArtistClick(artist.id),
    className: "mono",
    style: {
      background: "var(--paper-2)",
      color: stage ? "var(--ink)" : "var(--ink-2)",
      border: "1px solid var(--line-2)",
      borderRadius: 999,
      padding: "3px 9px",
      fontSize: 9,
      letterSpacing: 1,
      fontWeight: 700,
      cursor: "pointer"
    }
  }, "♬ ", artist.name.toUpperCase()) : suggestion ? React.createElement("button", {
    onClick: () => setArtist(suggestion.artistId),
    className: "mono",
    title: `${suggestion.count} other moment${suggestion.count === 1 ? "" : "s"} in the same 30-min window tagged to this artist`,
    style: {
      background: suggestedStage ? `${suggestedStage.color}18` : "var(--paper-2)",
      color: suggestedStage ? suggestedStage.color : "var(--ink)",
      border: suggestedStage ? `1px dashed ${suggestedStage.color}66` : "1px dashed var(--line-2)",
      borderRadius: 999,
      padding: "3px 9px",
      fontSize: 9,
      letterSpacing: 1,
      fontWeight: 700,
      cursor: "pointer",
      whiteSpace: "nowrap"
    }
  }, "+ TAG AS ", suggestedArtist?.name.toUpperCase() || "—", " (", suggestion.count, ")") : React.createElement("button", {
    onClick: () => setEditing(true),
    className: "mono",
    style: {
      background: "rgba(var(--signal-rgb),0.12)",
      color: "var(--ember-ink)",
      border: "1px dashed rgba(var(--signal-rgb),0.5)",
      borderRadius: 999,
      padding: "3px 9px",
      fontSize: 9,
      letterSpacing: 1,
      fontWeight: 700,
      cursor: "pointer"
    }
  }, "+ TAG A SET"), artist && (moment.tagAmbiguous || moment.tagSuggested) && onUpdate && !editing && React.createElement("button", {
    onClick: () => setEditing(true),
    className: "mono",
    title: "More than one set overlapped this time — tap to confirm or fix the tag",
    style: {
      background: "rgba(var(--signal-rgb),0.12)",
      color: "var(--ember-ink)",
      border: "1px dashed rgba(var(--signal-rgb),0.5)",
      borderRadius: 999,
      padding: "3px 9px",
      fontSize: 9,
      letterSpacing: 1,
      fontWeight: 700,
      cursor: "pointer",
      whiteSpace: "nowrap"
    }
  }, "✎ FIX TAG?"), moment.dateUnverified && !editing && React.createElement("span", {
    className: "mono",
    title: "The capture time matched the file's own timestamp, so it was probably rewritten when the file was shared. This night is a guess.",
    style: {
      background: "rgba(var(--signal-rgb),0.12)",
      color: "var(--signal-ink)",
      border: "1px dashed rgba(var(--signal-rgb),0.5)",
      borderRadius: 999,
      padding: "3px 9px",
      fontSize: 9,
      letterSpacing: 1,
      fontWeight: 700,
      whiteSpace: "nowrap"
    }
  }, "◷ DATE UNVERIFIED"), !artist && suggestion && onUpdate && React.createElement("button", {
    onClick: () => setEditing(true),
    className: "mono",
    style: {
      background: "transparent",
      border: "none",
      color: "var(--ink-2)",
      cursor: "pointer",
      fontSize: 9,
      letterSpacing: 1.1,
      fontWeight: 700,
      padding: "3px 5px"
    }
  }, "OTHER")), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 4,
      flexShrink: 0
    }
  }, React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.1,
      color: "var(--ink-2)",
      fontWeight: 600
    }
  }, _fmtMomentTime(_momentTime(moment))), onUpdate && React.createElement(_FavStar, {
    favorite: !!moment.favorite,
    tone: "light",
    onToggle: v => onUpdate(moment, {
      favorite: v
    })
  }), artist && onUpdate && React.createElement("button", {
    onClick: () => setEditing(e => !e),
    "aria-label": editing ? "Done editing" : "Edit tag",
    className: "mono",
    style: {
      background: editing ? "var(--ink)" : "transparent",
      color: editing ? "var(--paper)" : "var(--ink-2)",
      border: "none",
      borderRadius: 999,
      cursor: "pointer",
      fontSize: editing ? 9 : 12,
      letterSpacing: 1.1,
      fontWeight: 700,
      padding: editing ? "3px 8px" : "3px 5px"
    }
  }, editing ? "DONE" : "✎"), React.createElement("button", {
    onClick: () => onDelete(moment),
    "aria-label": "Delete moment",
    style: {
      background: "transparent",
      border: "none",
      color: "var(--ink-2)",
      cursor: "pointer",
      fontSize: 14,
      lineHeight: 1,
      opacity: 0.55,
      padding: "3px 4px"
    }
  }, "×"))), (tagInfo || moment.hasGps === false && moment.autoTagged && moment.kind !== "checkin") && React.createElement("div", {
    className: "mono",
    title: moment.takenAt ? `Photo time: ${moment.takenAt}` : undefined,
    style: {
      marginTop: 6,
      fontSize: 8.5,
      letterSpacing: 1,
      fontWeight: 600,
      color: tagInfo?.tone === "warn" ? "var(--ember-ink)" : "var(--ink-2)",
      opacity: tagInfo?.tone === "warn" ? 1 : 0.85
    }
  }, tagInfo ? `${tagInfo.text}${moment.takenAt ? ` · ${moment.takenAt.slice(11)}` : ""}` : "", moment.hasGps === false && moment.autoTagged && moment.kind !== "checkin" ? `${tagInfo ? "  ·  " : ""}📡 NO GPS` : ""), nowPlaying && React.createElement("div", {
    style: {
      marginTop: 5,
      animation: "song-fade-in 0.5s ease-out"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 6
    }
  }, React.createElement("div", {
    style: {
      width: 22,
      height: 22,
      borderRadius: 22,
      flexShrink: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "rgba(var(--signal-rgb),0.14)",
      animation: "song-ripple 1.5s ease-out"
    }
  }, React.createElement("span", {
    style: {
      fontSize: 10,
      color: "var(--signal-ink)"
    }
  }, "♫")), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 0.8,
      fontWeight: 700,
      color: "var(--signal-ink)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap"
    }
  }, nowPlaying.song?.toUpperCase()), nowPlaying.source === "1001tracklists" && artist && (() => {
    var CFG = _songFestivalCfg(moment.festivalId);
    var dm = CFG.dayDates?.[artist.day];
    if (!dm) return null;
    var setStartMs = _wallMs(dm, artist.start, CFG.tz);
    var setEndMs = _wallMs(dm, artist.end, CFG.tz);
    if (setStartMs == null || setEndMs == null) return null;
    var photoMs = _festWallClockMs(moment.takenAt, CFG);
    if (isNaN(photoMs)) return null;
    var elapsed = photoMs - setStartMs;
    var duration = setEndMs - setStartMs;
    if (duration <= 0 || elapsed < 0) return null;
    var pct = Math.min(elapsed / duration, 1);
    var mins = Math.round(elapsed / 60000);
    var totalMins = Math.round(duration / 60000);
    return React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 0.8,
        color: "var(--ink-2)",
        marginTop: 1,
        display: "flex",
        alignItems: "center",
        gap: 4
      }
    }, React.createElement("span", null, mins, "min into ", totalMins, "min set"), React.createElement("div", {
      style: {
        width: 30,
        height: 3,
        borderRadius: 2,
        background: "rgba(var(--ink-rgb),0.1)"
      }
    }, React.createElement("div", {
      style: {
        width: `${pct * 100}%`,
        height: "100%",
        borderRadius: 2,
        background: "var(--signal)"
      }
    })));
  })()), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 0.8,
      padding: "2px 5px",
      borderRadius: 4,
      flexShrink: 0,
      background: nowPlaying.confidence === "exact" ? "rgba(var(--signal-rgb),0.15)" : "rgba(var(--signal-rgb),0.1)",
      color: nowPlaying.confidence === "exact" ? "var(--acc-ink)" : "var(--ember-ink)",
      fontWeight: 700
    }
  }, _songConfidenceLabel(nowPlaying.confidence)))), editing && onUpdate && React.createElement("div", {
    style: {
      marginTop: 10,
      paddingTop: 10,
      borderTop: "1px solid var(--line)"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--ink-2)",
      marginBottom: 6,
      fontWeight: 700
    }
  }, "NIGHT"), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      marginBottom: 10
    }
  }, (window.DAYS || []).map(d => {
    var on = moment.night === d.n;
    return React.createElement("button", {
      key: d.n,
      onClick: () => moveToNight(d.n),
      className: "mono",
      style: {
        flex: 1,
        padding: "6px 0",
        borderRadius: 8,
        background: on ? "var(--ink)" : "var(--paper)",
        color: on ? "var(--paper)" : "var(--ink)",
        border: on ? "none" : "1px solid var(--line-2)",
        fontSize: 9,
        letterSpacing: 1,
        fontWeight: 700,
        cursor: "pointer"
      }
    }, (d.label || `DAY ${d.n}`).toString().toUpperCase());
  })), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--ink-2)",
      marginBottom: 6,
      fontWeight: 700
    }
  }, showAll ? "ALL SETS THIS NIGHT" : savedNightArtists?.length ? "YOUR SAVED SETS THIS NIGHT" : "SETS THIS NIGHT"), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      flexWrap: "wrap",
      marginBottom: 8
    }
  }, pickerArtists.slice().sort((a, b) => a.start.localeCompare(b.start)).map(a => {
    var on = moment.artistId === a.id;
    return React.createElement("button", {
      key: a.id,
      onClick: () => setArtist(on ? null : a.id),
      className: "mono",
      style: {
        padding: "5px 10px",
        borderRadius: 999,
        background: on ? "var(--ink)" : "var(--paper)",
        color: on ? "var(--paper)" : "var(--ink)",
        border: on ? "none" : "1px solid var(--line-2)",
        fontSize: 9,
        letterSpacing: 1,
        fontWeight: 700,
        cursor: "pointer",
        whiteSpace: "nowrap"
      }
    }, a.name.toUpperCase());
  }), pickerArtists.length === 0 && React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.1,
      color: "var(--ink-2)",
      fontWeight: 600
    }
  }, "NO SETS LISTED FOR THIS NIGHT")), savedNightArtists?.length > 0 && (nightArtists?.length || 0) > savedNightArtists.length && React.createElement("button", {
    onClick: () => setShowAll(s => !s),
    className: "mono",
    style: {
      background: "transparent",
      border: "none",
      color: "var(--ink-2)",
      cursor: "pointer",
      fontSize: 9,
      letterSpacing: 1.1,
      fontWeight: 700,
      padding: 0
    }
  }, showAll ? "← BACK TO SAVED ONLY" : "SHOW ALL SETS THIS NIGHT →")));
}
function _heroScore(m) {
  if (!m || !m.photoId) return -Infinity;
  var score = 0;
  if (m.favorite) score += 1000;
  var a = m.artistId ? (window.ARTISTS || []).find(x => x.id === m.artistId) : null;
  var cap = _momentCaptureMs(m);
  if (a && cap) {
    var dm = window.FESTIVAL_CONFIG?.dayDates?.[a.day];
    if (dm && a.start && a.end) {
      var [sh, sm] = a.start.split(":").map(Number);
      var [eh, em] = a.end.split(":").map(Number);
      var s = dm.midnightUtc + ((sh < 8 ? sh + 24 : sh) * 60 + sm) * 60000;
      var e = dm.midnightUtc + ((eh < 8 ? eh + 24 : eh) * 60 + em) * 60000;
      var dur = e - s;
      if (dur > 0) {
        var peak = s + dur * 0.75;
        score += Math.max(0, 1 - Math.abs(cap - peak) / dur) * 60;
      }
    }
  }
  if (m.confirmedSong) score += 25;
  if (m.kind === "video") score += 20;
  if (m.hasGps) score += 10;
  if (m.text) score += 6;
  return score;
}
function _pickHeroMoment(items) {
  var best = null,
    bestScore = -Infinity;
  for (var m of items || []) {
    var s = _heroScore(m);
    if (s > bestScore) {
      bestScore = s;
      best = m;
    }
  }
  return best && best.photoId ? best : (items || []).find(m => m.photoId) || null;
}
function _GroupHeroThumb({
  moment,
  accent,
  onClick
}) {
  var thumb = useMomentThumb(moment),
    {
      url
    } = thumb;
  if (!moment?.photoId) return null;
  return React.createElement("button", {
    onClick: onClick,
    "aria-label": "Open best shot",
    style: {
      flexShrink: 0,
      width: 46,
      height: 46,
      borderRadius: 10,
      padding: 0,
      cursor: "pointer",
      overflow: "hidden",
      border: `1.5px solid ${accent || "var(--line-2)"}`,
      background: "var(--paper)",
      position: "relative"
    }
  }, React.createElement(_ThumbMedia, {
    moment: moment,
    thumb: thumb,
    showLength: false
  }), moment.kind === "video" && React.createElement("span", {
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--ink)",
      fontSize: 11,
      textShadow: "0 1px 2px rgba(var(--shade-rgb),0.6)",
      pointerEvents: "none"
    }
  }, "▶"));
}
function _mediaIdentity(m) {
  if (!m) return null;
  return m._fingerprint || m.photoId || m.id || null;
}
function _mediaAttributionRank(m) {
  if (!m) return 0;
  if (!m.festivalId || m.festivalAttribution === "unresolved" || m.festivalReview) return 1;
  return 2;
}
function _dedupeByMedia(moments) {
  var list = moments || [];
  var winner = _mediaWinners(list);
  var out = [];
  var dupes = 0;
  for (var m of list) {
    var key = _mediaIdentity(m);
    if (key && winner.get(key) !== m) {
      dupes++;
      continue;
    }
    out.push(m);
  }
  out.duplicateCount = dupes;
  return out;
}
function _mediaWinners(list) {
  var winner = new Map();
  for (var m of list || []) {
    if (!m) continue;
    var key = _mediaIdentity(m);
    if (!key) continue;
    var cur = winner.get(key);
    if (!cur || _mediaAttributionRank(m) > _mediaAttributionRank(cur)) winner.set(key, m);
  }
  return winner;
}
function _dedupeLibrary(all) {
  var nights = Object.keys(all || {});
  var flat = [];
  for (var night of nights) {
    var arr = all[night];
    if (Array.isArray(arr)) for (var m of arr) flat.push(m);
  }
  var winner = _mediaWinners(flat);
  var dupsByCanonical = new Map();
  var byNight = {};
  var unique = 0;
  for (var _night of nights) {
    var _arr = all[_night];
    if (!Array.isArray(_arr)) {
      byNight[_night] = [];
      continue;
    }
    var keep = [];
    for (var _m2 of _arr) {
      if (!_m2) continue;
      var key = _mediaIdentity(_m2);
      if (key && winner.get(key) !== _m2) {
        var canon = winner.get(key);
        var list = dupsByCanonical.get(canon.id) || [];
        list.push(_m2);
        dupsByCanonical.set(canon.id, list);
        continue;
      }
      keep.push(_m2);
      unique++;
    }
    byNight[_night] = keep;
  }
  return {
    byNight,
    dupsByCanonical,
    unique
  };
}
function _peakWindow(moments, windowMs) {
  windowMs = windowMs || 20 * 60000;
  var timed = _dedupeByMedia(moments || []).filter(m => m.photoId).map(m => ({
    m,
    t: _momentCaptureMs(m)
  })).filter(x => x.t > 0).sort((a, b) => a.t - b.t);
  if (timed.length < 3) return null;
  var best = null;
  for (var i = 0; i < timed.length; i++) {
    var end = timed[i].t + windowMs;
    var items = [];
    for (var j = i; j < timed.length && timed[j].t < end; j++) items.push(timed[j].m);
    if (!best || items.length > best.items.length) {
      best = {
        items,
        startMs: timed[i].t,
        endMs: timed[i + items.length - 1].t
      };
    }
  }
  if (!best || best.items.length < 3) return null;
  best.windowMs = windowMs;
  best.spanMs = Math.max(0, best.endMs - best.startMs);
  return best;
}
function _clock12(ms) {
  var d = new Date(ms);
  var h = d.getHours();
  var mn = d.getMinutes();
  var ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${String(mn).padStart(2, "0")} ${ap}`;
}
function _fmtSpanMins(ms) {
  var mins = Math.floor((ms || 0) / 60000);
  if (mins <= 0) return "under a minute";
  return `${mins} minute${mins === 1 ? "" : "s"}`;
}
function PeakMomentCard({
  peak,
  accent,
  onOpenLightbox,
  onPlayReel
}) {
  if (!peak) return null;
  var {
    items,
    startMs,
    endMs
  } = peak;
  var windowMs = peak.windowMs || 20 * 60000;
  var spanMs = typeof peak.spanMs === "number" ? peak.spanMs : Math.max(0, endMs - startMs);
  var windowLabel = _fmtSpanMins(windowMs);
  var a = accent || "var(--ember)";
  return (React.createElement("div", {
      className: "duo-card duo-lift",
      style: {
        marginTop: 10,
        marginBottom: 6,
        padding: "14px 16px"
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 9,
        flexWrap: "wrap",
        rowGap: 8
      }
    }, React.createElement("div", {
      style: {
        flex: "1 1 160px",
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "duo-label duo-acc"
    }, "Your peak"), React.createElement("div", {
      className: "duo-headline",
      style: {
        color: "var(--ink)",
        marginTop: 4
      }
    }, items.length, " moment", items.length === 1 ? "" : "s", " in your busiest ", windowLabel), React.createElement("div", {
      className: "duo-data-s duo-ink2",
      style: {
        marginTop: 3
      }
    }, _clock12(startMs), " – ", _clock12(endMs), " · captures span ", _fmtSpanMins(spanMs))), onPlayReel && React.createElement("button", {
      onClick: () => {
        try {
          window.plurskyHaptic?.("MEDIUM");
        } catch {}
        onPlayReel(items);
      },
      className: "duo-btn",
      style: {
        flexShrink: 0,
        background: "var(--acc)",
        color: "var(--on-acc)",
        minHeight: 44,
        padding: "0 16px",
        fontSize: 15
      }
    }, "▶ Relive")), React.createElement("div", {
      className: "no-scrollbar",
      style: {
        display: "flex",
        gap: 5,
        overflowX: "auto",
        marginTop: 10
      }
    }, items.map((m, i) => React.createElement(_GroupHeroThumb, {
      key: m.id,
      moment: m,
      accent: a,
      onClick: () => onOpenLightbox?.(items, i)
    }))))
  );
}
function SetSongTimeline({
  artist,
  moments,
  onOpenMoment
}) {
  var [data, setData] = React.useState(undefined);
  var [open, setOpen] = React.useState(false);
  var festId = (moments || []).find(m => m && m.festivalId)?.festivalId || null;
  React.useEffect(() => {
    if (!artist?.name) {
      setData(null);
      return;
    }
    var cancelled = false;
    _getTracklistForArtist(artist.name, festId).then(d => {
      if (!cancelled) setData(d || null);
    }).catch(() => {
      if (!cancelled) setData(null);
    });
    return () => {
      cancelled = true;
    };
  }, [artist?.id, festId]);
  var filmed = React.useMemo(() => {
    if (!data) return [];
    return (moments || []).filter(m => m.photoId && (m.takenAt || m.confirmedSong)).map(m => {
      var match = m.confirmedSong ? {
        song: m.confirmedSong,
        confidence: "exact"
      } : _matchSongAtTime(artist, data, m.takenAt, m.festivalId || festId);
      return match?.song ? {
        m,
        song: match.song,
        confidence: match.confidence
      } : null;
    }).filter(Boolean).sort((a, b) => (a.m.takenAt || "").localeCompare(b.m.takenAt || ""));
  }, [data, moments, artist?.id, festId]);
  var stage = artist ? (window.STAGES || []).find(s => s.id === artist.stage) : null;
  var accent = "var(--signal-ink)";
  if (data === undefined || !filmed.length) return null;
  return React.createElement("div", {
    style: {
      margin: "2px 0 8px",
      padding: "8px 10px",
      background: "var(--paper-2)",
      border: "1px solid rgba(var(--signal-rgb),0.2)",
      borderRadius: 12
    }
  }, React.createElement("button", {
    onClick: () => setOpen(o => !o),
    "aria-expanded": open,
    className: "mono",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      width: "100%",
      background: "transparent",
      border: "none",
      cursor: "pointer",
      padding: 0,
      color: accent,
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 800,
      textAlign: "left"
    }
  }, React.createElement("span", null, "🎵 ", filmed.length, " SONG", filmed.length === 1 ? "" : "S", " YOU FILMED"), React.createElement("span", {
    style: {
      marginLeft: "auto",
      color: "var(--ink-2)",
      fontSize: 11
    }
  }, open ? "▾" : "▸")), open && React.createElement("div", {
    style: {
      marginTop: 8,
      display: "flex",
      flexDirection: "column",
      gap: 6
    }
  }, filmed.map(({
    m,
    song,
    confidence
  }) => React.createElement("div", {
    key: m.id,
    role: "button",
    tabIndex: 0,
    onClick: () => onOpenMoment?.(m),
    onKeyDown: e => {
      if (e.key === "Enter" || e.key === " ") onOpenMoment?.(m);
    },
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      width: "100%",
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      border: "none",
      borderRadius: "var(--rad-sm)",
      padding: 6,
      cursor: "pointer",
      textAlign: "left"
    }
  }, React.createElement(_GroupHeroThumb, {
    moment: m,
    accent: accent,
    onClick: () => onOpenMoment?.(m)
  }), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 11,
      fontWeight: 700,
      color: "var(--ink)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap"
    }
  }, "♫ ", song), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 1,
      color: "var(--ink-2)",
      fontWeight: 700,
      marginTop: 2
    }
  }, m.takenAt ? m.takenAt.slice(11) : "", " · " + _songConfidenceLabel(confidence), m.kind === "video" ? " · VIDEO" : "")), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      color: accent,
      fontWeight: 700,
      flexShrink: 0
    }
  }, "OPEN ›")))));
}
function _renderByGroup({
  allMoments,
  keyOf,
  headerFor,
  sortKeys,
  state,
  setState,
  handleDelete,
  handleUpdate,
  onOpenLightbox
}) {
  var groups = new Map();
  for (var m of allMoments) {
    var k = keyOf(m);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(m);
  }
  var keys = [...groups.keys()].sort(sortKeys);
  if (keys.length === 0) {
    return React.createElement("div", {
      style: {
        padding: "28px 14px",
        textAlign: "center",
        marginTop: 18,
        border: "1px dashed var(--line-2)",
        borderRadius: 14,
        background: "var(--paper-2)"
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.3,
        color: "var(--muted)",
        fontWeight: 700
      }
    }, "NO MOMENTS YET — IMPORT FROM CAMERA ROLL ABOVE"));
  }
  return keys.map(k => {
    var chrono = groups.get(k).slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    var hero = _pickHeroMoment(chrono);
    var items = hero ? [hero, ...chrono.filter(m => m.id !== hero.id)] : chrono;
    var h = headerFor(k);
    return React.createElement("div", {
      key: k,
      style: {
        marginTop: 18
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8
      }
    }, React.createElement("button", {
      onClick: h.onClick || undefined,
      disabled: !h.onClick,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8,
        flex: 1,
        minWidth: 0,
        padding: "6px 4px",
        background: "transparent",
        border: "none",
        textAlign: "left",
        cursor: h.onClick ? "pointer" : "default"
      }
    }, React.createElement("span", {
      style: {
        width: 4,
        alignSelf: "stretch",
        background: h.accent,
        borderRadius: 3,
        minHeight: 30
      }
    }), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.3,
        fontWeight: 700,
        color: h.accent
      }
    }, h.mono), React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 18,
        color: "var(--ink)",
        lineHeight: 1.1,
        marginTop: 2,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis"
      }
    }, h.serif)), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.1,
        color: "var(--muted)",
        fontWeight: 700,
        flexShrink: 0
      }
    }, items.length, " ", items.length === 1 ? "MOMENT" : "MOMENTS")), hero && onOpenLightbox && React.createElement(_GroupHeroThumb, {
      moment: hero,
      accent: h.accent,
      onClick: () => onOpenLightbox(items, 0)
    })), items.map((m, i) => React.createElement(MomentCard, {
      key: m.id,
      moment: m,
      idx: i,
      total: items.length,
      groupMoments: items,
      onOpenLightbox: onOpenLightbox,
      onDelete: handleDelete,
      onUpdate: handleUpdate,
      savedArtistIds: state.saved || [],
      onArtistClick: id => setState(s => ({
        ...s,
        artist: id
      }))
    })));
  });
}
function AddMomentForm({
  night,
  savedNightArtists,
  onAdd,
  onCancel
}) {
  var [blob, setBlob] = React.useState(null);
  var [previewUrl, setPreviewUrl] = React.useState(null);
  var [text, setText] = React.useState("");
  var [artistId, setArtistId] = React.useState(null);
  var [busy, setBusy] = React.useState(false);
  var [err, setErr] = React.useState("");
  React.useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);
  var [mediaKind, setMediaKind] = React.useState("image");
  var handlePhoto = async e => {
    var file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      var exif = await _parseExifMeta(file).catch(() => null);
      var meta = _metaFromFile(file, exif);
      if (meta && meta.date && !artistId) {
        var attendedIds = _allFestivalAttendedIds();
        var matched = _matchArtistForPhoto(meta, savedNightArtists.map(a => a.id), attendedIds);
        var activeId = window.FESTIVAL_CONFIG?.id || null;
        if (matched.artistId && (!matched.festivalId || matched.festivalId === activeId)) {
          setArtistId(matched.artistId);
        }
      }
      var out = await _processMomentMedia(file);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setBlob(out.blob);
      setMediaKind(out.kind);
      setPreviewUrl(URL.createObjectURL(out.blob));
    } catch (err) {
      setErr(err?.message || "Couldn't load that file.");
    }
    setBusy(false);
  };
  var clearPhoto = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setBlob(null);
    setPreviewUrl(null);
  };
  var handleSave = async () => {
    if (!blob && !text.trim()) {
      setErr("Add a photo or some text first.");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      var id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      var photoId = null;
      if (blob) {
        photoId = `p_${id}`;
        await _putPhoto(photoId, blob);
      }
      var moment = {
        id,
        night,
        text: text.trim(),
        artistId,
        photoId,
        kind: blob ? mediaKind : null,
        createdAt: Date.now(),
        festivalId: window.FESTIVAL_CONFIG?.id || null,
        festivalStampSource: "user",
        tagSource: artistId ? "manual" : undefined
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
  return React.createElement("div", {
    style: {
      background: "var(--s3)",
      border: "none",
      borderRadius: "var(--rad-md)",
      padding: 14,
      marginTop: 8,
      marginBottom: 14
    }
  }, previewUrl ? React.createElement("div", {
    style: {
      position: "relative",
      marginBottom: 10
    }
  }, mediaKind === "video" ? React.createElement("video", {
    src: previewUrl,
    controls: true,
    playsInline: true,
    style: {
      width: "100%",
      borderRadius: "var(--rad-sm)",
      display: "block",
      background: "var(--paper)"
    }
  }) : React.createElement("img", {
    src: previewUrl,
    alt: "",
    style: {
      width: "100%",
      borderRadius: "var(--rad-sm)",
      display: "block"
    }
  }), React.createElement("button", {
    onClick: clearPhoto,
    "aria-label": "Remove media",
    style: {
      position: "absolute",
      top: 8,
      right: 8,
      width: 28,
      height: 28,
      borderRadius: 999,
      background: "rgba(var(--shade-rgb),0.55)",
      color: "var(--media-ink)",
      border: "none",
      cursor: "pointer",
      fontSize: 14,
      fontWeight: 700,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      backdropFilter: "blur(6px)"
    }
  }, "×")) : React.createElement("label", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      padding: "14px",
      background: "var(--paper)",
      border: "1px dashed var(--line-2)",
      borderRadius: "var(--rad-sm)",
      cursor: "pointer",
      marginBottom: 10,
      color: "var(--ink-2)",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.3,
      fontWeight: 700
    }
  }, React.createElement("span", null, "📷 ADD PHOTO OR VIDEO (OPTIONAL)"), React.createElement("input", {
    type: "file",
    accept: "image/*,video/*",
    onChange: handlePhoto,
    style: {
      display: "none"
    }
  })), React.createElement("textarea", {
    value: text,
    onChange: e => setText(e.target.value),
    placeholder: "What happened?",
    rows: 2,
    maxLength: 240,
    style: {
      width: "100%",
      padding: "10px 12px",
      boxSizing: "border-box",
      background: "var(--paper)",
      border: "1px solid var(--line-2)",
      borderRadius: "var(--rad-sm)",
      resize: "none",
      fontFamily: "Geist, sans-serif",
      fontSize: 14,
      lineHeight: 1.4,
      color: "var(--ink)",
      outline: "none",
      marginBottom: 10
    }
  }), savedNightArtists.length > 0 && React.createElement("div", {
    style: {
      marginBottom: 10
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--ink-2)",
      marginBottom: 6,
      fontWeight: 700
    }
  }, "TAG A SET (OPTIONAL)"), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      flexWrap: "wrap"
    }
  }, savedNightArtists.map(a => {
    var on = artistId === a.id;
    return React.createElement("button", {
      key: a.id,
      onClick: () => setArtistId(on ? null : a.id),
      className: "mono",
      style: {
        padding: "5px 10px",
        borderRadius: 999,
        background: on ? "var(--ink)" : "var(--paper)",
        color: on ? "var(--paper)" : "var(--ink)",
        border: on ? "none" : "1px solid var(--line-2)",
        fontSize: 9,
        letterSpacing: 1,
        fontWeight: 700,
        cursor: "pointer",
        whiteSpace: "nowrap"
      }
    }, a.name.toUpperCase());
  }))), err && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1,
      color: "var(--alert)",
      marginBottom: 10,
      fontWeight: 700
    }
  }, err), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8
    }
  }, React.createElement("button", {
    onClick: onCancel,
    disabled: busy,
    className: "mono",
    style: {
      flex: 1,
      padding: "12px",
      borderRadius: "var(--rad-sm)",
      background: "transparent",
      border: "1px solid var(--line-2)",
      color: "var(--ink)",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 700,
      cursor: busy ? "default" : "pointer"
    }
  }, "CANCEL"), React.createElement("button", {
    onClick: handleSave,
    disabled: busy,
    className: "mono",
    style: {
      flex: 2,
      padding: "12px",
      borderRadius: "var(--rad-sm)",
      background: busy ? "var(--ink-2)" : "var(--ember)",
      color: "var(--ink)",
      border: "none",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 700,
      cursor: busy ? "default" : "pointer"
    }
  }, busy ? "WORKING…" : "✓ SAVE MOMENT")));
}
async function _purgeVisibleMoments(match) {
  var all = _readMoments();
  var visible = _activeMoments(all);
  var doomed = new Set();
  for (var night of Object.keys(visible)) {
    for (var m of visible[night] || []) if (match(m, night)) doomed.add(m);
  }
  if (!doomed.size) return 0;
  for (var _night2 of Object.keys(all)) {
    var arr = Array.isArray(all[_night2]) ? all[_night2] : [];
    for (var _m3 of arr) {
      if (!doomed.has(_m3) || !_m3.photoId) continue;
      try {
        await _deletePhoto(_m3.photoId);
      } catch {}
    }
    var kept = arr.filter(m => !doomed.has(m));
    if (kept.length) all[_night2] = kept;else delete all[_night2];
  }
  try {
    window.sbMarkMomentsRemoved?.([...doomed].map(m => m && m.id).filter(Boolean));
  } catch {}
  _writeMoments(all);
  return doomed.size;
}
async function _purgeNightMoments(night) {
  return _purgeVisibleMoments((m, n) => String(n) === String(night));
}
async function _purgeAllMoments() {
  return _purgeVisibleMoments(() => true);
}
var _REVIEW_WARN = new Set(Object.keys(_TAG_SOURCE_LABEL).filter(k => _TAG_SOURCE_LABEL[k].tone === "warn"));
function _momentNeedsReview(m) {
  if (!m || m.tagSource === "unknown") return false;
  if (m.needsRetag || m.tagAmbiguous || m.tagSuggested || _REVIEW_WARN.has(m.tagSource)) return true;
  return !m.artistId && !m.stageId && m.tagSource !== "off_stage" && m.tagSource !== "off_venue";
}
function _momentNightName(m, cfg) {
  if (!m || m.night == null) return null;
  var d = cfg && cfg.dayDates && cfg.dayDates[m.night];
  return d && (d.name || d.short) || `Night ${m.night}`;
}
function _momentFestival(m) {
  var fid = m && m.festivalId || window.FESTIVAL_CONFIG && window.FESTIVAL_CONFIG.id;
  var ds = (window._DATA_SETS || {})[fid] || {};
  return {
    fid,
    cfg: ds.config || window.FESTIVAL_CONFIG,
    artists: ds.artists || window.ARTISTS || [],
    stages: ds.stages || window.STAGES || []
  };
}
function _retagOptionsFor(m, query) {
  if (!m) return [];
  var {
    cfg,
    artists
  } = _momentFestival(m);
  var wk = typeof momentWeekend === "function" ? momentWeekend(m.takenAt, cfg) : null;
  var lineup = artists.filter(a => !wk || !a.weekend || a.weekend === "both" || a.weekend === wk);
  var q = String(query || "").trim();
  if (q) return lineup.filter(a => billedNameMatches(a.name, q)).slice(0, 24);
  var hhmm = (m.takenAt?.split(" ")[1] || "").slice(0, 5);
  var t = hhmm ? toNightMin(hhmm) : null;
  var night = m.night || NOW.day;
  var all = lineup.filter(a => a.day === night);
  var playing = t != null ? all.filter(a => toNightMin(a.start) <= t && t < toNightMin(a.end)) : [];
  var rank = new Map((m.tagAlternatives || []).map((id, i) => [id, i]));
  var base = (playing.length ? playing : all).slice();
  var _loop3 = function (id) {
    if (!base.some(a => a.id === id)) {
      var a = lineup.find(x => x.id === id);
      if (a) base.push(a);
    }
  };
  for (var id of rank.keys()) {
    _loop3(id);
  }
  var r = a => rank.has(a.id) ? rank.get(a.id) : 1e6;
  return base.sort((a, b) => r(a) - r(b) || toNightMin(a.start) - toNightMin(b.start));
}
function _reviewLineup(m, night) {
  var {
    cfg,
    artists
  } = _momentFestival(m);
  var wk = typeof momentWeekend === "function" ? momentWeekend(m && m.takenAt, cfg) : null;
  var n = String(night != null ? night : m && m.night);
  return artists.filter(a => String(a.day) === n && (!wk || !a.weekend || a.weekend === "both" || a.weekend === wk));
}
function _retagPatch(choice) {
  var base = {
    tagSource: "manual",
    autoTagged: false,
    needsRetag: false,
    tagAmbiguous: false,
    tagSuggested: false,
    tagAlternatives: null
  };
  if (!choice) return null;
  if (choice.unknown) return {
    ...base,
    tagSource: "unknown",
    artistId: null,
    stageId: null
  };
  if (choice.artistId) return {
    ...base,
    artistId: choice.artistId,
    stageId: null
  };
  if (choice.stageId) return {
    ...base,
    artistId: null,
    stageId: choice.stageId
  };
  return null;
}
function _patchMoments(all, ids, patch) {
  var want = new Set(ids || []),
    next = {};
  for (var n of Object.keys(all || {})) next[n] = (all[n] || []).map(m => m && want.has(m.id) ? {
    ...m,
    ...patch
  } : m);
  return next;
}
function _moveMoment(all, id, night, patch) {
  var next = {};
  var hit = null;
  for (var n of Object.keys(all || {})) {
    next[n] = (all[n] || []).filter(m => {
      if (m && m.id === id) {
        hit = m;
        return false;
      }
      return true;
    });
  }
  if (!hit) return all;
  var to = String(night);
  next[to] = [...(next[to] || []), {
    ...hit,
    ...(patch || {}),
    night: typeof hit.night === "number" ? Number(night) : night
  }];
  return next;
}
function _ReviewThumb({
  moment
}) {
  var thumb = useMomentThumb(moment);
  return React.createElement("div", {
    style: {
      width: 44,
      height: 44,
      borderRadius: 8,
      overflow: "hidden",
      flexShrink: 0,
      background: "var(--paper-2)",
      position: "relative"
    }
  }, React.createElement(_ThumbMedia, {
    moment: moment,
    thumb: thumb,
    showLength: false
  }), moment.kind === "video" && React.createElement(_VideoBadge, {
    seconds: moment.duration,
    style: {
      position: "absolute",
      bottom: 2,
      right: 2,
      fontSize: 7,
      padding: "1px 4px"
    }
  }));
}
function _ReviewPicker({
  moments,
  onClose,
  onApply
}) {
  useEscapeToClose(onClose);
  var first = moments[0];
  var {
    fid,
    cfg,
    stages
  } = _momentFestival(first);
  var [night, setNight] = React.useState(first.night);
  var [q, setQ] = React.useState("");
  var saved = React.useMemo(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(`${fid}_saved_v1`) || "[]"));
    } catch {
      return new Set();
    }
  }, [fid]);
  var term = q.trim();
  var sets = _reviewLineup(first, night).filter(a => !term || billedNameMatches(a.name, term)).sort((a, b) => saved.has(b.id) - saved.has(a.id) || (typeof toNightMin === "function" && a.start && b.start ? toNightMin(a.start) - toNightMin(b.start) : 0));
  var nights = Object.entries(cfg && cfg.dayDates || {}).map(([n, d]) => ({
    n: Number(n),
    label: d.short || `DAY ${n}`
  }));
  var stageOf = id => stages.find(s => s.id === id);
  var chip = on => ({
    padding: "6px 10px",
    borderRadius: 999,
    cursor: "pointer",
    whiteSpace: "nowrap",
    fontFamily: "Geist Mono, monospace",
    fontSize: 9,
    letterSpacing: 1,
    fontWeight: 700,
    background: on ? "var(--ink)" : "var(--paper)",
    color: on ? "var(--paper)" : "var(--ink)",
    border: on ? "none" : "1px solid var(--line-2)"
  });
  var n = moments.length;
  return React.createElement("div", {
    onClick: onClose,
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 280,
      background: "rgba(var(--shade-rgb),0.35)",
      display: "flex",
      alignItems: "flex-end",
      justifyContent: "center"
    }
  }, React.createElement("div", {
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Pick a set",
    "data-review-picker": true,
    onClick: e => e.stopPropagation(),
    style: {
      width: "100%",
      maxWidth: 520,
      maxHeight: "78vh",
      display: "flex",
      flexDirection: "column",
      background: "var(--paper)",
      borderRadius: "18px 18px 0 0",
      borderTop: "1px solid var(--line)"
    }
  }, React.createElement("div", {
    style: {
      padding: "14px 16px 8px",
      flexShrink: 0
    }
  }, React.createElement("div", {
    className: "duo-label",
    style: {
      color: "var(--ink-3)"
    }
  }, n === 1 ? "TAG THIS MOMENT" : `TAG ${n} MOMENTS`), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      marginTop: 8,
      overflowX: "auto"
    }
  }, nights.map(d => React.createElement("button", {
    key: d.n,
    onClick: () => setNight(d.n),
    style: chip(String(d.n) === String(night))
  }, d.label))), React.createElement("input", {
    value: q,
    onChange: e => setQ(e.target.value),
    placeholder: "Search this night's sets",
    "aria-label": "Search sets",
    style: {
      width: "100%",
      boxSizing: "border-box",
      marginTop: 8,
      padding: "9px 11px",
      borderRadius: "var(--rad-sm)",
      border: "1px solid var(--line-2)",
      background: "var(--paper)",
      color: "var(--ink)",
      fontSize: 14,
      outline: "none"
    }
  })), React.createElement("div", {
    style: {
      flex: 1,
      minHeight: 0,
      overflowY: "auto",
      padding: "0 16px"
    }
  }, sets.map(a => {
    var st = stageOf(a.stage);
    return React.createElement("button", {
      key: a.id,
      "data-pick-artist": a.id,
      onClick: () => onApply({
        artistId: a.id
      }, night),
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8,
        width: "100%",
        textAlign: "left",
        padding: "10px 2px",
        background: "none",
        border: "none",
        borderTop: "1px solid var(--line)",
        cursor: "pointer",
        color: "var(--ink)",
        fontFamily: "inherit"
      }
    }, React.createElement("span", {
      "aria-hidden": "true",
      style: {
        width: 4,
        alignSelf: "stretch",
        borderRadius: 3,
        background: st ? st.color : "var(--line-2)"
      }
    }), React.createElement("span", {
      style: {
        flex: 1,
        minWidth: 0,
        fontSize: 14,
        fontWeight: 600,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap"
      }
    }, saved.has(a.id) ? "★ " : "", a.name), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 0.8,
        color: "var(--ink-2)",
        flexShrink: 0
      }
    }, [st && st.short, setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : a.start && fmt12(a.start)].filter(Boolean).join(" · ")));
  }), !sets.length && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1,
      color: "var(--ink-2)",
      padding: "12px 0"
    }
  }, "NO SETS MATCH"), React.createElement("div", {
    className: "duo-label",
    style: {
      color: "var(--ink-3)",
      margin: "12px 0 6px"
    }
  }, "OR JUST THE STAGE"), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      flexWrap: "wrap",
      paddingBottom: 12
    }
  }, stages.map(s => React.createElement("button", {
    key: s.id,
    "data-pick-stage": s.id,
    onClick: () => onApply({
      stageId: s.id
    }, night),
    style: chip(false)
  }, s.short || s.name)))), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      padding: "10px 16px calc(12px + env(safe-area-inset-bottom))",
      borderTop: "1px solid var(--line)",
      flexShrink: 0
    }
  }, React.createElement("button", {
    onClick: onClose,
    style: {
      ...chip(false),
      flex: 1,
      padding: "11px 0"
    }
  }, "CANCEL"), React.createElement("button", {
    "data-pick-unknown": true,
    onClick: () => onApply({
      unknown: true
    }, night),
    style: {
      ...chip(false),
      flex: 2,
      padding: "11px 0"
    }
  }, "UNKNOWN / NOT SURE"))));
}
function ImportReview({
  results,
  moments,
  onClose,
  onPatch,
  onMove
}) {
  useEscapeToClose(onClose);
  var byId = React.useMemo(() => {
    var m = {};
    for (var night of Object.keys(moments || {})) {
      for (var mo of moments[night] || []) if (mo && mo.id) m[mo.id] = mo;
    }
    return m;
  }, [moments]);
  var [sel, setSel] = React.useState(() => new Set());
  var [picking, setPicking] = React.useState(null);
  var rows = React.useMemo(() => (results || []).filter(r => r.momentId && byId[r.momentId]).map(r => {
    var m = byId[r.momentId];
    var {
      fid,
      cfg,
      artists,
      stages
    } = _momentFestival(m);
    var artist = m.artistId ? artists.find(a => a.id === m.artistId) || null : null;
    var stageId = artist ? artist.stage : m.stageId || null;
    var stage = stageId ? stages.find(s => s.id === stageId) || UNPLACED_STAGE : null;
    var day = cfg && cfg.dayDates && cfg.dayDates[m.night];
    var reg = FESTIVALS_REGISTRY.find(e => e.config.id === fid);
    return {
      id: m.id,
      m,
      name: r.name || "",
      fid,
      artist,
      stage,
      day,
      fest: reg ? reg.config.shortName || reg.config.name : fid,
      review: _momentNeedsReview(m)
    };
  }), [results, byId]);
  var groups = React.useMemo(() => {
    var out = new Map();
    for (var r of rows) {
      var k = `${r.fid}|${r.m.night}`;
      if (!out.has(k)) out.set(k, {
        key: k,
        fest: r.fest,
        day: r.day,
        night: r.m.night,
        stages: new Map()
      });
      var g = out.get(k),
        sk = r.stage ? r.stage.id : "";
      if (!g.stages.has(sk)) g.stages.set(sk, {
        stage: r.stage,
        rows: []
      });
      g.stages.get(sk).rows.push(r);
    }
    return [...out.values()].sort((a, b) => Number(a.night) - Number(b.night));
  }, [rows]);
  if (!rows.length) return null;
  var need = rows.filter(r => r.review).length;
  var toggle = id => setSel(s => {
    var n = new Set(s);
    n.has(id) ? n.delete(id) : n.add(id);
    return n;
  });
  var pickMoments = (picking || []).map(id => byId[id]).filter(Boolean);
  var oneFestival = new Set([...sel].map(id => byId[id] && _momentFestival(byId[id]).fid)).size <= 1;
  var apply = (choice, night) => {
    var patch = _retagPatch(choice);
    if (!patch) return;
    var ids = picking || [];
    var moving = choice.artistId ? ids.filter(id => byId[id] && String(byId[id].night) !== String(night)) : [];
    var staying = ids.filter(id => !moving.includes(id));
    if (staying.length) onPatch?.(staying, patch);
    for (var id of moving) onMove?.(id, night, patch);
    try {
      window.plurskyHaptic?.("LIGHT");
    } catch {}
    setPicking(null);
    setSel(new Set());
  };
  var basis = m => {
    var src = (_TAG_SOURCE_LABEL[m.tagSource] || {}).text;
    var t = typeof m.takenAt === "string" && m.takenAt.length >= 16 ? m.takenAt.slice(11, 16) : null;
    return [src, t && `shot ${t}`, m.locationSource === "gps" ? "GPS" : null].filter(Boolean).join(" · ");
  };
  var mono = {
    fontFamily: "var(--f-ui)",
    letterSpacing: "0.14em",
    fontWeight: 400,
    textTransform: "uppercase",
    lineHeight: 1.27
  };
  return React.createElement("div", {
    onClick: onClose,
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 270,
      background: "rgba(var(--shade-rgb),0.55)",
      display: "flex",
      alignItems: "flex-end",
      justifyContent: "center",
      animation: "fadeIn .18s"
    }
  }, React.createElement("div", {
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Review imported moments",
    "data-import-review": true,
    onClick: e => e.stopPropagation(),
    style: {
      width: "100%",
      maxWidth: 520,
      maxHeight: "86vh",
      background: "var(--s1)",
      borderRadius: "var(--rad-lg) var(--rad-lg) 0 0",
      border: "none",
      boxShadow: "var(--e2)",
      display: "flex",
      flexDirection: "column",
      overflow: "hidden"
    }
  }, React.createElement("div", {
    style: {
      padding: "14px 18px 10px",
      borderBottom: "1px solid var(--line)",
      flexShrink: 0
    }
  }, React.createElement("div", {
    className: "duo-headline",
    style: {
      color: "var(--ink)"
    }
  }, need === 0 ? React.createElement(React.Fragment, null, "All ", rows.length, " tagged") : React.createElement(React.Fragment, null, need, " need", need === 1 ? "s" : "", " a set")), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      marginTop: 4
    }
  }, React.createElement("div", {
    "data-review-counts": true,
    style: {
      ...mono,
      fontSize: 11,
      color: "var(--ink-2)",
      flex: 1
    }
  }, [(results || []).some(r => r.name) && `${rows.length} IMPORTED`, need ? `${need} NEED REVIEW` : "ALL ANSWERED"].filter(Boolean).join(" · ")), need > 0 && React.createElement("button", {
    onClick: () => setSel(new Set(rows.filter(r => r.review).map(r => r.id))),
    className: "duo-link"
  }, "Select these"))), React.createElement("div", {
    style: {
      flex: 1,
      minHeight: 0,
      overflowY: "auto",
      WebkitOverflowScrolling: "touch",
      padding: "4px 12px 8px"
    }
  }, groups.map(g => React.createElement("div", {
    key: g.key,
    "data-review-group": g.key
  }, React.createElement("div", {
    style: {
      ...mono,
      fontSize: 11,
      color: "var(--ink-2)",
      margin: "12px 2px 4px"
    }
  }, [g.fest && g.fest.toUpperCase(), g.day ? (g.day.name || g.day.short || "").toUpperCase() : `NIGHT ${g.night}`].filter(Boolean).join(" · ")), [...g.stages.values()].map(sg => React.createElement("div", {
    key: sg.stage ? sg.stage.id : "none"
  }, React.createElement("div", {
    style: {
      ...mono,
      fontSize: 11,
      color: "var(--text-2)",
      margin: "6px 4px 3px"
    }
  }, sg.stage ? (sg.stage.name || sg.stage.short).toUpperCase() : "NO STAGE YET"), sg.rows.map(r => {
    var on = sel.has(r.id);
    return React.createElement("div", {
      key: r.id,
      "data-review-row": r.id,
      "data-review-state": r.review ? "review" : "ok",
      style: {
        display: "flex",
        alignItems: "center",
        gap: 9,
        padding: "7px 8px",
        marginBottom: 4,
        borderRadius: "var(--rad-sm)",
        background: r.review ? "rgba(var(--signal-rgb),0.07)" : "transparent",
        border: r.review ? "1px solid rgba(var(--signal-rgb),0.45)" : "1px solid var(--line)"
      }
    }, React.createElement("button", {
      onClick: () => toggle(r.id),
      role: "checkbox",
      "aria-checked": on,
      "aria-label": `Select ${_momentMediaLabel(r.m)}`,
      style: {
        width: 44,
        height: 44,
        minWidth: 44,
        minHeight: 44,
        flexShrink: 0,
        cursor: "pointer",
        padding: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        border: "none",
        background: "transparent"
      }
    }, React.createElement("span", {
      "aria-hidden": "true",
      style: {
        width: 24,
        height: 24,
        borderRadius: 6,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxSizing: "border-box",
        border: on ? "none" : "1.5px solid var(--line-2)",
        background: on ? "var(--acc)" : "transparent",
        color: "var(--on-acc)",
        fontSize: 13,
        lineHeight: "24px"
      }
    }, on ? "✓" : "")), React.createElement(_ReviewThumb, {
      moment: r.m
    }), React.createElement("button", {
      onClick: () => setPicking([r.id]),
      "aria-label": `Change the tag for ${_momentMediaLabel(r.m)}`,
      style: {
        flex: 1,
        minWidth: 0,
        textAlign: "left",
        background: "none",
        border: "none",
        padding: 0,
        cursor: "pointer",
        color: "var(--ink)",
        fontFamily: "inherit"
      }
    }, React.createElement("div", {
      className: "duo-name",
      style: {
        fontSize: 15,
        lineHeight: 1.25,
        fontWeight: r.artist ? 700 : 500,
        color: r.artist ? "var(--ink)" : r.review ? "var(--acc-ink)" : "var(--ink-2)"
      }
    }, r.artist ? r.artist.name : r.m.tagSource === "unknown" ? "Unknown" : r.stage ? "Set not picked" : "No set matched"), React.createElement("div", {
      style: {
        ...mono,
        fontSize: 11,
        color: "var(--ink-2)",
        marginTop: 2,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap"
      }
    }, [r.fest, r.day ? r.day.short : `NIGHT ${r.m.night}`, r.stage && r.stage.short].filter(Boolean).join(" · ")), React.createElement("div", {
      "data-review-basis": true,
      style: {
        fontSize: 10.5,
        color: "var(--ink-2)",
        marginTop: 2,
        opacity: 0.85,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap"
      }
    }, basis(r.m))), React.createElement("span", {
      style: {
        ...mono,
        flexShrink: 0,
        fontSize: 11,
        color: "var(--acc-ink)"
      }
    }, r.review ? "Fix" : "✓"));
  })))))), React.createElement("div", {
    style: {
      padding: "10px 14px calc(12px + env(safe-area-inset-bottom))",
      borderTop: "1px solid var(--line)",
      flexShrink: 0
    }
  }, sel.size > 0 ? React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      alignItems: "center"
    }
  }, React.createElement("div", {
    style: {
      ...mono,
      fontSize: 11,
      color: "var(--ink-2)",
      flex: 1
    }
  }, oneFestival ? `${sel.size} SELECTED` : "SELECT ONE FESTIVAL'S MOMENTS"), React.createElement("button", {
    onClick: () => setSel(new Set()),
    className: "duo-chip"
  }, React.createElement("span", null, "Clear")), React.createElement("button", {
    "data-review-batch": true,
    disabled: !oneFestival,
    onClick: () => setPicking([...sel]),
    className: "duo-btn",
    style: {
      minHeight: 44,
      padding: "0 16px",
      fontSize: 15,
      background: oneFestival ? "var(--acc)" : "var(--s3)",
      color: oneFestival ? "var(--on-acc)" : "var(--ink-2)",
      cursor: oneFestival ? "pointer" : "default"
    }
  }, "Tag ", sel.size)) : React.createElement("button", {
    "data-review-done": true,
    onClick: onClose,
    className: "duo-btn pri",
    style: {
      width: "100%",
      minHeight: 48,
      fontSize: 15
    }
  }, need === 0 ? `Looks right · ${rows.length} saved` : `Done · ${need} left to review later`))), pickMoments.length > 0 && React.createElement(_ReviewPicker, {
    moments: pickMoments,
    onClose: () => setPicking(null),
    onApply: apply
  }));
}
function MomentStorage({
  all,
  onChange
}) {
  var [usage, setUsage] = React.useState(null);
  var [busy, setBusy] = React.useState(false);
  var [confirming, setConfirming] = React.useState(null);
  var refresh = React.useCallback(async () => {
    try {
      if (navigator.storage?.estimate) {
        var e = await navigator.storage.estimate();
        setUsage({
          used: e.usage || 0,
          quota: e.quota || 0
        });
      } else setUsage({
        used: null,
        quota: null
      });
    } catch {
      setUsage({
        used: null,
        quota: null
      });
    }
  }, []);
  React.useEffect(() => {
    refresh();
  }, [refresh, all]);
  var totalMoments = Object.values(all).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
  if (totalMoments === 0) return null;
  var fmtBytes = b => {
    if (b == null) return "—";
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / 1048576).toFixed(1)} MB`;
    return `${(b / 1073741824).toFixed(2)} GB`;
  };
  var usedPct = usage?.quota ? Math.round(usage.used / usage.quota * 100) : null;
  var handlePurge = async target => {
    setBusy(true);
    try {
      if (target === "all") await _purgeAllMoments();else await _purgeNightMoments(target);
    } finally {
      setBusy(false);
      setConfirming(null);
      onChange?.();
    }
  };
  var DAYS = window.DAYS || [];
  return React.createElement("div", {
    style: {
      marginTop: 22,
      padding: "14px 16px",
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      border: "none",
      borderRadius: "var(--rad-md)"
    }
  }, React.createElement("div", {
    className: "duo-label",
    style: {
      color: "var(--ink-3)",
      marginBottom: 10
    }
  }, "STORAGE"), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "baseline",
      marginBottom: 4
    }
  }, React.createElement("span", {
    style: {
      fontSize: 13,
      color: "var(--ink)"
    }
  }, totalMoments, " moment", totalMoments === 1 ? "" : "s"), usage?.used != null && React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1,
      color: "var(--ink-2)",
      fontWeight: 600
    }
  }, fmtBytes(usage.used), usage.quota ? ` / ${fmtBytes(usage.quota)}` : "")), usedPct != null && React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      height: 4,
      background: "var(--paper)",
      borderRadius: 4,
      overflow: "hidden",
      marginBottom: usedPct > 80 ? 6 : 10
    }
  }, React.createElement("div", {
    style: {
      height: "100%",
      width: `${Math.min(100, usedPct)}%`,
      background: usedPct > 80 ? "var(--ember)" : "var(--horizon)",
      transition: "width 0.3s"
    }
  })), usedPct > 80 && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      marginBottom: 10,
      color: "var(--ember-ink)",
      background: "rgba(var(--signal-rgb),0.10)",
      border: "1px solid rgba(var(--signal-rgb),0.3)",
      borderRadius: 8,
      padding: "6px 10px"
    }
  }, "⚠ STORAGE ", usedPct, "% FULL · PURGE OLD NIGHTS TO FREE SPACE")), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 4,
      marginTop: 4
    }
  }, DAYS.map(d => {
    var list = all[d.n] || [];
    if (list.length === 0) return null;
    var photos = list.filter(m => m.photoId && m.kind !== "video").length;
    var videos = list.filter(m => m.kind === "video").length;
    var isConfirm = confirming === d.n;
    return React.createElement("div", {
      key: d.n,
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "8px 10px",
        borderRadius: 8,
        background: isConfirm ? "rgba(var(--signal-rgb),0.10)" : "var(--paper)",
        border: isConfirm ? "1px solid rgba(var(--signal-rgb),0.5)" : "1px solid var(--line)"
      }
    }, React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      style: {
        fontSize: 13,
        color: "var(--ink)"
      }
    }, d.label, " ", React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 10,
        letterSpacing: 1,
        color: "var(--ink-2)",
        fontWeight: 600
      }
    }, "· ", list.length, " TOTAL")), (photos > 0 || videos > 0) && React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1,
        color: "var(--ink-2)",
        marginTop: 2,
        fontWeight: 600
      }
    }, photos > 0 && `${photos} PHOTO${photos === 1 ? "" : "S"}`, photos > 0 && videos > 0 && " · ", videos > 0 && `${videos} VIDEO${videos === 1 ? "" : "S"}`)), isConfirm ? React.createElement("div", {
      style: {
        display: "flex",
        gap: 4
      }
    }, React.createElement("button", {
      onClick: () => setConfirming(null),
      disabled: busy,
      className: "mono",
      style: {
        padding: "4px 9px",
        borderRadius: 999,
        background: "transparent",
        border: "1px solid var(--line-2)",
        color: "var(--ink)",
        cursor: "pointer",
        fontSize: 9,
        letterSpacing: 1,
        fontWeight: 700
      }
    }, "CANCEL"), React.createElement("button", {
      onClick: () => handlePurge(d.n),
      disabled: busy,
      className: "mono",
      style: {
        padding: "4px 9px",
        borderRadius: 999,
        background: "var(--ember)",
        color: "var(--on-ember)",
        border: "none",
        cursor: "pointer",
        fontSize: 9,
        letterSpacing: 1,
        fontWeight: 700,
        minHeight: 44,
        minWidth: 44
      }
    }, busy ? "..." : "DELETE")) : React.createElement("button", {
      onClick: () => setConfirming(d.n),
      "aria-label": "Clear night",
      className: "mono",
      style: {
        minHeight: 44,
        minWidth: 44,
        padding: "0 12px",
        borderRadius: 999,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        background: "transparent",
        border: "1px solid var(--line-2)",
        color: "var(--ink-2)",
        cursor: "pointer",
        fontSize: 9,
        letterSpacing: 1,
        fontWeight: 700
      }
    }, "CLEAR"));
  })), totalMoments > 0 && React.createElement("div", {
    style: {
      marginTop: 10,
      paddingTop: 10,
      borderTop: "1px solid var(--line)"
    }
  }, confirming === "all" ? React.createElement("div", {
    style: {
      padding: "10px 12px",
      borderRadius: 8,
      background: "rgba(var(--signal-rgb),0.10)",
      border: "1px solid rgba(var(--signal-rgb),0.5)",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8
    }
  }, React.createElement("span", {
    style: {
      fontSize: 13,
      color: "var(--ink)"
    }
  }, "Delete all ", totalMoments, " moments?"), React.createElement("div", {
    style: {
      display: "flex",
      gap: 4,
      flexShrink: 0
    }
  }, React.createElement("button", {
    onClick: () => setConfirming(null),
    disabled: busy,
    className: "mono",
    style: {
      padding: "5px 10px",
      borderRadius: 999,
      background: "transparent",
      border: "1px solid var(--line-2)",
      color: "var(--ink)",
      cursor: "pointer",
      fontSize: 9,
      letterSpacing: 1,
      fontWeight: 700
    }
  }, "NO"), React.createElement("button", {
    onClick: () => handlePurge("all"),
    disabled: busy,
    className: "mono",
    style: {
      padding: "5px 10px",
      borderRadius: 999,
      background: "var(--ember)",
      color: "var(--on-ember)",
      border: "none",
      cursor: "pointer",
      fontSize: 9,
      letterSpacing: 1,
      fontWeight: 700
    }
  }, busy ? "..." : "DELETE ALL"))) : React.createElement("button", {
    onClick: () => setConfirming("all"),
    className: "mono",
    style: {
      minHeight: 44,
      padding: "8px 14px",
      width: "100%",
      borderRadius: 8,
      background: "transparent",
      border: "1px dashed var(--line-2)",
      color: "var(--ink-2)",
      cursor: "pointer",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "🗑  CLEAR ALL MEMORIES")));
}
function _ReelNextThumb({
  moment,
  onPick
}) {
  var url = useMomentPhoto(moment.kind === "video" ? null : moment.photoId);
  var a = moment.artistId ? ARTISTS.find(x => x.id === moment.artistId) : null;
  return React.createElement("button", {
    onClick: onPick,
    "aria-label": `Play ${a?.name || "next moment"}`,
    style: {
      width: 56,
      height: 56,
      borderRadius: 14,
      overflow: "hidden",
      padding: 0,
      flexShrink: 0,
      border: "none",
      background: "var(--paper-2)",
      color: "var(--text-2)",
      fontSize: 18,
      cursor: "pointer"
    }
  }, url ? React.createElement("img", {
    src: url,
    alt: "",
    style: {
      width: "100%",
      height: "100%",
      objectFit: "cover"
    }
  }) : moment.kind === "video" ? "▶" : "");
}
function MemoryReel({
  moments,
  festival,
  nightLabel,
  night,
  onClose,
  onOpenArtist,
  onMakeVideo
}) {
  var [idx, setIdx] = React.useState(0);
  var [ended, setEnded] = React.useState(false);
  var [prog, setProg] = React.useState(0);
  var pausedRef = React.useRef(false);
  var [pausedUI, setPausedUI] = React.useState(false);
  var m = moments[idx];
  var url = useMomentPhoto(m?.photoId);
  var vidRef = React.useRef(null);
  var advanceRef = React.useRef(() => {});
  var artist = m?.artistId ? ARTISTS.find(a => a.id === m.artistId) : null;
  var stage = artist ? STAGES.find(s => s.id === artist.stage) : null;
  var est = useSetlistSong(artist, m?.takenAt);
  var song = m?.confirmedSong || est?.song;
  var PHOTO_MS = 3800;
  var dur = m?.kind === "video" ? Math.min(m.duration || 6, 15) * 1000 : PHOTO_MS;
  advanceRef.current = () => {
    if (idx + 1 >= moments.length) {
      setEnded(true);
    } else {
      setIdx(idx + 1);
    }
  };
  var setPaused = v => {
    pausedRef.current = v;
    setPausedUI(v);
    var vid = vidRef.current;
    if (vid) {
      if (v) vid.pause();else vid.play().catch(() => {});
    }
  };
  React.useEffect(() => {
    if (ended || !m) return;
    var raf,
      last = performance.now(),
      acc = 0,
      stop = false;
    setProg(0);
    var tick = now => {
      if (stop) return;
      var dt = Math.min(now - last, 100);
      last = now;
      if (!pausedRef.current) {
        acc += dt;
        var p = Math.min(1, acc / dur);
        setProg(p);
        if (p >= 1) {
          advanceRef.current();
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
    };
  }, [idx, ended, dur]);
  useEscapeToClose(onClose);
  React.useEffect(() => {
    var onKey = e => {
      if (e.key === "ArrowRight") advanceRef.current();
      if (e.key === "ArrowLeft") setIdx(i => Math.max(0, i - 1));
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  React.useEffect(() => {
    var onVis = () => {
      if (document.hidden) setPaused(true);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  useSolePlayer(!ended && !pausedUI, () => setPaused(true));
  var holdRef = React.useRef({
    t: null,
    held: false
  });
  var onDown = () => {
    holdRef.current.held = false;
    holdRef.current.t = setTimeout(() => {
      holdRef.current.held = true;
      setPaused(true);
    }, 180);
  };
  var onUp = (e, side) => {
    clearTimeout(holdRef.current.t);
    if (holdRef.current.held) {
      setPaused(false);
      return;
    }
    if (side === "prev") {
      if (idx > 0) setIdx(idx - 1);
    } else advanceRef.current();
  };
  var fmtTime = (() => {
    if (!m?.takenAt) return null;
    try {
      var [h, mm] = (m.takenAt.split(" ")[1] || "").split(":").map(Number);
      var ap = h >= 12 ? "PM" : "AM";
      return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${ap}`;
    } catch {
      return null;
    }
  })();
  var tagged = moments.filter(x => x.artistId).length;
  var vids = moments.filter(x => x.kind === "video").length;
  return React.createElement("div", {
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 250,
      background: "var(--paper)",
      overflow: "hidden",
      animation: "fadeIn .2s"
    }
  }, React.createElement("style", null, `@keyframes reelMedia{from{opacity:0;transform:scale(1.02)}to{opacity:1;transform:none}}@keyframes reelIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}`), !ended ? React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "var(--paper)"
    }
  }, url && (m.kind === "video" ? React.createElement("video", {
    ref: vidRef,
    key: m.id,
    src: url,
    autoPlay: true,
    playsInline: true,
    muted: true,
    onEnded: () => advanceRef.current(),
    style: {
      width: "100%",
      height: "100%",
      objectFit: "contain",
      animation: "reelMedia 220ms ease-out"
    }
  }) : React.createElement("img", {
    key: m.id,
    src: url,
    alt: "",
    style: {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      animation: "reelMedia 220ms ease-out"
    }
  })), React.createElement("div", {
    style: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: 120,
      background: "linear-gradient(180deg, rgba(var(--shade-rgb),0.45), transparent)",
      pointerEvents: "none"
    }
  })), React.createElement("div", {
    onPointerDown: onDown,
    onPointerUp: e => onUp(e, "prev"),
    style: {
      position: "absolute",
      left: 0,
      top: 60,
      bottom: 0,
      width: "33%",
      zIndex: 4
    }
  }), React.createElement("div", {
    onPointerDown: onDown,
    onPointerUp: e => onUp(e, "next"),
    style: {
      position: "absolute",
      right: 0,
      top: 60,
      bottom: 0,
      width: "67%",
      zIndex: 4
    }
  }), React.createElement("div", {
    style: {
      position: "absolute",
      top: "calc(10px + env(safe-area-inset-top, 0px))",
      left: 12,
      right: 12,
      display: "flex",
      gap: 4,
      zIndex: 6
    }
  }, moments.map((_, i) => React.createElement("div", {
    key: i,
    style: {
      flex: 1,
      height: 2,
      borderRadius: 2,
      background: "rgba(var(--ink-rgb),0.28)",
      overflow: "hidden"
    }
  }, React.createElement("div", {
    style: {
      height: "100%",
      background: i === idx ? "var(--signal)" : "rgba(var(--ink-rgb),0.9)",
      width: i < idx ? "100%" : i === idx ? `${prog * 100}%` : "0%",
      transition: i === idx ? "none" : "width .2s"
    }
  })))), React.createElement("button", {
    onClick: onClose,
    "aria-label": "Close",
    style: {
      ...fieldIconBtn,
      position: "absolute",
      top: "calc(18px + env(safe-area-inset-top, 0px))",
      right: 8,
      zIndex: 7,
      color: "var(--ink)"
    }
  }, React.createElement("span", {
    style: {
      width: 36,
      height: 36,
      borderRadius: 18,
      background: "var(--chrome)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, React.createElement("svg", {
    width: "18",
    height: "18",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round"
  }, React.createElement("path", {
    d: "M6 6 L18 18 M18 6 L6 18"
  })))), React.createElement("div", {
    key: `sheet-${idx}`,
    style: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 6,
      background: "var(--paper-3)",
      color: "var(--ink)",
      borderRadius: "14px 14px 0 0",
      padding: "8px 20px calc(16px + env(safe-area-inset-bottom, 0px))",
      animation: "reelIn 200ms ease-out"
    }
  }, React.createElement("div", {
    "aria-hidden": "true",
    style: {
      display: "flex",
      justifyContent: "center",
      marginBottom: 8
    }
  }, React.createElement("div", {
    style: {
      width: 36,
      height: 5,
      borderRadius: 3,
      background: "var(--line-2)"
    }
  })), React.createElement("div", {
    style: {
      fontSize: 11,
      lineHeight: "14px",
      fontWeight: 600,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--text-2)",
      fontVariantNumeric: "tabular-nums"
    }
  }, [stage?.name, nightLabel, fmtTime].filter(Boolean).join(" · ")), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      marginTop: 4
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    style: {
      fontSize: 22,
      lineHeight: "28px",
      fontWeight: 700,
      overflowWrap: "anywhere"
    }
  }, artist?.name || "A moment"), song && React.createElement("div", {
    style: {
      marginTop: 2,
      fontSize: 15,
      lineHeight: "21px",
      color: "var(--text-2)"
    }
  }, "♫ ", song, m.confirmedSong ? " · Shazamed" : "")), React.createElement("button", {
    onClick: () => setPaused(!pausedUI),
    "aria-label": pausedUI ? "Play" : "Pause",
    style: fieldIconBtn
  }, React.createElement("svg", {
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "currentColor",
    "aria-hidden": "true"
  }, pausedUI ? React.createElement("path", {
    d: "M8 5 L19 12 L8 19 Z"
  }) : React.createElement(React.Fragment, null, React.createElement("rect", {
    x: "6",
    y: "5",
    width: "4",
    height: "14",
    rx: "1"
  }), React.createElement("rect", {
    x: "14",
    y: "5",
    width: "4",
    height: "14",
    rx: "1"
  }))))), idx + 1 < moments.length && React.createElement("div", {
    style: {
      marginTop: 12
    }
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      lineHeight: "14px",
      fontWeight: 600,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--text-2)",
      marginBottom: 6
    }
  }, "Up next"), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8
    }
  }, moments.slice(idx + 1, idx + 4).map((u, k) => React.createElement(_ReelNextThumb, {
    key: u.id,
    moment: u,
    onPick: () => setIdx(idx + 1 + k)
  }))))), pausedUI && React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      pointerEvents: "none",
      zIndex: 5
    }
  }, React.createElement("div", {
    style: {
      width: 64,
      height: 64,
      borderRadius: 64,
      background: "rgba(var(--shade-rgb),0.45)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--media-ink)",
      fontSize: 24
    }
  }, "❚❚"))) : React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      flexDirection: "column",
      justifyContent: "flex-end",
      padding: "0 20px calc(24px + env(safe-area-inset-bottom, 0px))",
      background: "var(--paper)",
      color: "var(--ink)",
      animation: "reelIn 220ms ease-out"
    }
  }, React.createElement("button", {
    onClick: onClose,
    "aria-label": "Close",
    style: {
      ...fieldIconBtn,
      position: "absolute",
      top: "calc(18px + env(safe-area-inset-top, 0px))",
      right: 8
    }
  }, React.createElement("svg", {
    width: "18",
    height: "18",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round"
  }, React.createElement("path", {
    d: "M6 6 L18 18 M18 6 L6 18"
  }))), React.createElement("div", {
    style: {
      fontSize: 11,
      lineHeight: "14px",
      fontWeight: 600,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--text-2)"
    }
  }, "That was"), React.createElement("h2", {
    style: {
      margin: "4px 0 0",
      fontSize: 34,
      lineHeight: "41px",
      fontWeight: 700
    }
  }, "Your ", nightLabel || "night"), React.createElement("div", {
    style: {
      marginTop: 6,
      fontSize: 15,
      lineHeight: "21px",
      color: "var(--text-2)",
      fontVariantNumeric: "tabular-nums"
    }
  }, moments.length, " ", moments.length === 1 ? "moment" : "moments", tagged ? ` · ${tagged} tagged` : "", vids ? ` · ${vids} ${vids === 1 ? "video" : "videos"}` : ""), React.createElement(FieldButton, {
    onClick: async () => {
      if (night != null && window._shareNightCollage) {
        await window._shareNightCollage(night, moments).catch(() => {});
        return;
      }
      var hero = _pickHeroMoment(moments) || moments.find(x => x.kind === "video") || moments.find(x => x.artistId) || moments[0];
      if (!hero) return;
      var a = hero.artistId ? ARTISTS.find(x => x.id === hero.artistId) : null;
      var s = a ? STAGES.find(x => x.id === a.stage) : null;
      var res = await _shareMoment(hero, {
        artistName: a?.name,
        songLabel: hero.confirmedSong || null,
        stageColor: s?.color,
        subLabel: nightLabel,
        festival
      }).catch(() => ({
        ok: false,
        reason: "encode_fail"
      }));
      var why = _shareMomentFailText(res);
      if (why) window.plurskyToast?.(why, {
        error: true
      });
    },
    style: {
      marginTop: 24
    }
  }, "Share the night"), React.createElement(FieldButton, {
    kind: "secondary",
    onClick: () => {
      setEnded(false);
      setIdx(0);
    },
    style: {
      marginTop: 8
    }
  }, "Replay"), onMakeVideo && moments.length >= 3 && React.createElement("button", {
    onClick: () => {
      onClose();
      onMakeVideo();
    },
    style: {
      ...fieldIconBtn,
      width: "100%",
      marginTop: 4,
      color: "var(--text-2)",
      fontSize: 15,
      fontWeight: 500
    }
  }, "Create recap video")));
}
function _MemoryStoryBeat({
  moment,
  isLast,
  onOpen
}) {
  var thumb = useMomentThumb(moment),
    {
      url
    } = thumb;
  var artist = moment.artistId ? ARTISTS.find(a => a.id === moment.artistId) : null;
  var stage = artist ? STAGES.find(s => s.id === artist.stage) : null;
  var estSong = useSetlistSong(artist, moment.takenAt);
  var song = moment.confirmedSong || estSong?.song;
  var accent = "var(--text-2)";
  var time = (() => {
    if (!moment.takenAt) return null;
    try {
      var [h, mm] = (moment.takenAt.split(" ")[1] || "").split(":").map(Number);
      var ap = h >= 12 ? "PM" : "AM";
      return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${ap}`;
    } catch {
      return null;
    }
  })();
  return React.createElement("div", {
    style: {
      display: "flex",
      gap: 12,
      position: "relative"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      flexShrink: 0,
      width: 14
    }
  }, React.createElement("div", {
    style: {
      width: 11,
      height: 11,
      borderRadius: 11,
      background: "var(--text-3)",
      marginTop: 5
    }
  }), !isLast && React.createElement("div", {
    style: {
      flex: 1,
      width: 2,
      background: "var(--line)",
      marginTop: 2
    }
  })), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0,
      paddingBottom: 20
    }
  }, time && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      fontWeight: 700,
      marginBottom: 3
    }
  }, time), artist ? React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 20,
      lineHeight: 1.05,
      color: "var(--ink)"
    }
  }, artist.name) : React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 18,
      fontStyle: "italic",
      color: "var(--muted)"
    }
  }, "A moment"), song && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 0.8,
      color: accent,
      fontWeight: 700,
      marginTop: 3
    }
  }, "♫ ", song, moment.confirmedSong ? " · SHAZAMED" : ""), stage && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 1.1,
      color: "var(--muted)",
      marginTop: 2
    }
  }, stage.name.toUpperCase()), (url || thumb.noPoster) && React.createElement("button", {
    onClick: onOpen,
    "aria-label": "Open moment",
    style: {
      marginTop: 8,
      padding: 0,
      border: "none",
      background: "none",
      cursor: "pointer",
      display: "block",
      width: "100%",
      position: "relative"
    }
  }, moment.kind === "video" ? React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      width: "100%",
      height: 300,
      borderRadius: 12,
      overflow: "hidden",
      background: "var(--paper)"
    }
  }, React.createElement(_ThumbMedia, {
    moment: moment,
    thumb: thumb,
    showLength: false
  })), React.createElement("span", {
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      pointerEvents: "none"
    }
  }, React.createElement("span", {
    style: {
      width: 52,
      height: 52,
      borderRadius: 52,
      background: "rgba(var(--shade-rgb),0.5)",
      color: "var(--media-ink)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 19,
      paddingLeft: 3
    }
  }, "▶")), React.createElement(_VideoBadge, {
    seconds: moment.duration,
    style: {
      position: "absolute",
      bottom: 8,
      right: 8
    }
  })) : React.createElement("img", {
    src: url,
    alt: _momentMediaLabel(moment),
    loading: "lazy",
    decoding: "async",
    style: {
      width: "100%",
      borderRadius: 12,
      display: "block",
      maxHeight: 340,
      objectFit: "cover"
    }
  }), moment.favorite && React.createElement(_FavBadge, {
    style: {
      top: 8,
      left: 8
    }
  }))));
}
function _ScrubPreview({
  moment
}) {
  var thumb = useMomentThumb(moment),
    {
      url
    } = thumb;
  return React.createElement("div", {
    style: {
      width: 56,
      height: 56,
      borderRadius: 10,
      overflow: "hidden",
      border: "1.5px solid var(--ink)",
      background: "var(--paper)",
      flexShrink: 0,
      boxShadow: "0 4px 14px rgba(var(--shade-rgb),0.4)"
    }
  }, React.createElement(_ThumbMedia, {
    moment: moment,
    thumb: thumb,
    showLength: false
  }));
}
function NightScrubber({
  moments,
  onSeek
}) {
  var trackRef = React.useRef(null);
  var [active, setActive] = React.useState(null);
  var timed = React.useMemo(() => (moments || []).map(m => ({
    m,
    t: _momentCaptureMs(m)
  })).sort((a, b) => a.t - b.t), [moments]);
  if (timed.length < 2) return null;
  var t0 = timed[0].t,
    t1 = timed[timed.length - 1].t;
  var span = Math.max(1, t1 - t0);
  var fracOf = i => (timed[i].t - t0) / span;
  var idxFromX = clientX => {
    var el = trackRef.current;
    if (!el) return 0;
    var r = el.getBoundingClientRect();
    var f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    var best = 0,
      bd = Infinity;
    for (var i = 0; i < timed.length; i++) {
      var d = Math.abs(fracOf(i) - f);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };
  var down = e => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    var i = idxFromX(e.clientX);
    if (i !== active) {
      try {
        window.plurskyHaptic?.("LIGHT");
      } catch {}
    }
    setActive(i);
  };
  var move = e => {
    if (active == null) return;
    var i = idxFromX(e.clientX);
    if (i !== active) {
      try {
        window.plurskyHaptic?.("LIGHT");
      } catch {}
      setActive(i);
    }
  };
  var up = () => {
    if (active != null) onSeek?.(active);
    setActive(null);
  };
  var hourMarks = [];
  var firstHour = Math.ceil(t0 / 3600000) * 3600000;
  for (var h = firstHour; h <= t1; h += 3600000) hourMarks.push(h);
  var activeFrac = active != null ? fracOf(active) : null;
  return React.createElement("div", {
    style: {
      marginBottom: 16,
      userSelect: "none"
    }
  }, React.createElement("div", {
    style: {
      height: 66,
      display: "flex",
      alignItems: "flex-end",
      marginBottom: 4,
      position: "relative"
    }
  }, active != null && React.createElement("div", {
    style: {
      position: "absolute",
      bottom: 0,
      left: `clamp(0px, ${activeFrac * 100}%, 100%)`,
      transform: "translateX(-50%)",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 4,
      pointerEvents: "none"
    }
  }, React.createElement(_ScrubPreview, {
    moment: timed[active].m
  }), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 12,
      letterSpacing: 1,
      color: "var(--ink)",
      fontWeight: 700
    }
  }, _clock12(timed[active].t)))), React.createElement("div", {
    ref: trackRef,
    onPointerDown: down,
    onPointerMove: move,
    onPointerUp: up,
    onPointerCancel: up,
    role: "slider",
    "aria-label": "Scrub the night by time",
    "aria-valuemin": 0,
    "aria-valuemax": timed.length - 1,
    "aria-valuenow": active ?? 0,
    style: {
      position: "relative",
      height: 26,
      cursor: "pointer",
      touchAction: "none"
    }
  }, React.createElement("div", {
    style: {
      position: "absolute",
      left: 0,
      right: 0,
      top: 11,
      height: 4,
      borderRadius: 4,
      background: "var(--line)"
    }
  }), hourMarks.map((h, i) => {
    var f = (h - t0) / span;
    return React.createElement("div", {
      key: `h${i}`,
      style: {
        position: "absolute",
        left: `${f * 100}%`,
        top: 7,
        width: 1,
        height: 12,
        background: "var(--line-2)"
      }
    });
  }), timed.map((x, i) => {
    var on = i === active;
    var fav = x.m.favorite;
    return React.createElement("div", {
      key: x.m.id,
      style: {
        position: "absolute",
        left: `${fracOf(i) * 100}%`,
        top: on ? 4 : 8,
        transform: "translateX(-50%)",
        width: on ? 4 : 3,
        height: on ? 18 : 10,
        borderRadius: 3,
        background: fav ? "var(--signal)" : on ? "var(--ink)" : "var(--signal)",
        opacity: on ? 1 : 0.7,
        transition: "all .08s ease"
      }
    });
  })), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      marginTop: 2
    }
  }, React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 0.8,
      color: "var(--muted)",
      fontWeight: 700
    }
  }, _clock12(t0)), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 0.8,
      color: "var(--muted)",
      fontWeight: 700
    }
  }, _clock12(t1))));
}
function MemoryStory({
  allMoments,
  state,
  setState,
  onOpenLightbox,
  onPlayReel
}) {
  var [night, setNight] = React.useState(() => {
    var nights = [...new Set(allMoments.map(m => m.night))].sort((a, b) => a - b);
    return nights[0] || NOW.day || 1;
  });
  var nights = React.useMemo(() => [...new Set(allMoments.map(m => m.night))].sort((a, b) => a - b), [allMoments]);
  var beats = React.useMemo(() => {
    return allMoments.filter(m => m.night === night).sort((a, b) => {
      var ta = a.takenAt || "",
        tb = b.takenAt || "";
      if (ta && tb) return ta.localeCompare(tb);
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
  }, [allMoments, night]);
  if (allMoments.length === 0) {
    return React.createElement("p", {
      style: {
        margin: "24px 0 0",
        fontSize: 15,
        lineHeight: "21px",
        color: "var(--text-2)"
      }
    }, "No moments yet. Import from your camera roll above.");
  }
  var dayMeta = DAYS.find(d => d.n === night);
  var nightName = dayMeta ? dayMeta.label.charAt(0) + dayMeta.label.slice(1).toLowerCase() : `Night ${night}`;
  return React.createElement("div", {
    style: {
      marginTop: 16
    }
  }, nights.length > 1 && React.createElement("div", {
    role: "tablist",
    "aria-label": "Night",
    style: {
      display: "flex",
      gap: 8,
      marginBottom: 16
    }
  }, nights.map(n => {
    var dm = DAYS.find(d => d.n === n);
    var on = n === night;
    return React.createElement("button", {
      key: n,
      role: "tab",
      "aria-selected": on,
      onClick: () => setNight(n),
      style: {
        flex: 1,
        minHeight: 44,
        borderRadius: 14,
        cursor: "pointer",
        background: on ? "var(--paper-3)" : "transparent",
        border: on ? "1.5px solid var(--signal)" : "1px solid var(--line)",
        color: on ? "var(--ink)" : "var(--text-2)",
        fontSize: 13,
        lineHeight: "18px",
        fontWeight: 600,
        letterSpacing: "0.04em"
      }
    }, dm?.label || `DAY ${n}`);
  })), React.createElement("div", {
    style: {
      marginBottom: 16
    }
  }, React.createElement("h2", {
    style: {
      margin: 0,
      fontSize: 28,
      lineHeight: "34px",
      fontWeight: 700
    }
  }, nightName, " night"), React.createElement("div", {
    style: {
      marginTop: 2,
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)",
      fontVariantNumeric: "tabular-nums"
    }
  }, beats.length, " ", beats.length === 1 ? "moment" : "moments", " · your story")), React.createElement(NightScrubber, {
    moments: beats,
    onSeek: i => onOpenLightbox(beats, i)
  }), beats.length >= 2 && onPlayReel && React.createElement(FieldButton, {
    onClick: () => onPlayReel(beats, `${nightName} night`, night),
    style: {
      marginBottom: 20
    }
  }, React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "currentColor",
    "aria-hidden": "true"
  }, React.createElement("path", {
    d: "M8 5 L19 12 L8 19 Z"
  })), "Play · ", beats.length, " moments"), beats.map((m, i) => React.createElement(_MemoryStoryBeat, {
    key: m.id,
    moment: m,
    isLast: i === beats.length - 1,
    onOpen: () => onOpenLightbox(beats, i)
  })));
}
function _LazyMount({
  children,
  placeholder,
  minHeight = 120,
  rootMargin = "800px 0px",
  style
}) {
  var ref = React.useRef(null);
  var [visible, setVisible] = React.useState(false);
  var [measured, setMeasured] = React.useState(null);
  React.useEffect(() => {
    var el = ref.current;
    if (!el) return;
    if (!window.IntersectionObserver) {
      setVisible(true);
      return;
    }
    var obs = new IntersectionObserver(entries => {
      var e = entries[entries.length - 1];
      if (e.isIntersecting) {
        setVisible(true);
      } else {
        var h = el.offsetHeight;
        if (h) setMeasured(h);
        setVisible(false);
      }
    }, {
      rootMargin
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [rootMargin]);
  return React.createElement("div", {
    ref: ref,
    style: style
  }, visible ? children : placeholder != null ? placeholder : React.createElement("div", {
    "aria-hidden": "true",
    style: {
      height: measured || minHeight
    }
  }));
}
function _GridTile({
  moment,
  onClick,
  stackCount = 1
}) {
  var thumb = useMomentThumb(moment),
    {
      url
    } = thumb;
  var artist = moment.artistId ? ARTISTS.find(a => a.id === moment.artistId) : null;
  var stacked = stackCount > 1;
  return React.createElement("button", {
    onClick: onClick,
    style: {
      position: "relative",
      width: "100%",
      height: "100%",
      aspectRatio: "1 / 1",
      borderRadius: 10,
      overflow: "hidden",
      border: "1px solid var(--line)",
      background: url ? "var(--paper)" : "var(--paper-2)",
      padding: 0,
      cursor: "pointer",
      boxShadow: stacked ? "2.5px 2.5px 0 -0.5px var(--paper-2), 2.5px 2.5px 0 0 var(--line), 5px 5px 0 -1px var(--paper-2), 5px 5px 0 -0.5px var(--line)" : "none"
    }
  }, React.createElement(_ThumbMedia, {
    moment: moment,
    thumb: thumb,
    showLength: false
  }), moment.kind === "video" && React.createElement(_VideoBadge, {
    seconds: moment.duration,
    style: {
      position: "absolute",
      top: 5,
      right: 5
    }
  }), stacked && React.createElement("span", {
    className: "mono",
    "aria-label": `Burst of ${stackCount}`,
    style: {
      position: "absolute",
      top: 5,
      right: 5,
      display: "inline-flex",
      alignItems: "center",
      gap: 3,
      background: "rgba(var(--shade-rgb),0.6)",
      color: "var(--media-ink)",
      fontSize: 8,
      letterSpacing: 0.5,
      fontWeight: 700,
      padding: "2px 6px",
      borderRadius: 999,
      pointerEvents: "none"
    }
  }, React.createElement("span", {
    style: {
      fontSize: 9
    }
  }, "⧉"), stackCount), moment.favorite && React.createElement(_FavBadge, {
    style: {
      top: 5,
      left: 5
    }
  }), React.createElement("div", {
    style: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      background: "linear-gradient(0deg, rgba(var(--shade-rgb),0.8), transparent)",
      padding: "16px 6px 5px"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 7.5,
      letterSpacing: 0.5,
      color: artist ? "var(--ink)" : "rgba(var(--ink-rgb),0.7)",
      fontWeight: 700,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis"
    }
  }, artist ? artist.name.toUpperCase() : "+ TAP TO TAG")));
}
function _stackBursts(sorted, burstMs) {
  burstMs = burstMs || 4000;
  var stageOf = m => m.stageId || (m.artistId ? ARTISTS.find(a => a.id === m.artistId)?.stage : null) || null;
  var stacks = [];
  for (var m of sorted) {
    var last = stacks[stacks.length - 1];
    var t = _momentCaptureMs(m);
    if (last && m.kind === "image" && last.kind === "image" && (last.artistId || null) === (m.artistId || null) && (last.stageId || null) === stageOf(m) && Math.abs(last._t - t) <= burstMs) {
      last.items.push(m);
      last._t = t;
    } else {
      stacks.push({
        items: [m],
        kind: m.kind,
        artistId: m.artistId || null,
        stageId: stageOf(m),
        _t: t
      });
    }
  }
  return stacks;
}
function MemoryGrid({
  allMoments,
  onOpenLightbox
}) {
  var sorted = React.useMemo(() => allMoments.filter(m => m.photoId).slice().sort((a, b) => {
    var ta = a.takenAt || "",
      tb = b.takenAt || "";
    if (ta && tb) return tb.localeCompare(ta);
    return (b.createdAt || 0) - (a.createdAt || 0);
  }), [allMoments]);
  var stacks = React.useMemo(() => _stackBursts(sorted), [sorted]);
  if (!sorted.length) return null;
  return React.createElement("div", {
    "data-wall": true,
    style: {
      display: "grid",
      gridTemplateColumns: "repeat(3, 1fr)",
      gap: 6,
      marginTop: 4
    }
  }, stacks.map(st => {
    var hero = (st.items.length > 1 ? _pickHeroMoment(st.items) : st.items[0]) || st.items[0];
    var idx = sorted.indexOf(hero);
    return React.createElement(_LazyMount, {
      key: hero.id,
      rootMargin: "600px 0px",
      style: {
        aspectRatio: "1 / 1"
      },
      placeholder: React.createElement("div", {
        className: "skel",
        style: {
          width: "100%",
          height: "100%",
          borderRadius: 10
        }
      })
    }, React.createElement(_GridTile, {
      moment: hero,
      stackCount: st.items.length,
      onClick: () => onOpenLightbox(sorted, idx < 0 ? 0 : idx)
    }));
  }));
}
function MemoriesMapLens({
  moments,
  onPinTap
}) {
  var {
    pins,
    unplaced
  } = React.useMemo(() => {
    var byStage = new Map();
    var unplaced = 0;
    var _loop4 = function (m) {
        if (!m.photoId) return 0;
        var stageId = null;
        if (m.parsedGps && typeof gpsToMap === "function") {
          var p = gpsToMap(m.parsedGps.lat, m.parsedGps.lng);
          if (p && typeof _nearestStageId === "function") stageId = _nearestStageId(p.x, p.y);
        }
        var a = m.artistId ? ARTISTS.find(x => x.id === m.artistId) : null;
        if (!stageId && a) stageId = a.stage;
        var stage = stageId ? STAGES.find(s => s.id === stageId) : null;
        if (!stage || !Number.isFinite(stage.x) || !Number.isFinite(stage.y)) {
          unplaced++;
          return 0;
        }
        if (!byStage.has(stageId)) byStage.set(stageId, []);
        byStage.get(stageId).push(m);
      },
      _ret;
    for (var m of moments || []) {
      _ret = _loop4(m);
      if (_ret === 0) continue;
    }
    var pins = [...byStage.entries()].map(([id, items]) => ({
      id,
      items,
      stage: STAGES.find(s => s.id === id)
    })).sort((a, b) => b.items.length - a.items.length);
    return {
      pins,
      unplaced
    };
  }, [moments]);
  if (!pins.length) {
    return React.createElement("div", {
      style: {
        padding: "28px 14px",
        textAlign: "center",
        marginTop: 14,
        border: "1px dashed var(--line-2)",
        borderRadius: 14,
        background: "var(--paper-2)"
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.3,
        color: "var(--muted)",
        fontWeight: 700
      }
    }, "NO LOCATED MOMENTS YET — TAG A SET OR IMPORT GPS PHOTOS"));
  }
  var img = typeof FESTIVAL_CONFIG !== "undefined" ? FESTIVAL_CONFIG.mapImage : null;
  return React.createElement("div", {
    style: {
      marginTop: 14
    }
  }, React.createElement("div", {
    style: {
      position: "relative",
      width: "100%",
      aspectRatio: "1 / 1",
      borderRadius: 16,
      overflow: "hidden",
      border: "1px solid var(--line)",
      background: "var(--paper)"
    }
  }, React.createElement("svg", {
    viewBox: "0 0 100 100",
    width: "100%",
    height: "100%",
    preserveAspectRatio: "xMidYMid slice",
    style: {
      position: "absolute",
      inset: 0,
      display: "block"
    }
  }, img && React.createElement("image", {
    href: img,
    x: "0",
    y: "0",
    width: "100",
    height: "100",
    preserveAspectRatio: "xMidYMid slice",
    opacity: "0.65"
  }), React.createElement("rect", {
    x: "0",
    y: "0",
    width: "100",
    height: "100",
    fill: "rgba(8,7,11,0.42)"
  }), pins.map(p => {
    var s = p.stage,
      c = p.items.length;
    var r = 3 + Math.min(6, Math.log2(c + 1) * 1.7);
    return React.createElement("g", {
      key: p.id,
      onClick: () => onPinTap?.(p),
      style: {
        cursor: "pointer"
      }
    }, React.createElement("circle", {
      cx: s.x,
      cy: s.y,
      r: r + 1.6,
      fill: s.color,
      opacity: "0.22"
    }), React.createElement("circle", {
      cx: s.x,
      cy: s.y,
      r: r,
      fill: s.color,
      opacity: "0.92",
      stroke: "var(--ink)",
      strokeWidth: "0.5"
    }), React.createElement("text", {
      x: s.x,
      y: s.y,
      textAnchor: "middle",
      dominantBaseline: "central",
      fontSize: Math.max(2.4, r * 0.9),
      fontWeight: "800",
      fill: "var(--ink)",
      fontFamily: "ui-monospace, monospace",
      style: {
        pointerEvents: "none"
      }
    }, c));
  }))), React.createElement("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 10
    }
  }, pins.map(p => React.createElement("button", {
    key: p.id,
    onClick: () => onPinTap?.(p),
    className: "mono",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 6,
      background: `${p.stage.color}1a`,
      color: p.stage.color,
      border: `1px solid ${p.stage.color}44`,
      borderRadius: 999,
      padding: "5px 10px",
      cursor: "pointer",
      fontSize: 9,
      letterSpacing: 1,
      fontWeight: 700
    }
  }, React.createElement("span", {
    style: {
      width: 7,
      height: 7,
      borderRadius: 7,
      background: p.stage.color
    }
  }), (p.stage.short || p.stage.name).toUpperCase(), " · ", p.items.length))), unplaced > 0 && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8.5,
      letterSpacing: 1,
      color: "var(--muted)",
      fontWeight: 600,
      marginTop: 8,
      opacity: 0.8
    }
  }, "+", unplaced, " MOMENT", unplaced === 1 ? "" : "S", " NOT ON THE MAP"));
}
function _idHash(id) {
  var h = 0;
  var s = String(id || "");
  for (var i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0;
  return h >>> 0;
}
function _momentTime(m) {
  if (m && m.takenAt) {
    var t = Date.parse(m.takenAt.replace(" ", "T"));
    if (!isNaN(t)) return t;
  }
  return m && m.createdAt || 0;
}
function _PhotoPin({
  cluster,
  onTap
}) {
  var m = cluster.face;
  var thumb = useMomentThumb(m, cluster.enabled !== false),
    {
      url
    } = thumb;
  var ring = "var(--acc)";
  var rot = _idHash(m.id) % 17 - 8;
  var extra = cluster.items.length - 1;
  var SIZE = cluster.items.length > 1 ? 52 : 46;
  var acc = cluster.acc;
  var accSay = acc === "unknown" ? ", location accuracy unknown" : acc === "coarse" ? ", rough location" : "";
  return React.createElement("button", {
    onClick: () => onTap && onTap(cluster),
    "data-moment-ids": cluster.items.map(x => x.id).join(","),
    "data-acc": acc || undefined,
    "aria-label": (cluster.items.length === 1 ? m.kind === "video" ? "Video" : "Photo" : `${cluster.items.length} moments`) + accSay,
    style: {
      position: "absolute",
      left: cluster.x + "%",
      top: cluster.y + "%",
      transform: `translate(-50%,-50%) rotate(${rot}deg)`,
      width: SIZE,
      height: SIZE,
      padding: 0,
      border: "none",
      background: "transparent",
      cursor: "pointer",
      zIndex: 2 + Math.min(40, cluster.items.length)
    }
  }, React.createElement("div", {
    style: {
      width: "100%",
      height: "100%",
      borderRadius: 10,
      overflow: "hidden",
      border: `2px ${acc === "unknown" ? "dotted" : acc === "coarse" ? "dashed" : "solid"} ${ring}`,
      background: url ? "var(--paper)" : "var(--paper-2)",
      boxShadow: "0 3px 9px rgba(var(--shade-rgb),0.5)"
    }
  }, React.createElement(_ThumbMedia, {
    moment: m,
    thumb: thumb,
    showLength: false
  })), m.kind === "video" && React.createElement("span", {
    className: "mono",
    style: {
      position: "absolute",
      bottom: 3,
      left: 3,
      display: "inline-flex",
      alignItems: "center",
      background: "rgba(var(--shade-rgb),0.62)",
      color: "var(--media-ink)",
      fontSize: 7,
      fontWeight: 800,
      padding: "1px 4px",
      borderRadius: 999,
      pointerEvents: "none"
    }
  }, "▶"), extra > 0 && React.createElement("span", {
    className: "mono",
    style: {
      position: "absolute",
      top: -7,
      right: -7,
      minWidth: 17,
      height: 17,
      padding: "0 3px",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      background: ring,
      color: "var(--ink)",
      fontSize: 9,
      fontWeight: 800,
      borderRadius: 999,
      border: "1.5px solid var(--ink)",
      boxShadow: "0 1px 3px rgba(var(--shade-rgb),0.4)",
      pointerEvents: "none"
    }
  }, "+", extra));
}
function _lensFix(m) {
  var g = m && m.parsedGps;
  if (!g || typeof g.lat !== "number" || typeof g.lng !== "number") return null;
  if (!Number.isFinite(g.lat) || !Number.isFinite(g.lng)) return null;
  if (Math.abs(g.lat) > 90 || Math.abs(g.lng) > 180) return null;
  if (g.lat === 0 && g.lng === 0) return null;
  return {
    lat: g.lat,
    lng: g.lng
  };
}
var _LENS_RING_CAP = 60;
var _LENS_FAR_M = 3000;
var _LENS_MIN_SPAN_M = 40;
function _gpsLensLayout(moments, opts) {
  var pad = opts && opts.pad || 14,
    clusterPct = opts && opts.clusterPct || 6,
    cap = opts && opts.cap || 24;
  var fixes = [];
  var noGps = 0;
  for (var m of moments || []) {
    if (!m || !m.photoId) continue;
    var g = _lensFix(m);
    if (!g) {
      noGps++;
      continue;
    }
    fixes.push({
      m,
      g,
      t: _momentTime(m)
    });
  }
  var empty = {
    clusters: [],
    rings: [],
    ringsCut: 0,
    hidden: 0,
    noGps,
    far: 0,
    coarse: 0,
    unknownAcc: 0,
    mPerPct: 0
  };
  if (!fixes.length) return empty;
  var med = arr => {
    var s = arr.slice().sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  var lat0 = med(fixes.map(f => f.g.lat)),
    lng0 = med(fixes.map(f => f.g.lng));
  var R = 6371008.8,
    k = Math.PI / 180,
    cos0 = Math.cos(lat0 * k);
  var pts = [];
  var far = 0;
  for (var f of fixes) {
    var e = (f.g.lng - lng0) * k * R * cos0,
      n = (f.g.lat - lat0) * k * R;
    if (Math.hypot(e, n) > _LENS_FAR_M) {
      far++;
      continue;
    }
    var acc = photoFixAccM(f.m);
    pts.push({
      m: f.m,
      t: f.t,
      e,
      n,
      acc,
      cls: photoFixAccClass(acc)
    });
  }
  if (!pts.length) return {
    ...empty,
    far
  };
  var minE = Infinity,
    maxE = -Infinity,
    minN = Infinity,
    maxN = -Infinity;
  for (var p of pts) {
    var r = p.cls === "precise" ? p.acc : 0;
    minE = Math.min(minE, p.e - r);
    maxE = Math.max(maxE, p.e + r);
    minN = Math.min(minN, p.n - r);
    maxN = Math.max(maxN, p.n + r);
  }
  var span = Math.max(maxE - minE, maxN - minN, _LENS_MIN_SPAN_M);
  var scale = (100 - 2 * pad) / span;
  var ce = (minE + maxE) / 2,
    cn = (minN + maxN) / 2;
  for (var _p of pts) {
    _p.x = 50 + (_p.e - ce) * scale;
    _p.y = 50 - (_p.n - cn) * scale;
  }
  var sorted = pts.slice().sort((a, b) => b.t - a.t);
  var used = new Array(sorted.length).fill(false);
  var clusters = [];
  for (var i = 0; i < sorted.length; i++) {
    if (used[i]) continue;
    var head = sorted[i];
    used[i] = true;
    var group = [head];
    for (var j = i + 1; j < sorted.length; j++) {
      if (used[j]) continue;
      if (Math.hypot(sorted[j].x - head.x, sorted[j].y - head.y) <= clusterPct) {
        used[j] = true;
        group.push(sorted[j]);
      }
    }
    clusters.push({
      x: head.x,
      y: head.y,
      face: head.m,
      acc: head.cls,
      items: group.map(g => g.m),
      pts: group
    });
  }
  var visible = clusters.slice(0, cap);
  var hidden = clusters.slice(cap).reduce((n, c) => n + c.items.length, 0);
  var rings = [];
  var ringsCut = 0;
  for (var c of visible) for (var _p2 of c.pts) {
    if (_p2.cls === "unknown") continue;
    if (rings.length >= _LENS_RING_CAP) {
      ringsCut++;
      continue;
    }
    rings.push({
      id: _p2.m.id,
      x: _p2.x,
      y: _p2.y,
      r: _p2.acc * scale,
      accM: _p2.acc,
      cls: _p2.cls
    });
  }
  for (var _c of visible) delete _c.pts;
  var coarse = pts.filter(p => p.cls === "coarse").length,
    unknownAcc = pts.filter(p => p.cls === "unknown").length;
  return {
    clusters: visible,
    rings,
    ringsCut,
    hidden,
    noGps,
    far,
    coarse,
    unknownAcc,
    mPerPct: 1 / scale
  };
}
function _lensScaleBar(mPerPct) {
  if (!(mPerPct > 0)) return null;
  var maxM = mPerPct * 34;
  var steps = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
  var m = steps[0];
  for (var s of steps) if (s <= maxM) m = s;
  return {
    m,
    pct: m / mPerPct,
    label: m >= 1000 ? `${m / 1000} km` : `${m} m`
  };
}
function MemoriesPhotoMapLens({
  moments,
  onPinTap
}) {
  var {
    clusters,
    rings,
    ringsCut,
    hidden,
    noGps,
    far,
    coarse,
    unknownAcc,
    mPerPct
  } = React.useMemo(() => _gpsLensLayout(moments), [moments]);
  var bar = _lensScaleBar(mPerPct);
  var notes = (hidden > 0 || noGps > 0 || far > 0 || coarse > 0 || unknownAcc > 0 || ringsCut > 0) && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8.5,
      letterSpacing: 1,
      color: "var(--muted)",
      fontWeight: 600,
      marginTop: 8,
      opacity: 0.85,
      display: "flex",
      flexWrap: "wrap",
      gap: 10
    }
  }, hidden > 0 && React.createElement("span", null, "+", hidden, " MORE CLUSTERED"), noGps > 0 && React.createElement("span", null, noGps, " WITHOUT GPS NOT SHOWN"), far > 0 && React.createElement("span", null, far, " FAR FROM THE REST NOT SHOWN"), coarse > 0 && React.createElement("span", {
    "data-gps-lens-note": "coarse"
  }, coarse, " ROUGH FIX (OVER ", STAGE_FIX_PHOTO.maxAccM, " M), DASHED"), ringsCut > 0 && React.createElement("span", {
    "data-gps-lens-note": "rings-cut"
  }, ringsCut, " MORE ACCURACY ", ringsCut === 1 ? "RING" : "RINGS", " NOT DRAWN"), unknownAcc > 0 && React.createElement("span", {
    "data-gps-lens-note": "unknown"
  }, unknownAcc, " NO ACCURACY RECORDED, DOTTED"));
  if (!clusters.length) {
    return React.createElement("div", {
      style: {
        marginTop: 14
      }
    }, React.createElement("div", {
      "data-gps-lens-empty": "1",
      style: {
        padding: "28px 14px",
        textAlign: "center",
        border: "1px dashed var(--line-2)",
        borderRadius: 14,
        background: "var(--paper-2)"
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.3,
        color: "var(--muted)",
        fontWeight: 700
      }
    }, "NO GPS IN THESE MOMENTS · SHOTS TAKEN WITH LOCATION ON SHOW UP HERE")), notes);
  }
  return React.createElement("div", {
    style: {
      marginTop: 14
    }
  }, React.createElement("div", {
    "data-gps-lens": "1",
    style: {
      position: "relative",
      width: "100%",
      aspectRatio: "1 / 1",
      borderRadius: 16,
      overflow: "hidden",
      border: "1px solid var(--line)",
      background: "var(--paper-2)"
    }
  }, rings.map(g => React.createElement("span", {
    key: "ring-" + g.id,
    "data-gps-lens-ring": g.id,
    "data-acc": g.cls,
    "data-acc-m": g.accM,
    "aria-hidden": "true",
    style: {
      position: "absolute",
      left: g.x - g.r + "%",
      top: g.y - g.r + "%",
      width: 2 * g.r + "%",
      height: 2 * g.r + "%",
      borderRadius: "50%",
      boxSizing: "border-box",
      pointerEvents: "none",
      zIndex: 1,
      border: g.cls === "precise" ? "1.5px solid color-mix(in srgb, var(--acc) 70%, transparent)" : "1.5px dashed color-mix(in srgb, var(--acc) 60%, transparent)",
      background: g.cls === "precise" ? "color-mix(in srgb, var(--acc) 13%, transparent)" : "color-mix(in srgb, var(--acc) 6%, transparent)"
    }
  })), clusters.map((c, i) => React.createElement(_PhotoPin, {
    key: c.face.id || i,
    cluster: c,
    onTap: onPinTap
  }))), React.createElement("div", {
    style: {
      position: "relative",
      height: 22,
      marginTop: 6
    }
  }, bar && React.createElement(React.Fragment, null, React.createElement("span", {
    "data-gps-lens-bar": bar.m,
    role: "img",
    "aria-label": `Scale: ${bar.label}`,
    style: {
      position: "absolute",
      left: 0,
      top: 4,
      width: `${bar.pct}%`,
      height: 3,
      borderRadius: 2,
      background: "var(--muted)"
    }
  }), React.createElement("span", {
    className: "mono",
    "aria-hidden": "true",
    style: {
      position: "absolute",
      left: 0,
      top: 10,
      fontSize: 8.5,
      fontWeight: 700,
      color: "var(--muted)",
      letterSpacing: 0.6
    }
  }, bar.label)), React.createElement("span", {
    className: "mono",
    "aria-label": "North is up",
    style: {
      position: "absolute",
      right: 0,
      top: 2,
      fontSize: 9,
      fontWeight: 800,
      color: "var(--muted)",
      letterSpacing: 1
    }
  }, "N ↑")), notes);
}
function MemoriesMapTab({
  moments,
  onPinTap
}) {
  var [mode, setMode] = React.useState(() => {
    try {
      return localStorage.getItem("plursky_maplens_mode") === "photos" ? "photos" : "clusters";
    } catch {
      return "clusters";
    }
  });
  var pick = m => {
    setMode(m);
    try {
      localStorage.setItem("plursky_maplens_mode", m);
    } catch {}
  };
  return React.createElement("div", null, React.createElement("div", {
    style: {
      display: "flex",
      gap: 4,
      padding: 3,
      background: "var(--paper-2)",
      borderRadius: 9,
      border: "1px solid var(--line)"
    }
  }, [{
    id: "clusters",
    label: "CLUSTERS"
  }, {
    id: "photos",
    label: "PHOTOS"
  }].map(o => {
    var on = mode === o.id;
    return React.createElement("button", {
      key: o.id,
      onClick: () => pick(o.id),
      className: "mono",
      style: {
        flex: 1,
        padding: "6px 0",
        borderRadius: 7,
        background: on ? "var(--ink)" : "transparent",
        color: on ? "var(--paper)" : "var(--muted)",
        border: "none",
        cursor: "pointer",
        fontSize: 9,
        letterSpacing: 1.2,
        fontWeight: 700
      }
    }, o.label);
  })), mode === "photos" ? React.createElement(MemoriesPhotoMapLens, {
    moments: moments,
    onPinTap: onPinTap
  }) : React.createElement(MemoriesMapLens, {
    moments: moments,
    onPinTap: onPinTap
  }));
}
function _NightMap({
  moments,
  onPinTap
}) {
  var [open, setOpen] = React.useState(false);
  if (!moments || !moments.length) return null;
  return React.createElement("div", {
    style: {
      marginTop: 8
    }
  }, React.createElement("button", {
    onClick: () => setOpen(o => !o),
    "aria-expanded": open,
    className: "duo-card",
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: "2px 10px",
      width: "100%",
      minHeight: 48,
      padding: "6px 16px",
      border: "none",
      color: "var(--ink)",
      cursor: "pointer"
    }
  }, React.createElement("span", {
    className: "duo-body-s",
    style: {
      flex: "1 1 9em",
      minWidth: 0,
      overflowWrap: "anywhere",
      textAlign: "left",
      fontSize: 15,
      fontWeight: 600
    }
  }, React.createElement("svg", {
    "aria-hidden": "true",
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--acc-ink)",
    strokeWidth: "1.8",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: {
      verticalAlign: "-4px",
      marginRight: 10
    }
  }, React.createElement("path", {
    d: "M12 21 C8 16.5 5.5 13.2 5.5 9.8 A6.5 6.5 0 0 1 18.5 9.8 C18.5 13.2 16 16.5 12 21 Z"
  }), React.createElement("circle", {
    cx: "12",
    cy: "9.8",
    r: "2.3"
  })), "Where this night happened"), React.createElement("span", {
    className: "duo-body-s",
    style: {
      flexShrink: 0,
      color: "var(--acc-ink)",
      fontWeight: 650
    }
  }, open ? "Hide" : "Show map")), open && React.createElement("div", {
    style: {
      marginTop: 8
    }
  }, React.createElement(MemoriesMapTab, {
    moments: moments,
    onPinTap: onPinTap
  })));
}
function _NightShareMenu({
  night,
  moments
}) {
  var [open, setOpen] = React.useState(false);
  return React.createElement("div", {
    style: {
      position: "relative",
      marginLeft: "auto"
    }
  }, React.createElement("button", {
    onClick: () => setOpen(o => !o),
    "aria-expanded": open,
    className: "duo-chip"
  }, React.createElement("span", null, "Share ▾")), open && React.createElement(React.Fragment, null, React.createElement("div", {
    onClick: () => setOpen(false),
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 4
    }
  }), React.createElement("div", {
    style: {
      position: "absolute",
      right: 0,
      top: "calc(100% + 4px)",
      zIndex: 5,
      background: "var(--s1)",
      border: "none",
      borderRadius: "var(--rad-sm)",
      boxShadow: "var(--e2)",
      overflow: "hidden",
      minWidth: 168
    }
  }, [["📸 Collage", undefined], ["🎬 Animated GIF", "gif"], ["🎞 Night video", "video"]].map(([lbl, mode], i) => React.createElement("button", {
    key: lbl,
    onClick: () => {
      setOpen(false);
      if (mode === "video") {
        window._shareScopedRecap?.({
          scope: "night",
          night,
          moments
        });
        return;
      }
      window._shareNightCollage?.(night, moments, mode);
    },
    className: "duo-body-s",
    style: {
      display: "block",
      width: "100%",
      textAlign: "left",
      background: "transparent",
      border: "none",
      borderTop: i ? "1px solid var(--line)" : "none",
      padding: "0 14px",
      minHeight: 44,
      cursor: "pointer",
      fontSize: 15,
      color: "var(--ink)"
    }
  }, lbl)))));
}
function _groupNightMoments({
  moments,
  attendedSet,
  artists,
  toMin
}) {
  var find = id => (artists || []).find(a => a.id === id);
  var byArtist = new Map();
  var untagged = [];
  for (var m of moments || []) {
    if (m.festivalReview) continue;
    if (m.artistId) {
      if (!byArtist.has(m.artistId)) byArtist.set(m.artistId, []);
      byArtist.get(m.artistId).push(m);
    } else untagged.push(m);
  }
  var spineIds = [...new Set([...(attendedSet || []), ...byArtist.keys()])].filter(id => find(id)).sort((aId, bId) => {
    var aA = find(aId),
      bA = find(bId);
    var aMin = aA?.start ? toMin?.(aA.start) ?? 9999 : 9999;
    var bMin = bA?.start ? toMin?.(bA.start) ?? 9999 : 9999;
    return aMin - bMin;
  });
  var needsReview = (moments || []).filter(m => m.festivalReview || m.artistId && !find(m.artistId));
  return {
    byArtist,
    untagged,
    spineIds,
    needsReview
  };
}
function _buildLibraryDay({
  moments,
  attendedSet,
  artists,
  toMin,
  dupsFor
}) {
  var {
    byArtist,
    untagged,
    spineIds,
    needsReview
  } = _groupNightMoments({
    moments,
    attendedSet,
    artists,
    toMin
  });
  var find = id => (artists || []).find(a => a.id === id);
  var shape = raw => {
    var notes = (raw || []).filter(m => m && !m.photoId);
    var media = _dedupeByMedia((raw || []).filter(m => m && m.photoId));
    var keep = new Set(media.map(m => m.id));
    var duplicates = (raw || []).filter(m => m && m.photoId && !keep.has(m.id)).concat(dupsFor ? media.flatMap(m => dupsFor(m.id) || []) : []);
    var hero = media.length ? _pickHeroMoment(media) : null;
    var stack = hero ? media.filter(m => m.id !== hero.id) : media;
    var ordered = hero ? [hero, ...stack] : media;
    return {
      media,
      notes,
      hero,
      stack,
      ordered,
      duplicates,
      count: media.length + notes.length
    };
  };
  var sets = spineIds.map(aId => {
    var artist = find(aId);
    var stage = artist ? (window.STAGES || []).find(s => s.id === artist.stage) : null;
    var g = shape(byArtist.get(aId) || []);
    return {
      key: `set:${aId}`,
      kind: "set",
      artistId: aId,
      artist,
      stage,
      setTime: artist && artist.start ? artist.start : null,
      attendedOnly: g.count === 0,
      ...g
    };
  });
  var between = {
    key: "between",
    kind: "between",
    ...shape(untagged)
  };
  var review = {
    key: "review",
    kind: "review",
    ...shape(needsReview)
  };
  var groups = [...sets, between, review].filter(g => g.kind === "set" || g.count > 0 || g.duplicates.length > 0);
  var moments_ = groups.reduce((n, g) => n + g.count, 0);
  return {
    sets,
    between,
    review,
    groups,
    counts: {
      sets: sets.length,
      moments: moments_,
      duplicates: groups.reduce((n, g) => n + g.duplicates.length, 0)
    },
    isEmpty: sets.length === 0 && between.count === 0 && review.count === 0
  };
}
var _LIBRARY_FILTERS = ["all", "clips", "sets", "recaps"];
function _filterLibraryDay(day, filter) {
  if (!day || !filter || filter === "all") return day;
  if (filter === "clips") {
    var sets = day.sets.filter(s => s.count > 0);
    var groups = [...sets, day.between, day.review].filter(g => g.count > 0);
    return {
      ...day,
      sets,
      groups,
      counts: {
        ...day.counts,
        sets: sets.length,
        moments: groups.reduce((n, g) => n + g.count, 0)
      },
      isEmpty: groups.length === 0
    };
  }
  if (filter === "sets") {
    return {
      ...day,
      groups: day.sets,
      counts: {
        ...day.counts,
        moments: day.sets.reduce((n, g) => n + g.count, 0)
      },
      isEmpty: day.sets.length === 0
    };
  }
  return {
    ...day,
    sets: [],
    groups: [],
    counts: {
      ...day.counts,
      sets: 0,
      moments: 0
    },
    isEmpty: true
  };
}
function _LibraryCover({
  moment,
  onClick,
  label
}) {
  var thumb = useMomentThumb(moment);
  if (!moment) return null;
  return React.createElement("button", {
    className: "vx-memory-cover",
    "data-cover": thumb && !thumb.url && (thumb.status || thumb.noPoster) ? "none" : "",
    onClick: onClick,
    "aria-label": label || "Open this set's photos",
    style: {
      flexShrink: 0,
      width: 56,
      height: 56,
      borderRadius: "var(--rad-sm)",
      padding: 0,
      cursor: "pointer",
      overflow: "hidden",
      border: "none",
      background: "var(--s3)",
      position: "relative"
    }
  }, React.createElement(_ThumbMedia, {
    moment: moment,
    thumb: thumb,
    showLength: false
  }), moment.kind === "video" && React.createElement("span", {
    "aria-hidden": "true",
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--ink)",
      fontSize: 13,
      textShadow: "0 1px 2px rgba(var(--shade-rgb),0.6)",
      pointerEvents: "none"
    }
  }, "▶"));
}
function _libraryGroupChrome(group) {
  if (group.kind === "between") {
    return {
      eyebrow: "Between sets",
      eyebrowColor: "var(--ink-2)",
      spine: "var(--line-2)",
      title: "Other moments",
      note: null
    };
  }
  if (group.kind === "review") {
    var all = [...(group.media || []), ...(group.notes || []), ...(group.duplicates || [])];
    var setOnly = all.every(m => !m.festivalReview);
    var festOnly = all.every(m => m.festivalReview);
    var retag = [...(group.media || []), ...(group.notes || [])].filter(m => !m.festivalReview);
    return {
      eyebrow: "Needs review",
      eyebrowColor: "var(--warn)",
      spine: "var(--warn)",
      retag,
      title: setOnly ? "Set not in this festival" : festOnly ? "Outside this festival’s dates" : "Check these clips",
      note: setOnly ? "Tagged to a set this festival doesn’t have — retag to file it." : festOnly ? group.count === 1 ? "Its capture time doesn’t match this festival’s dates. We left it here." : "Their capture times don’t match this festival’s dates. We left them here." : "Some are tagged to a set this festival doesn’t have. Others were shot outside this festival’s dates."
    };
  }
  var a = group.artist,
    s = group.stage;
  return {
    eyebrow: null,
    eyebrowColor: null,
    spine: null,
    meta: [s && s.name, group.setTime && typeof fmt12 === "function" ? fmt12(group.setTime) : ""].filter(Boolean).join(" · "),
    title: a && a.name || "Unknown set",
    note: null
  };
}
function _reviewShotLabel(takenAt) {
  var t = String(takenAt || "");
  var p = t.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!p) return t;
  var day = new Date(+p[1], +p[2] - 1, +p[3]).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
  var time = typeof fmt12 === "function" ? fmt12(`${p[4]}:${p[5]}`) : `${p[4]}:${p[5]}`;
  return `${day} · ${time}`;
}
function _FestivalReviewRow({
  moment,
  onOpen,
  onSettle
}) {
  var targets = _festivalMoveTargets(moment.festivalReview);
  var nameOf = id => window._DATA_SETS?.[id]?.config?.name || id;
  var btn = primary => ({
    minHeight: 44,
    padding: "0 12px",
    borderRadius: "var(--rad-sm)",
    border: "none",
    cursor: "pointer",
    background: primary ? "var(--s3)" : "transparent",
    color: "var(--ink)",
    boxShadow: primary ? "none" : "inset 0 0 0 1px var(--line-2)",
    fontSize: 14,
    lineHeight: 1.3,
    fontWeight: 650,
    fontFamily: "inherit",
    textAlign: "left"
  });
  return React.createElement("div", {
    "data-festival-review": moment.id,
    style: {
      display: "flex",
      gap: 10,
      alignItems: "flex-start",
      marginTop: 10
    }
  }, React.createElement("div", {
    style: {
      width: 48,
      height: 48,
      flexShrink: 0
    }
  }, React.createElement(_GridTile, {
    moment: moment,
    onClick: onOpen
  })), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      overflowWrap: "anywhere"
    }
  }, "Shot ", _reviewShotLabel(moment.takenAt)), React.createElement("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 6
    }
  }, targets.map(id => React.createElement("button", {
    key: id,
    "data-settle": "move",
    "data-target": id,
    style: btn(true),
    onClick: () => onSettle(moment, "move", id)
  }, "Move to ", nameOf(id))), React.createElement("button", {
    "data-settle": "keep",
    style: btn(targets.length === 0),
    onClick: () => onSettle(moment, "keep")
  }, "Keep here"))));
}
function LibraryGroupCard({
  group,
  onOpenLightbox,
  onArtistClick,
  onReview,
  onSettle,
  bulkRetag,
  renderNote
}) {
  var chrome = _libraryGroupChrome(group);
  var n = group.count;
  var notes = group.notes || [];
  var unit = notes.length ? n === 1 ? "moment" : "moments" : n === 1 ? "clip" : "clips";
  var countLabel = group.kind === "set" && n === 0 ? "Caught" : `${n} ${unit}`;
  var openAt = i => onOpenLightbox(group.ordered, i);
  var titleTap = group.kind === "set" && group.artistId ? () => onArtistClick(group.artistId) : group.ordered.length > 0 ? () => openAt(0) : null;
  return React.createElement("div", {
    className: `duo-card${group.kind === "set" && group.hero ? " vx-memory" : ""}`,
    style: {
      marginTop: 10,
      padding: "10px 12px 10px 16px",
      boxShadow: chrome.spine ? `inset 3px 0 0 ${chrome.spine}, var(--e1)` : "var(--e1)",
      minHeight: 64,
      boxSizing: "border-box"
    }
  }, React.createElement("div", {
    className: "vx-memory-head",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10
    }
  }, group.kind === "set" && !group.hero && group.artist && React.createElement(DuoAvatar, {
    name: group.artist.name,
    size: 44
  }), React.createElement("button", {
    onClick: titleTap || undefined,
    disabled: !titleTap,
    style: {
      flex: 1,
      minWidth: 0,
      display: "block",
      textAlign: "left",
      padding: "2px 0",
      background: "transparent",
      border: "none",
      color: "var(--ink)",
      fontFamily: "inherit",
      cursor: titleTap ? "pointer" : "default",
      minHeight: 44
    }
  }, chrome.eyebrow && React.createElement("span", {
    className: "duo-label",
    style: {
      display: "block",
      color: chrome.eyebrowColor,
      marginBottom: 2
    }
  }, chrome.eyebrow), React.createElement("span", {
    className: "duo-headline",
    style: {
      display: "block",
      fontWeight: 700,
      color: "var(--ink)",
      overflowWrap: "anywhere"
    }
  }, chrome.title), chrome.meta && React.createElement("span", {
    className: "duo-body-s duo-ink2",
    style: {
      display: "block",
      fontWeight: 400,
      marginTop: 1
    }
  }, chrome.meta)), React.createElement("span", {
    className: "duo-data-s duo-ink2",
    style: {
      flexShrink: 0
    }
  }, countLabel), group.hero && React.createElement(_LibraryCover, {
    moment: group.hero,
    onClick: () => openAt(0),
    label: `Open ${chrome.title} — ${n} ${unit}`
  })), chrome.note && React.createElement("div", {
    style: {
      marginTop: 6,
      fontSize: 13,
      lineHeight: 1.38,
      color: "var(--text-2)"
    }
  }, chrome.note), group.kind === "set" && n === 0 && React.createElement("div", {
    style: {
      marginTop: 6,
      fontSize: 13,
      lineHeight: 1.38,
      color: "var(--text-2)"
    }
  }, "You were here · no clips from this set yet"), group.stack.length > 0 && React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill, minmax(72px, 1fr))",
      gap: 6,
      marginTop: 10
    }
  }, group.stack.map((m, i) => React.createElement(_GridTile, {
    key: m.id,
    moment: m,
    onClick: () => openAt(i + 1)
  }))), notes.length > 0 && renderNote && React.createElement("div", {
    "data-library-notes": true,
    style: {
      marginTop: 10
    }
  }, notes.map(m => React.createElement(React.Fragment, {
    key: m.id
  }, renderNote(m)))), group.duplicates.length > 0 && React.createElement("button", {
    onClick: () => onOpenLightbox(group.duplicates, 0),
    style: {
      marginTop: 8,
      minHeight: 44,
      width: "100%",
      textAlign: "left",
      padding: "0 2px",
      background: "transparent",
      border: "none",
      cursor: "pointer",
      color: "var(--text-2)",
      fontSize: 13,
      lineHeight: 1.38,
      fontFamily: "inherit"
    }
  }, group.duplicates.length, " duplicate ", group.duplicates.length === 1 ? "record" : "records", " of this media · View"), group.kind === "review" && onSettle && (group.media || []).concat(notes).filter(m => m.festivalReview).map(m => React.createElement(_FestivalReviewRow, {
    key: m.id,
    moment: m,
    onSettle: onSettle,
    onOpen: () => {
      var i = group.ordered.indexOf(m);
      onOpenLightbox(i >= 0 ? group.ordered : [m], Math.max(0, i));
    }
  })), group.kind === "review" && chrome.retag.length > 0 && onReview && React.createElement("button", {
    onClick: () => onReview(chrome.retag),
    style: {
      marginTop: 8,
      minHeight: 44,
      width: "100%",
      padding: "0 14px",
      borderRadius: "var(--rad-sm)",
      background: "var(--s3)",
      border: "none",
      cursor: "pointer",
      color: "var(--ink)",
      fontSize: 15,
      lineHeight: 1.33,
      fontWeight: 650,
      fontFamily: "inherit"
    }
  }, "Retag ", chrome.retag.length === 1 ? "this clip" : `these ${chrome.retag.length} clips`), group.kind === "between" && bulkRetag);
}
function MemoriesScreen({
  state,
  setState
}) {
  var [rawAll, setAll] = React.useState(_readMoments);
  var all = React.useMemo(() => _activeMoments(rawAll), [rawAll]);
  var reviewIds = React.useMemo(() => Object.values(all).flat().filter(_momentNeedsReview).map(m => m.id), [all]);
  var [adding, setAdding] = React.useState(null);
  var [batch, setBatch] = React.useState(null);
  var [review, setReview] = React.useState(null);
  var [lightbox, setLightbox] = React.useState(null);
  var [reel, setReel] = React.useState(null);
  var [backupBusy, setBackupBusy] = React.useState(false);
  var [backupProg, setBackupProg] = React.useState(null);
  var [showPlus, setShowPlus] = React.useState(false);
  useDeclareModal(showPlus);
  var batchInputRef = React.useRef(null);
  var nightSectionRefs = React.useRef({});
  var openLightbox = React.useCallback((moments, index) => setLightbox({
    moments,
    index
  }), []);
  var playReel = React.useCallback((moments, label, night) => {
    if (moments?.length) setReel({
      moments,
      label,
      night
    });
  }, []);
  React.useEffect(() => {
    var refresh = () => {
      try {
        setAll(_readMoments());
      } catch {}
    };
    window.addEventListener("plursky-moments-change", refresh);
    return () => window.removeEventListener("plursky-moments-change", refresh);
  }, []);
  React.useEffect(() => {
    _sweepOrphanPosters();
  }, []);
  React.useEffect(() => {
    if (!state.memoriesNight) return;
    var id = requestAnimationFrame(() => {
      var el = nightSectionRefs.current[state.memoriesNight];
      if (el?.scrollIntoView) el.scrollIntoView({
        behavior: "instant",
        block: "start"
      });
      setState(s => ({
        ...s,
        memoriesNight: null
      }));
    });
    return () => cancelAnimationFrame(id);
  }, [state.memoriesNight]);
  var handleAdd = moment => {
    var next = {
      ..._readMoments()
    };
    next[moment.night] = [...(next[moment.night] || []), moment];
    _writeMoments(next);
    setAll(next);
    setAdding(null);
  };
  var handleBatchPick = async e => {
    var files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length) window.plurskyTrack?.("photo_scan_started", {
      festival_id: window.FESTIVAL_CONFIG?.id || null,
      files: files.length,
      mode: "pick"
    });
    return processImportedFiles(files);
  };
  var _fileFingerprint = async file => {
    try {
      var slice = file.slice(0, 2048);
      var buf = await slice.arrayBuffer();
      var bytes = new Uint8Array(buf);
      var h = 0x811c9dc5;
      for (var i = 0; i < bytes.length; i++) {
        h ^= bytes[i];
        h = Math.imul(h, 0x01000193);
      }
      return `${(h >>> 0).toString(36)}_${file.size}_${file.name.replace(/[^a-zA-Z0-9.]/g, "")}`;
    } catch {
      return null;
    }
  };
  var processImportedFiles = async (files, opts = {}) => {
    var nativePicker = !!opts.nativePicker;
    if (files.length === 0) {
      window.plurskyToast?.("No photos received — pick a few at a time; if they're in iCloud, open them in Photos first so they download.");
      return [];
    }
    var results = [];
    setBatch({
      total: files.length,
      done: 0,
      results
    });
    var savedIds = state.saved || [];
    var attendedIds = _allFestivalAttendedIds();
    var current = {
      ..._readMoments()
    };
    _importLog("batch_start", {
      files: files.length,
      active: window.FESTIVAL_CONFIG?.id || null,
      saved: savedIds.length,
      attended: attendedIds.length
    });
    var existingContent = new Map();
    var addCandidate = (ck, m) => {
      if (ck) existingContent.set(ck, [...(existingContent.get(ck) || []), m]);
    };
    for (var moments of Object.values(current)) {
      for (var m of moments) {
        if (m._fingerprint) addCandidate(_fingerprintContentKey(m._fingerprint), m);
      }
    }
    var allNights = Object.keys(window.FESTIVAL_CONFIG?.dayDates || {}).map(Number).sort((a, b) => a - b);
    var fallbackNight = window.NOW?.day && allNights.includes(window.NOW.day) ? window.NOW.day : allNights[allNights.length - 1] || 1;
    var skippedDupes = 0;
    var _loop5 = async function (i) {
      var f = files[i];
      var reading = false;
      try {
        if (nativePicker) {
          reading = true;
          var item = f;
          var src = item.path ? window.Capacitor?.convertFileSrc?.(item.path) || item.path : null;
          if (!src) throw new Error("No readable file path");
          var isVideo = /^video\//.test(item.mimeType || "") || /\.(mov|mp4|m4v)$/i.test(item.name || "");
          if (isVideo && item.size > _MAX_VIDEO_BYTES) throw new Error("Video exceeds 200 MB cap");
          var response = await fetch(src);
          if (!response.ok) throw new Error(`Media read failed (${response.status})`);
          var blob = await response.blob();
          if (!blob.size) throw new Error("Empty or unavailable iCloud media");
          if (isVideo && blob.size > _MAX_VIDEO_BYTES) throw new Error("Video exceeds 200 MB cap");
          var type = item.mimeType || blob.type || (isVideo ? "video/mp4" : "image/jpeg");
          if (!/^(image|video)\//.test(type)) throw new Error("Unsupported media type");
          f = new File([blob], item.name || `pick-${i}.${isVideo ? "mp4" : "jpg"}`, {
            type,
            lastModified: item.modifiedAt || Date.now()
          });
          if (isVideo && item.path) Object.defineProperty(f, "nativePath", {
            value: item.path
          });
          reading = false;
        }
        var fp = await _fileFingerprint(f);
        var ck = _fingerprintContentKey(fp);
        var fileSha = /^image\//.test(f.type || "") ? await _blobSha256Hex(f).catch(() => null) : null;
        var isDupe = false;
        for (var cand of ck && existingContent.get(ck) || []) {
          if (await _confirmSameMedia(cand, f, fileSha)) {
            isDupe = true;
            break;
          }
        }
        if (isDupe) {
          skippedDupes++;
          results.push({
            name: f.name,
            night: null,
            artistId: null,
            skipped: "duplicate"
          });
          _importLog("file_duplicate", {
            i,
            name: f.name
          });
          setBatch({
            total: files.length,
            done: i + 1,
            results: results.slice()
          });
          return 1;
        }
        var pk = f.photoKitMeta || null;
        var exif = pk ? null : await _parseExifMeta(f).catch(() => null);
        var baseMeta = pk ? {
          ...pk,
          takenAtSource: "photokit"
        } : _metaFromFile(f, exif);
        var recovered = _recoverVideoMetaFromArchive(f, fp, baseMeta);
        var meta = recovered?.meta || baseMeta;
        var matched = meta?.date ? _matchArtistForPhoto(meta, savedIds, attendedIds, opts.ds || undefined) : {
          artistId: null,
          night: null,
          reason: "no_date"
        };
        var night = matched.night || fallbackNight;
        var hadExifDate = !!exif?.date;
        var hadFileTime = meta?.takenAtSource === "file-lastModified";
        var hadTrustedMeta = !!meta?.date && meta.takenAtSource !== "file-lastModified" && meta.takenAtSource !== "none";
        var tagSource = recovered ? "archive-recovered" : matched.reason === "stage_time_proximity" ? "stage-neighbor" : matched.reason === "off_stage" ? "off_stage" : matched.reason === "off_venue" ? "off_venue" : matched.artistId && hadExifDate ? "exif" : matched.artistId && /^video-/.test(meta?.takenAtSource || "") ? "video-metadata" : matched.artistId && hadTrustedMeta ? meta.takenAtSource : matched.artistId && hadFileTime ? "filetime" : matched.night && hadExifDate ? "exif-night-only" : matched.night && /^video-/.test(meta?.takenAtSource || "") ? "video-night-only" : matched.night && hadTrustedMeta ? `${meta.takenAtSource}-night-only` : matched.night && hadFileTime ? "filetime-night-only" : "fallback";
        var out = await _processMomentMedia(f);
        var id = `m_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
        var photoId = `p_${id}`;
        await _putPhoto(photoId, out.blob);
        var posterId = null;
        if (out.poster) {
          posterId = _posterKey(id);
          try {
            await _putPhoto(posterId, out.poster);
          } catch {
            posterId = null;
          }
        }
        var moment = {
          id,
          night,
          text: "",
          artistId: matched.artistId,
          photoId,
          posterId,
          kind: out.kind,
          duration: out.duration ?? null,
          createdAt: Date.now(),
          takenAt: _momentDatePartsToTakenAt(matched?.localDate || meta?.date),
          takenAtSource: meta?.takenAtSource || "none",
          locationSource: meta?.locationSource || (meta?.lat != null && meta?.lng != null ? "gps" : "none"),
          importedAt: new Date().toISOString(),
          needsRetag: out.kind === "video" && !recovered && (!meta?.takenAtSource || meta.takenAtSource === "file-lastModified" || meta.takenAtSource === "none"),
          autoTagged: !!(matched.artistId || recovered?.moment?.artistId),
          tagSource,
          nativePath: out.kind === "video" ? f.nativePath || null : null,
          tagAmbiguous: !!(matched.artistId && matched.ambiguous),
          matchReason: matched.reason || null,
          matchEvidence: matched.evidence || null,
          tagSuggested: !!(matched.artistId && matched.suggested),
          tagAlternatives: Array.isArray(matched.alternatives) && matched.alternatives.length ? matched.alternatives.slice(0, 12) : null,
          anchorSource: matched.anchorSource || null,
          gpsAccM: meta?.acc != null ? Math.round(meta.acc) : null,
          gpsRejected: !!matched.gpsRejected,
          dateUnverified: !!meta?.dateUnverified,
          dateUnverifiedDeltaS: meta?.dateUnverifiedDeltaS ?? null,
          heading: meta?.heading != null ? Math.round(meta.heading) : null,
          headingRef: meta?.headingRef || null,
          festivalId: matched.festivalId || window.FESTIVAL_CONFIG?.id || null,
          festivalStampSource: matched.festivalId ? "capture-time" : "active-fallback",
          parsedGps: meta?.lat != null && meta?.lng != null ? {
            lat: meta.lat,
            lng: meta.lng
          } : null,
          location: matched.location || null,
          hasGps: !!(meta?.lat != null && meta?.lng != null),
          fileType: f.type || null,
          _fingerprint: fp || null,
          _contentSha256: fileSha || null
        };
        if (opts.ds?.config?.historical && matched.festivalId) moment.festivalStampSource = "past-edition";
        if (recovered?.moment?.artistId && !moment.artistId) moment.artistId = recovered.moment.artistId;
        addCandidate(ck, moment);
        current[night] = [...(current[night] || []), moment];
        results.push({
          name: f.name,
          fileIndex: i,
          momentId: id,
          night,
          artistId: matched.artistId,
          fallback: !matched.night,
          tagSource,
          festivalId: moment.festivalId
        });
        _importLog("file", {
          i,
          name: f.name,
          type: f.type || null,
          kind: out.kind,
          takenAtSource: meta?.takenAtSource || "none",
          exifDate: hadExifDate,
          dateUnverified: !!meta?.dateUnverified,
          gps: moment.hasGps,
          gpsAccM: moment.gpsAccM,
          gpsRejected: moment.gpsRejected,
          festivalId: moment.festivalId,
          resolvedBy: matched.resolvedBy || null,
          stamp: moment.festivalStampSource,
          night,
          nightFromCapture: !!matched.night,
          artistId: moment.artistId || null,
          reason: matched.reason || null,
          tagSource,
          ambiguous: moment.tagAmbiguous,
          anchorSource: moment.anchorSource,
          recovered: !!recovered
        });
        _writeMoments(current);
        setAll({
          ...current
        });
      } catch (err) {
        if (!results.some(r => r.fileIndex === i && r.momentId)) {
          var name = f?.name || `item ${i + 1}`;
          var unreadable = reading && !(err?.message || "").includes("200 MB");
          results.push({
            name,
            fileIndex: i,
            night: null,
            artistId: null,
            err: err?.message || "failed",
            ...(unreadable ? {
              unreadable: true
            } : {})
          });
        }
        _importLog("file_failed", {
          i,
          name: f?.name ?? null,
          type: f?.type || f?.mimeType || null,
          size: f?.size ?? null,
          error: String(err?.message || err),
          stack: String(err?.stack || "").split("\n").slice(0, 3).join(" | ")
        });
      }
      setBatch({
        total: files.length,
        done: i + 1,
        results: results.slice()
      });
    };
    for (var i = 0; i < files.length; i++) {
      if (await _loop5(i)) continue;
    }
    _writeMoments(current);
    setAll({
      ...current
    });
    var settledResults = results.map(r => Object.freeze({
      ...r
    }));
    var landed = settledResults.filter(r => r.momentId);
    var failedResults = settledResults.filter(r => r.err);
    var duplicateResults = settledResults.filter(r => r.skipped === "duplicate");
    _importLog("batch_end", {
      files: files.length,
      landed: landed.length,
      failed: failedResults.length,
      duplicates: duplicateResults.length,
      tagged: landed.filter(r => r.artistId).length,
      fallbackNight: landed.filter(r => r.fallback).length,
      byFestival: landed.reduce((m, r) => (m[r.festivalId || "none"] = (m[r.festivalId || "none"] || 0) + 1, m), {})
    });
    var activeFid = window.FESTIVAL_CONFIG?.id || null;
    var elsewhere = landed.filter(r => r.festivalId && r.festivalId !== activeFid);
    if (elsewhere.length && !opts.ds?.config?.historical) {
      var byFest = {};
      for (var r of elsewhere) byFest[r.festivalId] = (byFest[r.festivalId] || 0) + 1;
      var label = id => window._DATA_SETS?.[id]?.config?.shortName || window._DATA_SETS?.[id]?.config?.name || id;
      var parts = Object.keys(byFest).map(id => `${byFest[id]} to ${label(id)}`);
      window.plurskyToast?.(`Filed by capture date — ${parts.join(", ")}. Switch festivals to see them.`);
    }
    if (opts.ds?.config?.historical) {
      setBatch(null);
      return settledResults;
    }
    if (landed.length === 0) {
      var failed = failedResults.length;
      var dupes = duplicateResults.length;
      if (dupes && !failed) window.plurskyToast?.(`Already imported — ${dupes} duplicate${dupes === 1 ? "" : "s"} skipped`);else window.plurskyToast?.(`Couldn't import ${failed} file${failed === 1 ? "" : "s"} — try a few at a time${failed ? ` · ${failedResults[0]?.err || "failed"}` : ""}`);
    } else if (failedResults.length) {
      window.plurskyToast?.(`Imported ${landed.length} · ${failedResults.length} failed`);
    }
    if (Array.isArray(opts.reviewAcc)) {
      opts.reviewAcc.push(...landed);
      if (opts.reviewAcc.length) setReview(opts.reviewAcc.slice());
    } else if (landed.length) setReview(landed);
    setTimeout(() => setBatch(b => b && b.done === b.total ? null : b), 6000);
    return settledResults;
  };
  var deleteMomentMedia = async moment => {
    var key = _mediaIdentity(moment);
    var cur = _readMoments();
    var gone = new Set();
    var blobs = new Set();
    var next = {};
    for (var n of Object.keys(cur)) {
      next[n] = (cur[n] || []).filter(m => {
        var hit = m && (m.id === moment.id || key && _mediaIdentity(m) === key);
        if (hit) {
          gone.add(m.id);
          if (m.photoId) blobs.add(m.photoId);
        }
        return !hit;
      });
    }
    for (var b of blobs) {
      try {
        await _deletePhoto(b);
      } catch {}
    }
    try {
      window.sbMarkMomentsRemoved?.([...gone]);
    } catch {}
    _writeMoments(next);
    setAll(next);
    try {
      window.dispatchEvent(new CustomEvent("plursky-moments-change"));
    } catch {}
    return gone;
  };
  var handleDelete = async moment => {
    if (!window.confirm("Delete this moment?")) return;
    if (moment.photoId) {
      try {
        await _deletePhoto(moment.photoId);
      } catch {}
    }
    var next = {
      ..._readMoments()
    };
    for (var n of Object.keys(next)) {
      next[n] = (next[n] || []).filter(m => m.id !== moment.id);
    }
    try {
      window.sbMarkMomentsRemoved?.([moment.id]);
    } catch {}
    _writeMoments(next);
    setAll(next);
  };
  var [pickerState, setPickerState] = React.useState(null);
  var _pickerCapability = () => {
    var cap = window.Capacitor;
    var isNative = !!cap?.isNativePlatform?.();
    if (!isNative || !window.__USE_NATIVE_PICKER__) return {
      native: false,
      plugin: false
    };
    return {
      native: true,
      plugin: !!cap.Plugins?.FilePicker?.pickMedia
    };
  };
  var pickerAvailable = React.useMemo(() => {
    if (pickerState && pickerState.status === "nopicker") return false;
    var c = _pickerCapability();
    return !c.native || c.plugin;
  }, [pickerState]);
  var pickViaNative = async () => {
    var cap = window.Capacitor;
    var capab = _pickerCapability();
    if (!capab.native) return {
      status: "unsupported"
    };
    if (!capab.plugin) return {
      status: "nopicker"
    };
    var FilePicker = cap.Plugins.FilePicker;
    try {
      var result = await FilePicker.pickMedia({
        skipTranscoding: false,
        limit: 50,
        readData: false
      });
      var files = result?.files || [];
      if (files.length === 0) return {
        status: "cancelled"
      };
      return {
        status: "picked",
        files
      };
    } catch (err) {
      if (_pickerErrorIsCancel(err)) return {
        status: "cancelled"
      };
      console.warn('[memories] native pickMedia failed', err);
      return {
        status: "error",
        error: String(err && err.message || err)
      };
    }
  };
  var handlePickClick = async () => {
    setPickerState(null);
    var res = await pickViaNative();
    if (res.status === "picked") {
      var settled = (await processImportedFiles(res.files, {
        nativePicker: true
      })) || [];
      var unreadable = settled.filter(r => r.unreadable).map(r => ({
        name: r.name,
        why: "unreadable"
      }));
      if (unreadable.length) {
        setPickerState({
          status: settled.some(r => r.momentId) ? "unreadable" : "nofile",
          detail: unreadable
        });
      }
      return;
    }
    if (res.status === "unsupported") {
      var el = batchInputRef.current;
      if (el && typeof el.click === "function") el.click();else setPickerState({
        status: "nopicker"
      });
      return;
    }
    if (res.status === "cancelled") return;
    setPickerState({
      status: res.status,
      detail: res.unreadable || res.error || null
    });
  };
  var [scan, setScan] = React.useState(null);
  var [diagNote, setDiagNote] = React.useState(null);
  var scanAvailable = !!(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.PhotoScan?.scan && window.FESTIVAL_CONFIG?.dayDates);
  var _scanExportFile = async (PS, asset, cfg) => {
    var meta = _photoKitAssetMeta(asset, cfg);
    if (!meta) return null;
    try {
      var ex = await PS.export({
        id: asset.id
      });
      if (!ex?.path) return null;
      var cap = window.Capacitor;
      var src = cap.convertFileSrc ? cap.convertFileSrc(ex.path) : ex.path;
      var blob = await fetch(src).then(r => r.blob());
      if (!blob || !blob.size) return null;
      var isVideo = asset.mediaType === "video";
      var type = ex.mimeType || blob.type || (isVideo ? "video/quicktime" : "image/jpeg");
      var file = new File([blob], ex.name || `scan-${Number(asset.createdMs)}.${isVideo ? "mov" : "jpg"}`, {
        type,
        lastModified: Number(asset.createdMs)
      });
      var tag = (k, v) => {
        try {
          Object.defineProperty(file, k, {
            value: v
          });
        } catch {
          file[k] = v;
        }
      };
      tag("photoKitMeta", meta);
      tag("_scanPath", ex.path);
      if (isVideo) tag("nativePath", ex.path);
      return file;
    } catch (err) {
      console.warn("[memories] scan export failed", err);
      return null;
    }
  };
  var handleScanWeekend = async () => {
    var PS = window.Capacitor?.Plugins?.PhotoScan;
    var cfg = window.FESTIVAL_CONFIG;
    if (!PS || !cfg?.dayDates) return;
    if (batch && batch.done < batch.total || scan && ["access", "scanning", "importing"].includes(scan.phase)) return;
    setScan({
      phase: "access"
    });
    try {
      _scanDiagLog("scan-start");
    } catch {}
    try {
      var access = await PS.requestAccess();
      var limited = access?.status === "limited";
      if (access?.status !== "authorized" && !limited) {
        setScan({
          phase: "denied"
        });
        return;
      }
      setScan({
        phase: "scanning"
      });
      var assets = [];
      for (var r of _scanQueryRanges(cfg)) {
        var res = await PS.scan({
          startMs: r.startMs,
          endMs: r.endMs
        });
        assets.push(...(res?.assets || []));
      }
      var {
        keep,
        already,
        outsideSets,
        untimedNights
      } = _scanPickAssets(assets, cfg, _scanSeenRead());
      var skipped = {
        outsideSets,
        untimedNights
      };
      if (!keep.length) {
        setScan({
          phase: "none",
          already,
          limited,
          ...skipped
        });
        return;
      }
      var reviewAcc = [];
      var chunks = _scanChunks(keep);
      var imported = 0,
        unreadable = 0,
        done = 0;
      var _loop6 = async function () {
        setScan({
          phase: "importing",
          done,
          total: keep.length
        });
        done += chunk.length;
        var files = [],
          fileAssets = [];
        for (var a of chunk) {
          var f = await _scanExportFile(PS, a, cfg);
          if (f) {
            files.push(f);
            fileAssets.push(a);
          } else unreadable++;
        }
        if (!files.length) return 1;
        var results = (await processImportedFiles(files, {
          reviewAcc
        })) || [];
        var failed = new Set(results.filter(r => r.err).map(r => r.fileIndex));
        _scanSeenAdd(fileAssets.filter((_, k) => !failed.has(k)).map(a => a.id));
        imported += results.filter(r => r.momentId).length;
        unreadable += failed.size;
        for (var _f of files) if (!/^video\//.test(_f.type)) PS.discard?.({
          path: _f._scanPath
        })?.catch?.(() => {});
      };
      for (var chunk of chunks) {
        if (await _loop6()) continue;
      }
      setScan({
        phase: "done",
        imported,
        unreadable,
        already,
        limited,
        ...skipped
      });
    } catch (err) {
      console.warn("[memories] scan failed", err);
      setScan({
        phase: "error"
      });
    } finally {
      try {
        _scanDiagLog("scan-end");
      } catch {}
    }
  };
  var [pastScan, setPastScan] = React.useState(null);
  var _scanBusy = st => !!st && ["access", "scanning", "importing"].includes(st.phase);
  var handleScanPast = async () => {
    var PS = window.Capacitor?.Plugins?.PhotoScan;
    if (!PS?.scan) return;
    if (batch && batch.done < batch.total || _scanBusy(scan) || _scanBusy(pastScan)) return;
    setPastScan({
      phase: "access"
    });
    try {
      var handed = _pastScanHandoffTake();
      var limited, found, already, years;
      if (handed) {
        ({
          limited,
          found,
          already,
          years
        } = handed);
      } else {
        var access = await PS.requestAccess();
        limited = access?.status === "limited";
        if (access?.status !== "authorized" && !limited) {
          setPastScan({
            phase: "denied"
          });
          return;
        }
        setPastScan({
          phase: "scanning"
        });
        ({
          found,
          already,
          years
        } = await _pastScanFind(PS, (checked, n) => setPastScan({
          phase: "scanning",
          checked,
          years: n
        })));
      }
      var total = found.reduce((n, f) => n + f.keep.length, 0);
      if (!total) {
        setPastScan({
          phase: "none",
          already,
          limited,
          editions: years
        });
        return;
      }
      var imported = 0,
        unreadable = 0,
        done = 0;
      var byEdition = [];
      for (var f of found) {
        var got = 0;
        var _loop7 = async function () {
          setPastScan({
            phase: "importing",
            done,
            total
          });
          done += chunk.length;
          var files = [],
            fileAssets = [];
          for (var a of chunk) {
            var file = await _scanExportFile(PS, a, f.t.cfg);
            if (file) {
              files.push(file);
              fileAssets.push(a);
            } else unreadable++;
          }
          if (!files.length) return 1;
          var results = (await processImportedFiles(files, {
            ds: f.ds
          })) || [];
          var failed = new Set(results.filter(r => r.err).map(r => r.fileIndex));
          _scanSeenAdd(fileAssets.filter((_, k) => !failed.has(k)).map(a => a.id));
          var n = results.filter(r => r.momentId).length;
          got += n;
          imported += n;
          unreadable += failed.size;
          for (var _file of files) if (!/^video\//.test(_file.type)) PS.discard?.({
            path: _file._scanPath
          })?.catch?.(() => {});
        };
        for (var chunk of _scanChunks(f.keep)) {
          if (await _loop7()) continue;
        }
        if (got) byEdition.push({
          id: f.t.entry.id,
          name: f.t.entry.name,
          count: got
        });
      }
      setPastScan({
        phase: "done",
        imported,
        unreadable,
        already,
        limited,
        byEdition
      });
    } catch (err) {
      console.warn("[memories] past scan failed", err);
      setPastScan({
        phase: "error"
      });
    }
  };
  var scanPastRef = React.useRef(handleScanPast);
  scanPastRef.current = handleScanPast;
  React.useEffect(() => {
    var onHandoff = () => {
      if (window._pastScanHandoff) scanPastRef.current();
    };
    onHandoff();
    window.addEventListener("plursky:past-scan-handoff", onHandoff);
    return () => window.removeEventListener("plursky:past-scan-handoff", onHandoff);
  }, []);
  var _pastScanMessage = st => {
    if (!st) return null;
    var limitedNote = st.limited ? "Plursky can see only the photos you shared with it; allow full access in Settings to scan the rest." : "";
    var alreadyNote = st.already ? `${st.already} ${st.already === 1 ? "was" : "were"} already imported.` : "";
    if (st.phase === "access" || st.phase === "scanning") return {
      busy: true,
      title: "Looking for photos from past festivals…",
      body: st.years ? `Checked ${st.checked} of ${st.years} festival years since 2010.` : null
    };
    if (st.phase === "importing") return {
      busy: true,
      title: `Importing ${st.done} of ${st.total}…`
    };
    if (st.phase === "denied") return {
      tone: "warn",
      title: "Plursky can’t see your photos",
      body: "Turn on photo access in Settings, Plursky, Photos, then scan again."
    };
    if (st.phase === "error") return {
      tone: "warn",
      title: "Couldn’t finish the scan",
      body: "Anything already imported is saved. Past festivals need a connection the first time; scan again to pick up the rest.",
      retry: true
    };
    if (st.phase === "none") return {
      title: "No new photos from past festivals",
      body: [alreadyNote || "Nothing in your library was taken on a past festival’s grounds while it was on.", limitedNote].filter(Boolean).join(" ")
    };
    if (st.phase === "done") return {
      title: `Imported ${st.imported} from past festivals`,
      body: [st.unreadable ? `${st.unreadable} couldn’t be read; they may still be downloading from iCloud, so scan again later.` : "", alreadyNote, limitedNote].filter(Boolean).join(" ") || null,
      editions: st.byEdition || [],
      retry: !!st.unreadable
    };
    return null;
  };
  var _scanMessage = st => {
    if (!st) return null;
    var fest = window.FESTIVAL_CONFIG?.shortName || window.FESTIVAL_CONFIG?.name || "the festival";
    var limitedNote = st.limited ? " Plursky can see only the photos you shared with it; allow full access in Settings to scan the rest." : "";
    var skipNote = [st.outsideSets ? `${st.outsideSets} taken outside set times ${st.outsideSets === 1 ? "was" : "were"} left out.` : ""].filter(Boolean).join(" ");
    var untimedNote = st.untimedNights ? `${st.untimedNights} ${st.untimedNights === 1 ? "night has" : "nights have"} no set times, scanned in full.` : null;
    if (st.phase === "access" || st.phase === "scanning") return {
      busy: true,
      title: `Looking for photos from ${fest} nights…`
    };
    if (st.phase === "importing") return {
      busy: true,
      title: `Importing ${st.done} of ${st.total}…`
    };
    if (st.phase === "denied") return {
      tone: "warn",
      title: "Plursky can’t see your photos",
      body: "Turn on photo access in Settings, Plursky, Photos, then scan again."
    };
    if (st.phase === "error") return {
      tone: "warn",
      title: "Couldn’t finish the scan",
      body: "Anything already imported is saved. Scan again to pick up the rest.",
      retry: true
    };
    if (st.phase === "none") return {
      title: `No new photos from ${fest} set times`,
      body: [st.already ? `${st.already} ${st.already === 1 ? "was" : "were"} already imported.` : skipNote ? "" : "Nothing in your library was taken during the festival’s set times.", skipNote, limitedNote.trim()].filter(Boolean).join(" "),
      note: untimedNote
    };
    if (st.phase === "done") return {
      title: `Imported ${st.imported} from ${fest}`,
      body: [st.unreadable ? `${st.unreadable} couldn’t be read; they may still be downloading from iCloud, so scan again later.` : "", skipNote, limitedNote.trim()].filter(Boolean).join(" ") || null,
      retry: !!st.unreadable,
      note: untimedNote
    };
    return null;
  };
  var _pickerMessage = st => {
    if (!st) return null;
    if (st.status === "nopicker") return {
      tone: "warn",
      title: "Photo picking isn’t available on this build",
      body: "Import needs the media picker, which this install doesn’t have. Your existing moments, sets and recaps are unaffected.",
      retry: false
    };
    if (st.status === "error") return {
      tone: "warn",
      title: "Couldn’t open your photos",
      body: "The picker returned an error. Nothing was imported.",
      retry: true
    };
    if (st.status === "nofile") return {
      tone: "warn",
      title: "Nothing could be read",
      body: "The items you picked couldn’t be opened — they may still be downloading from iCloud. Nothing was imported.",
      retry: true
    };
    if (st.status === "unreadable") {
      var n = (st.detail || []).length;
      var icloud = (st.detail || []).some(d => d.why === "unreadable");
      return {
        tone: "warn",
        title: `${n} ${n === 1 ? "item" : "items"} couldn’t be read`,
        body: icloud ? "They may still be downloading from iCloud, or aren’t a supported photo or video. Everything else was imported." : "They aren’t a supported photo or video. Everything else was imported.",
        retry: false
      };
    }
    return null;
  };
  var handleUpdate = (moment, patch) => {
    var next = {
      ..._readMoments()
    };
    for (var n of Object.keys(next)) {
      next[n] = (next[n] || []).map(m => m.id === moment.id ? {
        ...m,
        ...patch
      } : m);
    }
    _writeMoments(next);
    setAll(next);
  };
  var handleSettleFestival = (moment, action, targetId) => {
    var next = _settleFestivalReview(_readMoments(), moment.id, action, targetId);
    if (!next) return;
    _writeMoments(next);
    setAll(next);
    try {
      window.plurskyHaptic?.("LIGHT");
    } catch {}
  };
  var handleRecoverNight = (moment, rec) => {
    if (!moment || !rec || rec.night == null) return;
    var next = {
      ..._readMoments()
    };
    var to = String(rec.night);
    var found = null;
    for (var n of Object.keys(next)) {
      var arr = next[n] || [];
      var hit = arr.find(m => m.id === moment.id);
      if (!hit) continue;
      found = {
        ...hit,
        night: rec.night,
        artistId: rec.artistId,
        tagSource: "song-recovered",
        autoTagged: false,
        dateUnverified: false,
        needsRetag: false,
        tagAmbiguous: false,
        tagSuggested: false
      };
      next[n] = arr.filter(m => m.id !== moment.id);
    }
    if (!found) return;
    next[to] = [...(next[to] || []), found];
    _writeMoments(next);
    setAll(next);
    try {
      window.plurskyHaptic?.("MEDIUM");
    } catch {}
    if (found.night != null && typeof markAttended === "function") {
      try {
        markAttended(found.night, found.artistId, "shazam");
      } catch {}
    }
  };
  var handlePatchMany = (ids, patch) => {
    var next = _patchMoments(_readMoments(), ids, patch);
    _writeMoments(next);
    setAll(next);
  };
  var handleMoveNight = (id, night, patch) => {
    var next = _moveMoment(_readMoments(), id, night, patch);
    _writeMoments(next);
    setAll(next);
  };
  var library = React.useMemo(() => _dedupeLibrary(all), [all]);
  var dupsFor = React.useCallback(id => library.dupsByCanonical.get(id) || [], [library]);
  var totalCount = library.unique;
  var wallMoments = React.useMemo(() => Object.values(library.byNight).flatMap(arr => Array.isArray(arr) ? arr.filter(Boolean) : []), [library]);
  var unconfirmedCount = React.useMemo(() => Object.values(library.byNight).reduce((n, arr) => n + (Array.isArray(arr) ? arr.filter(m => m && (m.festivalAttribution === "unresolved" || m.festivalReview)).length : 0), 0), [library]);
  var confirmedCount = Math.max(0, totalCount - unconfirmedCount);
  var [attendedTick, setAttendedTick] = React.useState(0);
  React.useEffect(() => {
    var bump = () => setAttendedTick(t => t + 1);
    window.addEventListener("plursky-attended-change", bump);
    return () => window.removeEventListener("plursky-attended-change", bump);
  }, []);
  var attendedTotal = React.useMemo(() => {
    try {
      return (typeof DAYS !== "undefined" ? DAYS : []).reduce((n, d) => {
        var s = typeof getAttendedForNight === "function" ? getAttendedForNight(d.n) : null;
        return n + (s && typeof s.size === "number" ? s.size : 0);
      }, 0);
    } catch {
      return 0;
    }
  }, [attendedTick, totalCount]);
  var [view, setView] = React.useState(() => {
    try {
      if (state.memoriesView === "night") return "library";
      if (state.memoriesView === "library" || state.memoriesView === "grid") return state.memoriesView;
      var v = localStorage.getItem("plursky_memories_view_v1");
      if (v === "library" || v === "grid") return v;
      if (["night", "story", "map", "artist", "stage"].includes(v)) return "library";
    } catch {}
    return "library";
  });
  var [memQuery, setMemQuery] = React.useState("");
  var _festKey = FESTIVAL_CONFIG && FESTIVAL_CONFIG.id;
  var _view0 = React.useMemo(() => {
    try {
      return typeof readFestivalView === "function" ? readFestivalView(_festKey) : {};
    } catch {
      return {};
    }
  }, [_festKey]);
  var [filter, setFilter] = React.useState(() => typeof _LIBRARY_FILTERS !== "undefined" && _LIBRARY_FILTERS.includes(_view0.filter) ? _view0.filter : "all");
  var [collapsedDays, setCollapsedDays] = React.useState(() => new Set(Array.isArray(_view0.collapsed) ? _view0.collapsed : []));
  var scrollRef = React.useRef(null);
  var [offlineMedia, setOfflineMedia] = React.useState(false);
  var [mediaEpoch, setMediaEpoch] = React.useState(0);
  React.useEffect(() => {
    var seen = () => setOfflineMedia(true);
    window.addEventListener("plursky-media-offline", seen);
    var back = () => {
      setOfflineMedia(false);
      setMediaEpoch(e => e + 1);
    };
    window.addEventListener("online", back);
    return () => {
      window.removeEventListener("plursky-media-offline", seen);
      window.removeEventListener("online", back);
    };
  }, []);
  var retryMedia = React.useCallback(() => {
    setOfflineMedia(false);
    setMediaEpoch(e => e + 1);
  }, []);
  var toggleDay = React.useCallback(n => {
    setCollapsedDays(prev => {
      var next = new Set(prev);
      if (next.has(n)) next.delete(n);else next.add(n);
      return next;
    });
  }, []);
  React.useEffect(() => {
    try {
      if (typeof writeFestivalView === "function") writeFestivalView(_festKey, {
        filter,
        collapsed: [...collapsedDays]
      });
    } catch {}
  }, [_festKey, filter, collapsedDays]);
  React.useEffect(() => {
    var el = scrollRef.current;
    if (!el) return;
    var want = +(_view0.scroll || 0);
    if (want > 0) {
      try {
        el.scrollTop = want;
      } catch {}
    }
    var t = null;
    var onScroll = () => {
      if (t) return;
      t = setTimeout(() => {
        t = null;
        try {
          if (typeof writeFestivalView === "function") writeFestivalView(_festKey, {
            scroll: el.scrollTop
          });
        } catch {}
      }, 250);
    };
    el.addEventListener("scroll", onScroll, {
      passive: true
    });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (t) clearTimeout(t);
    };
  }, [_festKey]);
  var [manage, setManage] = React.useState(false);
  React.useEffect(() => {
    try {
      localStorage.setItem("plursky_memories_view_v1", view);
    } catch {}
  }, [view]);
  React.useEffect(() => {
    if (state.memoriesView) setState(s => ({
      ...s,
      memoriesView: null
    }));
  }, []);
  var allMoments = React.useMemo(() => {
    var out = [];
    for (var n of Object.keys(all)) {
      for (var m of all[n] || []) out.push(m);
    }
    return out;
  }, [all]);
  var [autoOn, setAutoOn] = React.useState(() => _autoBackupOn());
  var _autoBusy = React.useRef(false);
  var everyMoment = React.useMemo(() => Object.values(_accountMoments(rawAll) || {}).flatMap(a => Array.isArray(a) ? a : []), [rawAll]);
  var backupStat = React.useMemo(() => {
    var total = 0,
      done = 0,
      bytes = 0;
    for (var m of everyMoment) {
      if (!m.photoId) continue;
      total++;
      if (m.backedUp) {
        done++;
        bytes += m.backedUpBytes || 0;
      }
    }
    return {
      total,
      done,
      bytes
    };
  }, [everyMoment]);
  var unlinkedPhotos = React.useMemo(() => Object.values(rawAll || {}).flat().filter(m => m?.photoId).length - backupStat.total, [rawAll, backupStat.total]);
  var backupScopeHint = React.useMemo(() => {
    var here = allMoments.filter(m => m.photoId).length;
    return backupStat.total > here ? " · ALL FESTIVALS" : "";
  }, [allMoments, backupStat.total]);
  var _afterBackup = res => {
    if (res?.error === "signin") window.plurskyToast?.("Sign in on the Me tab to back up");else if (res?.error) window.plurskyToast?.("Backup unavailable right now");else if (res?.capped) window.plurskyToast?.(`Backup limit reached (${_fmtSize(_BACKUP_HARD_CAP)}) · ${res.done} saved`);else window.plurskyToast?.(`☁ Backed up ${res.done} ${res.done === 1 ? "memory" : "memories"}${res.failed ? ` · ${res.failed} failed` : ""}${res.gpsHeld ? ` · ${res.gpsHeld} ${res.gpsHeld === 1 ? "video stays" : "videos stay"} on this phone (location could not be removed)` : ""}`);
  };
  var handleBackup = async () => {
    if (!_isPlusSub()) {
      setShowPlus(true);
      return;
    }
    if (!_onWifi()) {
      window.plurskyToast?.("Wi-Fi only — connect to back up your media");
      return;
    }
    setBackupBusy(true);
    setBackupProg({
      done: backupStat.done,
      total: backupStat.total
    });
    var res = await _backupMyWeekend(p => setBackupProg({
      done: backupStat.done + p.done,
      total: backupStat.total
    }));
    setBackupBusy(false);
    setBackupProg(null);
    setAll(_readMoments());
    _afterBackup(res);
  };
  React.useEffect(() => {
    if (!autoOn || !_isPlusSub() || !_onWifi() || _autoBusy.current) return;
    if (typeof plurskyNetSaver === "function" && plurskyNetSaver()) return;
    if (!everyMoment.some(m => m.photoId && !m.backedUp)) return;
    var cancelled = false;
    (async () => {
      if (!(window.sbGetUser && (await window.sbGetUser()))) return;
      if (cancelled || _autoBusy.current) return;
      _autoBusy.current = true;
      var res = await _backupMyWeekend().catch(() => null);
      _autoBusy.current = false;
      if (!cancelled) {
        setAll(_readMoments());
        if (res?.done) window.plurskyToast?.(`☁ Auto-backed up ${res.done}`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [everyMoment, autoOn]);
  return React.createElement(ScreenFrame, {
    bg: "var(--paper)"
  }, review && React.createElement(ImportReview, {
    results: review,
    moments: rawAll,
    onClose: () => {
      setReview(null);
      try {
        _scanDiagLog("review-close");
      } catch {}
    },
    onPatch: handlePatchMany,
    onMove: handleMoveNight
  }), lightbox && React.createElement(MomentLightbox, {
    moments: lightbox.moments,
    index: lightbox.index,
    onClose: () => setLightbox(null),
    onIndexChange: i => setLightbox(lb => ({
      ...lb,
      index: i
    })),
    onArtistClick: id => setState(s => ({
      ...s,
      artist: id
    })),
    onRecoverNight: handleRecoverNight,
    onDelete: async mom => {
      var gone = await deleteMomentMedia(mom);
      setLightbox(lb => {
        if (!lb) return lb;
        var rest = lb.moments.filter(mm => !gone.has(mm.id));
        if (!rest.length) return null;
        return {
          ...lb,
          moments: rest,
          index: Math.min(lb.index, rest.length - 1)
        };
      });
    },
    onUpdate: (mom, patch) => {
      handleUpdate(mom, patch);
      setLightbox(lb => lb ? {
        ...lb,
        moments: lb.moments.map(mm => mm.id === mom.id ? {
          ...mm,
          ...patch
        } : mm)
      } : lb);
    }
  }), reel && React.createElement(MemoryReel, {
    moments: reel.moments,
    nightLabel: reel.label,
    night: reel.night,
    festival: FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name,
    onClose: () => setReel(null),
    onOpenArtist: id => setState(s => ({
      ...s,
      artist: id
    })),
    onMakeVideo: () => setState(s => ({
      ...s,
      tab: "recap",
      artist: null
    }))
  }), React.createElement(ScrollBody, {
    ref: scrollRef,
    style: {
      padding: "0 20px calc(94px + env(safe-area-inset-bottom, 0px))"
    }
  }, React.createElement("div", {
    style: {
      margin: "0 -20px"
    }
  }, React.createElement(TopBar, {
    title: "Memories",
    sub: [confirmedCount ? `${confirmedCount} ${confirmedCount === 1 ? "MOMENT" : "MOMENTS"}` : null, unconfirmedCount ? `${unconfirmedCount} UNCONFIRMED` : null, FESTIVAL_CONFIG.shortName.toUpperCase()].filter(Boolean).join(" · "),
    tight: true
  })), React.createElement("input", {
    ref: batchInputRef,
    type: "file",
    accept: "image/*,video/*",
    multiple: true,
    onChange: handleBatchPick,
    style: {
      display: "none"
    }
  }), scanAvailable && (() => {
    var msg = _scanMessage(scan);
    var busy = !!msg?.busy || !!batch && batch.done < batch.total;
    return React.createElement("div", {
      style: {
        marginTop: 12
      }
    }, React.createElement("button", {
      onClick: handleScanWeekend,
      disabled: busy,
      "data-scan-weekend": true,
      className: "duo-card",
      style: {
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 12,
        width: "100%",
        minHeight: 64,
        padding: "10px 16px",
        border: "none",
        color: "var(--ink)",
        textAlign: "left",
        fontFamily: "inherit",
        cursor: busy ? "default" : "pointer"
      }
    }, React.createElement("span", {
      "aria-hidden": "true",
      className: "duo-well",
      style: {
        width: 40,
        height: 40,
        flexShrink: 0,
        display: "grid",
        placeItems: "center",
        color: "var(--acc-ink)"
      }
    }, React.createElement("svg", {
      width: "20",
      height: "20",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.8",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    }, React.createElement("circle", {
      cx: "11",
      cy: "11",
      r: "6.5"
    }), React.createElement("path", {
      d: "M20 20 l-4.2-4.2"
    }), React.createElement("path", {
      d: "M8.5 11 h5 M11 8.5 v5"
    }))), React.createElement("span", {
      style: {
        flex: "1 1 150px",
        minWidth: 0
      }
    }, React.createElement("span", {
      "data-fit-words": true,
      "data-fit-min": "13",
      className: "duo-headline",
      style: {
        display: "block"
      }
    }, "Scan my weekend"), React.createElement("span", {
      "data-fit-words": true,
      "data-fit-min": "11",
      className: "duo-body-s duo-ink2",
      style: {
        display: "block",
        fontWeight: 400
      }
    }, "Finds every photo and video from festival nights")), React.createElement("span", {
      className: "duo-body-s",
      style: {
        color: "var(--acc-ink)",
        fontWeight: 650,
        fontSize: 15
      }
    }, busy ? "…" : "Scan")), msg && React.createElement("div", {
      role: "status",
      style: {
        marginTop: 8,
        padding: "12px 14px",
        borderRadius: 14,
        background: "var(--paper-2)",
        border: "1px solid var(--line)"
      }
    }, React.createElement("div", {
      style: {
        fontSize: 15,
        lineHeight: 1.33,
        fontWeight: 600,
        color: msg.tone === "warn" ? "var(--warn)" : "var(--ink)"
      }
    }, msg.title), msg.body && React.createElement("p", {
      style: {
        margin: "4px 0 0",
        fontSize: 13,
        lineHeight: 1.38,
        color: "var(--text-2)"
      }
    }, msg.body), msg.note && React.createElement("p", {
      "data-scan-untimed-note": true,
      style: {
        margin: "4px 0 0",
        fontSize: 13,
        lineHeight: 1.38,
        color: "var(--text-2)"
      }
    }, msg.note), !msg.busy && React.createElement("div", {
      style: {
        display: "flex",
        gap: 8,
        marginTop: 8,
        flexWrap: "wrap"
      }
    }, msg.retry && React.createElement("button", {
      onClick: handleScanWeekend,
      style: {
        minHeight: 44,
        padding: "0 14px",
        borderRadius: 12,
        border: "none",
        cursor: "pointer",
        background: "var(--paper-3)",
        color: "var(--ink)",
        fontSize: 15,
        lineHeight: 1.33,
        fontWeight: 600,
        fontFamily: "inherit"
      }
    }, "Scan again"), React.createElement("button", {
      onClick: () => setScan(null),
      style: {
        minHeight: 44,
        padding: "0 14px",
        borderRadius: 12,
        border: "none",
        cursor: "pointer",
        background: "transparent",
        color: "var(--text-2)",
        fontSize: 15,
        lineHeight: 1.33,
        fontWeight: 600,
        fontFamily: "inherit"
      }
    }, "Dismiss"))), (() => {
      var pm = _pastScanMessage(pastScan);
      var pbusy = !!pm?.busy || busy;
      var ghost = {
        minHeight: 44,
        padding: "0 14px",
        borderRadius: 12,
        border: "none",
        cursor: "pointer",
        background: "var(--paper-3)",
        color: "var(--ink)",
        fontSize: 15,
        lineHeight: 1.33,
        fontWeight: 600,
        fontFamily: "inherit"
      };
      return React.createElement("div", {
        style: {
          marginTop: 8
        }
      }, React.createElement("button", {
        onClick: handleScanPast,
        disabled: pbusy,
        "data-scan-past": true,
        className: "duo-card",
        style: {
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
          width: "100%",
          minHeight: 64,
          padding: "10px 16px",
          border: "none",
          color: "var(--ink)",
          textAlign: "left",
          fontFamily: "inherit",
          cursor: pbusy ? "default" : "pointer"
        }
      }, React.createElement("span", {
        "aria-hidden": "true",
        className: "duo-well",
        style: {
          width: 40,
          height: 40,
          flexShrink: 0,
          display: "grid",
          placeItems: "center",
          color: "var(--acc-ink)"
        }
      }, React.createElement("svg", {
        width: "20",
        height: "20",
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: "1.8",
        strokeLinecap: "round",
        strokeLinejoin: "round"
      }, React.createElement("path", {
        d: "M4 12 a8 8 0 1 0 2.4-5.7"
      }), React.createElement("path", {
        d: "M4 4 v4.5 h4.5"
      }), React.createElement("path", {
        d: "M12 8 v4.2 l2.8 1.8"
      }))), React.createElement("span", {
        style: {
          flex: "1 1 150px",
          minWidth: 0
        }
      }, React.createElement("span", {
        "data-fit-words": true,
        "data-fit-min": "13",
        className: "duo-headline",
        style: {
          display: "block"
        }
      }, "Scan past festivals"), React.createElement("span", {
        "data-fit-words": true,
        "data-fit-min": "11",
        className: "duo-body-s duo-ink2",
        style: {
          display: "block",
          fontWeight: 400
        }
      }, "Finds photos from past years you were there")), React.createElement("span", {
        className: "duo-body-s",
        style: {
          color: "var(--acc-ink)",
          fontWeight: 650,
          fontSize: 15
        }
      }, pbusy ? "…" : "Scan")), pm && React.createElement("div", {
        role: "status",
        "data-scan-past-card": true,
        style: {
          marginTop: 8,
          padding: "12px 14px",
          borderRadius: 14,
          background: "var(--paper-2)",
          border: "1px solid var(--line)"
        }
      }, React.createElement("div", {
        style: {
          fontSize: 15,
          lineHeight: 1.33,
          fontWeight: 600,
          color: pm.tone === "warn" ? "var(--warn)" : "var(--ink)"
        }
      }, pm.title), pm.body && React.createElement("p", {
        style: {
          margin: "4px 0 0",
          fontSize: 13,
          lineHeight: 1.38,
          color: "var(--text-2)"
        }
      }, pm.body), !pm.busy && React.createElement("div", {
        style: {
          display: "flex",
          gap: 8,
          marginTop: 8,
          flexWrap: "wrap"
        }
      }, (pm.editions || []).map(e => React.createElement("button", {
        key: e.id,
        "data-scan-past-open": e.id,
        style: ghost,
        onClick: () => (window._pushNav || (() => {}))({
          tab: "past",
          pastEdition: e.id,
          pastDirect: true,
          pastBefore: null,
          artist: null
        })
      }, e.name, " · ", e.count)), pm.retry && React.createElement("button", {
        onClick: handleScanPast,
        style: ghost
      }, "Scan again"), React.createElement("button", {
        onClick: () => setPastScan(null),
        style: {
          ...ghost,
          background: "transparent",
          color: "var(--text-2)"
        }
      }, "Dismiss"))));
    })(), React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8,
        flexWrap: "wrap",
        marginTop: 4
      }
    }, React.createElement("button", {
      "data-scan-diag": true,
      onClick: async () => {
        setDiagNote({
          mode: "busy"
        });
        var r = await _scanDiagShare({
          appVersion: typeof APP_VERSION !== "undefined" ? APP_VERSION : null
        });
        setDiagNote(r);
      },
      style: {
        minHeight: 44,
        padding: "0 4px",
        border: "none",
        background: "transparent",
        color: "var(--text-2)",
        fontSize: 13,
        lineHeight: 1.38,
        fontWeight: 600,
        textDecoration: "underline",
        textUnderlineOffset: 3,
        cursor: "pointer",
        fontFamily: "inherit"
      }
    }, "Share scan diagnostic"), diagNote && diagNote.mode !== "busy" && React.createElement("span", {
      role: "status",
      style: {
        fontSize: 13,
        lineHeight: 1.38,
        color: diagNote.ok ? "var(--text-2)" : "var(--warn)"
      }
    }, diagNote.mode === "share" ? "Diagnostic ready to send" : diagNote.mode === "copied" ? "Diagnostic copied" : diagNote.mode === "cancelled" ? "Not sent" : diagNote.mode === "unavailable" ? "Sharing isn't available here" : "Couldn't open the share sheet")));
  })(), pickerAvailable && totalCount > 0 && React.createElement("button", {
    onClick: handlePickClick,
    disabled: !!batch && batch.done < batch.total,
    className: "duo-card",
    style: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 12,
      width: "100%",
      minHeight: 64,
      marginTop: 12,
      padding: "10px 16px",
      border: "none",
      color: "var(--ink)",
      textAlign: "left",
      fontFamily: "inherit",
      cursor: "pointer"
    }
  }, React.createElement("span", {
    "aria-hidden": "true",
    className: "duo-well",
    style: {
      width: 40,
      height: 40,
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      color: "var(--acc-ink)"
    }
  }, React.createElement("svg", {
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("rect", {
    x: "3",
    y: "5",
    width: "18",
    height: "14",
    rx: "2.5"
  }), React.createElement("circle", {
    cx: "9",
    cy: "10",
    r: "1.6"
  }), React.createElement("path", {
    d: "M21 16 l-5-5 L6 19"
  }))), React.createElement("span", {
    style: {
      flex: "1 1 150px",
      minWidth: 0
    }
  }, React.createElement("span", {
    "data-fit-words": true,
    "data-fit-min": "13",
    className: "duo-headline",
    style: {
      display: "block"
    }
  }, "Import from camera roll"), React.createElement("span", {
    "data-fit-words": true,
    "data-fit-min": "11",
    className: "duo-body-s duo-ink2",
    style: {
      display: "block",
      fontWeight: 400
    }
  }, "Auto-tags by time and location")), React.createElement("span", {
    className: batch && batch.done < batch.total ? "duo-data" : "duo-body-s",
    style: {
      color: "var(--acc-ink)",
      fontWeight: 650,
      fontSize: 15
    }
  }, batch && batch.done < batch.total ? `${batch.done}/${batch.total}` : "Pick")), (() => {
    var msg = _pickerMessage(pickerState);
    if (!msg) return null;
    return React.createElement("div", {
      role: "status",
      style: {
        marginTop: 12,
        padding: "12px 14px",
        borderRadius: 14,
        background: "var(--paper-2)",
        border: "1px solid var(--line)"
      }
    }, React.createElement("div", {
      style: {
        fontSize: 15,
        lineHeight: 1.33,
        fontWeight: 600,
        color: "var(--warn)"
      }
    }, msg.title), React.createElement("p", {
      style: {
        margin: "4px 0 0",
        fontSize: 13,
        lineHeight: 1.38,
        color: "var(--text-2)"
      }
    }, msg.body), React.createElement("div", {
      style: {
        display: "flex",
        gap: 8,
        marginTop: 8,
        flexWrap: "wrap"
      }
    }, msg.retry && React.createElement("button", {
      onClick: handlePickClick,
      style: {
        minHeight: 44,
        padding: "0 14px",
        borderRadius: 12,
        border: "none",
        cursor: "pointer",
        background: "var(--paper-3)",
        color: "var(--ink)",
        fontSize: 15,
        lineHeight: 1.33,
        fontWeight: 600,
        fontFamily: "inherit"
      }
    }, "Try again"), React.createElement("button", {
      onClick: () => setPickerState(null),
      style: {
        minHeight: 44,
        padding: "0 14px",
        borderRadius: 12,
        border: "none",
        cursor: "pointer",
        background: "transparent",
        color: "var(--text-2)",
        fontSize: 15,
        lineHeight: 1.33,
        fontWeight: 600,
        fontFamily: "inherit"
      }
    }, "Dismiss")));
  })(), !batch && reviewIds.length > 0 && React.createElement("button", {
    "data-review-later": true,
    onClick: () => setReview(reviewIds.map(id => ({
      momentId: id
    }))),
    className: "duo-card",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      width: "100%",
      textAlign: "left",
      marginTop: 8,
      minHeight: 52,
      padding: "8px 16px",
      cursor: "pointer",
      border: "none",
      color: "var(--ink)",
      fontFamily: "inherit",
      overflowWrap: "anywhere"
    }
  }, React.createElement("i", {
    "aria-hidden": "true",
    style: {
      width: 8,
      height: 8,
      borderRadius: "50%",
      background: "var(--warn)",
      flexShrink: 0
    }
  }), React.createElement("span", {
    className: "duo-body-s",
    style: {
      flex: 1,
      minWidth: 0,
      fontSize: 15
    }
  }, reviewIds.length, " ", reviewIds.length === 1 ? "moment needs" : "moments need", " a set · ", React.createElement("span", {
    style: {
      color: "var(--acc-ink)",
      fontWeight: 650
    }
  }, "Review"))), batch && batch.done === batch.total && (() => {
    var tagged = batch.results.filter(r => !r.err && !r.skipped && r.artistId).length;
    var needRetag = batch.results.filter(r => !r.err && !r.skipped && !r.artistId).length;
    var failed = batch.results.filter(r => r.err).length;
    var dupes = batch.results.filter(r => r.skipped === "duplicate").length;
    var allTagged = tagged > 0 && needRetag === 0 && failed === 0;
    return React.createElement("button", {
      onClick: () => {
        if (batch.results.some(r => r.momentId)) setReview(batch.results.filter(r => r.momentId));else setBatch(null);
      },
      style: {
        display: "block",
        width: "100%",
        textAlign: "left",
        marginTop: 8,
        padding: "10px 16px",
        minHeight: 44,
        background: "var(--paper-2)",
        border: "none",
        borderRadius: 14,
        cursor: "pointer",
        color: "var(--ink)",
        fontFamily: "inherit"
      }
    }, React.createElement("div", {
      style: {
        fontSize: 15,
        lineHeight: 1.33,
        fontWeight: 600,
        color: allTagged ? "var(--signal-ink)" : "var(--warn)"
      }
    }, "✓ ", tagged, " tagged", needRetag > 0 ? ` · ${needRetag} need a set` : "", dupes > 0 ? ` · ${dupes} skipped (duplicate)` : "", failed > 0 ? ` · ${failed} failed` : ""), needRetag > 0 && React.createElement("div", {
      style: {
        marginTop: 4,
        fontSize: 13,
        lineHeight: 1.38,
        color: "var(--text-2)"
      }
    }, "iOS sometimes strips photo time when copying — tap an untagged moment to pick its set."), React.createElement("div", {
      style: {
        marginTop: 4,
        fontSize: 13,
        lineHeight: 1.38,
        color: "var(--text-2)"
      }
    }, batch.results.some(r => r.momentId) ? "Tap to review tags" : "Tap to dismiss"));
  })(), manage && backupStat.total > 0 && React.createElement("button", {
    onClick: handleBackup,
    disabled: backupBusy,
    "aria-label": _isPlusSub() ? "Back up your memories to the cloud" : "Back up to cloud — Plursky Plus",
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      width: "100%",
      marginTop: 8,
      padding: "11px 14px",
      background: "var(--paper-2)",
      border: "1px solid var(--line)",
      borderRadius: 14,
      color: "var(--ink)",
      cursor: backupBusy ? "wait" : "pointer"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      minWidth: 0
    }
  }, React.createElement("span", {
    style: {
      fontSize: 16
    }
  }, "☁️"), React.createElement("div", {
    style: {
      textAlign: "left",
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 15,
      lineHeight: 1.1
    }
  }, backupBusy ? "Backing up…" : backupStat.done < backupStat.total ? "Back up my weekend" : unlinkedPhotos > 0 ? `${unlinkedPhotos} not backed up` : "Memories backed up"), React.createElement("div", {
    style: {
      fontSize: 13,
      lineHeight: 1.38,
      marginTop: 2,
      fontVariantNumeric: "tabular-nums",
      color: backupStat.bytes >= _BACKUP_SOFT_CAP ? "var(--warn)" : "var(--text-2)"
    }
  }, backupBusy && backupProg ? `BACKING UP… ${backupProg.done}/${backupProg.total}` : backupStat.done >= backupStat.total && unlinkedPhotos > 0 ? "From a deleted account. Add them on the Me tab." : backupStat.done >= backupStat.total ? `ALL SAFE${backupScopeHint} · ${_fmtSize(backupStat.bytes)}` : `${backupStat.done}/${backupStat.total}${backupScopeHint} · ${_fmtSize(backupStat.bytes)} · WI-FI`, backupStat.bytes >= _BACKUP_SOFT_CAP ? ` · NEAR ${_fmtSize(_BACKUP_HARD_CAP)} LIMIT` : ""))), React.createElement("span", {
    style: {
      flexShrink: 0,
      fontSize: 15,
      lineHeight: 1.33,
      fontWeight: 600,
      color: _isPlusSub() ? "var(--ink)" : "var(--text-2)"
    }
  }, _isPlusSub() ? backupStat.done < backupStat.total ? "Back up" : unlinkedPhotos > 0 ? "" : "✓" : "Plursky+")), manage && backupStat.total > 0 && _isPlusSub() && React.createElement("button", {
    onClick: () => {
      var v = !autoOn;
      _setAutoBackup(v);
      setAutoOn(v);
    },
    "aria-pressed": autoOn,
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      width: "100%",
      marginTop: 8,
      minHeight: 44,
      padding: "0 16px",
      borderRadius: 14,
      background: "var(--paper-2)",
      border: "none",
      color: "var(--ink)",
      cursor: "pointer",
      fontSize: 15,
      lineHeight: 1.33,
      fontFamily: "inherit"
    }
  }, React.createElement("span", null, "Auto-backup on Wi-Fi"), React.createElement("span", {
    style: {
      fontWeight: 600,
      color: autoOn ? "var(--signal-ink)" : "var(--text-2)"
    }
  }, autoOn ? "On" : "Off")), showPlus && React.createElement(PlusSheet, {
    feature: "cloud backup",
    onClose: () => setShowPlus(false)
  }), totalCount === 0 && attendedTotal === 0 && React.createElement("div", {
    className: "mem-first"
  }, React.createElement("h2", null, "Your weekend, remembered"), React.createElement("p", null, _memoriesImportCopy(pickerAvailable, scanAvailable).invite), pickerAvailable ? React.createElement(FieldButton, {
    onClick: handlePickClick
  }, "Import from camera roll") : React.createElement("p", null, "The sets you mark as seen still build your library and your recap."), caughtSetsAsk(state.saved).length > 0 && React.createElement(FieldButton, {
    "data-mem-mark-sets": true,
    kind: "secondary",
    style: {
      marginTop: 10
    },
    onClick: () => setState(s => ({
      ...s,
      tab: "recap",
      artist: null
    }))
  }, "Mark the sets you saw")), totalCount === 0 && attendedTotal > 0 && React.createElement("div", {
    style: {
      marginTop: 16
    }
  }, React.createElement("div", {
    style: {
      fontSize: 15,
      lineHeight: 1.33,
      fontWeight: 600
    }
  }, attendedTotal, " ", attendedTotal === 1 ? "set" : "sets", " caught · no clips yet"), React.createElement("p", {
    style: {
      margin: "4px 0 0",
      fontSize: 13,
      lineHeight: 1.38,
      color: "var(--text-2)"
    }
  }, _memoriesImportCopy(pickerAvailable, scanAvailable).withSets), pickerAvailable && React.createElement("button", {
    onClick: handlePickClick,
    style: {
      marginTop: 8,
      minHeight: 44,
      padding: "0 14px",
      borderRadius: 12,
      border: "none",
      cursor: "pointer",
      background: "var(--paper-2)",
      color: "var(--ink)",
      fontSize: 15,
      lineHeight: 1.33,
      fontWeight: 600,
      fontFamily: "inherit"
    }
  }, "Import from camera roll")), (totalCount > 0 || attendedTotal > 0) && React.createElement("div", {
    style: {
      marginTop: 16,
      marginBottom: 8
    }
  }, React.createElement("div", {
    role: "tablist",
    "aria-label": "Library filter",
    style: {
      display: "flex",
      gap: 6,
      flexWrap: "wrap",
      minWidth: 0
    }
  }, [{
    id: "all",
    label: "All"
  }, {
    id: "clips",
    label: "Clips"
  }, {
    id: "sets",
    label: "Sets"
  }, {
    id: "recaps",
    label: "Recaps"
  }].map(f => {
    var on = view === "library" && filter === f.id;
    return React.createElement("button", {
      key: f.id,
      role: "tab",
      "aria-selected": on,
      className: "duo-chip",
      onClick: () => {
        setView("library");
        setFilter(f.id);
      }
    }, React.createElement("span", {
      style: {
        fontSize: 14,
        height: 36,
        padding: "0 13px"
      }
    }, f.label));
  })), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 4,
      marginTop: 2,
      minWidth: 0
    }
  }, React.createElement("button", {
    onClick: () => setView(v => v === "grid" ? "library" : "grid"),
    "aria-pressed": view === "grid",
    className: "duo-link",
    style: {
      padding: "0 4px",
      fontSize: 15
    }
  }, view === "grid" ? "← Library" : "Wall →"), React.createElement("span", {
    style: {
      flex: 1
    }
  }), React.createElement("button", {
    onClick: () => setManage(m => !m),
    "aria-pressed": manage,
    className: "duo-link",
    style: {
      padding: "0 4px",
      fontSize: 15,
      color: manage ? "var(--acc-ink)" : "var(--ink-2)"
    }
  }, manage ? "Done" : "Manage"))), offlineMedia && view === "library" && React.createElement("div", {
    role: "status",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      flexWrap: "wrap",
      rowGap: 6,
      marginBottom: 8,
      padding: "10px 14px",
      borderRadius: 14,
      background: "var(--paper-2)",
      border: "1px solid var(--line)"
    }
  }, React.createElement("span", {
    style: {
      flex: "1 1 180px",
      minWidth: 0,
      fontSize: 13,
      lineHeight: 1.38,
      color: "var(--text-2)"
    }
  }, "Some media is unavailable offline · retry when connected"), React.createElement("button", {
    onClick: retryMedia,
    style: {
      flexShrink: 0,
      minHeight: 44,
      padding: "0 14px",
      borderRadius: 12,
      border: "none",
      cursor: "pointer",
      background: "var(--paper-3)",
      color: "var(--ink)",
      fontSize: 15,
      lineHeight: 1.33,
      fontWeight: 600,
      fontFamily: "inherit"
    }
  }, "Retry")), view === "grid" && React.createElement(React.Fragment, null, React.createElement("input", {
    value: memQuery,
    onChange: e => setMemQuery(e.target.value),
    placeholder: "Search artist, song, or stage…",
    "aria-label": "Search artist, song, or stage",
    className: "duo-input",
    style: {
      marginBottom: 10,
      padding: "0 14px"
    }
  }), React.createElement(MemoryGrid, {
    allMoments: (() => {
      var canon = wallMoments;
      var q = memQuery.trim();
      if (!q) return canon;
      return canon.filter(m => {
        var a = m.artistId ? ARTISTS.find(x => x.id === m.artistId) : null;
        var s = a ? STAGES.find(st => st.id === a.stage) : null;
        return billedNameMatches(a?.name, q) || billedNameMatches(m.confirmedSong, q) || billedNameMatches(s?.name, q);
      });
    })(),
    onOpenLightbox: openLightbox
  })), view === "library" && filter === "recaps" && (() => {
    var mediaCount = _dedupeByMedia(allMoments.filter(m => m.photoId)).length;
    var archived = (() => {
      try {
        return _getRecapArchive()[FESTIVAL_CONFIG.id] || null;
      } catch {
        return null;
      }
    })();
    if (mediaCount < 3 && !archived) {
      return React.createElement("div", {
        style: {
          marginTop: 18
        }
      }, React.createElement("div", {
        style: {
          fontSize: 17,
          lineHeight: 1.29,
          fontWeight: 600
        }
      }, "No recap yet"), React.createElement("p", {
        style: {
          margin: "6px 0 0",
          fontSize: 15,
          lineHeight: 1.4,
          color: "var(--text-2)"
        }
      }, mediaCount === 0 ? "Import a few photos or clips and Plursky builds your recap from them." : `${mediaCount} ${mediaCount === 1 ? "moment" : "moments"} so far — a recap needs at least 3.`));
    }
    return React.createElement("div", {
      style: {
        marginTop: 12
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 12,
        width: "100%",
        minHeight: 64,
        padding: "10px 14px",
        background: "var(--paper-2)",
        borderRadius: 14,
        flexWrap: "wrap",
        rowGap: 8
      }
    }, React.createElement("div", {
      style: {
        flex: "1 1 160px",
        minWidth: 0
      }
    }, React.createElement("div", {
      style: {
        fontSize: 17,
        lineHeight: 1.29,
        fontWeight: 600
      }
    }, FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name, " recap"), React.createElement("div", {
      style: {
        fontSize: 13,
        lineHeight: 1.38,
        color: "var(--text-2)",
        fontVariantNumeric: "tabular-nums"
      }
    }, mediaCount > 0 ? `${mediaCount} ${mediaCount === 1 ? "moment" : "moments"} · auto-play reel` : "Archived recap · its photos and clips are no longer on this device")), mediaCount > 0 && React.createElement("button", {
      onClick: () => {
        var ms = _dedupeByMedia(allMoments.filter(m => m.photoId)).slice().sort((a, b) => _momentTime(a) - _momentTime(b));
        playReel(ms, FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name, null);
      },
      style: {
        flexShrink: 0,
        minHeight: 44,
        padding: "0 16px",
        borderRadius: 14,
        border: "none",
        cursor: "pointer",
        background: "var(--signal)",
        color: "var(--on-signal)",
        fontSize: 15,
        lineHeight: 1.33,
        fontWeight: 600,
        fontFamily: "inherit"
      }
    }, "▶ Play")), React.createElement("button", {
      onClick: () => setState(s => ({
        ...s,
        tab: "recap",
        artist: null
      })),
      style: {
        width: "100%",
        marginTop: 8,
        minHeight: 44,
        padding: "0 14px",
        borderRadius: 14,
        background: "var(--paper-2)",
        border: "none",
        cursor: "pointer",
        textAlign: "left",
        color: "var(--ink)",
        fontSize: 15,
        lineHeight: 1.33,
        fontWeight: 600,
        fontFamily: "inherit"
      }
    }, "Create recap video"), archived && React.createElement("div", {
      style: {
        marginTop: 8,
        fontSize: 13,
        lineHeight: 1.38,
        color: "var(--text-2)"
      }
    }, "Archived recap saved for this festival."));
  })(), view === "library" && filter !== "recaps" && DAYS.map(d => {
    var moments = (library.byNight[d.n] || []).slice().sort((a, b) => _momentTime(a) - _momentTime(b));
    var dateInfo = FESTIVAL_CONFIG.dayDates?.[d.n];
    var savedNightArtists = state.saved.map(id => ARTISTS.find(a => a.id === id)).filter(a => a && a.day === d.n);
    var attendedSet = (typeof getAttendedForNight === "function" ? getAttendedForNight(d.n) : null) || new Set();
    var dayAll = _buildLibraryDay({
      moments,
      attendedSet,
      artists: ARTISTS,
      toMin: window.toNightMin,
      dupsFor
    });
    var day = _filterLibraryDay(dayAll, filter);
    var collapsed = collapsedDays.has(d.n);
    if (day.isEmpty && !manage) return null;
    var dayLabel = dateInfo ? `${["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"][dateInfo.m]} ${dateInfo.d}` : `DAY ${d.n}`;
    var summary = `${day.counts.sets} ${day.counts.sets === 1 ? "set" : "sets"} · ${day.counts.moments} ${day.counts.moments === 1 ? "moment" : "moments"}`;
    return React.createElement("section", {
      key: d.n,
      ref: el => {
        nightSectionRefs.current[d.n] = el;
      },
      style: {
        marginBottom: 22,
        scrollMarginTop: 12
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8,
        flexWrap: "wrap",
        rowGap: 4,
        paddingTop: 16,
        paddingBottom: 6,
        marginBottom: 2
      }
    }, React.createElement("button", {
      onClick: () => toggleDay(d.n),
      "aria-expanded": !collapsed,
      style: {
        flex: "1 1 auto",
        minWidth: 0,
        minHeight: 44,
        display: "flex",
        alignItems: "center",
        gap: 8,
        background: "transparent",
        border: "none",
        cursor: "pointer",
        color: "var(--ink)",
        textAlign: "left",
        fontFamily: "inherit",
        padding: 0
      }
    }, React.createElement("svg", {
      "aria-hidden": "true",
      width: "13",
      height: "13",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "var(--ink-3)",
      strokeWidth: "2",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      style: {
        flexShrink: 0,
        transform: collapsed ? "rotate(0deg)" : "rotate(90deg)",
        transition: "transform .2s var(--ease-smooth)"
      }
    }, React.createElement("path", {
      d: "M9 18 L15 12 L9 6"
    })), React.createElement("span", {
      style: {
        minWidth: 0
      }
    }, React.createElement("h2", {
      className: "duo-title",
      style: {
        display: "inline",
        margin: 0,
        fontSize: 22,
        color: "var(--ink)"
      }
    }, dateInfo?.name || d.label), React.createElement("span", {
      className: "duo-data-s duo-ink2",
      style: {
        marginLeft: 8
      }
    }, dayLabel), React.createElement("span", {
      className: "duo-data-s duo-ink2",
      style: {
        display: "block",
        marginTop: 3
      }
    }, summary))), day.counts.moments > 0 && React.createElement(_NightShareMenu, {
      night: d.n,
      moments: moments
    })), !collapsed && React.createElement(React.Fragment, null, filter !== "sets" && day.counts.moments > 0 && React.createElement(PeakMomentCard, {
      peak: _peakWindow(day.groups.flatMap(g => g.media)),
      accent: "var(--acc)",
      onOpenLightbox: openLightbox,
      onPlayReel: items => playReel(items, `${d.label} peak`, d.n)
    }), filter === "all" && day.counts.moments > 0 && React.createElement(_NightMap, {
      moments: moments,
      onPinTap: p => openLightbox(p.items, 0)
    }), day.groups.map(g => React.createElement(_LazyMount, {
      key: `${g.key}:${mediaEpoch}`,
      minHeight: g.kind === "set" && g.hero ? 280 : g.count > 0 ? 120 : 76
    }, React.createElement(LibraryGroupCard, {
      group: g,
      onOpenLightbox: openLightbox,
      onArtistClick: id => setState(s => ({
        ...s,
        artist: id
      })),
      onReview: ms => setReview(ms.map(m => ({
        momentId: m.id
      }))),
      onSettle: handleSettleFestival,
      renderNote: m => React.createElement(MomentCard, {
        moment: m,
        idx: 0,
        total: 1,
        groupMoments: [m],
        onOpenLightbox: openLightbox,
        onDelete: handleDelete,
        onUpdate: handleUpdate,
        savedArtistIds: state.saved || [],
        onArtistClick: id => setState(s => ({
          ...s,
          artist: id
        }))
      }),
      bulkRetag: g.kind === "between" && g.count >= 3 && savedNightArtists.length > 0 ? React.createElement(BulkRetagRow, {
        moments: g.media,
        savedNightArtists: savedNightArtists,
        onUpdate: handleUpdate
      }) : null
    }))), (manage || adding === d.n) && (adding === d.n ? React.createElement(AddMomentForm, {
      night: d.n,
      savedNightArtists: savedNightArtists,
      onAdd: handleAdd,
      onCancel: () => setAdding(null)
    }) : React.createElement("button", {
      onClick: () => setAdding(d.n),
      className: "duo-body-s",
      style: {
        width: "100%",
        minHeight: 48,
        padding: "0 12px",
        background: "transparent",
        border: "1px dashed var(--line-2)",
        borderRadius: "var(--rad-md)",
        color: "var(--acc-ink)",
        fontSize: 15,
        fontWeight: 650,
        cursor: "pointer",
        marginTop: 8
      }
    }, "+ Add moment")), manage && savedNightArtists.length > 0 && React.createElement(AttendanceReview, {
      night: d.n,
      savedNightArtists: savedNightArtists
    })));
  }), manage && React.createElement(MomentStorage, {
    all: all,
    onChange: () => setAll(_readMoments())
  }), view === "library" && filter !== "recaps" && Object.values(getAllAttended()).some(ids => ids.length > 0) && React.createElement(PhotoCreditLink, null)));
}
function caughtSetsAsk(savedIds) {
  var now = Date.now(),
    H = 3600000;
  var w2 = FESTIVAL_CONFIG.weekendStartMs?.W2;
  var past = d => !!d && typeof d.midnightUtc === "number" && now >= d.midnightUtc + 32 * H;
  var played = a => {
    var d = artistDayDate(a);
    if (past(d)) return true;
    if (w2 && now < w2 && a.weekend !== "W2" && past(FESTIVAL_CONFIG.dayDates?.[a.day])) return true;
    if (!d || now < d.midnightUtc + 8 * H) return false;
    var t = setTimingMin(a);
    return t && t.start != null ? toNightMin(NOW.time) >= t.start : !tonightStartsAt();
  };
  var mine = (savedIds || []).map(id => ARTISTS.find(a => a.id === id)).filter(a => a && played(a));
  return festivalDayNums().map(n => ({
    n,
    sets: mine.filter(a => a.day === n)
  })).filter(d => d.sets.length > 0);
}
function AttendanceReview({
  night,
  savedNightArtists
}) {
  var [attended, setAttended] = React.useState(() => getAttendedForNight(night));
  React.useEffect(() => {
    var refresh = () => setAttended(getAttendedForNight(night));
    window.addEventListener("plursky-attended-change", refresh);
    return () => window.removeEventListener("plursky-attended-change", refresh);
  }, [night]);
  var toggle = id => {
    try {
      window.plurskyHaptic?.(attended.has(id) ? "LIGHT" : "MEDIUM");
    } catch {}
    if (attended.has(id)) unmarkAttended(night, id);else markAttended(night, id, "manual");
  };
  var caught = savedNightArtists.filter(a => attended.has(a.id)).length;
  return React.createElement("div", {
    style: {
      marginTop: 10,
      padding: "12px 14px",
      background: "var(--paper-2)",
      border: "1px solid var(--line)",
      borderRadius: 12
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      marginBottom: 8
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      fontWeight: 700
    }
  }, "SETS YOU CAUGHT"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: caught === savedNightArtists.length ? "var(--success)" : "var(--muted)",
      fontWeight: 700
    }
  }, caught, " / ", savedNightArtists.length)), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 4
    }
  }, savedNightArtists.slice().sort((a, b) => (window.toNightMin?.(a.start) ?? 9999) - (window.toNightMin?.(b.start) ?? 9999)).map(a => {
    var on = attended.has(a.id);
    var stage = STAGES.find(s => s.id === a.stage);
    var src = on ? getAttendanceSource(a.id) : null;
    var tracked = setTrackVerdict(a);
    return React.createElement("button", {
      key: a.id,
      onClick: () => toggle(a.id),
      style: {
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 10px",
        borderRadius: 8,
        background: on ? "rgba(var(--signal-rgb),0.10)" : "var(--paper)",
        border: on ? "1px solid rgba(var(--signal-rgb),0.4)" : "1px solid var(--line)",
        cursor: "pointer",
        textAlign: "left"
      }
    }, React.createElement("span", {
      style: {
        width: 18,
        height: 18,
        borderRadius: 5,
        flexShrink: 0,
        background: on ? "var(--success)" : "transparent",
        border: on ? "none" : "1.5px solid var(--line-2)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "var(--ink)",
        fontSize: 10,
        fontWeight: 700
      }
    }, on ? "✓" : ""), React.createElement("div", {
      style: {
        width: 3,
        alignSelf: "stretch",
        background: "var(--line-2)",
        borderRadius: 3
      }
    }), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 14,
        lineHeight: 1.1
      }
    }, a.name), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1,
        color: "var(--muted)",
        marginTop: 2,
        fontWeight: 600
      }
    }, [(stage?.short || "").toUpperCase(), a.start ? setTimeLabel(a) : "SET TIME NOT PUBLISHED"].filter(Boolean).join(" · ")), tracked && tracked.label && React.createElement("span", {
      "data-set-track-badge": true,
      className: "mono",
      style: {
        display: "inline-block",
        marginTop: 4,
        fontSize: 10,
        letterSpacing: 0.4,
        color: "var(--ink)",
        fontWeight: 700,
        padding: "2px 8px",
        borderRadius: 999,
        whiteSpace: "nowrap",
        background: "var(--s3)"
      }
    }, tracked.label)), src === "gps" && React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1,
        color: "var(--success)",
        fontWeight: 700,
        padding: "2px 6px",
        borderRadius: 999,
        background: "rgba(var(--signal-rgb),0.14)"
      }
    }, "📍 GPS"));
  })));
}
function Collapsible({
  title,
  sub,
  icon,
  defaultOpen = false,
  children
}) {
  var [open, setOpen] = React.useState(defaultOpen);
  return React.createElement("div", {
    style: {
      marginTop: 20
    }
  }, React.createElement("button", {
    onClick: () => setOpen(o => !o),
    "aria-expanded": open,
    className: "duo-card",
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      width: "100%",
      border: "none",
      minHeight: 64,
      padding: "12px 16px",
      cursor: "pointer",
      color: "var(--ink)",
      fontFamily: "inherit"
    }
  }, icon && typeof ME_ROW_ICONS === "object" && React.createElement("span", {
    "aria-hidden": "true",
    style: {
      width: 40,
      height: 40,
      borderRadius: 40,
      flexShrink: 0,
      marginRight: 12,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "var(--s3)",
      color: "var(--ink)"
    }
  }, React.createElement("svg", {
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, ME_ROW_ICONS[icon] || null)), React.createElement("span", {
    style: {
      flex: 1,
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
      textAlign: "left"
    }
  }, React.createElement("span", {
    className: "duo-headline"
  }, title), sub ? React.createElement("span", {
    className: "duo-body-s duo-ink2",
    style: {
      marginTop: 2
    }
  }, sub) : null), React.createElement("svg", {
    "aria-hidden": "true",
    width: "13",
    height: "13",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--ink-3)",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: {
      flexShrink: 0,
      transition: "transform 0.25s var(--ease-spring)",
      transform: open ? "rotate(90deg)" : "rotate(0deg)"
    }
  }, React.createElement("path", {
    d: "M9 18 L15 12 L9 6"
  }))), open && React.createElement("div", {
    style: {
      marginTop: 12
    }
  }, children));
}
function MeScreen({
  state,
  setState
}) {
  var _mePostFest = Date.now() > (FESTIVAL_CONFIG?.endMs || Infinity);
  var [profile, setProfile] = React.useState(getSpotifyProfileSync);
  var [localName, setLocalName] = React.useState(plurskyLocalName);
  React.useEffect(() => {
    if (state.spotifyConnected && !profile) {
      ensureSpotifyProfile().then(setProfile);
    }
  }, [state.spotifyConnected]);
  React.useEffect(() => {
    var onName = e => {
      if (e.detail) setLocalName(e.detail);
    };
    window.addEventListener("plursky:display-name", onName);
    return () => window.removeEventListener("plursky:display-name", onName);
  }, []);
  var rawName = localName || profile?.name || "";
  var displayName = rawName || "—";
  var initial = rawName ? (rawName.match(/[A-Za-z0-9]/) || ["?"])[0].toUpperCase() : "?";
  var promptName = () => {
    if (!window.plurskyEditName) return;
    window.plurskyEditName().then(next => {
      if (next) setLocalName(next);
    });
  };
  var pingColor = typeof _presColor === "function" && typeof _myPresId === "function" ? _presColor(_myPresId()) : "var(--signal-ink)";
  var [crewCount, setCrewCount] = React.useState(() => {
    try {
      var snap = window.sbGetPresSnap?.() || {};
      var mine = window.sbGetMyPresId?.();
      return Object.keys(snap).filter(id => id !== mine).length;
    } catch {
      return 0;
    }
  });
  React.useEffect(() => {
    if (typeof window.sbOnPresenceChange !== "function") return;
    return window.sbOnPresenceChange(snap => {
      try {
        var mine = window.sbGetMyPresId?.();
        setCrewCount(Object.keys(snap).filter(id => id !== mine).length);
      } catch {}
    });
  }, []);
  var [settingsOpen, setSettingsOpen] = React.useState(false);
  var [festivalOpen, setFestivalOpen] = React.useState(true);
  var [socialOpen, setSocialOpen] = React.useState(true);
  var [plusOpen, setPlusOpen] = React.useState(false);
  useDeclareModal(plusOpen);
  var [, plusBump] = React.useReducer(x => x + 1, 0);
  React.useEffect(() => {
    window.addEventListener("plursky-plus-change", plusBump);
    return () => window.removeEventListener("plursky-plus-change", plusBump);
  }, []);
  var plusActive = _isPlusSub();
  var [setsCaught, setSetsCaught] = React.useState(getAttendedCount);
  React.useEffect(() => {
    var refresh = () => setSetsCaught(getAttendedCount());
    window.addEventListener("plursky-attended-change", refresh);
    return () => window.removeEventListener("plursky-attended-change", refresh);
  }, []);
  var savedCount = savedInLineup(state.saved).length;
  var badgesEarnedCount = React.useMemo(() => _computeBadges(state.saved).filter(b => b.earned).length, [state.saved]);
  var _cfg = window.FESTIVAL_CONFIG || {};
  var passLive = !!NOW.night && !_mePostFest;
  var _fname = (_cfg.shortName || _cfg.brand || "").toUpperCase();
  var tagline = passLive ? `DAY ${NOW.night} OF ${_fname}` : `${_fname}${_cfg.dates ? ` · ${_cfg.dates.toUpperCase()}` : ""}`;
  var _passRec = typeof festivalArtFor === "function" ? festivalArtFor(_cfg.id) : null;
  var [passFailed, setPassFailed] = React.useState(false);
  var passPhoto = _passRec && /^festival-art\/[a-z0-9-]+\.webp$/.test(_passRec.card || "") && !passFailed ? _passRec.card : null;
  return React.createElement(ScreenFrame, {
    bg: "var(--paper)"
  }, React.createElement("div", {
    style: {
      padding: "8px 0"
    }
  }, React.createElement(TopBar, {
    title: "Me",
    tight: true
  })), React.createElement(ScrollBody, {
    ref: useStaggerFade("me"),
    style: {
      padding: "10px 20px 94px"
    }
  }, React.createElement("section", {
    "data-animate": true,
    "data-me-pass": true,
    "aria-label": "Your festival pass",
    style: {
      margin: "4px 0 16px"
    }
  }, React.createElement("div", {
    className: `me-pass${passPhoto ? "" : " plain"}`
  }, passPhoto && React.createElement("span", {
    className: "me-pass-media",
    "aria-hidden": "true"
  }, React.createElement("img", {
    src: `./${passPhoto}`,
    alt: "",
    decoding: "async",
    onError: () => setPassFailed(true)
  }), React.createElement("span", {
    className: "me-pass-scrim"
  })), React.createElement("span", {
    className: "me-pass-stamp"
  }, passLive && React.createElement("i", {
    "aria-hidden": "true"
  }), React.createElement("span", null, tagline)), React.createElement("div", {
    className: "me-pass-who"
  }, React.createElement("div", {
    onClick: profile ? undefined : promptName,
    className: "me-pass-avatar",
    style: {
      cursor: profile ? "default" : "pointer"
    }
  }, profile?.image ? React.createElement("img", {
    src: profile.image,
    alt: ""
  }) : React.createElement("span", null, initial)), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, rawName ? React.createElement("div", {
    className: "duo-name me-pass-name"
  }, displayName) : React.createElement("button", {
    "data-me-add-name": true,
    className: "me-pass-add",
    onClick: promptName
  }, "Add your name"), React.createElement("span", {
    className: "me-pass-code"
  }, React.createElement("span", {
    "aria-hidden": "true",
    style: {
      width: 7,
      height: 7,
      borderRadius: 999,
      background: pingColor,
      display: "inline-block",
      flexShrink: 0
    }
  }), React.createElement("span", null, "Your crew color", setsCaught > 0 ? ` · ${setsCaught} set${setsCaught === 1 ? "" : "s"} caught` : "")))))), plusActive ? React.createElement(PlusActiveRow, null) : React.createElement("button", {
    onClick: () => setPlusOpen(true),
    "aria-label": "Plursky Plus — see what's included and subscribe",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      width: "100%",
      padding: "14px 16px",
      marginBottom: 14,
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      border: "none",
      borderRadius: "var(--rad-md)",
      minHeight: 64,
      color: "var(--ink)",
      cursor: "pointer",
      textAlign: "left",
      fontFamily: "inherit"
    }
  }, React.createElement("span", {
    "aria-hidden": "true",
    style: {
      width: 36,
      height: 36,
      borderRadius: 18,
      flexShrink: 0,
      background: "var(--acc)",
      color: "var(--on-acc)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 20,
      fontWeight: 700,
      lineHeight: 1
    }
  }, "+"), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-headline"
  }, "Plursky+"), React.createElement("div", {
    style: {
      font: "400 13px/1.385 var(--f-ui)",
      color: "var(--ink-2)",
      marginTop: 2
    }
  }, "No watermarks, cloud backup and more")), React.createElement("svg", {
    "aria-hidden": "true",
    width: "14",
    height: "14",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--text-3)",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: {
      flexShrink: 0
    }
  }, React.createElement("path", {
    d: "M9 18 L15 12 L9 6"
  }))), plusOpen && React.createElement(PlusSheet, {
    feature: "everything in Plursky+",
    onClose: () => setPlusOpen(false)
  }), React.createElement("div", {
    "data-animate": true,
    "data-me-actions": true,
    style: {
      display: "grid",
      gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
      gap: 8,
      marginBottom: 22
    }
  }, [{
    key: "saved",
    label: "Plan",
    count: savedCount,
    icon: React.createElement("path", {
      d: "M12 3.5 L14.6 9 L20.5 9.6 L16 13.6 L17.3 19.5 L12 16.5 L6.7 19.5 L8 13.6 L3.5 9.6 L9.4 9 Z"
    }),
    onClick: () => setState(st => ({
      ...st,
      tab: "lineup"
    }))
  }, {
    key: "memories",
    label: "Memories",
    count: _countMoments(),
    icon: React.createElement(React.Fragment, null, React.createElement("rect", {
      x: "3.5",
      y: "5.5",
      width: "17",
      height: "13",
      rx: "2.5"
    }), React.createElement("path", {
      d: "M3.5 15.5 L9 11 L14 15 L17 12.5 L20.5 15.5"
    }), React.createElement("circle", {
      cx: "15.5",
      cy: "9.5",
      r: "1.4"
    })),
    onClick: () => setState(s => ({
      ...s,
      tab: "memories"
    }))
  }, {
    key: "crew",
    label: "Crew",
    count: crewCount,
    icon: React.createElement(React.Fragment, null, React.createElement("circle", {
      cx: "9",
      cy: "9",
      r: "3"
    }), React.createElement("circle", {
      cx: "16.5",
      cy: "9.5",
      r: "2.5"
    }), React.createElement("path", {
      d: "M3.5 19 C4 15.5 6.3 14 9 14 C11.7 14 14 15.5 14.5 19 M14.5 14.2 C17.6 13.8 19.8 15.5 20.5 18.5"
    })),
    onClick: () => document.getElementById("plursky-crew-anchor")?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    })
  }, {
    key: "badges",
    label: "Badges",
    count: badgesEarnedCount,
    icon: React.createElement(React.Fragment, null, React.createElement("circle", {
      cx: "12",
      cy: "9.5",
      r: "5.5"
    }), React.createElement("path", {
      d: "M8.8 14 L7.5 20.5 L12 18.2 L16.5 20.5 L15.2 14"
    })),
    onClick: () => document.getElementById("plursky-badges-anchor")?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    })
  }].map(a => React.createElement("button", {
    key: a.key,
    "data-me-action": a.key,
    onClick: a.onClick,
    "aria-label": `${a.label}${a.count ? `, ${a.count}` : ""}`,
    style: {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 8,
      minWidth: 0,
      padding: "4px 0",
      border: "none",
      background: "none",
      cursor: "pointer",
      color: "var(--ink)",
      fontFamily: "inherit"
    }
  }, React.createElement("span", {
    "aria-hidden": "true",
    style: {
      width: 52,
      height: 52,
      borderRadius: 26,
      flexShrink: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      boxShadow: "inset 0 0 0 1.5px var(--line-2)",
      color: "var(--ink)"
    }
  }, React.createElement("svg", {
    width: "22",
    height: "22",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.7",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, a.icon)), React.createElement("span", {
    "data-fit-words": true,
    "data-fixed-type": true,
    style: {
      font: "500 13px/1.25 var(--f-ui)",
      color: "var(--ink-2)",
      textAlign: "center",
      maxWidth: "100%"
    }
  }, a.label), a.count > 0 && React.createElement("span", {
    className: "duo-data-s",
    style: {
      marginTop: -6,
      color: "var(--ink-3)"
    }
  }, a.count)))), typeof window.FESTIVAL_CONFIG?.endMs === "number" && Date.now() > window.FESTIVAL_CONFIG.endMs && React.createElement("button", {
    onClick: () => setState(s => ({
      ...s,
      tab: "recap"
    })),
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      width: "100%",
      padding: "14px 16px",
      marginBottom: 14,
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      border: "none",
      borderRadius: "var(--rad-md)",
      color: "var(--ink)",
      cursor: "pointer",
      textAlign: "left"
    }
  }, React.createElement("span", {
    style: {
      fontSize: 24,
      lineHeight: 1,
      flexShrink: 0,
      color: "var(--acc-ink)"
    }
  }, "✦"), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-headline"
  }, "Your ", React.createElement("span", {
    style: {
      color: "var(--acc-ink)"
    }
  }, _cfg.brand || "festival"), " weekend"), React.createElement("div", {
    className: "duo-data-s duo-ink2",
    style: {
      marginTop: 4
    }
  }, (n => n > 0 ? `See your recap · ${n} set${n === 1 ? "" : "s"} caught` : "See your recap")(getAttendedCount?.() || 0))), React.createElement("span", {
    style: {
      fontSize: 18,
      opacity: 0.75
    }
  }, "→")), React.createElement("div", {
    "data-animate": true,
    style: {
      marginTop: 10,
      marginBottom: 18
    }
  }, React.createElement("button", {
    onClick: () => setFestivalOpen(o => !o),
    "aria-expanded": festivalOpen,
    style: {
      width: "100%",
      minHeight: 44,
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      background: "transparent",
      border: "none",
      cursor: "pointer",
      padding: "0 0 4px",
      textAlign: "left",
      color: "var(--ink)"
    }
  }, React.createElement("h2", {
    className: "duo-sect"
  }, "Festival"), React.createElement("svg", {
    "aria-hidden": "true",
    width: "13",
    height: "13",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--ink-3)",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: {
      flexShrink: 0,
      transition: "transform 0.25s var(--ease-spring)",
      transform: festivalOpen ? "rotate(90deg)" : "rotate(0deg)"
    }
  }, React.createElement("path", {
    d: "M9 18 L15 12 L9 6"
  }))), React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateRows: festivalOpen ? "1fr" : "0fr",
      transition: "grid-template-rows 0.3s var(--ease-smooth)"
    }
  }, React.createElement("div", {
    style: {
      overflow: "hidden"
    }
  }, React.createElement("div", {
    className: "me-group"
  }, typeof FestivalSaveRow === "function" && React.createElement(FestivalSaveRow, {
    festivalId: FESTIVAL_CONFIG?.id,
    name: FESTIVAL_CONFIG?.shortName || FESTIVAL_CONFIG?.name
  }), React.createElement(MeRow, {
    onClick: () => setState(s => ({
      ...s,
      tab: "landing",
      artist: null
    })),
    icon: "grid",
    title: "All festivals",
    sub: "Your plan is kept"
  }), typeof ArtistsDirectoryRow === "function" && React.createElement(ArtistsDirectoryRow, null)), React.createElement(HistoryRecordsSection, {
    state: state,
    setState: setState
  }), React.createElement("div", {
    style: {
      marginTop: 14
    }
  }), React.createElement("div", {
    id: "plursky-badges-anchor"
  }), React.createElement(Collapsible, {
    title: "Badges",
    icon: "badge",
    sub: "What you've earned this festival"
  }, React.createElement(BadgesSection, {
    state: state
  })), React.createElement("div", {
    style: {
      marginTop: 14
    }
  }), React.createElement("button", {
    onClick: () => setState({
      ...state,
      tab: "spotify"
    }),
    className: "duo-card",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      width: "100%",
      padding: "12px 16px",
      marginBottom: 14,
      border: "none",
      cursor: "pointer",
      textAlign: "left"
    }
  }, React.createElement("div", {
    style: {
      width: 40,
      height: 40,
      borderRadius: 40,
      flexShrink: 0,
      background: state.spotifyConnected ? "var(--spotify)" : "var(--s3)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, React.createElement("svg", {
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: state.spotifyConnected ? "var(--on-spotify)" : "var(--ink)",
    strokeWidth: "1.8",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("circle", {
    cx: "7",
    cy: "17",
    r: "2.5"
  }), React.createElement("circle", {
    cx: "17",
    cy: "15",
    r: "2.5"
  }), React.createElement("path", {
    d: "M9.5 17 L9.5 5 L19.5 3 L19.5 15"
  }))), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-headline",
    style: {
      color: "var(--ink)"
    }
  }, state.spotifyConnected ? "Music · matched" : "Music"), React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      marginTop: 2
    }
  }, state.spotifyConnected ? "Top artists and discoveries" : "Apple Music matches and playlists")), React.createElement("svg", {
    "aria-hidden": "true",
    width: "13",
    height: "13",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--ink-3)",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: {
      flexShrink: 0
    }
  }, React.createElement("path", {
    d: "M9 18 L15 12 L9 6"
  })))))), React.createElement("div", {
    style: {
      marginBottom: 18
    }
  }, React.createElement("button", {
    onClick: () => setSocialOpen(o => !o),
    "aria-expanded": socialOpen,
    style: {
      width: "100%",
      minHeight: 44,
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      background: "transparent",
      border: "none",
      cursor: "pointer",
      padding: "0 0 4px",
      textAlign: "left",
      color: "var(--ink)"
    }
  }, React.createElement("h2", {
    className: "duo-sect"
  }, "Friends & crew"), React.createElement("svg", {
    "aria-hidden": "true",
    width: "13",
    height: "13",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--ink-3)",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: {
      flexShrink: 0,
      transition: "transform 0.25s var(--ease-spring)",
      transform: socialOpen ? "rotate(90deg)" : "rotate(0deg)"
    }
  }, React.createElement("path", {
    d: "M9 18 L15 12 L9 6"
  }))), React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateRows: socialOpen ? "1fr" : "0fr",
      transition: "grid-template-rows 0.3s var(--ease-smooth)"
    }
  }, React.createElement("div", {
    style: {
      overflow: "hidden"
    }
  }, React.createElement("div", {
    style: {
      marginBottom: 14
    }
  }, React.createElement(FriendsCard, {
    state: state,
    setState: setState
  })), React.createElement("div", {
    id: "plursky-crew-anchor",
    style: {
      marginBottom: 14,
      scrollMarginTop: 12
    }
  }, React.createElement(CrewCard, {
    state: state
  })), React.createElement(AccountCard, {
    state: state,
    setState: setState
  })))), React.createElement(AppearanceRow, null), React.createElement("div", {
    style: {
      marginBottom: 14
    }
  }, React.createElement("button", {
    onClick: () => setSettingsOpen(o => !o),
    "aria-expanded": settingsOpen,
    className: "duo-card",
    style: {
      width: "100%",
      padding: "12px 16px",
      minHeight: 60,
      border: "none",
      cursor: "pointer",
      textAlign: "left",
      display: "flex",
      alignItems: "center",
      gap: 12,
      fontFamily: "inherit",
      color: "var(--ink)"
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-headline"
  }, "Settings"), React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      marginTop: 2
    }
  }, "Notifications, battery, pack list")), React.createElement("svg", {
    "aria-hidden": "true",
    width: "13",
    height: "13",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--ink-3)",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: {
      flexShrink: 0,
      transition: "transform 0.25s var(--ease-spring)",
      transform: settingsOpen ? "rotate(90deg)" : "rotate(0deg)"
    }
  }, React.createElement("path", {
    d: "M9 18 L15 12 L9 6"
  }))), settingsOpen && React.createElement("div", {
    style: {
      marginTop: 10
    }
  }, React.createElement(NotificationsCard, {
    state: state
  }), React.createElement(BatterySaverCard, null), React.createElement(SetTrackingCard, null), React.createElement(PackListCard, null), React.createElement("div", {
    style: {
      marginTop: 14
    }
  }, React.createElement("button", {
    onClick: () => window.plurskyOpenPersonalize?.(),
    className: "duo-btn",
    style: {
      background: "var(--s3)",
      color: "var(--ink)",
      minHeight: 44
    }
  }, "Personalize Plursky")))), _mePostFest ? React.createElement(Collapsible, {
    title: "Safety & care",
    icon: "shield"
  }, React.createElement(SafetyCards, null)) : React.createElement(React.Fragment, null, React.createElement("h2", {
    className: "duo-sect",
    style: {
      marginTop: 24
    }
  }, "Safety & care"), React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      marginTop: 4,
      marginBottom: 12
    }
  }, "Where to get help, and what to read before you go."), React.createElement(SafetyCards, {
    state: state,
    setState: setState
  })), (() => {
    var savedHeadliners = state.saved.map(id => ARTISTS.find(a => a.id === id)).filter(a => a && a.tier === 3).slice(0, 6);
    if (savedHeadliners.length === 0) return null;
    return React.createElement(React.Fragment, null, React.createElement("h2", {
      className: "duo-sect",
      style: {
        marginTop: 24,
        marginBottom: 6
      }
    }, "Your headliners"), React.createElement("div", {
      style: {
        display: "flex",
        flexDirection: "column"
      }
    }, savedHeadliners.map(a => {
      var st = STAGES.find(x => x.id === a.stage);
      return React.createElement("button", {
        key: a.id,
        onClick: () => setState({
          ...state,
          artist: a.id
        }),
        className: "duo-lrow duo-press",
        style: {
          display: "flex",
          width: "auto",
          color: "var(--ink)"
        }
      }, React.createElement("span", {
        className: "duo-data-s duo-ink2",
        style: {
          width: 72,
          flexShrink: 0
        }
      }, FESTIVAL_CONFIG.dayDates[a.day]?.short || "", React.createElement("br", null), setTimesUnconfirmed(a) ? null : fmt12(a.start)), typeof DuoAvatar === "function" && React.createElement(DuoAvatar, {
        name: a.name,
        size: 42
      }), React.createElement("span", {
        style: {
          flex: 1,
          minWidth: 0
        }
      }, React.createElement("span", {
        className: "duo-headline duo-name",
        style: {
          display: "block",
          fontWeight: 700
        }
      }, actDisplayName(a.name)), React.createElement("span", {
        className: "duo-body-s duo-ink2",
        style: {
          display: "block"
        }
      }, st?.name || ""), setTimesUnconfirmed(a) && React.createElement("span", {
        "data-set-time-status": true,
        className: "duo-body-s duo-ink2",
        style: {
          display: "block"
        }
      }, SET_TIMES_UNCONFIRMED)));
    })));
  })(), React.createElement("div", {
    style: {
      padding: "20px 0 40px",
      textAlign: "center",
      borderTop: "1px solid var(--line)",
      marginTop: 24
    }
  }, React.createElement("div", {
    className: "duo-label duo-ink3",
    style: {
      marginBottom: 4
    }
  }, "Plursky · ", window.FESTIVAL_CONFIG?.shortName || ""), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "center",
      gap: 8,
      flexWrap: "wrap"
    }
  }, React.createElement("a", {
    href: "https://plursky.com/privacy",
    target: "_blank",
    rel: "noopener noreferrer",
    className: "duo-body-s duo-ink2",
    style: {
      display: "inline-flex",
      alignItems: "center",
      minHeight: 44,
      padding: "0 8px",
      textDecoration: "none"
    }
  }, "Privacy policy"), React.createElement("a", {
    href: "https://plursky.com/terms",
    target: "_blank",
    rel: "noopener noreferrer",
    className: "duo-body-s duo-ink2",
    style: {
      display: "inline-flex",
      alignItems: "center",
      minHeight: 44,
      padding: "0 8px",
      textDecoration: "none"
    }
  }, "Terms"), React.createElement("a", {
    href: "https://plursky.com/photo-credits.html",
    target: "_blank",
    rel: "noopener noreferrer",
    "data-photo-credits-link": true,
    className: "duo-body-s duo-ink2",
    style: {
      display: "inline-flex",
      alignItems: "center",
      minHeight: 44,
      padding: "0 8px",
      textDecoration: "none"
    }
  }, "Photo credits"), React.createElement("button", {
    onClick: () => window.open("mailto:hello@plursky.com"),
    className: "duo-body-s duo-ink2",
    style: {
      minHeight: 44,
      padding: "0 8px",
      background: "none",
      border: "none",
      cursor: "pointer"
    }
  }, "Contact")))));
}
function FollowedNudge({
  state,
  setState
}) {
  var [followed, setFollowed] = React.useState(null);
  var [expanded, setExpanded] = React.useState(false);
  React.useEffect(() => {
    fetchFollowedEdcArtists(state.saved).then(setFollowed);
  }, [state.saved.join(",")]);
  if (!followed || followed.length === 0) return null;
  var handleSave = artist => {
    setState(s => ({
      ...s,
      saved: [...new Set([...s.saved, artist.id])]
    }));
  };
  var handleSaveAll = () => {
    setState(s => ({
      ...s,
      saved: [...new Set([...s.saved, ...followed.map(a => a.id)])]
    }));
  };
  return React.createElement("div", {
    className: "duo-card",
    style: {
      padding: "14px 16px",
      marginBottom: 14
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10
    }
  }, React.createElement("i", {
    "aria-hidden": "true",
    style: {
      width: 8,
      height: 8,
      borderRadius: "50%",
      background: "var(--spotify)",
      flexShrink: 0
    }
  }), React.createElement("span", {
    className: "duo-body-s",
    style: {
      flex: 1,
      minWidth: 0,
      fontSize: 15
    }
  }, "You follow ", followed.length, " ", FESTIVAL_CONFIG.brand || "", " act", followed.length > 1 ? "s" : "", " not in your lineup")), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      marginTop: 6,
      flexWrap: "wrap"
    }
  }, React.createElement("button", {
    onClick: handleSaveAll,
    className: "duo-btn pri",
    style: {
      minHeight: 44,
      padding: "0 16px",
      fontSize: 14
    }
  }, "Save all"), React.createElement("button", {
    onClick: () => setExpanded(e => !e),
    "aria-expanded": expanded,
    className: "duo-chip"
  }, React.createElement("span", null, expanded ? "Hide" : "View"))), expanded && React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      marginTop: 6
    }
  }, followed.map(a => {
    var st = STAGES.find(s => s.id === a.stage);
    var day = FESTIVAL_CONFIG.dayDates?.[a.day];
    return React.createElement("div", {
      key: a.id,
      className: "duo-lrow"
    }, React.createElement("span", {
      className: "duo-data duo-ink2",
      style: {
        width: 72,
        flexShrink: 0,
        fontSize: 13
      }
    }, setTimesUnconfirmed(a) ? null : fmt12(a.start)), React.createElement(DuoAvatar, {
      name: a.name,
      size: 42
    }), React.createElement("span", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("span", {
      className: "duo-headline duo-name",
      style: {
        display: "block",
        fontWeight: 700
      }
    }, actDisplayName(a.name)), React.createElement("span", {
      className: "duo-body-s duo-ink2",
      style: {
        display: "block",
        fontWeight: 400
      }
    }, [st?.name, day?.name].filter(Boolean).join(" · ")), setTimesUnconfirmed(a) && React.createElement("span", {
      "data-set-time-status": true,
      className: "duo-body-s duo-ink2",
      style: {
        display: "block",
        fontWeight: 400
      }
    }, SET_TIMES_UNCONFIRMED)), React.createElement("button", {
      onClick: () => handleSave(a),
      className: "duo-add",
      "aria-pressed": "false",
      "aria-label": `Save ${a.name}`
    }, React.createElement("span", null, React.createElement("svg", {
      width: "16",
      height: "16",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2.2",
      strokeLinecap: "round"
    }, React.createElement("path", {
      d: "M12 5v14M5 12h14"
    })))));
  })));
}
function AppleMusicPlaylistButton({
  state,
  soundtrack
}) {
  var [status, setStatus] = React.useState("idle");
  var [result, setResult] = React.useState(null);
  var [prog, setProg] = React.useState("");
  if (!_appleMusicConfigured()) return null;
  var run = async () => {
    setStatus("working");
    setProg("");
    try {
      var r = await createAppleMusicPlaylist(state, {
        soundtrack,
        onProgress: setProg
      });
      setResult(r);
      setStatus(r.ok ? "done" : "err");
    } catch (e) {
      var _r2 = {
        ok: false,
        reason: "create_fail",
        message: String(e?.message || e)
      };
      _r2.userMessage = appleMusicFailureMessage(_r2);
      try {
        console.warn("[plursky:applemusic] threw", _r2.message);
      } catch {}
      setResult(_r2);
      setStatus("err");
    }
  };
  var onClick = () => {
    if (status === "working") return;
    if (status === "done" && result?.url) {
      window.open(result.url, "_blank", "noopener");
      return;
    }
    window.plurskyHaptic?.("MEDIUM");
    run();
  };
  var label,
    bg = "rgba(var(--apple-music-rgb),0.14)",
    color = "var(--ink)",
    border = "1px solid var(--apple-music)";
  if (status === "working") {
    label = prog ? `Building · ${prog}` : "Building…";
  } else if (status === "done") {
    var sm = result?.songsMatched || 0;
    var open = result?.url ? " — open ↗" : "";
    var acts = n => `${n} act${n === 1 ? "" : "s"}`;
    var miss = (result?.missed ? ` · ${acts(result.missed)} not found on Apple Music` : "") + (result?.unchecked ? ` · ${acts(result.unchecked)} couldn't be checked` : "");
    label = soundtrack && sm > 0 ? `✓ ${sm} of your songs + ${result?.added - sm} more${miss}${open}` : `✓ ${result?.added} tracks in Apple Music${miss}${open}`;
    bg = "var(--apple-music)";
    color = "var(--on-apple-music)";
    border = "none";
  } else if (status === "err") {
    label = result?.userMessage || appleMusicFailureMessage(result) || "Apple Music playlist failed";
    bg = "rgba(var(--alert-rgb),0.16)";
    color = "var(--ink)";
    border = "1px solid var(--alert)";
  } else {
    label = soundtrack ? "Soundtrack to Apple Music" : "Build Apple Music playlist";
  }
  return React.createElement("button", {
    onClick: onClick,
    disabled: status === "working",
    style: {
      background: bg,
      color,
      border,
      borderRadius: status === "err" ? 14 : 999,
      padding: "10px 16px",
      maxWidth: "100%",
      textAlign: "left",
      overflowWrap: "anywhere",
      cursor: status === "working" ? "wait" : "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 700,
      transition: "all .2s"
    }
  }, label);
}
var ARCHIVE_KEY = "plursky_festival_archive_v1";
function _readArchive() {
  try {
    return JSON.parse(localStorage.getItem(ARCHIVE_KEY) || "{}");
  } catch {
    return {};
  }
}
function archiveFestival(festivalId, festivalName, festivalConfig) {
  if (!festivalId) return false;
  try {
    var archive = _readArchive();
    var attended = getAllAttended(festivalId);
    var moments = JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}");
    var saved = JSON.parse(localStorage.getItem("edc_saved") || "[]");
    var totalAttended = Object.values(attended).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
    var totalMoments = Object.values(moments).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
    if (totalAttended === 0 && totalMoments === 0 && saved.length === 0) return false;
    archive[festivalId] = {
      id: festivalId,
      name: festivalName,
      brand: festivalConfig?.brand,
      year: festivalConfig?.year,
      dates: festivalConfig?.dates,
      locationShort: festivalConfig?.locationShort,
      archivedAt: new Date().toISOString(),
      saved,
      attended,
      moments,
      totalAttended,
      totalMoments,
      totalSaved: saved.length
    };
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(archive));
    return true;
  } catch {
    return false;
  }
}
var _archiveCheckDone = false;
var _videoArchiveRecoveryDone = false;
function _recoverCurrentVideoMomentsFromArchive() {
  if (_videoArchiveRecoveryDone) return;
  _videoArchiveRecoveryDone = true;
  try {
    var cur = window.FESTIVAL_CONFIG?.id;
    if (!cur) return;
    var all = _readMoments();
    var changed = false;
    var moves = [];
    for (var night of Object.keys(all)) {
      var arr = Array.isArray(all[night]) ? all[night] : [];
      for (var m of arr) {
        if (!m || m.kind !== "video" || !m._fingerprint) continue;
        if (m.festivalId && m.festivalId !== cur) continue;
        var placeable = _festivalClaimantsFor(m.takenAt).length > 0;
        if (m.tagSource === "unknown") continue;
        if (m.tagSource === "manual") continue;
        if (m.tagSource === "off_venue") continue;
        var needsRecovery = !placeable || !m.artistId || m.tagSource === "fallback" || m.needsRetag;
        if (!needsRecovery) continue;
        var archived = _findArchivedVideoMomentForFingerprint(m._fingerprint);
        var recoveredDate = _momentTakenAtToDateParts(archived?.takenAt);
        if (!archived || !recoveredDate) continue;
        m.takenAt = archived.takenAt;
        m.takenAtSource = "archive-recovered";
        m.artistId = archived.artistId || m.artistId || null;
        var claims = _festivalClaimantsFor(archived.takenAt);
        var attributedTo = claims.length === 1 ? claims[0] : null;
        if (!m.festivalId) {
          if (attributedTo) {
            m.festivalId = attributedTo;
            m.festivalAttribution = "capture-time";
            m.festivalStampSource = "capture-time";
          } else {
            m.festivalId = cur;
            m.festivalAttribution = "unresolved";
            m.festivalStampSource = "active-fallback";
            if (claims.length > 1) m.festivalCandidates = claims;
          }
        }
        var attributedCfg = attributedTo ? window._DATA_SETS?.[attributedTo]?.config : null;
        var evidenceNight = attributedCfg ? _photoFestivalNight(recoveredDate, attributedCfg, null) : null;
        var recoveredNight = evidenceNight || archived.night || _photoFestivalNight(recoveredDate) || m.night;
        m.night = recoveredNight;
        m.tagSource = "archive-recovered";
        m.autoTagged = !!m.artistId;
        m.needsRetag = false;
        m.tagAmbiguous = false;
        m.tagSuggested = false;
        if (String(recoveredNight) !== String(night)) moves.push({
          from: night,
          to: String(recoveredNight),
          moment: m
        });
        changed = true;
      }
    }
    var _loop8 = function (move) {
      all[move.from] = (all[move.from] || []).filter(m => m !== move.moment);
      all[move.to] = [...(all[move.to] || []), move.moment];
    };
    for (var move of moves) {
      _loop8(move);
    }
    if (changed) _writeMoments(all);
  } catch {}
}
function _festivalClaimantsFor(takenAt) {
  if (!takenAt) return [];
  var sets = window._DATA_SETS || {};
  var date = typeof _momentTakenAtToDateParts === "function" ? _momentTakenAtToDateParts(takenAt) : null;
  if (!date || typeof _photoFestivalNight !== "function") return [];
  var out = [];
  for (var id of Object.keys(sets)) {
    var cfg = sets[id] && sets[id].config;
    if (!cfg || !cfg.dayDates) continue;
    if (_photoFestivalNight(date, cfg, null) != null) out.push(id);
  }
  return out;
}
function _reconcileFestivalStamps(moments) {
  var changed = false;
  var moves = [];
  for (var bucket of Object.keys(moments || {})) {
    var arr = moments[bucket];
    if (!Array.isArray(arr)) continue;
    for (var m of arr) {
      if (!m || !m.festivalId || !m.takenAt) continue;
      if (m.festivalStampSource === "past-edition") continue;
      if (!_momentTakenAtToDateParts(m.takenAt)) {
        if (m.festivalReview && m.festivalReview.reason === "no-claimant") {
          delete m.festivalReview;
          changed = true;
        }
        continue;
      }
      var claims = _festivalClaimantsFor(m.takenAt);
      if (claims.includes(m.festivalId)) {
        if (m.festivalReview) {
          delete m.festivalReview;
          changed = true;
        }
        continue;
      }
      if (_festivalConflictSettled(m)) {
        if (m.festivalReview) {
          delete m.festivalReview;
          changed = true;
        }
        continue;
      }
      var claimant = claims.length === 1 ? claims[0] : null;
      var cfg = claimant ? window._DATA_SETS?.[claimant]?.config : null;
      var date = claimant ? _momentTakenAtToDateParts(m.takenAt) : null;
      var night = cfg && date ? _photoFestivalNight(date, cfg, null) : null;
      var machineStamp = m.festivalStampSource === "active-fallback" || !m.festivalStampSource && m.festivalAttribution === "unresolved";
      if (claimant && night != null && !m.dateUnverified && machineStamp) {
        var move = _restampMoment(m, bucket, claimant, night, "capture-time");
        if (move) moves.push(move);
        changed = true;
        continue;
      }
      var review = {
        reason: claims.length > 1 ? "multiple-claimants" : claims.length === 0 ? "no-claimant" : m.dateUnverified ? "unverified-capture-time" : "unproven-stamp",
        existingFestivalId: m.festivalId,
        claimant,
        candidates: claims,
        takenAt: m.takenAt,
        takenAtSource: m.takenAtSource || null,
        dateUnverified: !!m.dateUnverified,
        stampSource: m.festivalStampSource || "unknown"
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
function _restampMoment(m, bucket, festivalId, night, source) {
  m.festivalId = festivalId;
  m.festivalAttribution = source;
  m.festivalStampSource = source;
  m.night = night;
  delete m.festivalCandidates;
  delete m.festivalReview;
  delete m.festivalSettled;
  return String(night) !== String(bucket) ? {
    from: String(bucket),
    to: String(night),
    moment: m
  } : null;
}
function _applyMomentMoves(moments, moves) {
  var _loop9 = function (move) {
    moments[move.from] = (moments[move.from] || []).filter(x => x !== move.moment);
    if (!moments[move.from].length) delete moments[move.from];
    moments[move.to] = [...(moments[move.to] || []), move.moment];
  };
  for (var move of moves) {
    _loop9(move);
  }
}
function _festivalConflictSettled(m) {
  var k = m && m.festivalSettled;
  return !!k && k.festivalId === m.festivalId && k.takenAt === m.takenAt;
}
function _festivalMoveTargets(review) {
  if (!review || review.reason === "no-claimant") return [];
  var named = Array.isArray(review.candidates) && review.candidates.length ? review.candidates : review.claimant ? [review.claimant] : [];
  return named.filter((id, i) => id && named.indexOf(id) === i && id !== review.existingFestivalId && !!window._DATA_SETS?.[id]?.config);
}
function _settleFestivalReview(all, momentId, action, targetId) {
  var next = {
    ...(all || {})
  };
  var _loop0 = function () {
      var arr = next[bucket];
      if (!Array.isArray(arr)) return 0;
      var i = arr.findIndex(x => x && x.id === momentId);
      if (i < 0) return 0;
      var m = {
        ...arr[i]
      };
      if (!m.festivalReview || !m.festivalId) return {
        v: null
      };
      if (action === "keep") {
        m.festivalStampSource = "user";
        m.festivalSettled = {
          festivalId: m.festivalId,
          takenAt: m.takenAt
        };
        delete m.festivalReview;
        next[bucket] = arr.map((x, j) => j === i ? m : x);
        return {
          v: next
        };
      }
      if (action !== "move" || !_festivalMoveTargets(m.festivalReview).includes(targetId)) return {
        v: null
      };
      var cfg = window._DATA_SETS[targetId].config;
      var date = _momentTakenAtToDateParts(m.takenAt);
      var night = date ? _photoFestivalNight(date, cfg, null) : null;
      if (night == null) return {
        v: null
      };
      var move = _restampMoment(m, bucket, targetId, night, "user");
      next[bucket] = arr.map((x, j) => j === i ? m : x);
      if (move) _applyMomentMoves(next, [move]);
      return {
        v: next
      };
    },
    _ret2;
  for (var bucket of Object.keys(next)) {
    _ret2 = _loop0();
    if (_ret2 === 0) continue;
    if (_ret2) return _ret2.v;
  }
  return null;
}
function _maybeAutoArchive() {
  if (_archiveCheckDone) return;
  try {
    var cur = window.FESTIVAL_CONFIG?.id;
    if (!cur) return;
    _archiveCheckDone = true;
    var lastSeen = localStorage.getItem("plursky_last_festival_id");
    var sweptCleanly = false;
    try {
      var moments = _readMoments();
      var changed = false;
      for (var arr of Object.values(moments)) {
        if (!Array.isArray(arr)) continue;
        for (var m of arr) {
          if (!m || m.festivalId) continue;
          var claims = _festivalClaimantsFor(m.takenAt);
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
      if (_reconcileFestivalStamps(moments)) changed = true;
      if (changed) _writeMoments(moments);
      sweptCleanly = true;
    } catch {}
    if (lastSeen && lastSeen !== cur) {
      var archive = _readArchive();
      if (!archive[lastSeen]) {
        var reg = window.FESTIVALS_REGISTRY || [];
        var prevCfg = reg.find(r => r.config?.id === lastSeen)?.config;
        archiveFestival(lastSeen, prevCfg?.name || lastSeen, prevCfg);
      }
    }
    if (sweptCleanly) localStorage.setItem("plursky_last_festival_id", cur);
  } catch {}
}
if (typeof window !== "undefined") setTimeout(_maybeAutoArchive, 100);
if (typeof window !== "undefined") setTimeout(_recoverCurrentVideoMomentsFromArchive, 200);
function _artistsForFestival(festId) {
  try {
    if (window.FESTIVAL_CONFIG?.id === festId) return window.ARTISTS || [];
    var set = (window._DATA_SETS || {})[festId];
    if (set?.artists) return set.artists;
  } catch {}
  return window.ARTISTS || [];
}
function _computeFestivalYear() {
  var CFG = window.FESTIVAL_CONFIG || {};
  var entries = [];
  try {
    Object.values(_readArchive()).forEach(f => {
      if (!f || f.id === CFG.id) return;
      entries.push({
        id: f.id,
        name: f.name || f.id,
        brand: f.brand,
        year: f.year,
        dates: f.dates,
        attended: f.attended || {},
        moments: f.totalMoments || 0,
        archived: true
      });
    });
  } catch {}
  try {
    entries.push({
      id: CFG.id,
      name: CFG.name || CFG.id,
      brand: CFG.brand,
      year: CFG.year,
      dates: CFG.dates,
      attended: getAllAttended(),
      moments: Object.values(_activeMoments(_readMoments())).flat().length,
      archived: false
    });
  } catch {}
  var artistCounts = {};
  var festivals = [];
  var totalSets = 0,
    totalMoments = 0,
    totalMin = 0;
  entries.forEach(e => {
    var lineup = _artistsForFestival(e.id);
    var sets = 0;
    Object.values(e.attended || {}).forEach(ids => (Array.isArray(ids) ? ids : []).forEach(aid => {
      sets++;
      var a = lineup.find(x => x.id === aid);
      if (a?.name) artistCounts[a.name] = (artistCounts[a.name] || 0) + 1;
      if (a?.start && a?.end) {
        var sm = window.toNightMin?.(a.start) || 0;
        var em = window.toNightMin?.(a.end) || 0;
        totalMin += Math.max(0, em - sm);
      }
    }));
    if (sets === 0 && e.moments === 0) return;
    festivals.push({
      id: e.id,
      name: e.name,
      brand: e.brand,
      year: e.year,
      dates: e.dates,
      sets,
      moments: e.moments,
      archived: e.archived
    });
    totalSets += sets;
    totalMoments += e.moments;
  });
  var topArtists = Object.entries(artistCounts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({
    name,
    count
  }));
  var years = festivals.map(f => f.year).filter(Boolean);
  return {
    year: years.length ? Math.max(...years) : CFG.year || new Date().getFullYear(),
    festivals,
    totalFestivals: festivals.length,
    archivedCount: festivals.filter(f => f.archived).length,
    totalSets,
    totalMoments,
    totalMin,
    topArtists
  };
}
function _computeRecap(state) {
  var attended = getAllAttended();
  var moments = _activeMoments(_readMoments());
  var ARTISTS = window.ARTISTS || [];
  var STAGES = window.STAGES || [];
  var CFG = window.FESTIVAL_CONFIG;
  var caughtArtists = [];
  Object.keys(attended).forEach(n => {
    (attended[n] || []).forEach(id => {
      var a = ARTISTS.find(x => x.id === id);
      if (a) caughtArtists.push({
        ...a,
        _night: +n
      });
    });
  });
  var setsCount = caughtArtists.length;
  var totalMin = caughtArtists.reduce((sum, a) => {
    var sm = window.toNightMin?.(a.start) || 0;
    var em = window.toNightMin?.(a.end) || 0;
    return sum + Math.max(0, em - sm);
  }, 0);
  var byNight = {};
  caughtArtists.forEach(a => {
    byNight[a._night] = (byNight[a._night] || 0) + 1;
  });
  var busiestNight = Object.keys(byNight).sort((x, y) => byNight[y] - byNight[x])[0];
  var busiestNightCount = busiestNight ? byNight[busiestNight] : 0;
  var busiestNightLabel = busiestNight && CFG?.dayDates?.[busiestNight]?.name || `Night ${busiestNight || "—"}`;
  var byStage = {};
  var stageMinutes = {};
  caughtArtists.forEach(a => {
    byStage[a.stage] = (byStage[a.stage] || 0) + 1;
    var sm = window.toNightMin?.(a.start) || 0;
    var em = window.toNightMin?.(a.end) || 0;
    stageMinutes[a.stage] = (stageMinutes[a.stage] || 0) + Math.max(0, em - sm);
  });
  var topStageId = Object.keys(stageMinutes).filter(k => stageMinutes[k] > 0).sort((x, y) => stageMinutes[y] - stageMinutes[x])[0];
  var topStage = topStageId ? STAGES.find(s => s.id === topStageId) : null;
  var topStageMin = topStageId ? stageMinutes[topStageId] : 0;
  var byGenre = {};
  var genreOf = a => /[a-z0-9]/i.test(a.genre || "") ? a.genre : "";
  caughtArtists.filter(genreOf).forEach(a => {
    byGenre[a.genre] = (byGenre[a.genre] || 0) + 1;
  });
  var topGenre = Object.keys(byGenre).sort((x, y) => byGenre[y] - byGenre[x])[0] || null;
  var _artistEpoch = a => {
    var dm = CFG?.dayDates?.[a._night];
    if (!dm) return 0;
    var [h, m] = a.start.split(":").map(Number);
    var adjustH = h < 6 ? h + 24 : h;
    return dm.midnightUtc + adjustH * 3600000 + m * 60000;
  };
  var chronological = caughtArtists.filter(a => window.setTimingMin?.(a)).sort((x, y) => _artistEpoch(x) - _artistEpoch(y));
  var firstSet = chronological[0] || null;
  var lastSet = chronological[chronological.length - 1] || null;
  var headlinersCaught = caughtArtists.filter(a => a.tier === 3);
  var headlinerNames = headlinersCaught.map(a => a.name);
  var sunriseSets = caughtArtists.filter(a => {
    var h = a.start ? Number(a.start.split(":")[0]) : -1;
    return h >= 4 && h <= 8;
  });
  var hiddenGem = null;
  var topByPop = null;
  try {
    var cache = JSON.parse(localStorage.getItem("spotify_artist_data_v1") || "{}");
    var annotated = caughtArtists.map(a => {
      var c = nameLookupHeld(a.name) ? null : cache[a.name.toLowerCase()];
      return c?.popularity > 0 ? {
        ...a,
        _pop: c.popularity
      } : null;
    }).filter(Boolean);
    if (annotated.length) {
      annotated.sort((x, y) => x._pop - y._pop);
      hiddenGem = annotated[0];
      topByPop = annotated[annotated.length - 1];
    }
  } catch {}
  var allMoments = Object.values(moments).flat();
  var photoMoments = allMoments.filter(m => m.photoId);
  var videoMoments = allMoments.filter(m => m.kind === "video");
  var heroPhotoMoment = photoMoments.filter(m => m.kind !== "video").slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))[0] || null;
  var stagesVisited = Array.from(new Set(caughtArtists.map(a => a.stage))).filter(id => STAGES.some(s => s.id === id));
  var stagesVisitedNames = stagesVisited.map(id => STAGES.find(s => s.id === id)).filter(Boolean).map(s => s.name);
  var _artistEpochM = a => {
    var dm = CFG?.dayDates?.[a._night];
    if (!dm || !a.start) return 0;
    var [h, m] = a.start.split(":").map(Number);
    return dm.midnightUtc + (h < 6 ? h + 24 : h) * 3600000 + m * 60000;
  };
  var walkSequence = caughtArtists.slice().sort((a, b) => _artistEpochM(a) - _artistEpochM(b));
  var walkingMinutesLo = 0,
    walkingMinutesHi = 0;
  var _walkTableOk = !!(CFG && CFG.id === window.WALK_TABLE_FESTIVAL_ID);
  var WP = _walkTableOk ? window.WALK_PAIRS || {} : {};
  var PK = window._pairKey || ((a, b) => a < b ? `${a},${b}` : `${b},${a}`);
  for (var i = 1; i < walkSequence.length; i++) {
    var prev = walkSequence[i - 1].stage;
    var cur = walkSequence[i].stage;
    if (prev === cur) continue;
    var pair = WP[PK(prev, cur)];
    if (!pair) continue;
    walkingMinutesLo += pair[0];
    walkingMinutesHi += pair[1];
  }
  var walkingMetersLo = Math.round(walkingMinutesLo * 75);
  var walkingMetersHi = Math.round(walkingMinutesHi * 75);
  var b2bSets = caughtArtists.filter(a => /\bb2b\b/i.test(a.name));
  var tracked = setTrackSummary(typeof activeLineup === "function" ? activeLineup() : ARTISTS, CFG);
  return {
    setsCount,
    totalMin,
    tracked,
    nights: Object.keys(byNight).length,
    busiestNightLabel,
    busiestNightCount,
    topStage,
    topStageMin,
    topGenre,
    firstSet,
    lastSet,
    headlinersCaught: headlinersCaught.length,
    headlinerNames,
    sunriseSetsCount: sunriseSets.length,
    hiddenGem,
    topByPop,
    momentsCount: allMoments.length,
    photosCount: photoMoments.length,
    videosCount: videoMoments.length,
    stagesVisitedCount: stagesVisited.length,
    stagesVisitedNames,
    walkingMinutesLo,
    walkingMinutesHi,
    walkingMetersLo,
    walkingMetersHi,
    b2bCount: b2bSets.length,
    b2bNames: b2bSets.map(a => a.name),
    heroPhotoMoment,
    missedSaved: (state.saved || []).map(id => ARTISTS.find(a => a.id === id)).filter(a => a && !caughtArtists.some(ca => ca.id === a.id)).sort((a, b) => (b.tier || 0) - (a.tier || 0)).slice(0, 6),
    genreBreakdown: (() => {
      var counts = {};
      caughtArtists.forEach(a => {
        var g = genreOf(a).toLowerCase();
        if (g) counts[g] = (counts[g] || 0) + 1;
      });
      return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([genre, count]) => ({
        genre,
        count
      }));
    })(),
    vibeScore: (() => {
      var highEnergy = ["dubstep", "bass", "hardstyle", "hardcore", "drum and bass", "dnb", "tech house", "techno", "riddim", "psytrance", "hard dance"];
      var chill = ["ambient", "downtempo", "lofi", "acoustic", "folk", "singer-songwriter", "jazz", "blues"];
      var energy = 0,
        total = 0;
      caughtArtists.forEach(a => {
        var g = genreOf(a).toLowerCase();
        if (!g) return;
        total++;
        if (highEnergy.some(k => g.includes(k))) energy++;else if (chill.some(k => g.includes(k))) energy -= 0.3;else energy += 0.5;
      });
      return total > 0 ? Math.min(100, Math.max(0, Math.round(energy / total * 100))) : null;
    })()
  };
}
function _festivalYearKicker(cfg) {
  var name = String(cfg?.shortName || "FESTIVAL").toUpperCase();
  var year = cfg?.year ? String(cfg.year) : "";
  return !year || new RegExp(`\\b${year}\\b`).test(name) ? name : `${name} · ${year}`;
}
function _fmtHrsMin(mins) {
  var h = Math.floor(mins / 60);
  var m = mins % 60;
  if (h === 0) return `${m}M`;
  if (m === 0) return `${h}H`;
  return `${h}H ${m}M`;
}
function _aggregateSoundtrack(moments) {
  var songMap = {};
  var _loop1 = function (m) {
      if (!m.artistId || !m.takenAt) return 0;
      var {
        fid,
        artists
      } = _momentFestival(m);
      var artist = artists.find(a => a.id === m.artistId);
      if (!artist) return 0;
      var cached = _setlistCache[_tracklistKey(artist.name, fid)];
      if (!cached || cached.source !== "1001tracklists") return 0;
      var match = _matchSongAtTime(artist, cached, m.takenAt, fid);
      if (!match) return 0;
      var key = match.song.toLowerCase();
      if (!songMap[key]) songMap[key] = {
        song: match.song,
        count: 0,
        artists: new Set()
      };
      songMap[key].count++;
      songMap[key].artists.add(artist.name);
    },
    _ret3;
  for (var m of Object.values(moments)) {
    _ret3 = _loop1(m);
    if (_ret3 === 0) continue;
  }
  return Object.values(songMap).sort((a, b) => b.count - a.count);
}
function WrappedStory({
  recap,
  onClose
}) {
  var [idx, setIdx] = React.useState(0);
  var [plusOpen, setPlusOpen] = React.useState(false);
  var CFG = window.FESTIVAL_CONFIG || {};
  var heroUrl = useMomentPhoto(recap.heroPhotoMoment?.photoId);
  var cards = React.useMemo(() => {
    var c = [];
    var n = (v, word) => `${v} ${word}${v === 1 ? "" : "s"}`;
    var stages = recap.stagesVisitedCount > 0 ? n(recap.stagesVisitedCount, "stage") : "";
    c.push({
      bg: "linear-gradient(155deg, #0a0618 0%, #6D28D9 50%, #e85d2e 100%)",
      kicker: _festivalYearKicker(CFG),
      headline: React.createElement(React.Fragment, null, "Your ", React.createElement("em", null, "Wrapped")),
      sub: [n(recap.setsCount, "set"), n(recap.nights, "night"), stages].filter(Boolean).join(" · ")
    });
    if (recap.setsCount > 0) c.push({
      bg: "linear-gradient(155deg, #1a120d 0%, #e85d2e 100%)",
      kicker: "SETS CAUGHT",
      headline: React.createElement(React.Fragment, null, recap.setsCount),
      sub: `across ${[n(recap.nights, "night"), stages].filter(Boolean).join(" and ")}`
    });
    if (recap.topStage) c.push({
      bg: `linear-gradient(155deg, #0a0618 0%, ${recap.topStage.color} 100%)`,
      kicker: "YOUR HOME STAGE",
      headline: React.createElement(React.Fragment, null, recap.topStage.name),
      sub: `${Math.round(recap.topStageMin / 60 * 10) / 10} hours spent here`
    });
    if (recap.topGenre) c.push({
      bg: "linear-gradient(155deg, #0a0618 0%, #ec4899 100%)",
      kicker: "TOP GENRE",
      headline: React.createElement(React.Fragment, null, recap.topGenre),
      sub: (recap.genreBreakdown || []).slice(0, 3).map(({
        genre,
        count
      }) => `${genre}: ${count}`).join(" · ")
    });
    if (recap.totalMin > 0) {
      var mi = recap.walkingMetersHi ? (recap.walkingMetersHi / 1609.34).toFixed(1) : null;
      c.push({
        bg: "linear-gradient(155deg, #1a120d 0%, #22c55e 100%)",
        kicker: "TIME UNDER THE SKY",
        headline: React.createElement(React.Fragment, null, Math.round(recap.totalMin / 60 * 10) / 10, React.createElement("span", {
          style: {
            fontSize: "0.5em"
          }
        }, " hours")),
        sub: mi ? `~${mi} miles walked between stages` : `${n(recap.setsCount, "set")} across ${n(recap.nights, "night")}`
      });
    }
    if (recap.sunriseSetsCount > 0) c.push({
      bg: "linear-gradient(155deg, #1a120d 0%, #fbbf24 60%, #e85d2e 100%)",
      kicker: "SUNRISE WARRIOR",
      headline: React.createElement(React.Fragment, null, recap.sunriseSetsCount, " sunrise set", recap.sunriseSetsCount > 1 ? "s" : ""),
      sub: recap.lastSet ? `Last set ended at ${window.fmt12?.(recap.lastSet.end) || recap.lastSet.end}` : ""
    });
    if (recap.hiddenGem) c.push({
      bg: "linear-gradient(155deg, #0a0618 0%, #7b3d9a 100%)",
      kicker: "YOUR HIDDEN GEM",
      headline: React.createElement(React.Fragment, null, recap.hiddenGem.name),
      sub: `Only ${recap.hiddenGem._pop}% mainstream — you found something special`
    });
    if (recap.momentsCount > 0) c.push({
      bg: heroUrl ? `linear-gradient(155deg, rgba(10,6,24,0.8) 0%, rgba(109,40,217,0.7) 100%), url(${heroUrl}) center/cover` : "linear-gradient(155deg, #0a0618 0%, #6D28D9 100%)",
      kicker: "MEMORIES CAPTURED",
      headline: React.createElement(React.Fragment, null, recap.photosCount + recap.videosCount),
      sub: `${recap.photosCount} photos${recap.videosCount ? ` · ${recap.videosCount} videos` : ""} — your festival, preserved`
    });
    var soundtrack = _aggregateSoundtrack(_readMoments());
    if (soundtrack.length > 0) c.push({
      bg: "linear-gradient(155deg, #0a0618 0%, #1DB954 100%)",
      kicker: "YOUR SOUNDTRACK",
      headline: React.createElement(React.Fragment, null, soundtrack.length, " ", React.createElement("span", {
        style: {
          fontSize: "0.5em"
        }
      }, "songs captured")),
      sub: soundtrack.slice(0, 3).map(s => s.song).join(" · "),
      custom: React.createElement("div", {
        style: {
          marginTop: 16,
          textAlign: "left",
          width: "100%",
          maxWidth: 300
        }
      }, soundtrack.slice(0, 5).map((s, i) => React.createElement("div", {
        key: i,
        className: "mono",
        style: {
          fontSize: 9,
          letterSpacing: 0.8,
          padding: "6px 0",
          borderBottom: i < 4 ? "1px solid rgba(var(--ink-rgb),0.1)" : "none",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          color: "var(--ink)"
        }
      }, React.createElement("span", {
        style: {
          fontWeight: 700
        }
      }, `${i + 1}. ${s.song}`), React.createElement("span", {
        style: {
          color: "var(--text-3)",
          fontSize: 8
        }
      }, `${s.count} photo${s.count > 1 ? "s" : ""}`))))
    });
    c.push({
      bg: "linear-gradient(155deg, #0a0618 0%, #6D28D9 50%, #e85d2e 100%)",
      kicker: "THAT'S A WRAP",
      headline: React.createElement(React.Fragment, null, "See you next year"),
      sub: [n(recap.setsCount, "set"), stages, recap.momentsCount > 0 ? recap.momentsCount === 1 ? "1 memory" : `${recap.momentsCount} memories` : ""].filter(Boolean).join(" · "),
      final: true
    });
    return c;
  }, [recap, heroUrl]);
  var card = cards[idx] || cards[0];
  var next = () => setIdx(i => Math.min(i + 1, cards.length - 1));
  var prev = () => setIdx(i => Math.max(i - 1, 0));
  var handleTap = e => {
    var rect = e.currentTarget.getBoundingClientRect();
    var x = e.clientX - rect.left;
    if (x < rect.width * 0.3) prev();else next();
  };
  var handleExport = async () => {
    if (!_isPlusSub()) {
      setPlusOpen(true);
      return;
    }
    try {
      await _shareRecapCard(recap);
    } catch {}
  };
  return React.createElement("div", {
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 9999,
      background: "var(--paper)",
      display: "flex",
      flexDirection: "column"
    }
  }, plusOpen && React.createElement(PlusSheet, {
    feature: "Wrapped export",
    onClose: () => setPlusOpen(false)
  }), React.createElement("div", {
    style: {
      display: "flex",
      gap: 3,
      padding: "12px 16px 0",
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 2
    }
  }, cards.map((_, i) => React.createElement("div", {
    key: i,
    style: {
      flex: 1,
      height: 3,
      borderRadius: 2,
      background: i <= idx ? "var(--ink)" : "rgba(var(--ink-rgb),0.25)",
      transition: "background 0.3s"
    }
  }))), React.createElement("button", {
    onClick: onClose,
    "aria-label": "Close",
    style: {
      position: "absolute",
      top: 22,
      right: 16,
      zIndex: 3,
      width: 36,
      height: 36,
      borderRadius: 36,
      border: "none",
      background: "rgba(var(--ink-rgb),0.15)",
      color: "var(--ink)",
      fontSize: 18,
      cursor: "pointer",
      backdropFilter: "blur(4px)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, "✕"), React.createElement("div", {
    onClick: handleTap,
    style: {
      flex: 1,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      padding: "60px 32px 120px",
      background: card.bg,
      transition: "background 0.5s",
      cursor: "pointer",
      userSelect: "none"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 2,
      color: "var(--text-3)",
      fontWeight: 700,
      marginBottom: 24
    }
  }, card.kicker), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: card.headline?.props?.children?.toString?.()?.length > 15 ? 38 : 64,
      lineHeight: 0.95,
      color: "var(--ink)",
      textAlign: "center",
      letterSpacing: -1,
      marginBottom: 16
    }
  }, card.headline), React.createElement("div", {
    style: {
      fontSize: 14,
      color: "var(--text-3)",
      textAlign: "center",
      lineHeight: 1.5,
      maxWidth: 280
    }
  }, card.sub), card.custom && card.custom), React.createElement("div", {
    style: {
      position: "absolute",
      bottom: 0,
      left: 0,
      right: 0,
      padding: "20px 24px 40px",
      display: "flex",
      justifyContent: "center",
      gap: 12
    }
  }, card.final ? React.createElement("button", {
    onClick: onClose,
    className: "mono",
    style: {
      padding: "12px 32px",
      borderRadius: 999,
      border: "none",
      background: "linear-gradient(135deg, var(--signal), var(--signal))",
      color: "var(--on-signal)",
      fontSize: 10,
      letterSpacing: 1.4,
      fontWeight: 700,
      cursor: "pointer",
      boxShadow: "0 4px 20px rgba(var(--signal-rgb),0.4)"
    }
  }, "CLOSE WRAPPED") : React.createElement("button", {
    onClick: handleExport,
    className: "mono",
    style: {
      padding: "10px 20px",
      borderRadius: 999,
      border: "1px solid rgba(var(--ink-rgb),0.2)",
      background: "rgba(var(--ink-rgb),0.08)",
      color: "var(--text-2)",
      fontSize: 9,
      letterSpacing: 1.4,
      fontWeight: 700,
      cursor: "pointer",
      backdropFilter: "blur(4px)"
    }
  }, "↗ SHARE CARD", !_isPlusSub() ? " · PLUS" : "")));
}
function RecapCard({
  accent = "var(--ink)",
  paper = "var(--paper)",
  children,
  mono,
  kicker,
  half = false
}) {
  return React.createElement("div", {
    className: half ? "vx-half" : undefined,
    style: {
      borderRadius: 14,
      padding: half ? 16 : 20,
      marginBottom: 12,
      background: "var(--paper-2)",
      color: "var(--ink)",
      display: "flex",
      flexDirection: "column"
    }
  }, kicker && React.createElement("div", {
    style: {
      fontSize: 11,
      lineHeight: "14px",
      fontWeight: 600,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--text-2)",
      marginBottom: 12
    }
  }, kicker), React.createElement("div", {
    style: {
      flex: 1,
      display: "flex",
      flexDirection: "column",
      justifyContent: "center"
    }
  }, children));
}
var APP_STORE_ID = 6768888507;
var PLUS_KEY = "plursky_plus_active";
var RC_API_KEY = "appl_xXQYsWOMgIpVPdCTxiXmPeyxFId";
var RC_PRODUCT_IDS = {
  festival: "plursky_plus_festival",
  annual: "plursky_plus_annual",
  season: "plursky_season_pass_2026",
  monthly: "plursky_plus_monthly"
};
var RC_ENTITLEMENT = "plus";
function _withTimeout(promise, ms, label) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(label + " timed out after " + Math.round(ms / 1000) + "s")), ms))]);
}
function _rcPlugin() {
  var P = window.Capacitor?.Plugins?.Purchases;
  if (!P) throw new Error("RevenueCat plugin is not registered on the Capacitor bridge");
  return P;
}
function _iapMsg(e) {
  if (!e) return "unknown error";
  if (typeof e === "string") return e;
  if (e.message) return e.message;
  if (e.errorMessage) return e.errorMessage;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}
var _rcInitialized = false;
var _rcAppUserId = null;
async function _initRevenueCat() {
  if (_rcInitialized || !RC_API_KEY) return;
  if (!window.Capacitor?.isNativePlatform?.()) return;
  try {
    var Purchases = _rcPlugin();
    await _withTimeout(Purchases.configure({
      apiKey: RC_API_KEY
    }), 12000, "RevenueCat configure");
    _rcInitialized = true;
    Purchases.addCustomerInfoUpdateListener(info => _syncEntitlements(info));
    try {
      _rcAppUserId = (await _withTimeout(Purchases.getAppUserID(), 5000, "RevenueCat getAppUserID"))?.appUserID || null;
    } catch {}
    var {
      customerInfo
    } = await _withTimeout(Purchases.getCustomerInfo(), 12000, "RevenueCat getCustomerInfo");
    _syncEntitlements(customerInfo);
    if (typeof DEV !== "undefined") console.log("[plursky-iap] RevenueCat initialized");
  } catch (e) {
    console.warn("[plursky-iap] init failed:", _iapMsg(e));
  }
}
function _syncEntitlements(info) {
  var active = info?.entitlements?.active?.[RC_ENTITLEMENT];
  _setPlusRenewal(plusRenewalState(info));
  _setPlusSub(!!active);
}
var PLUS_RENEWAL_KEY = "plursky_plus_renewal_v1";
var PLUS_MANAGE_URL = "https://apps.apple.com/account/subscriptions";
var _PLUS_RENEWING_PLANS = {
  [RC_PRODUCT_IDS.monthly]: "Monthly",
  [RC_PRODUCT_IDS.annual]: "Annual"
};
function plusRenewalState(info) {
  var ent = info?.entitlements?.active?.[RC_ENTITLEMENT];
  if (!ent || typeof ent !== "object") return null;
  var plan = _PLUS_RENEWING_PLANS[ent.productIdentifier] || null;
  var until = typeof ent.expirationDate === "string" ? Date.parse(ent.expirationDate) : NaN;
  if (!plan || !Number.isFinite(until)) return {
    state: "lasting",
    untilMs: null,
    plan: null
  };
  if (ent.billingIssueDetectedAt) return {
    state: "billing",
    untilMs: until,
    plan
  };
  if (ent.willRenew === false) return {
    state: "ending",
    untilMs: until,
    plan
  };
  if (ent.willRenew === true) return {
    state: "renewing",
    untilMs: until,
    plan
  };
  return {
    state: "lasting",
    untilMs: null,
    plan
  };
}
function _plusRenewal() {
  try {
    var r = JSON.parse(localStorage.getItem(PLUS_RENEWAL_KEY) || "null");
    return r && ["lasting", "renewing", "ending", "billing"].includes(r.state) ? r : null;
  } catch {
    return null;
  }
}
function _setPlusRenewal(r) {
  var next = r ? JSON.stringify({
    state: r.state,
    untilMs: Number.isFinite(r.untilMs) ? r.untilMs : null,
    plan: r.plan || null
  }) : null;
  var prev = null;
  try {
    prev = localStorage.getItem(PLUS_RENEWAL_KEY);
    if (next) localStorage.setItem(PLUS_RENEWAL_KEY, next);else localStorage.removeItem(PLUS_RENEWAL_KEY);
  } catch {}
  if (prev !== next) {
    try {
      window.dispatchEvent(new CustomEvent("plursky-plus-change", {
        detail: {
          renewal: true
        }
      }));
    } catch {}
  }
}
function plusRenewalCopy(r) {
  var day = ms => {
    try {
      return new Date(ms).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric"
      });
    } catch {
      return "";
    }
  };
  if (!r || r.state === "lasting" || !Number.isFinite(r.untilMs)) return {
    line: "Active · thank you",
    note: null,
    cta: null
  };
  if (r.state === "renewing") return {
    line: `${r.plan} · renews ${day(r.untilMs)}`,
    note: null,
    cta: "Manage"
  };
  if (r.state === "ending") return {
    line: `${r.plan} · ends ${day(r.untilMs)}`,
    note: `Renewal is off, so Plursky+ stops on ${day(r.untilMs)}. To keep it, turn renewal back on in your Apple subscriptions.`,
    cta: "Keep Plursky+"
  };
  return {
    line: `${r.plan} · payment issue`,
    note: "Apple couldn't take the renewal payment. Update your payment method in your Apple subscriptions to keep Plursky+.",
    cta: "Update payment"
  };
}
var _IAP_DEV_HOSTS = ["localhost", "127.0.0.1", "[::1]", "::1", ""];
function _iapDevHost() {
  try {
    var h = location.hostname;
    return _IAP_DEV_HOSTS.includes(h) || h.endsWith(".local");
  } catch {
    return false;
  }
}
function _iapAvailable() {
  return !!window.Capacitor?.isNativePlatform?.() || _iapDevHost();
}
var PROMO_CODE_REDEEM_ON = false;
function _codeRedeemAvailable() {
  return PROMO_CODE_REDEEM_ON && _iapAvailable();
}
async function _redeemOfferCode() {
  if (!PROMO_CODE_REDEEM_ON) return {
    success: false,
    unsupported: true
  };
  if (!window.Capacitor?.isNativePlatform?.()) {
    if (!_iapDevHost()) return {
      success: false,
      unsupported: true,
      error: "Codes can only be redeemed in the iOS app."
    };
    console.log("[plursky-iap] local dev host: would open Apple's offer-code sheet");
    return {
      success: false,
      web: true
    };
  }
  if (!_rcInitialized) await _initRevenueCat();
  if (!_rcInitialized) return {
    success: false,
    error: "RevenueCat not configured"
  };
  try {
    var Purchases = _rcPlugin();
    await _withTimeout(Purchases.presentCodeRedemptionSheet(), 300000, "Offer code sheet");
    var {
      customerInfo
    } = await _withTimeout(Purchases.getCustomerInfo(), 15000, "Entitlement check");
    _syncEntitlements(customerInfo);
    return {
      success: !!customerInfo?.entitlements?.active?.[RC_ENTITLEMENT]
    };
  } catch (e) {
    console.error("[plursky-iap] offer code error:", _iapMsg(e));
    return {
      success: false,
      error: _iapMsg(e)
    };
  }
}
async function _purchasePlus(productId, {
  offeringId
} = {}) {
  if (!window.Capacitor?.isNativePlatform?.()) {
    if (!_iapDevHost()) {
      console.warn("[plursky-iap] purchase blocked — web build has no StoreKit");
      return {
        success: false,
        unsupported: true,
        error: "Plursky+ purchases are only available in the iOS app."
      };
    }
    console.log("[plursky-iap] local dev host — toggling Plus for testing");
    _setPlusSub(true);
    return {
      success: true,
      web: true
    };
  }
  if (!_rcInitialized) await _initRevenueCat();
  if (!_rcInitialized) return {
    success: false,
    error: "RevenueCat not configured"
  };
  try {
    var Purchases = _rcPlugin();
    var offerings = await _withTimeout(Purchases.getOfferings(), 15000, "StoreKit offerings lookup");
    var offering = offeringId ? offerings?.all?.[offeringId] : offerings?.current;
    var pkg = offering?.availablePackages?.find(p => p.product?.identifier === productId);
    if (!pkg) {
      console.warn("[plursky-iap] product not found:", productId);
      return {
        success: false,
        error: "Product not available"
      };
    }
    var {
      customerInfo
    } = await _withTimeout(Purchases.purchasePackage({
      aPackage: pkg
    }), 45000, "StoreKit purchase sheet");
    _syncEntitlements(customerInfo);
    var bought = !!customerInfo?.entitlements?.active?.[RC_ENTITLEMENT];
    if (bought) _maybeAskForRating("plus-purchase", 2500);
    return {
      success: bought
    };
  } catch (e) {
    if (e?.userCancelled === true || e?.code === "1" || e?.message?.includes("cancelled")) {
      return {
        success: false,
        cancelled: true
      };
    }
    console.error("[plursky-iap] purchase error:", _iapMsg(e));
    return {
      success: false,
      error: _iapMsg(e)
    };
  }
}
var PLUS_PRICE_FALLBACK = {
  [RC_PRODUCT_IDS.season]: "$14.99",
  [RC_PRODUCT_IDS.monthly]: "$4.99"
};
async function _plusPriceStrings() {
  if (!window.Capacitor?.isNativePlatform?.()) return null;
  if (!_rcInitialized) await _initRevenueCat();
  if (!_rcInitialized) return null;
  try {
    var Purchases = _rcPlugin();
    var offerings = await _withTimeout(Purchases.getOfferings(), 10000, "StoreKit price lookup");
    var out = {};
    for (var pkg of offerings?.current?.availablePackages || []) {
      var id = pkg.product?.identifier,
        price = pkg.product?.priceString;
      if (id && price) out[id] = price;
    }
    return Object.keys(out).length ? out : null;
  } catch (e) {
    console.warn("[plursky-iap] price lookup failed, using fallback copy:", _iapMsg(e));
    return null;
  }
}
function usePlusPrices() {
  var [prices, setPrices] = React.useState(PLUS_PRICE_FALLBACK);
  React.useEffect(() => {
    var dead = false;
    _plusPriceStrings().then(live => {
      if (!dead && live) setPrices({
        ...PLUS_PRICE_FALLBACK,
        ...live
      });
    });
    return () => {
      dead = true;
    };
  }, []);
  return prices;
}
function useLivePlusPrices() {
  var [live, setLive] = React.useState(null);
  React.useEffect(() => {
    var dead = false;
    _plusPriceStrings().then(p => {
      if (!dead && p) setLive(p);
    });
    return () => {
      dead = true;
    };
  }, []);
  return live;
}
async function _restorePurchases() {
  if (!window.Capacitor?.isNativePlatform?.()) return {
    success: false,
    error: "Web mode"
  };
  if (!_rcInitialized) await _initRevenueCat();
  if (!_rcInitialized) return {
    success: false,
    error: "RevenueCat not configured"
  };
  try {
    var Purchases = _rcPlugin();
    var {
      customerInfo
    } = await _withTimeout(Purchases.restorePurchases(), 30000, "Restore purchases");
    _syncEntitlements(customerInfo);
    var restored = !!customerInfo?.entitlements?.active?.[RC_ENTITLEMENT];
    return {
      success: true,
      restored
    };
  } catch (e) {
    console.error("[plursky-iap] restore error:", _iapMsg(e));
    return {
      success: false,
      error: _iapMsg(e)
    };
  }
}
var RESCUE_PRODUCT_ID = "plursky_season_pass_2026_promo";
var RESCUE_OFFERING_ID = "season_rescue";
var RESCUE_STATE_KEY = "plursky_rescue_v1";
function _rescueScope() {
  return _rcAppUserId ? "rc:" + _rcAppUserId : "install";
}
function _rescueReadAll() {
  try {
    return JSON.parse(localStorage.getItem(RESCUE_STATE_KEY) || "{}") || {};
  } catch {
    return {};
  }
}
function _rescueState() {
  var all = _rescueReadAll(),
    scope = _rescueScope();
  return {
    ...(all[scope] || scope !== "install" && all.install || {})
  };
}
function _rescueWrite(next) {
  var all = _rescueReadAll();
  all[_rescueScope()] = next;
  try {
    localStorage.setItem(RESCUE_STATE_KEY, JSON.stringify(all));
  } catch {}
  return next;
}
function _rescueNoteView() {
  var s = _rescueState(),
    now = Date.now();
  s.firstPaywallAt = s.firstPaywallAt || now;
  s.paywallViewCount = (s.paywallViewCount || 0) + 1;
  if (s.paywallViewCount >= 2 && !s.rescueEligibleAt) {
    s.rescueEligibleAt = now;
    s.rescueTrigger = "second_view";
  }
  return _rescueWrite(s);
}
function _rescueNoteSeasonCancel() {
  var s = _rescueState();
  if (!s.rescueEligibleAt) {
    s.rescueEligibleAt = Date.now();
    s.rescueTrigger = "season_purchase_cancel";
  }
  return _rescueWrite(s);
}
function _rescueNotePurchased() {
  var s = _rescueState();
  s.rescuePurchased = true;
  return _rescueWrite(s);
}
async function _rescueOffer() {
  if (!window.Capacitor?.isNativePlatform?.()) return null;
  if (!_rcInitialized) await _initRevenueCat();
  if (!_rcInitialized) return null;
  try {
    var offerings = await _withTimeout(_rcPlugin().getOfferings(), 10000, "Rescue offer lookup");
    var offering = offerings?.all?.[RESCUE_OFFERING_ID];
    if (!offering) return null;
    var live = offering.metadata?.rescue_enabled === true;
    var sandbox = !live && (await _rescueSandboxOn());
    if (!live && !sandbox) return null;
    var pkg = (offering.availablePackages || []).find(p => p.product?.identifier === RESCUE_PRODUCT_ID);
    var price = pkg?.product?.priceString;
    return typeof price === "string" && price ? {
      productId: RESCUE_PRODUCT_ID,
      price,
      sandbox
    } : null;
  } catch (e) {
    console.warn("[plursky-iap] rescue offer unavailable:", _iapMsg(e));
    return null;
  }
}
var RESCUE_SANDBOX_KEY = "plursky_rescue_sandbox_v1";
function _rescueSandboxAllowed(channel, stored) {
  if (channel !== "debug" && channel !== "testflight") return false;
  return stored === "1";
}
async function _rescueSandboxChannel() {
  try {
    if (!window.Capacitor?.isNativePlatform?.() || !window.ShazamPlugin) return null;
    var r = await _withTimeout(window.ShazamPlugin.buildChannel(), 3000, "Build channel");
    return r && r.channel || null;
  } catch {
    return null;
  }
}
async function _rescueSandboxOn() {
  var stored = null;
  try {
    stored = localStorage.getItem(RESCUE_SANDBOX_KEY);
  } catch {}
  if (stored !== "1") return false;
  return _rescueSandboxAllowed(await _rescueSandboxChannel(), stored);
}
async function _rescueSandboxApplyUrl(rawUrl) {
  var v = null;
  try {
    var u = new URL(rawUrl || "", "capacitor://localhost");
    v = new URLSearchParams(u.search || (u.hash?.startsWith("#?") ? u.hash.slice(1) : "")).get("rescueSandbox");
  } catch {}
  if (v !== "1" && v !== "0") return null;
  var ch = await _rescueSandboxChannel();
  if (ch !== "debug" && ch !== "testflight") return null;
  try {
    v === "1" ? localStorage.setItem(RESCUE_SANDBOX_KEY, "1") : localStorage.removeItem(RESCUE_SANDBOX_KEY);
  } catch {}
  return v === "1";
}
if (window.Capacitor?.isNativePlatform?.()) {
  try {
    var capApp = window.Capacitor.Plugins?.App;
    Promise.resolve(capApp?.getLaunchUrl?.()).then(r => r?.url && _rescueSandboxApplyUrl(r.url)).catch(() => {});
    Promise.resolve(capApp?.addListener?.("appUrlOpen", ({
      url
    }) => {
      _rescueSandboxApplyUrl(url);
    })).catch(() => {});
  } catch {}
}
var WINBACK_MAX_LAPSE_DAYS = 90;
var WINBACK_STOREFRONTS = ["USA"];
var WINBACK_PRODUCT_ID = RC_PRODUCT_IDS.monthly;
function winBackEligibility(customerInfo, storefront, nowMs) {
  var DAY = 86400000;
  if (!customerInfo || typeof customerInfo !== "object") return {
    eligible: false,
    reason: "no-customer-info"
  };
  if (customerInfo.entitlements?.active?.[RC_ENTITLEMENT]) return {
    eligible: false,
    reason: "active"
  };
  var raw = customerInfo.allExpirationDates?.[WINBACK_PRODUCT_ID];
  var exp = typeof raw === "string" ? Date.parse(raw) : NaN;
  if (!Number.isFinite(exp)) return {
    eligible: false,
    reason: "never-monthly"
  };
  if (exp > nowMs) return {
    eligible: false,
    reason: "not-lapsed"
  };
  var lapsedDays = (nowMs - exp) / DAY;
  if (lapsedDays > WINBACK_MAX_LAPSE_DAYS) return {
    eligible: false,
    reason: "lapsed-too-long",
    lapsedDays
  };
  if (typeof storefront !== "string" || !storefront) return {
    eligible: false,
    reason: "unknown-storefront",
    lapsedDays
  };
  if (!WINBACK_STOREFRONTS.includes(storefront.toUpperCase())) return {
    eligible: false,
    reason: "storefront",
    lapsedDays
  };
  return {
    eligible: true,
    reason: "lapsed",
    lapsedDays
  };
}
function winBackCopy(offer) {
  if (!offer || typeof offer.offerPrice !== "string" || !offer.offerPrice || typeof offer.regularPrice !== "string" || !offer.regularPrice || !Number.isInteger(offer.cycles) || offer.cycles < 1) return null;
  var n = offer.cycles,
    unit = offer.periodUnit === "MONTH" && offer.periodNumberOfUnits === 1 ? "month" : null;
  if (!unit) return null;
  return {
    headline: "Welcome back to Plursky+",
    line: `${offer.offerPrice}/${unit} for ${n} ${unit}${n === 1 ? "" : "s"}, then ${offer.regularPrice}/${unit}. Cancel anytime.`,
    cta: `Resubscribe for ${offer.offerPrice}/${unit}`
  };
}
function recapHookFestivalOver(cfg, nowMs) {
  var end = cfg && cfg.endMs;
  return Number.isFinite(end) && Number.isFinite(nowMs) && nowMs >= end;
}
async function _winBackStorefront() {
  try {
    if (!window.Capacitor?.isNativePlatform?.() || typeof window.ShazamPlugin?.storefront !== "function") return null;
    var r = await _withTimeout(window.ShazamPlugin.storefront(), 3000, "Storefront");
    return r && typeof r.countryCode === "string" && r.countryCode || null;
  } catch {
    return null;
  }
}
async function _winBackOffer(nowMs = Date.now()) {
  if (!window.Capacitor?.isNativePlatform?.()) return null;
  if (!_rcInitialized) await _initRevenueCat();
  if (!_rcInitialized) return null;
  try {
    var Purchases = _rcPlugin();
    var offerings = await _withTimeout(Purchases.getOfferings(), 10000, "Win-back offering lookup");
    var current = offerings?.current;
    if (current?.metadata?.winback_enabled !== true) return null;
    var {
      customerInfo
    } = await _withTimeout(Purchases.getCustomerInfo(), 10000, "Win-back customer info");
    var elig = winBackEligibility(customerInfo, await _winBackStorefront(), nowMs);
    if (!elig.eligible) return null;
    var pkg = (current.availablePackages || []).find(p => p.product?.identifier === WINBACK_PRODUCT_ID);
    var regularPrice = pkg?.product?.priceString;
    if (!pkg || typeof regularPrice !== "string" || !regularPrice) return null;
    var res = await _withTimeout(Purchases.getEligibleWinBackOffersForPackage({
      aPackage: pkg
    }), 10000, "Win-back eligibility");
    var wb = (res?.eligibleWinBackOffers || [])[0];
    if (!wb) return null;
    var offer = {
      productId: WINBACK_PRODUCT_ID,
      offerId: wb.identifier || null,
      offerPrice: wb.priceString,
      regularPrice,
      cycles: wb.cycles,
      periodUnit: wb.periodUnit,
      periodNumberOfUnits: wb.periodNumberOfUnits
    };
    return winBackCopy(offer) ? {
      ...offer,
      pkg,
      winBackOffer: wb
    } : null;
  } catch (e) {
    console.warn("[plursky-iap] win-back offer unavailable:", _iapMsg(e));
    return null;
  }
}
async function _purchaseWinBack(offer) {
  if (!offer?.pkg || !offer?.winBackOffer) return {
    success: false,
    error: "Offer not available"
  };
  try {
    var {
      customerInfo
    } = await _withTimeout(_rcPlugin().purchasePackageWithWinBackOffer({
      aPackage: offer.pkg,
      winBackOffer: offer.winBackOffer
    }), 45000, "StoreKit purchase sheet");
    _syncEntitlements(customerInfo);
    return {
      success: !!customerInfo?.entitlements?.active?.[RC_ENTITLEMENT]
    };
  } catch (e) {
    if (e?.userCancelled === true || e?.code === "1" || e?.message?.includes("cancelled")) return {
      success: false,
      cancelled: true
    };
    console.error("[plursky-iap] win-back purchase error:", _iapMsg(e));
    return {
      success: false,
      error: _iapMsg(e)
    };
  }
}
var PLUS_EVENT_KEY = "plursky_plus_events";
var _PLUS_EVENT_PROPS = ["entry_feature", "view_number", "is_native", "storefront", "rescue_eligible", "rescue_trigger", "product_id", "displayed_price", "trigger", "discount_product_id", "result"];
function _plusEvent(name, props = {}) {
  var clean = {};
  for (var k of _PLUS_EVENT_PROPS) {
    var v = props[k];
    if (v === null || ["string", "number", "boolean"].includes(typeof v)) clean[k] = v ?? null;
  }
  var ev = {
    name,
    at: Date.now(),
    ...clean
  };
  try {
    var log = JSON.parse(localStorage.getItem(PLUS_EVENT_KEY) || "[]");
    log.push(ev);
    localStorage.setItem(PLUS_EVENT_KEY, JSON.stringify(log.slice(-200)));
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent("plursky:plus-event", {
      detail: ev
    }));
  } catch {}
  return ev;
}
function _isPlusSub() {
  try {
    return localStorage.getItem(PLUS_KEY) === "1";
  } catch {
    return false;
  }
}
function _setPlusSub(v) {
  var prev = null;
  try {
    prev = localStorage.getItem(PLUS_KEY);
    localStorage.setItem(PLUS_KEY, v ? "1" : "0");
  } catch {}
  if (prev !== (v ? "1" : "0")) {
    try {
      window.dispatchEvent(new CustomEvent("plursky-plus-change", {
        detail: {
          active: !!v
        }
      }));
    } catch {}
  }
}
function PlusActiveRow() {
  var [, bump] = React.useReducer(x => x + 1, 0);
  React.useEffect(() => {
    window.addEventListener("plursky-plus-change", bump);
    return () => window.removeEventListener("plursky-plus-change", bump);
  }, []);
  var r = _plusRenewal();
  var copy = plusRenewalCopy(r);
  var save = !!r && (r.state === "ending" || r.state === "billing");
  var seen = React.useRef(null);
  React.useEffect(() => {
    if (!save || seen.current === r.state) return;
    seen.current = r.state;
    _plusEvent("plus_save_view", {
      trigger: r.state
    });
  }, [save, r && r.state]);
  return React.createElement("div", {
    "data-plus-active": r ? r.state : "lasting",
    style: {
      width: "100%",
      padding: "14px 16px",
      marginBottom: 14,
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      borderRadius: "var(--rad-md)",
      color: "var(--ink)",
      textAlign: "left",
      boxSizing: "border-box"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12
    }
  }, React.createElement("span", {
    "aria-hidden": "true",
    style: {
      width: 30,
      height: 30,
      borderRadius: "50%",
      flexShrink: 0,
      background: "var(--signal)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--on-signal)",
      fontSize: 16,
      fontWeight: 700,
      lineHeight: 1
    }
  }, "+"), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-headline"
  }, "Plursky+"), React.createElement("div", {
    "data-plus-active-line": true,
    className: "duo-label duo-ink3",
    style: {
      marginTop: 4,
      overflowWrap: "anywhere"
    }
  }, copy.line)), !save && React.createElement("span", {
    "aria-hidden": "true",
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.2,
      color: "var(--success)",
      fontWeight: 700
    }
  }, "✓")), copy.note && React.createElement("div", {
    "data-plus-save-note": true,
    style: {
      font: "400 14px/1.43 var(--f-ui)",
      color: "var(--ink-2)",
      marginTop: 10
    }
  }, copy.note), copy.cta && React.createElement("a", {
    "data-plus-manage": true,
    href: PLUS_MANAGE_URL,
    target: "_blank",
    rel: "noopener noreferrer",
    onClick: () => {
      if (save) _plusEvent("plus_save_tap", {
        trigger: r.state
      });
    },
    style: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      minHeight: 44,
      marginTop: 10,
      padding: "8px 16px",
      boxSizing: "border-box",
      maxWidth: "100%",
      textAlign: "center",
      borderRadius: 22,
      textDecoration: "none",
      fontFamily: "var(--f-ui)",
      fontSize: 14,
      fontWeight: 650,
      border: save ? "none" : "1px solid var(--line-2)",
      background: save ? "var(--acc)" : "transparent",
      color: save ? "var(--on-acc)" : "var(--ink)"
    }
  }, copy.cta));
}
try {
  _initRevenueCat();
} catch {}
function PlusSheet({
  feature,
  onClose
}) {
  useEscapeToClose(onClose);
  var stop = e => e.stopPropagation();
  var [step, setStep] = React.useState("benefits");
  var payoff = React.useMemo(() => _payoffMoments(), []);
  var previewArtist = React.useMemo(() => {
    try {
      var a = Object.values(window.getAllAttended?.() || {}).flat().map(id => ARTISTS.find(x => x.id === id)).find(Boolean);
      if (a) return a;
    } catch {}
    var pool = (typeof activeLineup === "function" ? activeLineup() : ARTISTS) || [];
    return [...pool].sort((a, b) => (b.tier || 0) - (a.tier || 0))[0] || null;
  }, []);
  return ReactDOM.createPortal(React.createElement("div", {
    onClick: e => {
      stop(e);
      onClose();
    },
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 10000,
      background: "var(--scrim)",
      display: "flex",
      flexDirection: "column",
      overflowY: "auto",
      WebkitOverflowScrolling: "touch",
      animation: "fadeIn .2s"
    }
  }, React.createElement("div", {
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Plursky+",
    onClick: stop,
    style: {
      marginTop: "auto",
      width: "100%",
      maxWidth: 560,
      alignSelf: "center",
      boxSizing: "border-box",
      flexShrink: 0,
      position: "relative",
      background: "var(--paper-3)",
      color: "var(--ink)",
      borderRadius: "14px 14px 0 0",
      padding: "8px 20px calc(24px + env(safe-area-inset-bottom, 0px))"
    }
  }, React.createElement("div", {
    "aria-hidden": "true",
    style: {
      display: "flex",
      justifyContent: "center"
    }
  }, React.createElement("div", {
    style: {
      width: 36,
      height: 5,
      borderRadius: 3,
      background: "var(--line-2)"
    }
  })), React.createElement("button", {
    onClick: onClose,
    "aria-label": "Close",
    style: {
      ...fieldIconBtn,
      position: "absolute",
      top: 8,
      right: 8
    }
  }, React.createElement("svg", {
    width: "18",
    height: "18",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round"
  }, React.createElement("path", {
    d: "M6 6 L18 18 M18 6 L6 18"
  }))), step === "plans" && React.createElement("button", {
    onClick: () => setStep("benefits"),
    "aria-label": "Back",
    style: {
      ...fieldIconBtn,
      position: "absolute",
      top: 8,
      left: 8
    }
  }, React.createElement("svg", {
    width: "18",
    height: "18",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M15 18 L9 12 L15 6"
  }))), step === "benefits" ? payoff.moments.length ? React.createElement(RecapPayoff, {
    moments: payoff.moments,
    total: payoff.total
  }) : previewArtist && React.createElement(LockedCardPreview, {
    artist: previewArtist
  }) : React.createElement("div", {
    style: {
      height: 40
    }
  }), React.createElement(PlusGate, {
    feature: feature,
    layout: "sheet",
    step: step,
    onStep: setStep
  }))), sheetHost());
}
function _payoffMoments() {
  try {
    var all = Object.values(_activeMoments(_readMoments()) || {}).flat().filter(m => m && m.photoId && m.kind !== "video");
    var moments = [...all].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 6);
    return {
      moments,
      total: all.length
    };
  } catch {
    return {
      moments: [],
      total: 0
    };
  }
}
function _PayoffFrame({
  moment,
  on
}) {
  var url = useMomentPhoto(moment.photoId);
  if (!url) return null;
  return React.createElement("img", {
    src: url,
    alt: "",
    "aria-hidden": "true",
    style: {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      objectFit: "cover",
      opacity: on ? 1 : 0,
      transform: on ? "scale(1.04)" : "scale(1)",
      transition: "opacity 0.6s ease, transform 2.4s ease-out"
    }
  });
}
function RecapPayoff({
  moments,
  total
}) {
  var [i, setI] = React.useState(0);
  React.useEffect(() => {
    if (moments.length < 2) return;
    var reduce = false;
    try {
      reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {}
    if (reduce) return;
    var t = setInterval(() => setI(n => (n + 1) % moments.length), 2400);
    return () => clearInterval(t);
  }, [moments.length]);
  var cfg = window.FESTIVAL_CONFIG || {};
  var sets = 0;
  try {
    sets = getAttendedCount?.() || 0;
  } catch {}
  var line = `${total} moment${total === 1 ? "" : "s"}${sets ? ` · ${sets} set${sets === 1 ? "" : "s"} caught` : ""}`;
  return React.createElement("div", {
    role: "img",
    "aria-label": `Your ${cfg.shortName || "festival"} recap: ${line}`,
    style: {
      position: "relative",
      width: "100%",
      height: 260,
      borderRadius: 16,
      overflow: "hidden",
      background: "var(--paper-2)",
      margin: "40px 0 20px"
    }
  }, moments.map((m, k) => React.createElement(_PayoffFrame, {
    key: m.id || k,
    moment: m,
    on: k === i
  })), React.createElement("div", {
    "aria-hidden": "true",
    style: {
      position: "absolute",
      inset: 0,
      background: "var(--media-scrim)"
    }
  }), moments.length > 1 && React.createElement("div", {
    "aria-hidden": "true",
    style: {
      position: "absolute",
      top: 12,
      left: 12,
      right: 12,
      display: "flex",
      gap: 4
    }
  }, moments.map((m, k) => React.createElement("span", {
    key: k,
    style: {
      flex: 1,
      height: 3,
      borderRadius: 2,
      background: "var(--media-ink)",
      opacity: k === i ? 1 : 0.35,
      transition: "opacity 0.3s"
    }
  }))), React.createElement("div", {
    style: {
      position: "absolute",
      left: 16,
      right: 16,
      bottom: 14
    }
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      lineHeight: "14px",
      fontWeight: 600,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--media-ink-2)"
    }
  }, "Your ", cfg.shortName || "festival", " recap"), React.createElement("div", {
    style: {
      marginTop: 4,
      fontSize: 22,
      lineHeight: "28px",
      fontWeight: 700,
      color: "var(--media-ink)"
    }
  }, line)));
}
function LockedCardPreview({
  artist
}) {
  var [url, setUrl] = React.useState(null);
  var [none, setNone] = React.useState(false);
  React.useEffect(() => {
    var live = true,
      u = null;
    (async () => {
      var c = null;
      try {
        var src = typeof _heroCardSource === "function" ? await _heroCardSource(artist) : true;
        try {
          src?.revoke?.();
        } catch {}
        if (!src) {
          if (live) setNone(true);
          return;
        }
        c = await _renderHeroCard(artist);
      } catch {}
      if (!live || !c) {
        if (live) setNone(true);
        return;
      }
      var b = await new Promise(r => c.toBlob(r, "image/png"));
      if (!live || !b) return;
      u = URL.createObjectURL(b);
      setUrl(u);
    })();
    return () => {
      live = false;
      if (u) try {
        URL.revokeObjectURL(u);
      } catch {}
    };
  }, [artist && artist.id]);
  if (none) return React.createElement("div", {
    style: {
      height: 40
    }
  });
  return React.createElement("div", {
    style: {
      position: "relative",
      width: "100%",
      height: 220,
      borderRadius: 16,
      overflow: "hidden",
      background: "var(--paper-2)",
      margin: "36px 0 20px"
    }
  }, url && React.createElement("img", {
    src: url,
    alt: "",
    "aria-hidden": "true",
    style: {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      objectPosition: "center 78%"
    }
  }), React.createElement("div", {
    "aria-hidden": "true",
    style: {
      position: "absolute",
      inset: 0,
      background: "var(--paper)",
      opacity: 0.35
    }
  }), React.createElement("div", {
    style: {
      position: "absolute",
      left: 14,
      top: 12,
      fontSize: 11,
      lineHeight: "14px",
      fontWeight: 600,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--ink)"
    }
  }, "🔒 Your card, locked"));
}
function _pwEvent(event, fields, waitMs) {
  try {
    return typeof logPaywallEvent === "function" ? logPaywallEvent(event, fields, waitMs) : false;
  } catch {
    return false;
  }
}
function PlusGate({
  children,
  feature,
  layout = "inline",
  step = "plans",
  onStep
}) {
  var [busy, setBusy] = React.useState(false);
  var [pending, setPending] = React.useState(null);
  var [buyError, setBuyError] = React.useState(null);
  var live = useLivePlusPrices();
  var [plan, setPlan] = React.useState(RC_PRODUCT_IDS.season);
  var [rescue, setRescue] = React.useState(null);
  var [rescueOffer, setRescueOffer] = React.useState(null);
  var rescueSeen = React.useRef(false);
  var plusNow = _isPlusSub();
  var nativeBuy = !plusNow && !!window.Capacitor?.isNativePlatform?.();
  React.useEffect(() => {
    if (plusNow) return;
    var counts = nativeBuy && layout === "sheet";
    var rec = !nativeBuy ? null : counts ? _rescueNoteView() : _rescueState();
    if (rec) setRescue(rec);
    _plusEvent("plus_paywall_view", {
      entry_feature: feature || null,
      view_number: counts ? rec.paywallViewCount : null,
      is_native: nativeBuy,
      storefront: null,
      rescue_eligible: !!rec?.rescueEligibleAt,
      rescue_trigger: rec?.rescueTrigger || null
    });
  }, []);
  React.useEffect(() => {
    if (!nativeBuy || !rescue?.rescueEligibleAt || rescue.rescuePurchased) return;
    var dead = false;
    _rescueOffer().then(o => {
      if (!dead) setRescueOffer(o);
    });
    return () => {
      dead = true;
    };
  }, [rescue?.rescueEligibleAt]);
  var [winBack, setWinBack] = React.useState(null);
  var winBackSeen = React.useRef(false);
  React.useEffect(() => {
    if (!nativeBuy) return;
    var dead = false;
    _winBackOffer().then(o => {
      if (!dead) setWinBack(o);
    });
    return () => {
      dead = true;
    };
  }, []);
  var winBackCopyNow = winBack ? winBackCopy(winBack) : null;
  var showWinBack = nativeBuy && !!winBackCopyNow && (!(layout === "sheet" && typeof onStep === "function") || step === "plans");
  React.useEffect(() => {
    if (!showWinBack || winBackSeen.current) return;
    winBackSeen.current = true;
    _plusEvent("plus_winback_view", {
      product_id: winBack.productId,
      displayed_price: winBack.offerPrice
    });
  }, [showWinBack]);
  var rescueTrigger = rescue?.rescueTrigger || null;
  var showRescue = !showWinBack && nativeBuy && !!rescue?.rescueEligibleAt && !rescue.rescuePurchased && !!rescueOffer && (!(layout === "sheet" && typeof onStep === "function") || step === "plans");
  React.useEffect(() => {
    if (!showRescue || rescueSeen.current) return;
    rescueSeen.current = true;
    _plusEvent("plus_inline_rescue_view", {
      trigger: rescueTrigger,
      discount_product_id: rescueOffer.productId,
      displayed_price: rescueOffer.price
    });
  }, [showRescue]);
  React.useEffect(() => {
    if (!_isPlusSub()) _pwEvent("offer_shown", {
      surface: feature
    });
  }, []);
  if (plusNow) return children;
  var canBuy = _iapAvailable();
  var handlePurchase = async (productId, {
    rescue: isRescue = false
  } = {}) => {
    var target = productId || RC_PRODUCT_IDS.season;
    var shown = isRescue ? rescueOffer?.price : live && live[target] || null;
    var trig = isRescue ? rescueTrigger : null;
    setBusy(true);
    setPending(target);
    setBuyError(null);
    _plusEvent("plus_purchase_start", {
      product_id: target,
      displayed_price: shown || null,
      rescue_trigger: trig
    });
    var outcome = "error";
    try {
      var result = await _withTimeout(_purchasePlus(target, isRescue ? {
        offeringId: RESCUE_OFFERING_ID
      } : undefined), 50000, "Purchase");
      outcome = result.success ? "success" : result.cancelled ? "cancel" : /timed out/i.test(result.error || "") ? "timeout" : "error";
      _plusEvent("plus_purchase_result", {
        result: outcome,
        product_id: target,
        rescue_trigger: trig
      });
      if (result.success) {
        if (isRescue) _rescueNotePurchased();
        _plusEvent("plus_entitlement_active", {
          product_id: target,
          rescue_trigger: trig
        });
        await _pwEvent("offer_accept", {
          surface: feature,
          productId: target
        }, 1500);
        window.location.reload();
        return;
      }
      if (result.cancelled) _pwEvent("offer_decline", {
        surface: feature,
        productId: target
      });
      if (result.cancelled && !isRescue && target === RC_PRODUCT_IDS.season && nativeBuy) setRescue(_rescueNoteSeasonCancel());
      if (!result.cancelled && !result.unsupported) setBuyError(result.error || "Purchase could not be completed.");
    } catch (e) {
      if (outcome === "error") _plusEvent("plus_purchase_result", {
        result: /timed out/i.test(e?.message || "") ? "timeout" : "error",
        product_id: target,
        rescue_trigger: trig
      });
      setBuyError(e?.message || "Purchase could not be completed.");
    } finally {
      setBusy(false);
      setPending(null);
    }
  };
  var handleWinBack = async () => {
    setBusy(true);
    setPending("winback");
    setBuyError(null);
    _plusEvent("plus_purchase_start", {
      product_id: winBack.productId,
      displayed_price: winBack.offerPrice,
      trigger: "winback"
    });
    try {
      var result = await _withTimeout(_purchaseWinBack(winBack), 50000, "Purchase");
      var outcome = result.success ? "success" : result.cancelled ? "cancel" : /timed out/i.test(result.error || "") ? "timeout" : "error";
      _plusEvent("plus_purchase_result", {
        result: outcome,
        product_id: winBack.productId,
        trigger: "winback"
      });
      if (result.success) {
        _plusEvent("plus_entitlement_active", {
          product_id: winBack.productId,
          trigger: "winback"
        });
        window.location.reload();
        return;
      }
      if (!result.cancelled) setBuyError(result.error || "Purchase could not be completed.");
    } catch (e) {
      setBuyError(e?.message || "Purchase could not be completed.");
    } finally {
      setBusy(false);
      setPending(null);
    }
  };
  var handleRedeem = async () => {
    setBusy(true);
    setBuyError(null);
    try {
      var result = await _redeemOfferCode();
      if (result.success) {
        window.location.reload();
        return;
      }
      if (result.error) setBuyError(result.error);
    } catch (e) {
      setBuyError(e?.message || "The code could not be redeemed.");
    } finally {
      setBusy(false);
    }
  };
  var handleRestore = async () => {
    setBusy(true);
    setBuyError(null);
    try {
      var result = await _restorePurchases();
      if (result.restored) {
        window.location.reload();
        return;
      }
      if (result.success) alert("No previous Plursky+ purchase found for this Apple ID.");else setBuyError(result.error || "Restore could not be completed.");
    } catch (e) {
      setBuyError(e?.message || "Restore could not be completed.");
    } finally {
      setBusy(false);
    }
  };
  var _PLUS_BENEFITS = [["Full-quality exports", "1080p, no watermark, unlimited shares"], ["Cloud backup", "Your photos and clips, restored on any device"], ["Every card and recap", "Set-card exports, premium recap styles and all Hidden Gems"], ["Offline maps + schedule alerts", "Festival maps saved for no signal, and a heads-up when a set you saved moves"]];
  var isNative = !!window.Capacitor?.isNativePlatform?.();
  var priceOf = id => live && live[id] || null;
  var PLANS = [{
    id: RC_PRODUCT_IDS.season,
    name: "Season Pass",
    sub: "One time · no subscription",
    unit: "",
    legal: p => `Season Pass · ${p ? p + " " : ""}one-time purchase. No subscription, nothing auto-renews.`,
    cta: "Get the Season Pass"
  }, {
    id: RC_PRODUCT_IDS.monthly,
    name: "Monthly",
    sub: "Renews monthly",
    unit: " / month",
    legal: p => `Plursky+ · ${p ? p + "/month" : "monthly"}, auto-renews until cancelled. Payment is charged to your Apple ID; manage or cancel anytime in Settings.`,
    cta: "Start Monthly"
  }];
  var selected = PLANS.find(p => p.id === plan) || PLANS[0];
  var waitingForPrice = isNative && !priceOf(selected.id);
  var sheet = layout === "sheet";
  var twoStep = sheet && canBuy && typeof onStep === "function";
  var showBenefits = !twoStep || step === "benefits";
  var showPlans = !twoStep || step === "plans";
  var quiet = {
    minHeight: 44,
    display: "inline-flex",
    alignItems: "center",
    padding: "0 8px",
    color: "var(--text-2)",
    fontSize: 15,
    background: "transparent",
    border: "none",
    cursor: "pointer",
    fontFamily: "inherit"
  };
  var content = React.createElement("div", {
    style: {
      width: "100%",
      padding: sheet ? 0 : "20px 16px",
      color: "var(--ink)",
      textAlign: "left"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      lineHeight: "14px",
      fontWeight: 600,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--text-2)"
    }
  }, "Plursky+", feature ? ` · unlocks ${feature.replace(/\s+in Plursky\+$/i, "")}` : ""), React.createElement("h2", {
    style: {
      margin: "6px 0 0",
      fontSize: sheet ? 28 : 22,
      lineHeight: sheet ? "34px" : "28px",
      fontWeight: 700
    }
  }, showBenefits ? "Keep the full weekend." : "Choose a plan"), showBenefits && React.createElement("div", {
    style: {
      marginTop: 12
    }
  }, _PLUS_BENEFITS.map(([title, sub]) => React.createElement("div", {
    key: title,
    style: {
      display: "flex",
      gap: 12,
      padding: "8px 0"
    }
  }, React.createElement("span", {
    "aria-hidden": "true",
    style: {
      fontSize: 15,
      lineHeight: "21px",
      fontWeight: 700
    }
  }, "✓"), React.createElement("div", null, React.createElement("div", {
    style: {
      fontSize: 15,
      lineHeight: "21px",
      fontWeight: 600
    }
  }, title), React.createElement("div", {
    style: {
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)"
    }
  }, sub))))), twoStep && step === "benefits" && React.createElement(FieldButton, {
    onClick: () => onStep("plans"),
    style: {
      marginTop: 20
    }
  }, "See plans"), showPlans && buyError && React.createElement("div", {
    role: "alert",
    style: {
      marginTop: 12,
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--warn)"
    }
  }, buyError, " You are only charged when Apple confirms — nothing was charged for this attempt."), !showPlans ? null : canBuy ? React.createElement(React.Fragment, null, showWinBack && React.createElement("section", {
    "data-winback": true,
    "aria-label": "Win-back offer",
    style: {
      marginTop: 16,
      padding: "14px 14px 12px",
      borderRadius: 14,
      background: "var(--paper-2)",
      border: "1.5px solid var(--signal)"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      lineHeight: "14px",
      fontWeight: 600,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--signal)"
    }
  }, "Monthly · returning member"), React.createElement("div", {
    "data-winback-headline": true,
    style: {
      marginTop: 4,
      fontSize: 17,
      lineHeight: "22px",
      fontWeight: 700
    }
  }, winBackCopyNow.headline), React.createElement("div", {
    "data-winback-line": true,
    style: {
      marginTop: 2,
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)",
      fontVariantNumeric: "tabular-nums"
    }
  }, winBackCopyNow.line), React.createElement(FieldButton, {
    "data-winback-buy": true,
    onClick: handleWinBack,
    disabled: busy,
    style: {
      marginTop: 12
    }
  }, pending === "winback" ? "Processing…" : winBackCopyNow.cta), React.createElement("p", {
    style: {
      margin: "8px 0 0",
      fontSize: 12,
      lineHeight: "17px",
      color: "var(--text-2)"
    }
  }, "Auto-renews monthly at ", winBack.regularPrice, " after the offer until you cancel in Settings.")), showRescue && React.createElement("section", {
    "aria-label": "Festival launch price",
    style: {
      marginTop: 16,
      padding: "14px 14px 12px",
      borderRadius: 14,
      background: "var(--paper-2)",
      border: "1.5px solid var(--signal)"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      lineHeight: "14px",
      fontWeight: 600,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--signal)"
    }
  }, "Festival launch price"), rescueOffer.sandbox && React.createElement("div", {
    style: {
      marginTop: 4,
      fontSize: 11,
      lineHeight: "14px",
      fontWeight: 600,
      color: "var(--text-2)"
    }
  }, "Sandbox test · remote switch is off"), React.createElement("div", {
    style: {
      marginTop: 4,
      fontSize: 17,
      lineHeight: "22px",
      fontWeight: 700,
      fontVariantNumeric: "tabular-nums"
    }
  }, "Season Pass · ", rescueOffer.price, " one time"), React.createElement("div", {
    style: {
      marginTop: 2,
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)"
    }
  }, "Keep the full weekend. No subscription, nothing auto-renews."), React.createElement(FieldButton, {
    onClick: () => handlePurchase(RESCUE_PRODUCT_ID, {
      rescue: true
    }),
    disabled: busy,
    style: {
      marginTop: 12
    }
  }, pending === RESCUE_PRODUCT_ID ? "Processing…" : `Get Season Pass for ${rescueOffer.price}`), React.createElement("p", {
    style: {
      margin: "8px 0 0",
      fontSize: 12,
      lineHeight: "17px",
      color: "var(--text-2)"
    }
  }, "Season Pass · ", rescueOffer.price, " one-time purchase. No subscription, nothing auto-renews.")), React.createElement("div", {
    role: "radiogroup",
    "aria-label": "Choose a plan",
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 8,
      marginTop: 16
    }
  }, PLANS.map(p => {
    var on = p.id === plan,
      price = priceOf(p.id);
    return React.createElement("button", {
      key: p.id,
      role: "radio",
      "aria-checked": on,
      onClick: () => {
        setPlan(p.id);
        _plusEvent("plus_plan_select", {
          product_id: p.id,
          displayed_price: price,
          rescue_eligible: !!rescue?.rescueEligibleAt
        });
      },
      disabled: busy,
      style: {
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 12,
        minHeight: 64,
        padding: "12px 14px",
        borderRadius: 14,
        background: "var(--paper-2)",
        color: "var(--ink)",
        textAlign: "left",
        border: on ? "1.5px solid var(--signal)" : "1px solid var(--line-2)",
        cursor: busy ? "wait" : "pointer",
        fontFamily: "inherit"
      }
    }, React.createElement("span", {
      "aria-hidden": "true",
      style: {
        width: 22,
        height: 22,
        borderRadius: 11,
        flexShrink: 0,
        border: on ? "none" : "1.5px solid var(--line-2)",
        background: on ? "var(--signal)" : "transparent",
        color: "var(--on-signal)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 13,
        fontWeight: 800
      }
    }, on ? "✓" : ""), React.createElement("span", {
      "data-plan-name": true,
      style: {
        flex: "1 1 120px",
        overflowWrap: "anywhere"
      }
    }, React.createElement("span", {
      style: {
        display: "block",
        fontSize: 17,
        lineHeight: "22px",
        fontWeight: 600
      }
    }, p.name), React.createElement("span", {
      style: {
        display: "block",
        fontSize: 13,
        lineHeight: "18px",
        color: "var(--text-2)"
      }
    }, p.sub)), React.createElement("span", {
      "data-plan-price": true,
      style: {
        marginLeft: "auto",
        maxWidth: "100%",
        textAlign: "right",
        overflowWrap: "anywhere",
        fontSize: 17,
        lineHeight: "22px",
        fontWeight: 600,
        fontVariantNumeric: "tabular-nums"
      }
    }, price ? `${price}${p.unit}` : React.createElement("span", {
      style: {
        fontSize: 13,
        fontWeight: 500,
        color: "var(--text-2)"
      }
    }, isNative ? "Loading…" : "App Store price")));
  })), React.createElement(FieldButton, {
    onClick: () => handlePurchase(selected.id),
    disabled: busy || waitingForPrice,
    style: {
      marginTop: 16
    }
  }, pending && pending !== RESCUE_PRODUCT_ID && pending !== "winback" ? "Processing…" : waitingForPrice ? "Loading App Store price…" : selected.cta), PLANS.map(p => React.createElement("p", {
    key: p.id,
    style: {
      margin: "10px 0 0",
      fontSize: 12,
      lineHeight: "17px",
      color: "var(--text-2)"
    }
  }, p.legal(priceOf(p.id)))), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      flexWrap: "wrap",
      marginTop: 8
    }
  }, React.createElement("button", {
    onClick: handleRestore,
    disabled: busy,
    style: quiet
  }, "Restore purchases"), _codeRedeemAvailable() && React.createElement("button", {
    onClick: handleRedeem,
    disabled: busy,
    style: quiet,
    "data-redeem-code": ""
  }, "Redeem code"), _codeRedeemAvailable() && React.createElement("span", {
    "aria-hidden": "true",
    "data-redeem-break": "",
    style: {
      flexBasis: "100%",
      height: 0
    }
  }), React.createElement("a", {
    href: "./terms.html",
    target: "_blank",
    rel: "noopener",
    style: {
      ...quiet,
      textDecoration: "underline"
    }
  }, "Terms"), React.createElement("a", {
    href: "./privacy.html",
    target: "_blank",
    rel: "noopener",
    style: {
      ...quiet,
      textDecoration: "underline"
    }
  }, "Privacy"))) : React.createElement("div", {
    style: {
      marginTop: 16
    }
  }, React.createElement("p", {
    style: {
      margin: "0 0 12px",
      fontSize: 15,
      lineHeight: "21px",
      color: "var(--text-2)"
    }
  }, "Plursky+ is available in the iOS app."), React.createElement("a", {
    href: _appStoreUrl(),
    target: "_blank",
    rel: "noopener",
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      minHeight: 52,
      borderRadius: 14,
      background: "var(--signal)",
      color: "var(--on-signal)",
      fontSize: 17,
      fontWeight: 600,
      textDecoration: "none"
    }
  }, "Get the app"), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "center",
      marginTop: 8
    }
  }, React.createElement("a", {
    href: "./terms.html",
    target: "_blank",
    rel: "noopener",
    style: {
      ...quiet,
      textDecoration: "underline"
    }
  }, "Terms"), React.createElement("a", {
    href: "./privacy.html",
    target: "_blank",
    rel: "noopener",
    style: {
      ...quiet,
      textDecoration: "underline"
    }
  }, "Privacy"))));
  if (sheet) return content;
  return React.createElement("div", {
    style: {
      position: "relative",
      borderRadius: 14,
      overflow: "hidden",
      display: "grid"
    }
  }, React.createElement("div", {
    "aria-hidden": "true",
    style: {
      gridArea: "1 / 1",
      filter: "blur(3px)",
      pointerEvents: "none",
      opacity: 0.3
    }
  }, children), React.createElement("div", {
    style: {
      gridArea: "1 / 1",
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      background: "var(--paper-3)"
    }
  }, content));
}
var DAILY_SHARE_LIMIT = 5;
function _getShareCount() {
  try {
    var raw = JSON.parse(localStorage.getItem("plursky_share_count") || "{}");
    var today = new Date().toISOString().slice(0, 10);
    return raw.date === today ? raw.count || 0 : 0;
  } catch {
    return 0;
  }
}
function _incShareCount() {
  var today = new Date().toISOString().slice(0, 10);
  var count = _getShareCount() + 1;
  try {
    localStorage.setItem("plursky_share_count", JSON.stringify({
      date: today,
      count
    }));
  } catch {}
  return count;
}
function _canShare() {
  if (_isPlusSub()) return {
    allowed: true,
    remaining: Infinity
  };
  var used = _getShareCount();
  return {
    allowed: used < DAILY_SHARE_LIMIT,
    remaining: DAILY_SHARE_LIMIT - used
  };
}
function _showShareLimitToast() {
  var el = document.getElementById("plursky-share-limit");
  if (el) return;
  el = document.createElement("div");
  el.id = "plursky-share-limit";
  el.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:9999;padding:14px 20px;text-align:center;font-family:'Geist Mono',monospace;font-size:11px;letter-spacing:1.2px;font-weight:700;color:var(--on-signal);background:var(--signal);";
  el.textContent = "📸 DAILY SHARE LIMIT REACHED · UPGRADE TO PLURSKY+ FOR UNLIMITED";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}
function _exportScale() {
  return _isPlusSub() ? 1 : 0.5;
}
function _exportW() {
  return Math.round(1080 * _exportScale());
}
function _exportH(baseH) {
  return Math.round((baseH || 1350) * _exportScale());
}
function _archiveRecap(festivalId, recap) {
  try {
    var key = "plursky_recap_archive";
    var archive = JSON.parse(localStorage.getItem(key) || "{}");
    archive[festivalId] = {
      ...recap,
      archivedAt: Date.now()
    };
    localStorage.setItem(key, JSON.stringify(archive));
  } catch {}
}
function _getRecapArchive() {
  try {
    return JSON.parse(localStorage.getItem("plursky_recap_archive") || "{}");
  } catch {
    return {};
  }
}
function _canAccessFestival(festivalEntry) {
  if (festivalEntry.available) return true;
  if (festivalEntry.previewOnly && _isPlusSub()) return true;
  return false;
}
function _getCustomAccent() {
  if (!_isPlusSub()) return null;
  try {
    return localStorage.getItem("plursky_custom_accent") || null;
  } catch {
    return null;
  }
}
function _setCustomAccent(hex) {
  try {
    localStorage.setItem("plursky_custom_accent", hex);
  } catch {}
}
function _appStoreUrl() {
  if (APP_STORE_ID) return `https://apps.apple.com/app/plursky-live/id${APP_STORE_ID}`;
  return "https://apps.apple.com/search?term=plursky%20live";
}
async function requestRating() {
  try {
    var native = window.Capacitor?.Plugins?.InAppReview;
    if (native?.requestReview && window.Capacitor?.isNativePlatform?.()) {
      await native.requestReview();
      return {
        ok: true,
        source: "native"
      };
    }
  } catch (e) {}
  try {
    window.open(_appStoreUrl(), "_blank", "noopener");
    return {
      ok: true,
      source: "web"
    };
  } catch {
    return {
      ok: false
    };
  }
}
var RATING_ASK_GAP_MS = 120 * 24 * 3600 * 1000;
function _nativeReviewPlugin() {
  var p = window.Capacitor?.Plugins?.InAppReview;
  return window.Capacitor?.isNativePlatform?.() && typeof p?.requestReview === "function" ? p : null;
}
function _maybeAskForRating(reason, delayMs = 1500) {
  try {
    var plugin = _nativeReviewPlugin();
    if (!plugin) return false;
    var prevAt = localStorage.getItem("plursky_rating_prompted_at");
    var prevReason = localStorage.getItem("plursky_rating_prompted_reason");
    var last = parseInt(prevAt || "0", 10);
    if (last && Date.now() - last < RATING_ASK_GAP_MS) return false;
    var stamp = String(Date.now());
    localStorage.setItem("plursky_rating_prompted_at", stamp);
    localStorage.setItem("plursky_rating_prompted_reason", String(reason));
    var giveBack = () => {
      try {
        if (localStorage.getItem("plursky_rating_prompted_at") !== stamp) return;
        if (prevAt === null) localStorage.removeItem("plursky_rating_prompted_at");else localStorage.setItem("plursky_rating_prompted_at", prevAt);
        if (prevReason === null) localStorage.removeItem("plursky_rating_prompted_reason");else localStorage.setItem("plursky_rating_prompted_reason", prevReason);
      } catch {}
    };
    setTimeout(() => {
      Promise.resolve().then(() => plugin.requestReview()).catch(giveBack);
    }, delayMs);
    return true;
  } catch {
    return false;
  }
}
function _maybeAutoRatingPromptOnRecap() {
  try {
    var key = "plursky_recap_visits_v1";
    var visits = parseInt(localStorage.getItem(key) || "0", 10) + 1;
    localStorage.setItem(key, String(visits));
    if (visits < 2) return;
    _maybeAskForRating("recap", 1500);
  } catch {}
}
function FestivalYearCard({
  yearData
}) {
  var [sharing, setSharing] = React.useState(false);
  if (!yearData || yearData.archivedCount < 1 || yearData.totalFestivals < 2) return null;
  var yd = yearData;
  var shareYear = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      await window._shareFestivalYearCard?.(yd);
    } catch {}
    setSharing(false);
  };
  return React.createElement(RecapCard, {
    kicker: `YOUR FESTIVAL YEAR · ${yd.year}`,
    paper: "#0a0618",
    accent: "#fff",
    mono: "rgba(247,237,224,0.5)"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 28,
      lineHeight: 1.05,
      color: "var(--ink)",
      letterSpacing: -0.3
    }
  }, yd.totalFestivals, " festivals. One", " ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--signal-ink)"
    }
  }, "year"), "."), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.2,
      color: "var(--text-3)",
      marginTop: 8
    }
  }, yd.totalSets, " SETS · ", yd.totalMoments, " MEMORIES", yd.totalMin > 0 ? ` · ${_fmtHrsMin(yd.totalMin).toUpperCase()} ON DANCEFLOORS` : ""), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 6,
      marginTop: 14
    }
  }, yd.festivals.map(f => React.createElement("div", {
    key: f.id,
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: "9px 12px",
      borderRadius: 12,
      background: "rgba(var(--ink-rgb),0.06)",
      border: "1px solid rgba(var(--ink-rgb),0.1)"
    }
  }, React.createElement("div", {
    style: {
      width: 34,
      height: 34,
      borderRadius: 10,
      flexShrink: 0,
      background: "linear-gradient(135deg, var(--ember), var(--signal))",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--on-signal)",
      fontWeight: 800,
      fontSize: 12
    }
  }, (f.brand || f.name || "?").slice(0, 2).toUpperCase()), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 15,
      lineHeight: 1.1,
      color: "var(--ink)",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis"
    }
  }, f.name), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 1,
      color: "var(--text-3)",
      marginTop: 2
    }
  }, f.sets, " SETS · ", f.moments, " MEMORIES", f.archived ? "" : " · LIVE"))))), yd.topArtists.length > 0 && React.createElement("div", {
    style: {
      marginTop: 12
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--text-3)",
      fontWeight: 700,
      marginBottom: 6
    }
  }, "YOUR ARTISTS OF THE YEAR"), React.createElement("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 6
    }
  }, yd.topArtists.slice(0, 3).map(a => React.createElement("span", {
    key: a.name,
    className: "mono",
    style: {
      padding: "4px 10px",
      borderRadius: 999,
      background: "rgba(var(--signal-rgb),0.15)",
      border: "1px solid rgba(var(--signal-rgb),0.3)",
      color: "var(--ink)",
      fontSize: 9,
      letterSpacing: 1,
      fontWeight: 700
    }
  }, "★ ", a.name.toUpperCase(), a.count > 1 ? ` ×${a.count}` : "")))), React.createElement("button", {
    onClick: shareYear,
    disabled: sharing,
    className: "mono",
    style: {
      width: "100%",
      marginTop: 14,
      padding: "13px",
      background: sharing ? "rgba(var(--signal-rgb),0.4)" : "linear-gradient(135deg, var(--signal), var(--signal))",
      color: "var(--ink)",
      border: "none",
      borderRadius: 12,
      cursor: sharing ? "wait" : "pointer",
      fontSize: 10,
      letterSpacing: 1.4,
      fontWeight: 700
    }
  }, sharing ? "⏳ RENDERING…" : "📤 SHARE YOUR YEAR"));
}
function FestivalArchiveList({
  archive
}) {
  if (!archive?.length) return null;
  var sorted = [...archive].sort((a, b) => (b.archivedAt || "").localeCompare(a.archivedAt || ""));
  return React.createElement("section", {
    style: {
      marginTop: 24
    }
  }, React.createElement("h3", {
    style: {
      margin: "0 0 4px",
      fontSize: 11,
      lineHeight: "14px",
      fontWeight: 600,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--text-2)"
    }
  }, "Past festivals · ", archive.length), sorted.map(f => {
    var entry = (window.FESTIVALS_REGISTRY || []).find(e => e.config.id === f.id) || null;
    return React.createElement("div", {
      key: f.id,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 12,
        minHeight: 72,
        padding: "8px 0",
        borderBottom: "1px solid var(--line)"
      }
    }, React.createElement(FestivalThumb, {
      entry: entry
    }), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      style: {
        fontSize: 17,
        lineHeight: "22px",
        fontWeight: 600
      }
    }, f.name || f.id), React.createElement("div", {
      style: {
        fontSize: 13,
        lineHeight: "18px",
        color: "var(--text-2)",
        fontVariantNumeric: "tabular-nums"
      }
    }, [f.dates, `${f.totalAttended || 0} caught`, `${f.totalMoments || 0} memories`].filter(Boolean).join(" · "))));
  }));
}
var MAG_MAX = 1.08,
  MAG_MIN = 0.92;
function MagnifyRail({
  cardWidth = 90,
  gap = 8,
  children
}) {
  var railRef = React.useRef(null);
  var reduce = React.useMemo(() => {
    try {
      return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }, []);
  var count = React.Children.count(children);
  React.useEffect(() => {
    var rail = railRef.current;
    if (!rail || reduce) return;
    var raf = 0;
    var paint = () => {
      raf = 0;
      var mid = rail.scrollLeft + rail.clientWidth / 2;
      for (var slot of rail.querySelectorAll("[data-mag-slot]")) {
        var d = Math.min(1, Math.abs(slot.offsetLeft + slot.offsetWidth / 2 - mid) / (slot.offsetWidth + gap));
        var k = 1 - d;
        slot.style.transform = `translateY(${(-4 * k).toFixed(2)}px) scale(${(MAG_MIN + (MAG_MAX - MAG_MIN) * k).toFixed(3)})`;
      }
    };
    var onScroll = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    paint();
    rail.addEventListener("scroll", onScroll, {
      passive: true
    });
    window.addEventListener("resize", onScroll);
    return () => {
      rail.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reduce, count, gap]);
  var centre = e => {
    try {
      e.currentTarget.scrollIntoView({
        inline: "center",
        block: "nearest",
        behavior: reduce ? "auto" : "smooth"
      });
    } catch {}
  };
  var spacer = React.createElement("div", {
    "aria-hidden": "true",
    style: {
      flex: `0 0 calc(50% - ${cardWidth / 2 + gap}px)`
    }
  });
  return React.createElement("div", {
    ref: railRef,
    className: "no-scrollbar",
    style: {
      position: "relative",
      display: "flex",
      gap,
      overflowX: "auto",
      marginBottom: 10,
      padding: "12px 0",
      scrollSnapType: "x mandatory",
      WebkitOverflowScrolling: "touch"
    }
  }, spacer, React.Children.map(children, c => React.createElement("div", {
    "data-mag-slot": "",
    tabIndex: 0,
    onFocus: centre,
    style: {
      flexShrink: 0,
      scrollSnapAlign: "center",
      transformOrigin: "50% 60%",
      willChange: reduce ? undefined : "transform"
    }
  }, c)), spacer);
}
function TiltCard({
  style,
  children
}) {
  var ref = React.useRef(null);
  var [t, setT] = React.useState(null);
  var reduce = React.useMemo(() => {
    try {
      return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }, []);
  var lean = e => {
    if (reduce) return;
    var r = ref.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    var px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    var py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    setT({
      rx: (0.5 - py) * 24,
      ry: (px - 0.5) * 24,
      gx: px * 100,
      gy: py * 100
    });
  };
  var settle = () => setT(null);
  return React.createElement("div", {
    style: {
      perspective: 520,
      flexShrink: 0
    }
  }, React.createElement("div", {
    ref: ref,
    "data-tilt-card": "",
    onPointerMove: lean,
    onPointerDown: lean,
    onPointerLeave: settle,
    onPointerUp: settle,
    onPointerCancel: settle,
    style: {
      ...style,
      position: "relative",
      overflow: "hidden",
      transform: t ? `rotateX(${t.rx.toFixed(2)}deg) rotateY(${t.ry.toFixed(2)}deg) scale(1.04)` : "none",
      transition: t ? "transform 70ms linear" : "transform 480ms cubic-bezier(.2,1.5,.4,1)",
      willChange: "transform"
    }
  }, children, React.createElement("div", {
    "aria-hidden": "true",
    style: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      pointerEvents: "none",
      borderRadius: "inherit",
      background: t ? `radial-gradient(circle at ${t.gx}% ${t.gy}%, rgba(var(--ink-rgb),0.5), rgba(var(--ink-rgb),0) 58%)` : "none",
      mixBlendMode: "soft-light",
      opacity: t ? 1 : 0,
      transition: "opacity 220ms"
    }
  })));
}
function HeroCards({
  state
}) {
  var artists = React.useMemo(() => {
    var attended = window.getAllAttended?.() || {};
    var seen = new Set();
    return Object.values(attended).flat().map(id => ARTISTS.find(a => a.id === id)).filter(a => a && !seen.has(a.id) && seen.add(a.id));
  }, []);
  var [page, setPage] = React.useState(0);
  var [cards, setCards] = React.useState({});
  var urls = React.useRef([]);
  React.useEffect(() => () => urls.current.forEach(u => {
    try {
      URL.revokeObjectURL(u);
    } catch {}
  }), []);
  React.useEffect(() => {
    var live = true;
    var want = [page, page + 1, page - 1].filter(i => i >= 0 && i < artists.length).map(i => artists[i]).filter(a => !cards[a.id]);
    (async () => {
      var _loop10 = async function (a) {
          var canvas = await _renderHeroCard(a).catch(() => null);
          if (!live || !canvas) return 0;
          var blob = await new Promise(r => canvas.toBlob(r, "image/png"));
          if (!live || !blob) return 0;
          var url = URL.createObjectURL(blob);
          urls.current.push(url);
          setCards(prev => ({
            ...prev,
            [a.id]: {
              url,
              canvas
            }
          }));
        },
        _ret4;
      for (var a of want) {
        _ret4 = await _loop10(a);
        if (_ret4 === 0) continue;
      }
    })();
    return () => {
      live = false;
    };
  }, [page, artists]);
  if (!artists.length) return null;
  var cur = artists[Math.min(page, artists.length - 1)];
  var ready = cards[cur.id];
  var fname = a => `plursky-${window.FESTIVAL_CONFIG?.id || "festival"}-${a.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.png`;
  var onScroll = e => {
    var el = e.currentTarget;
    var p = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
    if (p !== page) setPage(Math.max(0, Math.min(artists.length - 1, p)));
  };
  return React.createElement("section", {
    "aria-label": "Your set cards"
  }, React.createElement("h2", {
    style: {
      margin: 0,
      fontSize: 20,
      lineHeight: "25px",
      fontWeight: 600
    }
  }, "Your set cards"), React.createElement("p", {
    style: {
      margin: "4px 0 12px",
      fontSize: 15,
      lineHeight: "21px",
      color: "var(--text-2)"
    }
  }, artists.length, " ", artists.length === 1 ? "card" : "cards", ", one for every set you caught."), React.createElement("div", {
    onScroll: onScroll,
    className: "no-scrollbar",
    role: "group",
    "aria-roledescription": "carousel",
    "aria-label": "Set cards",
    style: {
      display: "flex",
      overflowX: "auto",
      scrollSnapType: "x mandatory",
      borderRadius: 16
    }
  }, artists.map((a, i) => React.createElement("div", {
    key: a.id,
    role: "group",
    "aria-roledescription": "slide",
    "aria-label": `${i + 1} of ${artists.length}: ${a.name}`,
    style: {
      flex: "0 0 100%",
      maxWidth: "100%",
      aspectRatio: "4 / 5",
      scrollSnapAlign: "center",
      borderRadius: 16,
      overflow: "hidden",
      background: "var(--paper-3)"
    }
  }, cards[a.id] && React.createElement("img", {
    src: cards[a.id].url,
    alt: `${a.name} set card`,
    "data-hero-preview": a.id,
    style: {
      width: "100%",
      height: "100%",
      display: "block"
    }
  })))), artists.length > 1 && (artists.length <= 12 ? React.createElement("div", {
    "aria-hidden": "true",
    style: {
      display: "flex",
      justifyContent: "center",
      gap: 6,
      padding: "12px 0 0"
    }
  }, artists.map((a, i) => React.createElement("span", {
    key: a.id,
    style: {
      width: 6,
      height: 6,
      borderRadius: 3,
      background: i === page ? "var(--signal)" : "var(--line-2)"
    }
  }))) : React.createElement("div", {
    style: {
      textAlign: "center",
      padding: "12px 0 0",
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)",
      fontVariantNumeric: "tabular-nums"
    }
  }, page + 1, " of ", artists.length)), React.createElement("div", {
    style: {
      marginTop: 16
    }
  }, React.createElement(PlusGate, {
    feature: "trading cards export"
  }, React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 8
    }
  }, React.createElement(FieldButton, {
    disabled: !ready,
    onClick: async () => {
      if (ready) await _shareCanvasAsImage(ready.canvas, {
        filename: fname(cur),
        title: cur.name
      });
    }
  }, "Share card"), React.createElement(FieldButton, {
    kind: "secondary",
    disabled: !ready,
    onClick: async () => {
      if (ready) await _saveCanvasImage(ready.canvas, {
        filename: fname(cur),
        title: cur.name
      });
    }
  }, "Save"), React.createElement("button", {
    onClick: async () => {
      try {
        await window._shareFestivalPassport?.(state);
      } catch {}
    },
    style: {
      ...fieldIconBtn,
      width: "100%",
      color: "var(--text-2)",
      fontSize: 15,
      fontWeight: 500
    }
  }, "Export full collection")))));
}
function _RecapVideoCard({
  recap,
  CFG
}) {
  var [vidTemplate, setVidTemplate] = React.useState("highlight");
  var [vidPlusOpen, setVidPlusOpen] = React.useState(false);
  var [vidFormat, setVidFormat] = React.useState("story");
  var [vidState, setVidState] = React.useState("idle");
  var [trackQuery, setTrackQuery] = React.useState("");
  var [trackResults, setTrackResults] = React.useState([]);
  var [selectedTrack, setSelectedTrack] = React.useState(null);
  var [previewAudio, setPreviewAudio] = React.useState(null);
  var [searching, setSearching] = React.useState(false);
  var searchTracks = async q => {
    if (!q || q.length < 2) {
      setTrackResults([]);
      return;
    }
    setSearching(true);
    try {
      var token = localStorage.getItem("spotify_token");
      if (token) {
        var res = await fetch(`https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=6`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        if (res.ok) {
          var d = await res.json();
          setTrackResults((d.tracks?.items || []).filter(t => t.preview_url).slice(0, 5));
        }
      } else {
        setTrackResults([]);
      }
    } catch {}
    setSearching(false);
  };
  var togglePreview = url => {
    if (previewAudio) {
      previewAudio.pause();
      setPreviewAudio(null);
    }
    if (previewAudio?.src === url) return;
    var a = new Audio(url);
    a.play().catch(() => {});
    setPreviewAudio(a);
  };
  return React.createElement(RecapCard, {
    kicker: "RECAP VIDEO",
    paper: "#1a120d",
    accent: "#fff"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 28,
      lineHeight: 1.05,
      color: "var(--ink)",
      letterSpacing: -0.3
    }
  }, "Turn your memories into a", " ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--signal-ink)"
    }
  }, "video"), "."), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      marginTop: 12
    }
  }, ["highlight", "diary", "ditl"].map(t => {
    var locked = t !== "highlight" && !_isPlusSub();
    return React.createElement("button", {
      key: t,
      onClick: () => locked ? setVidPlusOpen(true) : setVidTemplate(t),
      className: "mono",
      style: {
        padding: "5px 10px",
        borderRadius: 999,
        cursor: "pointer",
        border: "none",
        background: vidTemplate === t ? "var(--signal)" : "rgba(var(--ink-rgb),0.1)",
        color: vidTemplate === t ? "var(--ink)" : locked ? "rgba(var(--ink-rgb),0.25)" : "rgba(var(--ink-rgb),0.5)",
        fontSize: 9,
        letterSpacing: 1.2,
        fontWeight: 700,
        opacity: locked ? 0.6 : 1
      }
    }, t === "highlight" ? "HIGHLIGHT REEL" : t === "diary" ? "🔒 FESTIVAL DIARY" : "🔒 DAY IN THE LIFE", locked ? "" : "");
  })), vidPlusOpen && React.createElement(PlusSheet, {
    feature: typeof vidPlusOpen === "string" ? vidPlusOpen : "premium video styles",
    onClose: () => setVidPlusOpen(false)
  }), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      color: "var(--text-3)",
      marginTop: 8,
      letterSpacing: 1
    }
  }, vidTemplate === "highlight" ? "Fast cuts synced to the beat — your best moments, drop by drop." : vidTemplate === "diary" ? "Slow, cinematic. Your weekend told as a story." : "Morning to sunrise — one continuous timeline."), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      marginTop: 12,
      alignItems: "center"
    }
  }, [["story", "STORY 9:16"], ["feed", "FEED 4:5"]].map(([f, label]) => React.createElement("button", {
    key: f,
    onClick: () => setVidFormat(f),
    className: "mono",
    style: {
      padding: "5px 10px",
      borderRadius: 999,
      cursor: "pointer",
      border: vidFormat === f ? "1px solid var(--signal)" : "1px solid rgba(var(--ink-rgb),0.15)",
      background: vidFormat === f ? "rgba(var(--signal-rgb),0.35)" : "transparent",
      color: vidFormat === f ? "var(--ink)" : "rgba(var(--ink-rgb),0.5)",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, label)), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 8,
      color: "var(--text-3)",
      letterSpacing: 1
    }
  }, vidFormat === "story" ? "FOR IG STORIES · TIKTOK" : "FOR THE FEED")), React.createElement("div", {
    style: {
      marginTop: 14
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--text-3)",
      marginBottom: 6
    }
  }, selectedTrack ? "SOUNDTRACK" : _isPlusSub() ? "PICK A SONG (OPTIONAL)" : "🔒 CUSTOM SOUNDTRACK · PLURSKY+"), !_isPlusSub() && !selectedTrack ? React.createElement("button", {
    "data-plus-soundtrack": true,
    onClick: () => setVidPlusOpen("custom soundtrack"),
    className: "mono",
    style: {
      display: "block",
      width: "100%",
      minHeight: 44,
      padding: "8px 12px",
      borderRadius: 10,
      background: "rgba(var(--ink-rgb),0.04)",
      border: "1px solid rgba(var(--ink-rgb),0.08)",
      color: "var(--text-2)",
      fontSize: 10,
      textAlign: "center",
      cursor: "pointer",
      fontFamily: "inherit"
    }
  }, "Pick your own soundtrack with Plursky+ ›") : selectedTrack ? React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: "8px 10px",
      borderRadius: 10,
      background: "rgba(var(--signal-rgb),0.2)"
    }
  }, selectedTrack.album?.images?.[0]?.url && React.createElement("img", {
    src: selectedTrack.album.images[0].url,
    alt: "",
    style: {
      width: 32,
      height: 32,
      borderRadius: 6
    }
  }), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--ink)",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis"
    }
  }, selectedTrack.name), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      color: "var(--text-3)"
    }
  }, selectedTrack.artists?.[0]?.name)), React.createElement("button", {
    onClick: () => {
      setSelectedTrack(null);
      if (previewAudio) {
        previewAudio.pause();
        setPreviewAudio(null);
      }
    },
    "aria-label": "Remove song",
    className: "mono",
    style: {
      background: "none",
      border: "none",
      color: "var(--text-3)",
      cursor: "pointer",
      fontSize: 14,
      padding: "4px"
    }
  }, "×")) : !localStorage.getItem("spotify_token") ? React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--text-3)"
    }
  }, "SONG SEARCH IS OFF FOR NOW") : React.createElement(React.Fragment, null, React.createElement("input", {
    type: "text",
    value: trackQuery,
    onChange: e => {
      setTrackQuery(e.target.value);
      searchTracks(e.target.value);
    },
    placeholder: "Search for a song…",
    style: {
      width: "100%",
      padding: "8px 12px",
      borderRadius: 10,
      background: "rgba(var(--ink-rgb),0.08)",
      border: "1px solid rgba(var(--ink-rgb),0.1)",
      color: "var(--ink)",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      outline: "none"
    }
  }), trackResults.length > 0 && React.createElement("div", {
    style: {
      marginTop: 6,
      display: "flex",
      flexDirection: "column",
      gap: 4
    }
  }, trackResults.map((tr, i) => React.createElement("button", {
    key: i,
    onClick: () => {
      setSelectedTrack(tr);
      setTrackResults([]);
      setTrackQuery("");
      togglePreview(tr.preview_url);
    },
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      padding: "6px 8px",
      borderRadius: 8,
      background: "rgba(var(--ink-rgb),0.05)",
      border: "none",
      cursor: "pointer",
      textAlign: "left",
      width: "100%"
    }
  }, tr.album?.images?.[0]?.url && React.createElement("img", {
    src: tr.album.images[0].url,
    alt: "",
    style: {
      width: 28,
      height: 28,
      borderRadius: 4
    }
  }), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--ink)",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis"
    }
  }, tr.name), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8,
      color: "var(--text-3)"
    }
  }, tr.artists?.[0]?.name)), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8,
      color: "var(--signal-ink)"
    }
  }, "▶")))), searching && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      color: "var(--text-3)",
      marginTop: 4
    }
  }, "Searching…"))), React.createElement("button", {
    disabled: vidState === "rendering",
    onClick: async () => {
      if (previewAudio) {
        previewAudio.pause();
        setPreviewAudio(null);
      }
      setVidState("rendering");
      var all = [];
      try {
        var raw = JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}");
        for (var n of Object.keys(raw)) for (var m of raw[n] || []) all.push(m);
      } catch {}
      var audioUrl = selectedTrack?.preview_url || null;
      if (!audioUrl) {
        try {
          var mine = (window._collectMomentSongs?.() || [])[0];
          if (mine) {
            var r = await fetchPreviewUrl(`${mine.artist} ${mine.title}`.trim());
            audioUrl = r?.url;
          }
        } catch {}
      }
      if (!audioUrl && recap.topByPop?.name) {
        try {
          var _r3 = await fetchPreviewUrl(recap.topByPop.name);
          audioUrl = _r3?.url;
        } catch {}
      }
      await window._shareRecapVideo?.({
        moments: all,
        audioUrl,
        template: vidTemplate,
        format: vidFormat,
        recap,
        title: "My Weekend",
        subtitle: `${(CFG.shortName || "FESTIVAL").toUpperCase()} · ${CFG.dates || ""}`,
        accent: "#6D28D9"
      });
      setVidState("idle");
    },
    className: "mono",
    style: {
      width: "100%",
      marginTop: 14,
      padding: "13px",
      background: vidState === "rendering" ? "rgba(var(--signal-rgb),0.4)" : "linear-gradient(135deg, var(--signal), var(--signal))",
      color: "var(--ink)",
      border: "none",
      borderRadius: 12,
      cursor: vidState === "rendering" ? "wait" : "pointer",
      fontSize: 10,
      letterSpacing: 1.4,
      fontWeight: 700
    }
  }, vidState === "rendering" ? "RENDERING…" : "CREATE RECAP VIDEO"));
}
function RecapStart({
  state,
  setState,
  onDone
}) {
  var nights = caughtSetsAsk(state.saved);
  var [count, setCount] = React.useState(() => getAttendedCount());
  React.useEffect(() => {
    var refresh = () => setCount(getAttendedCount());
    window.addEventListener("plursky-attended-change", refresh);
    return () => window.removeEventListener("plursky-attended-change", refresh);
  }, []);
  if (!nights.length) {
    return React.createElement("div", {
      className: "mem-first recap-first",
      "data-recap-empty": true
    }, React.createElement("h2", null, "Your recap starts here"), React.createElement("p", null, "Save the acts you want to see. After they play, mark the ones you caught here and your recap fills in."), React.createElement(FieldButton, {
      "data-recap-lineup": true,
      onClick: () => setState(s => ({
        ...s,
        tab: "lineup",
        artist: null,
        _navStack: []
      }))
    }, "Open the lineup"));
  }
  return React.createElement("div", {
    "data-recap-start": true,
    style: {
      padding: "12px 0 24px"
    }
  }, React.createElement("h2", {
    className: "duo-headline",
    style: {
      margin: "0 0 4px"
    }
  }, "Which sets did you see?"), React.createElement("p", {
    className: "duo-body-s duo-ink2",
    style: {
      margin: 0
    }
  }, "Tap each one. No photos needed."), nights.map(d => React.createElement("section", {
    key: d.n,
    style: {
      marginTop: 16
    }
  }, React.createElement("h3", {
    className: "duo-body-s",
    style: {
      margin: 0,
      fontWeight: 650
    }
  }, FESTIVAL_CONFIG.dayDates?.[d.n]?.name || `Day ${d.n}`), React.createElement(AttendanceReview, {
    night: d.n,
    savedNightArtists: d.sets
  }))), count > 0 && React.createElement("div", {
    style: {
      marginTop: 16
    }
  }, React.createElement(FieldButton, {
    "data-recap-see": true,
    onClick: onDone
  }, "See my recap")));
}
function RecapScreen({
  state,
  setState
}) {
  var recap = React.useMemo(() => _computeRecap(state), [state]);
  var yearData = React.useMemo(() => {
    try {
      return _computeFestivalYear();
    } catch {
      return null;
    }
  }, [state]);
  var CFG = window.FESTIVAL_CONFIG || {};
  var fmt12 = window.fmt12 || (t => t);
  var [wrappedOpen, setWrappedOpen] = React.useState(false);
  var [extrasPlusOpen, setExtrasPlusOpen] = React.useState(false);
  var [accentPlusOpen, setAccentPlusOpen] = React.useState(false);
  var [archivePlusOpen, setArchivePlusOpen] = React.useState(false);
  var back = () => window._popNav ? window._popNav() : setState(s => ({
    ...s,
    tab: "me"
  }));
  React.useEffect(() => {
    if (recap.setsCount > 0 || recap.momentsCount > 0) {
      _maybeAutoRatingPromptOnRecap();
      _archiveRecap(CFG.id, recap);
    }
  }, []);
  var heroPhotoUrl = useMomentPhoto(recap.heroPhotoMoment?.photoId);
  var heroArt = festivalPhotoFor(String(CFG.id || "").replace(/-\d{4}$/, ""), +String(CFG.id || "").slice(-4) || null)?.src || null;
  var [crewStats, setCrewStats] = React.useState(null);
  React.useEffect(() => {
    var cancelled = false;
    try {
      var code = localStorage.getItem("plursky_group_code");
      if (!code || typeof window.sbCrewFetchMessages !== "function") return;
      window.sbCrewFetchMessages(code, 100).then(rows => {
        if (cancelled) return;
        if (!rows?.length) {
          setCrewStats({
            total: 0,
            code
          });
          return;
        }
        var counts = {};
        rows.forEach(r => {
          var name = r.sender_name || "Friend";
          counts[name] = (counts[name] || 0) + 1;
        });
        var top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
        setCrewStats({
          total: rows.length,
          uniqueSenders: Object.keys(counts).length,
          topSender: top ? {
            name: top[0],
            count: top[1]
          } : null,
          code
        });
      }).catch(() => {});
    } catch {}
    return () => {
      cancelled = true;
    };
  }, []);
  var headFaces = (recap.headlinerNames || []).filter(n => getPermanentArtistImage(n));
  var headRest = (recap.headlinerNames || []).filter(n => !headFaces.includes(n));
  if (recap.setsCount === 0 && recap.momentsCount === 0) {
    var archive = typeof _readArchive === "function" ? _readArchive() : {};
    var archived = Object.values(archive).filter(f => f.id !== CFG.id);
    return React.createElement(ScreenFrame, {
      bg: "var(--paper)"
    }, React.createElement("div", {
      style: {
        padding: "8px 20px",
        display: "flex",
        alignItems: "center",
        gap: 10
      }
    }, React.createElement("button", {
      onClick: back,
      "aria-label": "Back",
      style: {
        background: "transparent",
        border: "none",
        padding: 0,
        cursor: "pointer",
        fontSize: 22,
        color: "var(--ink)",
        lineHeight: 1,
        width: 44,
        height: 44,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0
      }
    }, "←"), React.createElement(TopBar, {
      title: "Recap",
      sub: CFG.shortName?.toUpperCase(),
      tight: true
    })), React.createElement(ScrollBody, {
      style: {
        padding: "10px 20px 94px"
      }
    }, React.createElement(RecapStart, {
      state: state,
      setState: setState,
      onDone: () => {
        _archiveRecap(CFG.id, _computeRecap(state));
        setState(s => ({
          ...s
        }));
      }
    }), React.createElement(FestivalYearCard, {
      yearData: yearData
    }), archived.length > 0 && React.createElement(FestivalArchiveList, {
      archive: archived
    })));
  }
  return React.createElement(ScreenFrame, {
    bg: "var(--paper)"
  }, React.createElement("div", {
    style: {
      padding: "8px 20px",
      display: "flex",
      alignItems: "center",
      gap: 10,
      background: "var(--paper)"
    }
  }, React.createElement("button", {
    onClick: back,
    "aria-label": "Back",
    style: {
      background: "transparent",
      border: "none",
      padding: 0,
      cursor: "pointer",
      fontSize: 22,
      color: "var(--ink)",
      lineHeight: 1,
      width: 44,
      height: 44,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0
    }
  }, "←"), React.createElement(TopBar, {
    title: "Recap",
    sub: (CFG.shortName || "Festival").toUpperCase() + " · YOUR WEEKEND",
    tight: true
  })), React.createElement(ScrollBody, {
    style: {
      padding: "14px 16px 94px"
    }
  }, React.createElement("div", {
    style: {
      borderRadius: 22,
      padding: "26px 22px",
      marginBottom: 14,
      background: heroPhotoUrl ? `linear-gradient(155deg, rgba(var(--shade-rgb),0.72) 0%, rgba(var(--shade-rgb),0.45) 55%, rgba(var(--signal-rgb),0.35) 130%), url(${heroPhotoUrl}) center/cover` : heroArt ? `linear-gradient(180deg, rgba(10,10,10,0.5) 0%, rgba(10,10,10,0.72) 45%, rgba(10,10,10,0.88) 100%), url(${heroArt}) center/cover var(--media-ground)` : "linear-gradient(155deg, var(--media-ground) 0%, var(--media-ground) 55%, rgba(var(--signal-rgb),0.5) 130%)",
      color: "var(--media-ink)",
      position: "relative",
      overflow: "hidden"
    }
  }, React.createElement("button", {
    onClick: async () => {
      await _shareRecapCard(recap);
    },
    "aria-label": "Share recap",
    style: {
      position: "absolute",
      top: 16,
      right: 16,
      padding: "7px 12px",
      borderRadius: 999,
      background: "var(--media-badge)",
      color: "var(--media-ink)",
      border: "1px solid var(--media-ink-2)",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.3,
      fontWeight: 700,
      backdropFilter: "blur(8px)"
    }
  }, "↗ SHARE"), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "flex-start"
    }
  }, React.createElement("div", {
    "data-recap-kicker": true,
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.6,
      color: "var(--media-ink-2)",
      fontWeight: 700,
      marginBottom: 10
    }
  }, "YOUR ", _festivalYearKicker(CFG))), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 42,
      lineHeight: 0.95,
      letterSpacing: -0.5,
      marginBottom: 18
    }
  }, "That was ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--media-flare)"
    }
  }, "your"), " weekend."), React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "1fr 1fr",
      gap: 14
    }
  }, React.createElement("div", null, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 36,
      lineHeight: 1
    }
  }, recap.setsCount), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      fontWeight: 700,
      color: "var(--media-ink-2)",
      marginTop: 3
    }
  }, "SETS CAUGHT")), recap.totalMin > 0 && React.createElement("div", null, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 36,
      lineHeight: 1
    }
  }, _fmtHrsMin(recap.totalMin)), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      fontWeight: 700,
      color: "var(--media-ink-2)",
      marginTop: 3
    }
  }, "ON DANCEFLOORS")), React.createElement("div", null, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 36,
      lineHeight: 1
    }
  }, recap.nights), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      fontWeight: 700,
      color: "var(--media-ink-2)",
      marginTop: 3
    }
  }, "NIGHTS")), React.createElement("div", null, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 36,
      lineHeight: 1
    }
  }, recap.headlinersCaught), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      fontWeight: 700,
      color: "var(--media-ink-2)",
      marginTop: 3
    }
  }, "HEADLINERS"))), recap.tracked && recap.tracked.full + recap.tracked.partial > 0 && React.createElement("div", {
    "data-recap-set-track": true,
    style: {
      fontSize: 14,
      lineHeight: 1.43,
      color: "var(--media-ink-2)",
      marginTop: 14
    }
  }, "Set tracking timed ", [recap.tracked.full ? `${recap.tracked.full} full set${recap.tracked.full === 1 ? "" : "s"}` : "", recap.tracked.partial ? `${recap.tracked.partial} part set${recap.tracked.partial === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and "), ", while Plursky was open.")), recap.setsCount > 0 && React.createElement("button", {
    onClick: () => setWrappedOpen(true),
    style: {
      width: "100%",
      padding: "16px 20px",
      marginBottom: 14,
      borderRadius: 16,
      border: "none",
      cursor: "pointer",
      background: "var(--signal)",
      color: "var(--on-signal)",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between"
    }
  }, React.createElement("div", {
    style: {
      textAlign: "left"
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 20,
      lineHeight: 1.1
    }
  }, "Your ", React.createElement("em", null, "Wrapped")), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 1.4,
      color: "var(--on-signal)",
      marginTop: 3,
      fontWeight: 700
    }
  }, "SWIPE THROUGH YOUR FESTIVAL STORY")), React.createElement("span", {
    style: {
      fontSize: 22
    }
  }, "→")), (() => {
    var soundtrack = _aggregateSoundtrack(_readMoments());
    if (!soundtrack.length) return null;
    return React.createElement(RecapCard, {
      kicker: "YOUR SOUNDTRACK"
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 28,
        lineHeight: 1.1,
        letterSpacing: -0.4,
        marginBottom: 10
      }
    }, React.createElement("span", {
      style: {
        color: "var(--spotify)"
      }
    }, soundtrack.length), " songs were playing when you took photos"), React.createElement("div", {
      style: {
        marginTop: 8
      }
    }, soundtrack.slice(0, 5).map((s, i) => React.createElement("div", {
      key: i,
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "7px 0",
        borderBottom: i < Math.min(soundtrack.length, 5) - 1 ? "1px solid var(--line)" : "none"
      }
    }, React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        fontWeight: 700,
        letterSpacing: 0.6,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap"
      }
    }, i + 1, ". ", s.song), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8,
        color: "var(--muted)",
        letterSpacing: 0.8,
        marginTop: 1
      }
    }, [...s.artists].join(", "))), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 0.8,
        color: "var(--spotify)",
        fontWeight: 700,
        flexShrink: 0,
        marginLeft: 8
      }
    }, s.count, " ", s.count === 1 ? "PHOTO" : "PHOTOS")))), soundtrack.length > 0 && React.createElement("button", {
      onClick: () => {
        var q = soundtrack.slice(0, 10).map(s => s.song).join(" ");
        window.open(`https://open.spotify.com/search/${encodeURIComponent(q)}`, "_blank");
      },
      style: {
        marginTop: 12,
        width: "100%",
        padding: "10px 16px",
        borderRadius: 20,
        border: "none",
        cursor: "pointer",
        background: "var(--spotify)",
        color: "var(--on-spotify)",
        fontWeight: 700,
        fontSize: 10,
        letterSpacing: 1,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6
      }
    }, React.createElement("span", {
      style: {
        fontSize: 14
      }
    }, "♫"), " FIND ON SPOTIFY"));
  })(), React.createElement("div", {
    className: "vx-pairs"
  }, recap.topStage && React.createElement(RecapCard, {
    half: true,
    kicker: "YOUR HEADQUARTERS"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 21,
      lineHeight: 1.14,
      letterSpacing: -0.4,
      marginBottom: 8
    }
  }, "You lived at ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--signal-ink)"
    }
  }, recap.topStage.name)), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1,
      color: "var(--muted)",
      marginTop: 6,
      fontWeight: 600
    }
  }, _fmtHrsMin(recap.topStageMin), " of your weekend was right here")), recap.busiestNightCount > 0 && React.createElement(RecapCard, {
    half: true,
    kicker: "BUSIEST NIGHT"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 21,
      lineHeight: 1.14,
      letterSpacing: -0.4
    }
  }, React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--ember-ink)"
    }
  }, recap.busiestNightLabel), " was your peak —", " ", recap.busiestNightCount, " ", recap.busiestNightCount === 1 ? "set" : "sets", " in one night.")), recap.topGenre && React.createElement(RecapCard, {
    half: true,
    kicker: "THE SOUND OF YOUR WEEKEND",
    paper: "var(--paper)"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 21,
      lineHeight: 1.14,
      letterSpacing: -0.4
    }
  }, "You went deep on", " ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--horizon)"
    }
  }, recap.topGenre), ".")), recap.firstSet && recap.lastSet && React.createElement(RecapCard, {
    kicker: "BOOKENDS"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 20,
      lineHeight: 1.15,
      marginBottom: 14,
      display: "flex",
      alignItems: "center",
      gap: 14
    }
  }, React.createElement(DuoAvatar, {
    name: recap.firstSet.name,
    size: 60
  }), React.createElement("span", {
    style: {
      minWidth: 0
    }
  }, "You opened with ", React.createElement("span", {
    style: {
      color: "var(--ember-ink)"
    }
  }, recap.firstSet.name), React.createElement("span", {
    style: {
      color: "var(--muted)",
      fontSize: 16
    }
  }, " · ", fmt12(recap.firstSet.start)))), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 20,
      lineHeight: 1.15,
      display: "flex",
      alignItems: "center",
      gap: 14
    }
  }, React.createElement(DuoAvatar, {
    name: recap.lastSet.name,
    size: 60
  }), React.createElement("span", {
    style: {
      minWidth: 0
    }
  }, "and closed with ", React.createElement("span", {
    style: {
      color: "var(--ember-ink)"
    }
  }, recap.lastSet.name), React.createElement("span", {
    style: {
      color: "var(--muted)",
      fontSize: 16
    }
  }, " · ", fmt12(recap.lastSet.start))))), recap.sunriseSetsCount > 0 && React.createElement(RecapCard, {
    half: true,
    kicker: "STAYED UP"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 21,
      lineHeight: 1.14,
      letterSpacing: -0.4
    }
  }, recap.sunriseSetsCount === 1 ? "One sunrise set" : `${recap.sunriseSetsCount} sunrise sets`, ".", " ", React.createElement("span", {
    style: {
      color: "var(--flare)",
      fontStyle: "italic"
    }
  }, "Respect."))), recap.hiddenGem && React.createElement(RecapCard, {
    half: true,
    kicker: "HIDDEN GEM",
    paper: "var(--paper)"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 21,
      lineHeight: 1.14,
      letterSpacing: -0.3
    }
  }, "Most under-the-radar artist you saw:", " ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--horizon)"
    }
  }, recap.hiddenGem.name), "."), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1,
      color: "var(--muted)",
      marginTop: 10,
      fontWeight: 600
    }
  }, "SPOTIFY POPULARITY ", recap.hiddenGem._pop, " / 100")), recap.stagesVisitedCount > 0 && React.createElement(RecapCard, {
    kicker: `STAGES VISITED · ${recap.stagesVisitedCount} OF ${(window.STAGES || []).length}`
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 28,
      lineHeight: 1.05,
      letterSpacing: -0.3,
      marginBottom: 10
    }
  }, recap.stagesVisitedCount === (window.STAGES || []).length ? React.createElement(React.Fragment, null, "Every ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--ember-ink)"
    }
  }, "stage"), ". Completionist.") : React.createElement(React.Fragment, null, "You set foot at ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--ember-ink)"
    }
  }, recap.stagesVisitedCount), " of ", (window.STAGES || []).length, " stages.")), React.createElement("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 5,
      marginTop: 8
    }
  }, recap.stagesVisitedNames.map(name => React.createElement("span", {
    key: name,
    className: "mono",
    style: {
      padding: "4px 9px",
      borderRadius: 999,
      background: "var(--paper)",
      border: "1px solid var(--line-2)",
      color: "var(--ink)",
      fontSize: 9,
      letterSpacing: 1.1,
      fontWeight: 700
    }
  }, name.toUpperCase())))), recap.walkingMinutesHi > 0 && React.createElement(RecapCard, {
    half: true,
    kicker: "DISTANCE COVERED"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 21,
      lineHeight: 1.14,
      letterSpacing: -0.3
    }
  }, "You walked roughly", " ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--horizon)"
    }
  }, recap.walkingMetersHi >= 1000 ? `${(recap.walkingMetersLo / 1000).toFixed(1)}–${(recap.walkingMetersHi / 1000).toFixed(1)} km` : `${recap.walkingMetersLo}–${recap.walkingMetersHi} m`), " ", "between stages."), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1,
      color: "var(--muted)",
      marginTop: 10,
      fontWeight: 600
    }
  }, "~", recap.walkingMinutesLo, "–", recap.walkingMinutesHi, " MIN WALKING TOTAL"))), recap.b2bCount > 0 && React.createElement(RecapCard, {
    kicker: `B2B SETS · ${recap.b2bCount}`
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 28,
      lineHeight: 1.05,
      letterSpacing: -0.3,
      marginBottom: 8
    }
  }, "You caught ", recap.b2bCount === 1 ? "a" : recap.b2bCount, " ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--ember-ink)"
    }
  }, "back-to-back"), " collab", recap.b2bCount === 1 ? "" : "s", "."), React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--muted)",
      lineHeight: 1.45
    }
  }, recap.b2bNames.join(" · "))), recap.headlinersCaught > 0 && React.createElement(RecapCard, {
    kicker: `HEADLINERS CAUGHT · ${recap.headlinersCaught}`
  }, headFaces.length > 0 && React.createElement("div", {
    className: "vx-grid3",
    "data-recap-headliners": true,
    style: {
      marginBottom: headRest.length ? 12 : 0
    }
  }, headFaces.map(n => React.createElement(VxFaceTile, {
    key: n,
    name: n,
    onClick: () => {
      var a = ARTISTS.find(x => x.name === n);
      if (a) setState(s => ({
        ...s,
        artist: a.id
      }));
    }
  }))), React.createElement("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 4
    }
  }, headRest.map(n => React.createElement("span", {
    key: n,
    className: "mono",
    style: {
      padding: "6px 11px",
      borderRadius: 999,
      background: "var(--ink)",
      color: "var(--paper)",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "★ ", n.toUpperCase())))), recap.momentsCount > 0 && React.createElement(RecapCard, {
    kicker: "MEMORIES",
    paper: "var(--paper)"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 32,
      lineHeight: 1.0,
      letterSpacing: -0.4
    }
  }, React.createElement("span", {
    style: {
      color: "var(--ember-ink)"
    }
  }, recap.momentsCount), " ", recap.momentsCount === 1 ? "moment" : "moments", " captured."), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1,
      color: "var(--muted)",
      marginTop: 10,
      fontWeight: 600
    }
  }, recap.photosCount, " PHOTO", recap.photosCount === 1 ? "" : "S", recap.videosCount > 0 ? ` · ${recap.videosCount} VIDEO${recap.videosCount === 1 ? "" : "S"}` : ""), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      marginTop: 14,
      flexWrap: "wrap"
    }
  }, React.createElement("button", {
    onClick: () => setState(s => ({
      ...s,
      tab: "memories"
    })),
    style: {
      padding: "8px 14px",
      borderRadius: 999,
      background: "var(--ink)",
      color: "var(--paper)",
      border: "none",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 700,
      cursor: "pointer"
    }
  }, "OPEN MEMORIES →"), React.createElement("button", {
    onClick: async () => {
      var all = [];
      try {
        var raw = JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}");
        for (var n of Object.keys(raw)) {
          for (var m of raw[n] || []) all.push(m);
        }
      } catch {}
      await window._shareWeekendCollage?.(all);
    },
    style: {
      padding: "8px 14px",
      borderRadius: 999,
      background: "var(--ember)",
      color: "var(--on-ember)",
      border: "none",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 700,
      cursor: "pointer"
    }
  }, "SHARE WEEKEND"), React.createElement("button", {
    onClick: async () => {
      var all = [];
      try {
        var raw = JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}");
        for (var n of Object.keys(raw)) {
          for (var m of raw[n] || []) all.push(m);
        }
      } catch {}
      await window._shareWeekendCollage?.(all, "gif");
    },
    style: {
      padding: "8px 14px",
      borderRadius: 999,
      background: "var(--signal)",
      color: "var(--on-signal)",
      border: "none",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 700,
      cursor: "pointer"
    }
  }, "GIF"))), recap.momentsCount >= 3 && React.createElement(_RecapVideoCard, {
    recap: recap,
    CFG: CFG
  }), recap.genreBreakdown?.length > 0 && React.createElement(RecapCard, {
    kicker: "YOUR GENRE MIX",
    paper: "var(--paper)"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 24,
      lineHeight: 1.05,
      letterSpacing: -0.3,
      marginBottom: 12
    }
  }, "Your festival was ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--ember-ink)"
    }
  }, recap.genreBreakdown[0]?.genre || "eclectic"), "."), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 6
    }
  }, recap.genreBreakdown.map(({
    genre,
    count
  }, i) => {
    var maxCount = recap.genreBreakdown[0]?.count || 1;
    return React.createElement("div", {
      key: genre,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 10
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1,
        color: "var(--muted)",
        width: 120,
        textAlign: "right",
        flexShrink: 0,
        fontWeight: 600
      }
    }, genre.toUpperCase()), React.createElement("div", {
      style: {
        flex: 1,
        height: 18,
        borderRadius: 9,
        background: "var(--paper-2)",
        overflow: "hidden"
      }
    }, React.createElement("div", {
      style: {
        width: `${Math.max(8, Math.round(count / maxCount * 100))}%`,
        height: "100%",
        borderRadius: 9,
        background: i === 0 ? "var(--ember)" : i === 1 ? "var(--signal)" : "var(--line-2)",
        transition: "width .3s"
      }
    })), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 10,
        fontWeight: 700,
        color: "var(--ink)",
        width: 20,
        textAlign: "right"
      }
    }, count));
  }))), recap.vibeScore != null && React.createElement(RecapCard, {
    kicker: "FESTIVAL VIBE",
    paper: "var(--paper)"
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 20
    }
  }, React.createElement("div", {
    style: {
      position: "relative",
      width: 80,
      height: 80,
      flexShrink: 0
    }
  }, React.createElement("svg", {
    width: "80",
    height: "80",
    viewBox: "0 0 80 80"
  }, React.createElement("circle", {
    cx: "40",
    cy: "40",
    r: "34",
    fill: "none",
    stroke: "var(--line)",
    strokeWidth: "6"
  }), React.createElement("circle", {
    cx: "40",
    cy: "40",
    r: "34",
    fill: "none",
    stroke: recap.vibeScore >= 70 ? "var(--ember)" : recap.vibeScore >= 40 ? "var(--signal)" : "var(--success)",
    strokeWidth: "6",
    strokeDasharray: `${recap.vibeScore * 2.136} 213.6`,
    strokeLinecap: "round",
    transform: "rotate(-90 40 40)"
  })), React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 18,
      fontWeight: 700
    }
  }, recap.vibeScore))), React.createElement("div", null, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 24,
      lineHeight: 1.1
    }
  }, recap.vibeScore >= 80 ? "Peak energy." : recap.vibeScore >= 60 ? "High octane." : recap.vibeScore >= 40 ? "Balanced vibe." : "Laid back."), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      color: "var(--muted)",
      marginTop: 4,
      letterSpacing: 1
    }
  }, recap.vibeScore >= 70 ? "YOU CHASED THE DROPS ALL WEEKEND" : recap.vibeScore >= 40 ? "MIX OF ENERGY + CHILL" : "YOU FOUND THE QUIET CORNERS")))), (() => {
    var discoveries = [];
    try {
      var raw = localStorage.getItem("spotify_matched_v1");
      var spotifyArtists = JSON.parse(localStorage.getItem("spotify_top_artists_v1") || "null");
      var matched = raw ? JSON.parse(raw) : [];
      if (spotifyArtists?.length) discoveries = getDiscoveries(spotifyArtists, matched, state.saved, 5);
    } catch {}
    if (!discoveries.length) return null;
    var freeLimit = 2;
    var showAll = _isPlusSub();
    var visible = showAll ? discoveries : discoveries.slice(0, freeLimit);
    return React.createElement(RecapCard, {
      kicker: "HIDDEN GEMS — AI PICKS FOR YOU",
      paper: "var(--night)",
      accent: "#fff"
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 22,
        lineHeight: 1.1,
        color: "var(--ink)",
        marginBottom: 12
      }
    }, "Artists you'd ", React.createElement("em", {
      style: {
        color: "var(--signal-ink)"
      }
    }, "love")), React.createElement("div", {
      style: {
        display: "flex",
        flexDirection: "column",
        gap: 8
      }
    }, visible.map((a, i) => {
      var stage = STAGES.find(s => s.id === a.stage);
      var isSaved = (state.saved || []).includes(a.id);
      return React.createElement("div", {
        key: a.id,
        style: {
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 12px",
          borderRadius: 10,
          background: "rgba(var(--ink-rgb),0.06)",
          border: "1px solid rgba(var(--ink-rgb),0.08)"
        }
      }, React.createElement("div", {
        style: {
          width: 28,
          height: 28,
          borderRadius: "50%",
          flexShrink: 0,
          background: "var(--signal)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 12,
          color: "var(--on-signal)",
          fontWeight: 700
        }
      }, i + 1), React.createElement("div", {
        style: {
          flex: 1,
          minWidth: 0
        }
      }, React.createElement("div", {
        style: {
          fontSize: 13,
          fontWeight: 600,
          color: "var(--ink)",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis"
        }
      }, a.name), React.createElement("div", {
        className: "mono",
        style: {
          fontSize: 8,
          letterSpacing: 1,
          color: "var(--text-3)",
          marginTop: 2
        }
      }, a._reason || stage?.name || "", " · ", FESTIVAL_CONFIG.dayDates?.[a.day]?.short || "", " ", window.fmt12?.(a.start) || a.start)), React.createElement("button", {
        onClick: () => {
          if (isSaved) return;
          setState(s => ({
            ...s,
            saved: [...new Set([...s.saved, a.id])]
          }));
          try {
            window.plurskyHaptic?.("LIGHT");
          } catch {}
        },
        className: "mono",
        style: {
          padding: "5px 10px",
          borderRadius: 999,
          flexShrink: 0,
          background: isSaved ? "rgba(var(--signal-rgb),0.3)" : "rgba(var(--signal-rgb),0.2)",
          border: isSaved ? "1px solid rgba(var(--signal-rgb),0.5)" : "1px solid rgba(var(--signal-rgb),0.4)",
          color: isSaved ? "var(--signal-ink)" : "var(--signal-ink)",
          fontSize: 8,
          letterSpacing: 1.2,
          fontWeight: 700,
          cursor: "pointer"
        }
      }, isSaved ? "✓ SAVED" : "+ SAVE"));
    }), !showAll && discoveries.length > freeLimit && React.createElement(PlusGate, {
      feature: "all hidden gems"
    }, React.createElement("div", {
      style: {
        padding: 20,
        textAlign: "center"
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 10,
        color: "var(--text-3)",
        letterSpacing: 1.2
      }
    }, "+", discoveries.length - freeLimit, " MORE PICKS WAITING")))));
  })(), crewStats?.total > 0 && React.createElement(RecapCard, {
    kicker: "CREW COMPATIBILITY",
    paper: "var(--paper)"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22,
      lineHeight: 1.1,
      marginBottom: 12
    }
  }, "Your crew ", React.createElement("em", {
    style: {
      color: "var(--ember-ink)"
    }
  }, "vibe check")), React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--muted)",
      lineHeight: 1.5
    }
  }, crewStats.total, " messages sent in crew chat", crewStats.topChatter ? ` · ${crewStats.topChatter[0]} was the most active` : "", ".")), recap.setsCount > 0 && React.createElement("div", {
    style: {
      margin: "8px 0 24px"
    }
  }, React.createElement(HeroCards, {
    state: state
  })), recap.momentsCount > 0 && recap.setsCount > 0 && React.createElement(RecapCard, {
    kicker: "SETLIST MEMORIES",
    paper: "var(--paper)"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22,
      lineHeight: 1.1,
      marginBottom: 6
    }
  }, "What was ", React.createElement("em", {
    style: {
      color: "var(--ember-ink)"
    }
  }, "playing"), "?"), React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--muted)",
      lineHeight: 1.5
    }
  }, "Your photos are matched to the actual setlist — showing which song was playing when you took each shot. Open any moment in Memories to see the track."), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--success)",
      fontWeight: 700,
      marginTop: 10
    }
  }, "✓ LIVE · POWERED BY SETLIST.FM")), recap.momentsCount > 0 && React.createElement(RecapCard, {
    kicker: "MORE TO SHARE",
    paper: "#1a120d",
    accent: "#fff"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 24,
      lineHeight: 1.1,
      color: "var(--ink)",
      letterSpacing: -0.3
    }
  }, "Your weekend, ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--signal-ink)"
    }
  }, "elevated"), "."), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 8,
      marginTop: 14
    }
  }, React.createElement("button", {
    onClick: async () => {
      var all = [];
      try {
        var raw = JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}");
        for (var n of Object.keys(raw)) for (var m of raw[n] || []) all.push(m);
      } catch {}
      await window._shareFestivalDNA?.(all);
    },
    className: "mono",
    style: {
      padding: "12px",
      background: "var(--signal)",
      color: "var(--on-signal)",
      border: "none",
      borderRadius: 10,
      cursor: "pointer",
      fontSize: 10,
      letterSpacing: 1.4,
      fontWeight: 700
    }
  }, "FESTIVAL DNA — YOUR UNIQUE COLOR BARCODE"), React.createElement("button", {
    onClick: () => window._shareFestivalPassport?.(state),
    className: "mono",
    style: {
      padding: "12px",
      background: "rgba(var(--ink-rgb),0.08)",
      color: "var(--ink)",
      border: "1px solid rgba(var(--ink-rgb),0.15)",
      borderRadius: 10,
      cursor: "pointer",
      fontSize: 10,
      letterSpacing: 1.4,
      fontWeight: 700
    }
  }, "FESTIVAL PASSPORT — STAGE STAMPS"), React.createElement("button", {
    onClick: async () => {
      var all = [];
      try {
        var raw = JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}");
        for (var n of Object.keys(raw)) for (var m of raw[n] || []) all.push(m);
      } catch {}
      await window._shareFilmStrip?.(all);
    },
    className: "mono",
    style: {
      padding: "12px",
      background: "rgba(var(--ink-rgb),0.08)",
      color: "var(--ink)",
      border: "1px solid rgba(var(--ink-rgb),0.15)",
      borderRadius: 10,
      cursor: "pointer",
      fontSize: 10,
      letterSpacing: 1.4,
      fontWeight: 700
    }
  }, "FILM STRIP — RETRO PHOTO REEL")), !_isPlusSub() && React.createElement("button", {
    "data-plus-extras": true,
    onClick: () => setExtrasPlusOpen(true),
    className: "mono",
    style: {
      display: "block",
      width: "100%",
      minHeight: 44,
      marginTop: 6,
      padding: "0 8px",
      background: "none",
      border: "none",
      color: "var(--text-2)",
      fontSize: 9,
      textAlign: "center",
      letterSpacing: 1.2,
      cursor: "pointer",
      fontFamily: "inherit"
    }
  }, "FREE WITH WATERMARK · REMOVE IT WITH PLURSKY+ ›"), extrasPlusOpen && React.createElement(PlusSheet, {
    feature: "watermark-free exports",
    onClose: () => setExtrasPlusOpen(false)
  })), (() => {
    var SWATCHES = ["#e85d2e", "#6D28D9", "#ec4899", "#2563eb", "#22c55e", "#f97316", "#1a120d", "#14b8a6", "#fbbf24"];
    var plus = _isPlusSub();
    var current = _getCustomAccent();
    return React.createElement(RecapCard, {
      kicker: "YOUR STYLE",
      paper: "var(--paper)"
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 22,
        lineHeight: 1.1,
        letterSpacing: -0.3
      }
    }, "Pick your ", React.createElement("span", {
      style: {
        fontStyle: "italic",
        color: current || "var(--ember-ink)"
      }
    }, "accent color"), "."), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        color: "var(--muted)",
        marginTop: 4,
        letterSpacing: 1
      }
    }, "Colors your collage and GIF shares."), plus ? React.createElement("div", {
      style: {
        display: "flex",
        gap: 8,
        marginTop: 12,
        flexWrap: "wrap"
      }
    }, SWATCHES.map(c => React.createElement("button", {
      key: c,
      "aria-label": `Accent ${c}`,
      onClick: () => {
        _setCustomAccent(c);
        setState(s => ({
          ...s
        }));
      },
      style: {
        width: 32,
        height: 32,
        borderRadius: 32,
        background: c,
        border: current === c ? "3px solid var(--ink)" : "2px solid var(--line)",
        cursor: "pointer",
        boxShadow: current === c ? "0 0 0 2px var(--paper), 0 0 0 4px var(--ink)" : "none"
      }
    })), React.createElement("button", {
      onClick: () => {
        _setCustomAccent("");
        setState(s => ({
          ...s
        }));
      },
      className: "mono",
      style: {
        height: 32,
        padding: "0 10px",
        borderRadius: 32,
        background: "var(--paper-2)",
        border: "1px solid var(--line-2)",
        cursor: "pointer",
        fontSize: 8,
        letterSpacing: 1,
        color: "var(--muted)",
        fontWeight: 700
      }
    }, "RESET")) : React.createElement("button", {
      "data-plus-accent": true,
      onClick: () => setAccentPlusOpen(true),
      style: {
        display: "block",
        width: "100%",
        marginTop: 12,
        padding: 0,
        background: "none",
        border: "none",
        textAlign: "left",
        cursor: "pointer",
        fontFamily: "inherit",
        color: "inherit"
      }
    }, React.createElement("span", {
      "aria-hidden": "true",
      style: {
        display: "flex",
        gap: 8,
        flexWrap: "wrap",
        opacity: 0.4
      }
    }, SWATCHES.map(c => React.createElement("span", {
      key: c,
      style: {
        width: 32,
        height: 32,
        borderRadius: 32,
        background: c,
        border: "2px solid var(--line)",
        boxSizing: "border-box"
      }
    }))), React.createElement("span", {
      className: "mono",
      style: {
        display: "flex",
        alignItems: "center",
        minHeight: 44,
        fontSize: 9,
        letterSpacing: 1.2,
        color: "var(--text-2)"
      }
    }, "PICK YOUR OWN WITH PLURSKY+ ›")), accentPlusOpen && React.createElement(PlusSheet, {
      feature: "custom accent colors",
      onClose: () => setAccentPlusOpen(false)
    }));
  })(), React.createElement(FestivalYearCard, {
    yearData: yearData
  }), (() => {
    var archive = _getRecapArchive();
    var archiveEntries = Object.entries(archive).filter(([id]) => id !== FESTIVAL_CONFIG.id);
    if (!archiveEntries.length) return null;
    if (!_isPlusSub()) {
      var n = archiveEntries.length;
      return React.createElement(RecapCard, {
        kicker: "PAST FESTIVALS",
        paper: "var(--paper)"
      }, React.createElement("div", {
        className: "serif",
        style: {
          fontSize: 22,
          lineHeight: 1.1,
          letterSpacing: -0.3
        }
      }, n, " past festival ", n === 1 ? "recap is" : "recaps are", " ", React.createElement("span", {
        style: {
          fontStyle: "italic",
          color: "var(--horizon)"
        }
      }, "saved"), "."), React.createElement("button", {
        "data-plus-archive": true,
        onClick: () => setArchivePlusOpen(true),
        className: "mono",
        style: {
          display: "flex",
          alignItems: "center",
          width: "100%",
          minHeight: 44,
          marginTop: 4,
          padding: 0,
          background: "none",
          border: "none",
          color: "var(--text-2)",
          fontSize: 9,
          letterSpacing: 1.2,
          textAlign: "left",
          cursor: "pointer",
          fontFamily: "inherit"
        }
      }, "SEE YOUR ARCHIVE WITH PLURSKY+ ›"), archivePlusOpen && React.createElement(PlusSheet, {
        feature: "your festival archive",
        onClose: () => setArchivePlusOpen(false)
      }));
    }
    return React.createElement(RecapCard, {
      kicker: "PAST FESTIVALS",
      paper: "var(--paper)"
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 22,
        lineHeight: 1.1,
        letterSpacing: -0.3,
        marginBottom: 10
      }
    }, "Your festival ", React.createElement("span", {
      style: {
        fontStyle: "italic",
        color: "var(--horizon)"
      }
    }, "archive"), "."), archiveEntries.map(([id, r]) => React.createElement("div", {
      key: id,
      style: {
        padding: "10px 12px",
        borderRadius: 10,
        background: "var(--paper-2)",
        border: "1px solid var(--line)",
        marginBottom: 6
      }
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 16
      }
    }, (() => {
      try {
        var e = FESTIVALS_REGISTRY.find(f => f.config.id === id);
        if (e && e.config.name) return e.config.name;
      } catch {}
      return id.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
    })()), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        color: "var(--muted)",
        marginTop: 2
      }
    }, r.setsCount || 0, " sets · ", r.momentsCount || 0, " memories · ", r.stagesVisitedCount || 0, " stages"))));
  })(), recap.missedSaved.length > 0 && React.createElement(RecapCard, {
    kicker: `MISSED · ${recap.missedSaved.length}`
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 28,
      lineHeight: 1.05,
      letterSpacing: -0.3,
      marginBottom: 10
    }
  }, "You saved ", recap.missedSaved.length, " sets you didn't make it to."), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1,
      color: "var(--muted)",
      marginBottom: 10,
      fontWeight: 600
    }
  }, "CATCH THEM NEXT YEAR"), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 4
    }
  }, recap.missedSaved.map(a => {
    var stage = (window.STAGES || []).find(s => s.id === a.stage);
    return React.createElement("button", {
      key: a.id,
      onClick: () => setState(s => ({
        ...s,
        artist: a.id
      })),
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "7px 10px",
        borderRadius: 8,
        background: "var(--paper)",
        border: "1px solid var(--line)",
        cursor: "pointer",
        textAlign: "left"
      }
    }, React.createElement("div", {
      style: {
        width: 3,
        alignSelf: "stretch",
        background: "var(--line-2)",
        borderRadius: 2,
        flexShrink: 0
      }
    }), React.createElement("span", {
      style: {
        fontSize: 13,
        color: "var(--ink)",
        fontWeight: 500,
        flex: 1
      }
    }, a.name), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1,
        color: "var(--muted)",
        fontWeight: 600
      }
    }, stage?.short || ""));
  }))), crewStats && crewStats.total > 0 && React.createElement(RecapCard, {
    kicker: `CREW · ${crewStats.code}`
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 28,
      lineHeight: 1.05,
      letterSpacing: -0.3,
      marginBottom: 10
    }
  }, "Your crew sent ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--ember-ink)"
    }
  }, crewStats.total), " messages this weekend."), crewStats.topSender && React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--muted)",
      lineHeight: 1.5
    }
  }, "Loudest in the group chat:", " ", React.createElement("strong", {
    style: {
      color: "var(--ink)"
    }
  }, crewStats.topSender.name), " ", "(", crewStats.topSender.count, " messages)."), crewStats.uniqueSenders > 1 && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1,
      color: "var(--muted)",
      marginTop: 10,
      fontWeight: 600
    }
  }, crewStats.uniqueSenders, " VOICES · 1 PLUR")), React.createElement(RecapCard, {
    kicker: "UNTIL NEXT YEAR",
    paper: "linear-gradient(155deg, var(--paper) 0%, rgba(245,154,54,0.18) 100%)"
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 32,
      lineHeight: 1,
      letterSpacing: -0.4
    }
  }, "See you under the ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--ember-ink)"
    }
  }, "electric sky"), "."), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.2,
      color: "var(--muted)",
      marginTop: 10,
      fontWeight: 600
    }
  }, "PLURSKY · ", CFG.year || "")), React.createElement(PhotoCreditLink, null)), wrappedOpen && React.createElement(WrappedStory, {
    recap: recap,
    onClose: () => setWrappedOpen(false)
  }));
}
var LIVE_CHECKIN_TRIAL_KEY = "plursky_live_checkin_trial_v1";
var _CHECKIN_GPS = {
  maxAgeMs: 10000,
  maxAccM: 100,
  maxDistM: 200,
  minMarginM: 35
};
function _liveCheckinTrialAllowed(channel, stored) {
  if (channel !== "debug" && channel !== "testflight") return false;
  return stored !== "0";
}
var _liveTrialPromise = null;
function _liveCheckinTrialOn() {
  if (!_liveTrialPromise) _liveTrialPromise = (async () => {
    try {
      if (!window.Capacitor?.isNativePlatform?.() || !window.ShazamPlugin) return false;
      var r = await window.ShazamPlugin.buildChannel();
      var stored = null;
      try {
        stored = localStorage.getItem(LIVE_CHECKIN_TRIAL_KEY);
      } catch {}
      return _liveCheckinTrialAllowed(r && r.channel, stored);
    } catch {
      return false;
    }
  })();
  return _liveTrialPromise;
}
function _checkinShift(cfg) {
  var w = cfg && cfg.weekendStartMs;
  return w && typeof w.W1 === "number" && typeof w.W2 === "number" && w.W2 > w.W1 ? w.W2 - w.W1 : 0;
}
function _checkinActWindows(cfg, a) {
  var base = cfg && cfg.dayDates && a && a.start && a.end ? cfg.dayDates[a.day] : null;
  if (!base) return [];
  var shift = _checkinShift(cfg);
  var days = a.weekend === "W2" ? [_shiftDayDate(base, shift)] : a.weekend === "W1" || !shift ? [base] : [base, _shiftDayDate(base, shift)];
  var out = [];
  for (var d of days) {
    var s = _wallMs(d, a.start, cfg.tz),
      e = _wallMs(d, a.end, cfg.tz);
    if (s != null && e != null && e > s) out.push([s, e]);
  }
  return out;
}
function _checkinNight(cfg, ms) {
  if (!cfg || !cfg.dayDates) return null;
  var shift = _checkinShift(cfg);
  for (var n of Object.keys(cfg.dayDates).map(Number)) {
    var base = cfg.dayDates[n];
    for (var d of shift ? [base, _shiftDayDate(base, shift)] : [base]) {
      if (d && ms >= d.midnightUtc + 11 * 3600000 && ms < d.midnightUtc + 30 * 3600000) return n;
    }
  }
  return null;
}
function _checkinActive(cfg, artists, ms) {
  return (artists || []).filter(a => _checkinActWindows(cfg, a).some(([s, e]) => ms >= s && ms < e));
}
function _checkinGps(anchors, fix, atMs, rules = _CHECKIN_GPS) {
  return stageFixGate(anchors, fix, atMs, rules);
}
function resolveLiveCheckin({
  cfg,
  artists,
  anchors,
  atMs,
  fix
}) {
  var active = _checkinActive(cfg, artists, atMs);
  var gps = _checkinGps(anchors, fix, atMs);
  var stageId = gps.status === "trusted" ? gps.stageId : null;
  var artistId = null,
    basis = "choose",
    reason = null;
  if (stageId) {
    var here = active.filter(a => a.stage === stageId);
    if (here.length === 1) {
      artistId = here[0].id;
      basis = "gps-schedule";
    } else reason = here.length ? "several-at-stage" : "no-set-at-stage";
  } else if (active.length === 1) {
    artistId = active[0].id;
    basis = "schedule-only";
  } else reason = active.length ? "several-active" : "no-active-set";
  var night = active.length ? active[0].day : _checkinNight(cfg, atMs);
  return {
    night,
    active,
    gps,
    stageId,
    artistId,
    basis,
    reason
  };
}
function _checkinChoices(cfg, artists, atMs, night, firstStage) {
  var byStage = new Map();
  for (var a of artists || []) {
    if (a.day !== night || !a.stage) continue;
    var w = _checkinActWindows(cfg, a).map(([s, e]) => ({
      s,
      e,
      gap: atMs < s ? s - atMs : atMs >= e ? atMs - e : 0
    })).sort((x, y) => x.gap - y.gap)[0];
    if (!w || w.gap > 18 * 3600000) continue;
    if (!byStage.has(a.stage)) byStage.set(a.stage, []);
    byStage.get(a.stage).push({
      act: a,
      s: w.s,
      e: w.e,
      now: w.gap === 0
    });
  }
  var groups = [];
  var _loop11 = function (rows) {
    rows.sort((x, y) => x.s - y.s);
    var i = rows.findIndex(r => r.now);
    var pick = i >= 0 ? rows.slice(Math.max(0, i - 1), i + 2) : (() => {
      var next = rows.findIndex(r => r.s > atMs);
      return next < 0 ? rows.slice(-1) : rows.slice(Math.max(0, next - 1), next + 1);
    })();
    groups.push({
      stageId,
      live: pick.some(r => r.now),
      rows: pick
    });
  };
  for (var [stageId, rows] of byStage) {
    _loop11(rows);
  }
  return groups.sort((x, y) => (y.stageId === firstStage) - (x.stageId === firstStage) || y.live - x.live);
}
function _checkinTakenAt(cfg, ms) {
  if (cfg && cfg.tz && typeof Intl !== "undefined") {
    try {
      var p = {};
      for (var x of new Intl.DateTimeFormat("en-CA", {
        timeZone: cfg.tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
      }).formatToParts(new Date(ms))) p[x.type] = x.value;
      return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
    } catch {}
  }
  return new Date(ms + (cfg && cfg.utcOffsetHours || 0) * 3600000).toISOString().replace("T", " ").slice(0, 19);
}
function _checkinMoment({
  cfg,
  res,
  sel,
  song,
  startedAt,
  now,
  rand
}) {
  var t = now == null ? Date.now() : now;
  var artistId = sel && sel.artistId || null;
  var act = artistId ? res.active.find(a => a.id === artistId) || null : null;
  var matched = !!(song && song.outcome === "matched" && song.title);
  var round = v => v == null || !Number.isFinite(v) ? null : Math.round(v);
  var tagSource = !artistId ? "live-manual-or-unresolved" : sel.source === "manual" ? "live-manual" : sel.source === "schedule-only" ? "live-schedule-only" : "live-gps-schedule";
  return {
    id: `live_${t}_${(rand || Math.random)().toString(36).slice(2, 8)}`,
    festivalId: cfg.id,
    festivalStampSource: "live-checkin",
    night: sel && sel.night || act && act.day || res.night,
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
    stageId: sel && sel.stageId || null,
    proposedArtistId: res.artistId || null,
    proposedStageId: res.stageId || null,
    locationSource: res.gps.status === "trusted" ? "gps-live" : "none",
    gpsStatus: res.gps.status,
    gpsAccM: round(res.gps.accM),
    gpsDistanceM: round(res.gps.distM),
    gpsStageMarginM: round(res.gps.marginM),
    songCapture: matched ? {
      title: song.title,
      artist: song.artist || "",
      appleMusicID: song.appleMusicID || "",
      artworkURL: song.artworkURL || "",
      source: "live-shazam",
      song: song.artist ? `${song.artist} — ${song.title}` : song.title
    } : null,
    shazamOutcome: matched ? "matched" : song && song.outcome || "no-match",
    matchDurationMs: song && Number.isFinite(song.ms) ? song.ms : null,
    photoId: null,
    nativePath: null,
    hasGps: false
  };
}
async function _listenOnce() {
  var t0 = Date.now();
  if (!window.Capacitor?.isNativePlatform?.() || !window.ShazamPlugin) return {
    outcome: "unavailable",
    ms: 0
  };
  var timer;
  try {
    var guard = new Promise(res => {
      timer = setTimeout(() => res({
        timedOut: true
      }), 14000);
    });
    var r = await Promise.race([window.ShazamPlugin.identify(), guard]);
    var ms = Date.now() - t0;
    if (r && r.timedOut) {
      try {
        await window.ShazamPlugin.cancel();
      } catch {}
      return {
        outcome: "timeout",
        ms
      };
    }
    var reason = r && r.debug && r.debug.reason;
    if (r && r.matched && r.title) return {
      outcome: "matched",
      title: r.title,
      artist: r.artist || "",
      appleMusicID: r.appleMusicID || "",
      artworkURL: r.artworkURL || "",
      ms
    };
    if (r && r.cancelled) return {
      outcome: "cancelled",
      reason,
      ms
    };
    if (reason === "mic-denied") return {
      outcome: "mic-denied",
      ms
    };
    return {
      outcome: navigator.onLine === false ? "offline" : "no-match",
      ms
    };
  } catch (e) {
    return {
      outcome: e && e.code === "BUSY" ? "busy" : "error",
      ms: Date.now() - t0
    };
  } finally {
    clearTimeout(timer);
  }
}
function _checkinFix() {
  return new Promise(res => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(p => res({
      lat: p.coords.latitude,
      lng: p.coords.longitude,
      accuracy: p.coords.accuracy,
      timestamp: p.timestamp
    }), e => res(e && e.code === 1 ? {
      denied: true
    } : null), {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 8000
    });
  });
}
function useLiveCheckin() {
  var [st, setSt] = React.useState({
    phase: "idle"
  });
  var attempt = React.useRef(0);
  var cancel = React.useCallback(() => {
    attempt.current++;
    try {
      window.ShazamPlugin?.cancel?.().catch?.(() => {});
    } catch {}
    setSt({
      phase: "idle"
    });
  }, []);
  var start = async () => {
    var id = ++attempt.current;
    var cfg = window.FESTIVAL_CONFIG || {};
    var startedAt = Date.now();
    setSt({
      phase: "locating",
      startedAt
    });
    var fix = await _checkinFix();
    if (attempt.current !== id) return;
    setSt({
      phase: "listening",
      startedAt,
      listenAt: Date.now()
    });
    var song = await _listenOnce();
    if (attempt.current !== id) return;
    if (song.outcome === "cancelled" || song.outcome === "busy") {
      setSt({
        phase: "idle"
      });
      if (song.reason === "backgrounded" || song.reason === "interrupted") window.plurskyToast?.("Check-in stopped — the mic turns off when you leave the app");
      return;
    }
    var artists = ((window._DATA_SETS || {})[cfg.id] || {}).artists || window.ARTISTS || [];
    var anchors = typeof resolvedStageAnchors === "function" ? resolvedStageAnchors(cfg) : [];
    var res = resolveLiveCheckin({
      cfg,
      artists,
      anchors,
      atMs: startedAt,
      fix
    });
    var act = res.artistId ? res.active.find(a => a.id === res.artistId) : null;
    var sel = {
      artistId: res.artistId,
      stageId: res.stageId || act && act.stage || null,
      source: res.basis,
      night: res.night
    };
    setSt({
      phase: "review",
      startedAt,
      res,
      song,
      sel,
      cfg,
      artists
    });
  };
  var pick = sel => setSt(s => s.phase === "review" ? {
    ...s,
    sel
  } : s);
  var save = () => {
    if (st.phase !== "review") return null;
    var m = _checkinMoment({
      cfg: st.cfg,
      res: st.res,
      sel: st.sel,
      song: st.song,
      startedAt: st.startedAt
    });
    if (!m.night) return null;
    var all = _readMoments();
    all[m.night] = [...(all[m.night] || []), m];
    _writeMoments(all);
    try {
      localStorage.setItem("plursky_live_checkin_seen_v1", "1");
    } catch {}
    window.plurskyHaptic?.("MEDIUM");
    setSt({
      phase: "saved",
      night: m.night
    });
    return m;
  };
  React.useEffect(() => {
    if (st.phase !== "locating" && st.phase !== "listening") return;
    var onHide = () => {
      if (document.hidden) cancel();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [st.phase, cancel]);
  React.useEffect(() => {
    if (st.phase !== "saved") return;
    var t = setTimeout(() => setSt({
      phase: "idle"
    }), 5000);
    return () => clearTimeout(t);
  }, [st.phase]);
  return {
    st,
    start,
    cancel,
    pick,
    save
  };
}
var _CHECKIN_GPS_NOTE = {
  denied: "Location is off, so the stage isn't known.",
  none: "No GPS fix, so the stage isn't known.",
  stale: "The GPS fix was too old to place you at a stage.",
  coarse: "GPS was too rough to place you at a stage.",
  outside: "You're not close enough to a stage to place you.",
  ambiguous: "Two stages are too close to call.",
  "no-anchors": "This festival has no stage positions yet."
};
var _CHECKIN_SONG_TEXT = {
  "no-match": "No song match",
  offline: "Song match unavailable",
  "mic-denied": "Microphone is off — no song",
  timeout: "No song match",
  error: "No song match",
  unavailable: "Song match needs the iPhone app"
};
function LiveCheckinSheet({
  st,
  onPick,
  onSave,
  onCancel
}) {
  useEscapeToClose(onCancel);
  var {
    cfg,
    res,
    song,
    sel
  } = st;
  var [choosing, setChoosing] = React.useState(res.basis === "choose" && res.active.length > 1);
  var stages = ((window._DATA_SETS || {})[cfg.id] || {}).stages || window.STAGES || [];
  var stageOf = id => stages.find(s => s.id === id) || null;
  var act = sel.artistId ? st.artists.find(a => a.id === sel.artistId) : null;
  var stage = stageOf(sel.stageId || act && act.stage);
  var f12 = t => typeof fmt12 === "function" ? fmt12(t) : t;
  var tz = cfg.tz;
  var clock = new Date(st.startedAt).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    ...(tz ? {
      timeZone: tz
    } : {})
  });
  var mustChoose = res.basis === "choose" && res.active.length > 1 && sel.source !== "manual";
  var basisText = sel.source === "manual" ? "You chose the set" : res.basis === "gps-schedule" ? "GPS + schedule" : res.basis === "schedule-only" ? "Schedule only" : "Choose set";
  var gpsNote = res.gps.status === "trusted" ? null : _CHECKIN_GPS_NOTE[res.gps.status];
  var mono = {
    fontFamily: "'Geist Mono', monospace",
    letterSpacing: 1.2,
    fontWeight: 700
  };
  var btn = (label, onClick, primary, disabled) => React.createElement("button", {
    key: label,
    onClick: onClick,
    disabled: disabled,
    "data-checkin-action": label,
    style: {
      ...mono,
      fontSize: 10,
      minHeight: 40,
      padding: "0 14px",
      borderRadius: 999,
      flexShrink: 0,
      cursor: disabled ? "default" : "pointer",
      opacity: disabled ? 0.4 : 1,
      border: primary ? "none" : "1px solid var(--line-2)",
      background: primary ? "var(--ink)" : "transparent",
      color: primary ? "var(--paper)" : "var(--ink)"
    }
  }, label);
  var line = (label, value, extra) => React.createElement("div", {
    style: {
      padding: "9px 0",
      borderTop: "1px solid var(--line)"
    },
    ...extra
  }, React.createElement("div", {
    style: {
      ...mono,
      fontSize: 8,
      color: "var(--muted)"
    }
  }, label), React.createElement("div", {
    style: {
      fontSize: 14,
      color: "var(--ink)",
      marginTop: 2,
      lineHeight: 1.35,
      overflowWrap: "anywhere"
    }
  }, value));
  var groups = choosing ? _checkinChoices(cfg, st.artists, st.startedAt, res.night, res.stageId) : [];
  var choose = a => {
    onPick({
      artistId: a ? a.id : null,
      stageId: a ? a.stage : res.stageId || null,
      source: "manual",
      night: a ? a.day : res.night
    });
    setChoosing(false);
  };
  return ReactDOM.createPortal(React.createElement("div", {
    onClick: onCancel,
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 9000,
      background: "rgba(var(--shade-rgb),0.45)",
      display: "flex",
      alignItems: "flex-end",
      justifyContent: "center"
    }
  }, React.createElement("div", {
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Check in to this set",
    "data-checkin-basis": res.basis,
    onClick: e => e.stopPropagation(),
    style: {
      width: "100%",
      maxWidth: 480,
      maxHeight: "86vh",
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      background: "var(--paper)",
      borderRadius: "18px 18px 0 0"
    }
  }, React.createElement("div", {
    style: {
      overflowY: "auto",
      padding: "16px 18px 8px"
    }
  }, React.createElement("div", {
    style: {
      ...mono,
      fontSize: 9,
      color: "var(--ember-ink)"
    }
  }, "CHECK IN · ", (cfg.shortName || cfg.brand || cfg.name || "").toUpperCase()), React.createElement("div", {
    style: {
      fontFamily: "'Instrument Serif', serif",
      fontSize: 22,
      color: "var(--ink)",
      marginTop: 3,
      lineHeight: 1.15
    }
  }, act ? act.name : stage ? stage.name : "Which set are you at?"), React.createElement("div", {
    "data-checkin-confidence": true,
    style: {
      fontSize: 12,
      color: "var(--ink)",
      opacity: 0.6,
      marginTop: 4,
      lineHeight: 1.4
    }
  }, basisText, gpsNote ? ` · ${gpsNote}` : ""), line("SET", act ? `${act.name} · ${stageOf(act.stage)?.name || "Stage TBA"} · ${f12(act.start)}–${f12(act.end)}` : stage ? `${stage.name} · No scheduled set found` : mustChoose ? "Pick the set you're at" : "No set chosen", {
    "data-checkin-set": sel.artistId || ""
  }), line("SONG", song.outcome === "matched" ? `♫ ${song.title}${song.artist ? ` — ${song.artist}` : ""}` : _CHECKIN_SONG_TEXT[song.outcome] || "No song match", {
    "data-checkin-song": song.outcome
  }), line("TIME", clock), choosing && React.createElement("div", {
    "data-checkin-choices": true
  }, groups.map(g => React.createElement("div", {
    key: g.stageId,
    style: {
      marginTop: 12
    }
  }, React.createElement("div", {
    style: {
      ...mono,
      fontSize: 9,
      color: stageOf(g.stageId)?.color || "var(--muted)"
    }
  }, (stageOf(g.stageId)?.name || g.stageId).toUpperCase()), g.rows.map(r => React.createElement("button", {
    key: r.act.id,
    "data-checkin-choice": r.act.id,
    onClick: () => choose(r.act),
    style: {
      display: "flex",
      width: "100%",
      alignItems: "baseline",
      gap: 8,
      textAlign: "left",
      cursor: "pointer",
      padding: "9px 0",
      border: "none",
      borderTop: "1px solid var(--line)",
      background: "transparent",
      color: "var(--ink)"
    }
  }, React.createElement("span", {
    style: {
      flex: 1,
      minWidth: 0,
      fontSize: 14,
      fontWeight: r.act.id === sel.artistId ? 700 : 500,
      overflowWrap: "anywhere"
    }
  }, r.act.name), React.createElement("span", {
    style: {
      ...mono,
      fontSize: 8,
      flexShrink: 0,
      color: r.now ? "var(--ember-ink)" : "var(--muted)"
    }
  }, r.now ? "ON NOW · " : "", f12(r.act.start), "–", f12(r.act.end)))))), !groups.length && React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--ink)",
      opacity: 0.6,
      marginTop: 10
    }
  }, "No sets are scheduled around now."), React.createElement("button", {
    "data-checkin-choice": "",
    onClick: () => choose(null),
    style: {
      ...mono,
      fontSize: 9,
      marginTop: 12,
      padding: "10px 0",
      width: "100%",
      textAlign: "left",
      cursor: "pointer",
      border: "none",
      borderTop: "1px solid var(--line)",
      background: "transparent",
      color: "var(--muted)"
    }
  }, "NOT SURE · SAVE WITHOUT A SET"))), React.createElement("div", {
    style: {
      padding: "10px 18px calc(14px + env(safe-area-inset-bottom))",
      borderTop: "1px solid var(--line)"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 11,
      color: "var(--ink)",
      opacity: 0.55,
      marginBottom: 8,
      lineHeight: 1.4
    }
  }, "Saves the song, set, stage, time and location confidence. Never the audio."), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      justifyContent: "flex-end",
      flexWrap: "wrap"
    }
  }, btn("CANCEL", onCancel), !choosing && btn("CHANGE SET", () => setChoosing(true)), btn("SAVE CHECK-IN", onSave, true, mustChoose || !res.night))))), sheetHost());
}
function NowPlayingBar() {
  var [liveState, setLiveState] = React.useState({
    stage: null,
    artist: null,
    song: null,
    listening: false,
    usersHere: 0
  });
  var [captured, setCaptured] = React.useState(false);
  var CFG = window.FESTIVAL_CONFIG || {};
  var [trial, setTrial] = React.useState(false);
  React.useEffect(() => {
    var on = true;
    _liveCheckinTrialOn().then(v => {
      if (on) setTrial(!!v);
    });
    return () => {
      on = false;
    };
  }, []);
  var [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    var t = setInterval(() => setTick(n => n + 1), 60000);
    return () => clearInterval(t);
  }, []);
  var trialLive = trial && _checkinNight(CFG, Date.now()) != null;
  var checkin = useLiveCheckin();
  var debugLive = React.useMemo(() => {
    try {
      return localStorage.getItem("plursky-debug-live") === "true";
    } catch {
      return false;
    }
  }, []);
  var isFestivalLive = debugLive || NOW.liveIds.length > 0;
  React.useEffect(() => {
    if (!isFestivalLive) return;
    if (debugLive) {
      var stages = window.STAGES || [];
      var artists = typeof activeLineup === "function" ? activeLineup() : window.ARTISTS || [];
      var debugStage = stages[0];
      var debugArtist = artists.find(a => a.stage === debugStage?.id && a.day === 1) || artists[0];
      if (debugStage) {
        setLiveState(s => ({
          ...s,
          stage: debugStage,
          artist: debugArtist || null
        }));
      }
      return;
    }
    var watchId;
    var anchors = typeof resolvedStageAnchors === "function" ? resolvedStageAnchors(CFG) : CFG.gpsAnchors || [];
    if (!anchors.length || !navigator.geolocation) return;
    watchId = navigator.geolocation.watchPosition(pos => {
      var {
        latitude: lat,
        longitude: lng
      } = pos.coords;
      var dists = anchors.map(a => ({
        stageId: a.stageId,
        dist: _haversineMeters(lat, lng, a.lat, a.lng)
      }));
      var nearest = dists.sort((a, b) => a.dist - b.dist)[0];
      if (!nearest || nearest.dist > 200) {
        setLiveState(s => ({
          ...s,
          stage: null,
          artist: null
        }));
        return;
      }
      var stageObj = (window.STAGES || []).find(s => s.id === nearest.stageId);
      setLiveState(s => s.stage?.id === stageObj?.id ? s : {
        ...s,
        stage: stageObj
      });
    }, null, {
      enableHighAccuracy: true,
      maximumAge: 10000
    });
    return () => {
      if (watchId) navigator.geolocation.clearWatch(watchId);
    };
  }, [isFestivalLive, debugLive]);
  React.useEffect(() => {
    if (debugLive) return;
    var sid = liveState.stage?.id;
    var a = sid ? activeLineup().find(x => x.stage === sid && isSetLive(x)) || null : null;
    setLiveState(s => s.artist?.id === a?.id ? s : {
      ...s,
      artist: a
    });
  }, [tick, liveState.stage?.id, debugLive]);
  React.useEffect(() => {
    var onPresence = e => {
      if (e.detail?.stageId === liveState.stage?.id) {
        setLiveState(s => ({
          ...s,
          usersHere: e.detail.count
        }));
      }
    };
    window.addEventListener("plursky-presence", onPresence);
    return () => window.removeEventListener("plursky-presence", onPresence);
  }, [liveState.stage?.id]);
  var [tracklistReady, setTracklistReady] = React.useState(0);
  React.useEffect(() => {
    if (!liveState.artist?.name) return;
    _getTracklistForArtist(liveState.artist.name).then(() => setTracklistReady(n => n + 1));
  }, [liveState.artist?.name]);
  var estimatedSong = React.useMemo(() => {
    if (!liveState.artist) return null;
    var cached = _setlistCache[_tracklistKey(liveState.artist.name)];
    if (!cached) return null;
    if (debugLive && cached.source === "1001tracklists" && cached.tracks?.length) {
      var t = cached.tracks[Math.floor(cached.tracks.length / 3)];
      var display = t.artist ? `${t.artist} — ${t.title}` : t.title;
      return {
        song: display,
        source: "1001tracklists",
        confidence: "likely (debug)",
        url: cached.url
      };
    }
    if (debugLive && cached.source === "setlist.fm" && cached.songs?.length) {
      return {
        song: cached.songs[Math.floor(cached.songs.length / 3)],
        source: "setlist.fm",
        confidence: "estimated (debug)"
      };
    }
    return _matchSongAtTime(liveState.artist, cached, Date.now());
  }, [liveState.artist, debugLive, tracklistReady]);
  var [listenProgress, setListenProgress] = React.useState(0);
  var handleShazam = async () => {
    setLiveState(s => ({
      ...s,
      listening: true
    }));
    setListenProgress(0);
    try {
      if (window.Capacitor?.isNativePlatform?.() && window.ShazamPlugin) {
        var timeout = new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 14000));
        var progressId = setInterval(() => setListenProgress(p => Math.min(p + 7, 95)), 1000);
        try {
          var result = await Promise.race([window.ShazamPlugin.identify(), timeout]);
          clearInterval(progressId);
          if (result?.debug?.reason === "mic-denied") {
            setListenProgress(0);
            setLiveState(s => ({
              ...s,
              listening: false
            }));
            window.plurskyToast?.("Microphone is off for Plursky — turn it on in Settings to identify songs");
            return;
          }
          if (result?.title) {
            setLiveState(s => ({
              ...s,
              song: {
                song: `${result.artist} — ${result.title}`,
                source: "shazam",
                confidence: "exact"
              },
              listening: false
            }));
            setListenProgress(100);
            return;
          }
          clearInterval(progressId);
          setListenProgress(0);
          if (estimatedSong) {
            setLiveState(s => ({
              ...s,
              song: estimatedSong,
              listening: false
            }));
            window.plurskyToast?.("No exact match (live/unreleased?) — showing the set estimate");
          } else {
            setLiveState(s => ({
              ...s,
              listening: false
            }));
            window.plurskyToast?.("No match — live & unreleased sets often aren't in Shazam's catalog");
          }
          return;
        } catch {
          clearInterval(progressId);
          setListenProgress(0);
          setLiveState(s => ({
            ...s,
            listening: false
          }));
          window.plurskyToast?.("Shazam timed out — move closer to a speaker and try again");
          return;
        }
      }
      if (estimatedSong) {
        setLiveState(s => ({
          ...s,
          song: estimatedSong,
          listening: false
        }));
        setListenProgress(0);
        window.plurskyToast?.("Exact Shazam needs the iPhone build — showing the set estimate");
        return;
      }
      setLiveState(s => ({
        ...s,
        listening: false
      }));
      setListenProgress(0);
      window.plurskyToast?.("Exact Shazam works in the iPhone build, not on web");
      return;
    } catch {
      setLiveState(s => ({
        ...s,
        listening: false
      }));
    }
    setListenProgress(0);
  };
  var handleCapture = () => {
    var song = liveState.song || estimatedSong;
    var momentId = `cap_${Date.now()}`;
    var night = liveState.artist?.day || 1;
    var all = _readMoments();
    all[night] = [...(all[night] || []), {
      id: momentId,
      night,
      artistId: liveState.artist?.id || null,
      takenAt: _checkinTakenAt(window.FESTIVAL_CONFIG, Date.now()),
      tagSource: "live_capture",
      createdAt: Date.now(),
      songCapture: song ? {
        song: song.song,
        source: song.source || "live"
      } : null,
      hasGps: false
    }];
    _writeMoments(all);
    setCaptured(true);
    window.plurskyHaptic?.("MEDIUM");
    setTimeout(() => setCaptured(false), 2000);
  };
  if (!trialLive && (!isFestivalLive || !liveState.stage)) return null;
  var displaySong = liveState.song || estimatedSong;
  var stageColor = "var(--signal-ink)";
  var cs = checkin.st;
  var checkinSeen = false;
  try {
    checkinSeen = localStorage.getItem("plursky_live_checkin_seen_v1") === "1";
  } catch {}
  return React.createElement("div", {
    style: {
      position: "fixed",
      bottom: 64,
      left: 8,
      right: 8,
      zIndex: 900,
      borderRadius: 16,
      overflow: "hidden",
      background: "rgba(var(--shade-rgb),0.92)",
      backdropFilter: "blur(20px)",
      WebkitBackdropFilter: "blur(20px)",
      boxShadow: `0 8px 32px rgba(var(--shade-rgb),0.4), inset 0 0 0 1px rgba(var(--ink-rgb),0.08), 0 0 20px rgba(var(--signal-rgb),0.2)`,
      padding: "10px 14px",
      animation: "song-fade-in 0.4s ease-out"
    }
  }, liveState.artist && (() => {
    var nowMin = typeof toNightMin === "function" && NOW?.time ? toNightMin(NOW.time) : 0;
    var startMin = typeof toNightMin === "function" ? toNightMin(liveState.artist.start) : 0;
    var endMin = typeof toNightMin === "function" ? toNightMin(liveState.artist.end) : 1;
    var total = Math.max(1, endMin - startMin);
    var elapsed = Math.max(0, nowMin - startMin);
    var pct = Math.min(1, elapsed / total);
    var minsLeft = Math.max(0, Math.round(total - elapsed));
    return React.createElement("div", {
      style: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 3,
        overflow: "hidden",
        borderRadius: "16px 16px 0 0"
      }
    }, React.createElement("div", {
      style: {
        width: `${pct * 100}%`,
        height: "100%",
        background: "var(--signal)",
        borderRadius: "0 3px 3px 0",
        transition: "width 30s linear",
        boxShadow: "0 0 8px rgba(var(--signal-rgb),0.6)"
      }
    }), minsLeft > 0 && minsLeft <= 10 && React.createElement("div", {
      className: "mono",
      style: {
        position: "absolute",
        right: 6,
        top: 5,
        fontSize: 8,
        letterSpacing: 1,
        color: stageColor,
        fontWeight: 800,
        textShadow: "0 1px 4px rgba(var(--shade-rgb),0.8)"
      }
    }, minsLeft, "M LEFT"));
  })(), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 6,
      marginBottom: 3
    }
  }, React.createElement("div", {
    style: {
      width: 6,
      height: 6,
      borderRadius: 6,
      background: "var(--alert)",
      animation: "pulse 2s infinite"
    }
  }), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 1.4,
      fontWeight: 700,
      color: stageColor
    }
  }, "LIVE · ", (liveState.stage?.name || CFG.shortName || CFG.brand || "").toUpperCase(), liveState.usersHere > 1 ? ` · ${liveState.usersHere} HERE` : "")), liveState.artist && React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 14,
      color: "var(--ink)",
      lineHeight: 1.2,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap"
    }
  }, liveState.artist.name), displaySong && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 0.6,
      color: "var(--text-3)",
      marginTop: 2,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      display: "flex",
      alignItems: "center",
      gap: 4
    }
  }, React.createElement("span", {
    style: {
      color: stageColor,
      fontSize: 9
    }
  }, "♫"), displaySong.song)), trialLive ? cs.phase === "locating" || cs.phase === "listening" ? React.createElement("button", {
    onClick: checkin.cancel,
    "data-checkin-phase": cs.phase,
    style: {
      height: 36,
      borderRadius: 36,
      cursor: "pointer",
      padding: "0 14px",
      border: "1px solid rgba(var(--ink-rgb),0.35)",
      background: "transparent",
      color: "var(--ink)",
      fontWeight: 700,
      fontSize: 9,
      letterSpacing: 1.2,
      fontFamily: "Geist Mono, monospace"
    }
  }, "CANCEL") : cs.phase === "saved" ? React.createElement("button", {
    "data-checkin-phase": "saved",
    onClick: () => window._pushNav?.({
      tab: "memories",
      memoriesNight: cs.night,
      memoriesView: "night",
      artist: null
    }),
    style: {
      height: 36,
      borderRadius: 36,
      border: "none",
      cursor: "pointer",
      padding: "0 14px",
      background: "var(--success)",
      color: "var(--on-success)",
      fontWeight: 700,
      fontSize: 9,
      letterSpacing: 1.2,
      fontFamily: "Geist Mono, monospace"
    }
  }, "✓ SAVED · VIEW") : React.createElement("button", {
    "data-checkin-phase": "idle",
    onClick: checkin.start,
    disabled: cs.phase === "review",
    style: {
      minHeight: 36,
      borderRadius: 36,
      border: "none",
      cursor: "pointer",
      padding: "0 14px",
      background: "linear-gradient(135deg, var(--signal), var(--signal))",
      color: "var(--on-signal)",
      fontWeight: 700,
      fontSize: 9,
      letterSpacing: 1.2,
      fontFamily: "Geist Mono, monospace",
      flexShrink: 0
    }
  }, "CHECK IN TO THIS SET") : React.createElement(React.Fragment, null, React.createElement("button", {
    onClick: handleShazam,
    disabled: liveState.listening,
    style: {
      width: 36,
      height: 36,
      borderRadius: 36,
      border: "none",
      cursor: "pointer",
      background: liveState.listening ? "rgba(var(--signal-rgb),0.27)" : "rgba(var(--signal-rgb),0.13)",
      color: stageColor,
      fontSize: 16,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      animation: liveState.listening ? "pulse 1s infinite" : "none",
      transition: "background 0.2s"
    },
    title: "What's playing?"
  }, liveState.listening ? "..." : "🎵"), React.createElement("button", {
    onClick: handleCapture,
    style: {
      height: 36,
      borderRadius: 36,
      border: "none",
      cursor: "pointer",
      padding: "0 14px",
      background: captured ? "var(--success)" : "linear-gradient(135deg, var(--signal), var(--signal))",
      color: "var(--ink)",
      fontWeight: 700,
      fontSize: 9,
      letterSpacing: 1.2,
      display: "flex",
      alignItems: "center",
      gap: 5,
      transition: "all 0.3s",
      fontFamily: "Geist Mono, monospace"
    }
  }, captured ? "✓ SAVED" : "CAPTURE"))), trialLive && (cs.phase === "locating" || cs.phase === "listening") && React.createElement(_CheckinStatus, {
    st: cs
  }), trialLive && cs.phase === "idle" && !checkinSeen && React.createElement("div", {
    "data-checkin-firstuse": true,
    style: {
      fontSize: 10,
      lineHeight: 1.4,
      color: "var(--text-3)",
      marginTop: 8
    }
  }, "Listens for up to 12 seconds to identify the track. Saves the song, set, stage, time, and location confidence — never the audio."), trialLive && cs.phase === "review" && React.createElement(LiveCheckinSheet, {
    st: cs,
    onPick: checkin.pick,
    onCancel: checkin.cancel,
    onSave: checkin.save
  }));
}
function _CheckinStatus({
  st
}) {
  var [, setN] = React.useState(0);
  React.useEffect(() => {
    var t = setInterval(() => setN(n => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  var left = st.phase === "listening" ? Math.max(0, 12 - Math.floor((Date.now() - (st.listenAt || Date.now())) / 1000)) : null;
  return React.createElement("div", {
    "data-checkin-status": st.phase,
    role: "status",
    className: "mono",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 6,
      marginTop: 8,
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      color: "var(--ink)"
    }
  }, React.createElement("span", {
    style: {
      width: 8,
      height: 8,
      borderRadius: 8,
      background: st.phase === "listening" ? "var(--alert)" : "rgba(var(--ink-rgb),0.5)",
      animation: "pulse 1s infinite"
    }
  }), st.phase === "listening" ? `🎙 LISTENING · UP TO ${left}S` : "FINDING YOUR STAGE…");
}
Object.assign(window, {
  NowPlayingBar,
  SpotifyScreen,
  MeScreen,
  MemoriesScreen,
  RecapScreen,
  archiveFestival,
  HomeMemoriesStrip,
  PackListCard,
  _isPlusSub,
  _setPlusSub,
  PlusGate,
  _purchasePlus,
  _restorePurchases,
  RC_PRODUCT_IDS,
  _canShare,
  _getCustomAccent,
  _setCustomAccent,
  _archiveRecap,
  _getRecapArchive,
  _canAccessFestival,
  _getTracklistForArtist
});