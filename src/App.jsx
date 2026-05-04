import { useState, useRef, useEffect, useCallback } from "react";

const themes = {
  light: {
    bg: "#f7f7f5",
    surface: "#ffffff",
    text: "#1c1c1c",
    textMuted: "#919189",
    textFaint: "#b8b8b0",
    border: "#e8e6e2",
    accent: "#6b9080",
    accentSoft: "#e6efea",
    accentText: "#4a7464",
    tagBg: "#e6efea",
    tagText: "#4a7464",
    tagBorder: "#c2d8ce",
    pauseText: "#c07a56",
    pauseBg: "#fdf0ea",
    resumeText: "#6b9080",
    resumeBg: "#eef5f1",
    inputBg: "#ffffff",
    rowAlt: "#fafaf8",
    toggle: "#e8e6e2",
  },
  dark: {
    bg: "#141414",
    surface: "#1c1c1c",
    text: "#e2e2de",
    textMuted: "#7a7a74",
    textFaint: "#4e4e4a",
    border: "#2a2a28",
    accent: "#7faa96",
    accentSoft: "#1a2e24",
    accentText: "#7faa96",
    tagBg: "#1a2e24",
    tagText: "#7faa96",
    tagBorder: "#2a4a3a",
    pauseText: "#d49070",
    pauseBg: "#2a1e18",
    resumeText: "#7faa96",
    resumeBg: "#1a2e24",
    inputBg: "#1c1c1c",
    rowAlt: "#181818",
    toggle: "#2a2a28",
  },
};

const formatTime = (d) =>
  [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");

const formatDate = (d) =>
  d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });

const formatMs = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `+${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

const parseTags = (text) => {
  const r = /#([a-zA-Z0-9_-]+)/g;
  const t = [];
  let m;
  while ((m = r.exec(text))) t.push(m[1]);
  return [...new Set(t)];
};

const RenderObs = ({ text, c }) => {
  const parts = text.split(/(#[a-zA-Z0-9_-]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("#") ? (
          <span key={i} style={{
            display: "inline-block", background: c.tagBg, color: c.tagText,
            fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 3,
            margin: "0 3px", fontFamily: "'JetBrains Mono', monospace",
            border: `1px solid ${c.tagBorder}`, textAlign: 'left'
          }}>{p}</span>
        ) : (<span key={i}>{p}</span>)
      )}
    </>
  );
};

export default function ObservationNotes() {
  const [mode, setMode] = useState("light");
  const c = themes[mode];

  const [entries, setEntries] = useState([]);
  const [input, setInput] = useState("");
  const [sessionStart, setSessionStart] = useState(() => new Date());
  const [sessionTitle, setSessionTitle] = useState("");
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [pausedMs, setPausedMs] = useState(0);
  const [pauseStartedAt, setPauseStartedAt] = useState(null);

  const inputRef = useRef(null);
  const titleRef = useRef(null);
  const scrollRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }, [entries]);

  const getElapsedMs = useCallback((now) => {
    const raw = now - sessionStart;
    const cp = isPaused && pauseStartedAt ? now - pauseStartedAt : 0;
    return raw - pausedMs - cp;
  }, [sessionStart, pausedMs, isPaused, pauseStartedAt]);

  const handlePauseToggle = () => {
    const now = Date.now();
    if (isPaused) {
      setPausedMs((p) => p + (now - pauseStartedAt));
      setPauseStartedAt(null); setIsPaused(false);
      setEntries((p) => [...p, { id: crypto.randomUUID(), type: "resume", timestamp: new Date(now), clock: formatTime(new Date(now)) }]);
      inputRef.current?.focus();
    } else {
      setPauseStartedAt(now); setIsPaused(true);
      setEntries((p) => [...p, { id: crypto.randomUUID(), type: "pause", timestamp: new Date(now), clock: formatTime(new Date(now)) }]);
    }
  };

  const handleReset = () => {
    const n = entries.filter((e) => !e.type).length;
    if (n === 0 || window.confirm(`Clear ${n} observation${n !== 1 ? "s" : ""}?`)) {
      setEntries([]); setInput(""); setSessionTitle(""); setSessionStart(new Date());
      setIsPaused(false); setPausedMs(0); setPauseStartedAt(null);
      inputRef.current?.focus();
    }
  };

  const handleSubmit = () => {
    if (isPaused) return;
    const t = input.trim();
    if (!t) return;
    const now = new Date();
    setEntries((p) => [...p, {
      id: crypto.randomUUID(), text: t, tags: parseTags(t),
      timestamp: now, clock: formatTime(now), elapsed: formatMs(getElapsedMs(now.getTime())),
    }]);
    setInput(""); inputRef.current?.focus();
  };

  const handleKeyDown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSubmit(); } };

  const obs = entries.filter((e) => !e.type);
  const allTags = [...new Set(obs.flatMap((e) => e.tags || []))];

  const handleCSV = () => {
    const title = sessionTitle || "Observation Session";
    const esc = (s) => `"${(s || "").replace(/"/g, '""')}"`;
    let idx = 0;
    const rows = entries.map((e) => {
      if (e.type) return ["", e.clock, "", `[${e.type === "pause" ? "Paused" : "Resumed"}]`, ""].map(esc).join(",");
      idx++;
      return [idx, e.clock, e.elapsed, e.text, (e.tags || []).join("; ")].map(esc).join(",");
    });
    const csv = [["#", "Time", "Elapsed", "Observation", "Tags"].join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url;
    a.download = `${title.replace(/\s+/g, "-").toLowerCase()}-${formatTime(sessionStart).replace(/:/g, "")}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  const handleExport = () => {
    const title = sessionTitle || "Observation Session";
    const date = formatDate(sessionStart);
    let idx = 0;
    const rows = entries.map((e) => {
      if (e.type) return `<tr><td colspan="4" style="padding:10px 20px;color:#999;font-size:12px;font-family:'JetBrains Mono',monospace;border-bottom:1px solid #eee;">${e.clock} — ${e.type === "pause" ? "Paused" : "Resumed"}</td></tr>`;
      idx++;
      const tagH = (e.tags || []).map((t) => `<span style="display:inline-block;background:#e6efea;color:#4a7464;font-size:10px;font-weight:600;padding:1px 6px;border-radius:3px;margin-right:4px;font-family:'JetBrains Mono',monospace;border:1px solid #c2d8ce;">#${t}</span>`).join("");
      return `<tr style="background:${idx % 2 === 0 ? '#fafaf8' : '#fff'}">
        <td style="padding:8px 20px;border-bottom:1px solid #eee;color:#999;font-size:12px;font-family:'JetBrains Mono',monospace;">${idx}</td>
        <td style="padding:8px 16px;border-bottom:1px solid #eee;font-family:'JetBrains Mono',monospace;font-size:12px;">${e.clock}</td>
        <td style="padding:8px 16px;border-bottom:1px solid #eee;font-family:'JetBrains Mono',monospace;font-size:12px;color:#999;">${e.elapsed}</td>
        <td style="padding:8px 16px;border-bottom:1px solid #eee;font-size:14px;line-height:1.6;font-family:'Outfit',sans-serif;">${e.text}${tagH ? "<br/>" + tagH : ""}</td>
      </tr>`;
    }).join("");

    const html = `<!DOCTYPE html><html><head><title>${title}</title>
      <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Outfit:wght@300;400;500;600&display=swap" rel="stylesheet">
      <style>@page{margin:.75in}body{font-family:'Outfit',sans-serif;color:#1c1c1c;margin:0;padding:48px;background:#fff}table{width:100%;border-collapse:collapse}th{text-align:left;padding:10px 16px;border-bottom:2px solid #1c1c1c;font-size:10px;text-transform:uppercase;letter-spacing:.1em;color:#999;font-family:'JetBrains Mono',monospace}</style>
      </head><body>
      <h1 style="font-size:20px;font-weight:500;margin:0 0 4px;">${title}</h1>
      <p style="font-size:12px;color:#999;margin:0 0 32px;font-family:'JetBrains Mono',monospace;">${date} · ${formatTime(sessionStart)} · ${obs.length} observations</p>
      <table><thead><tr><th>#</th><th>Time</th><th>Elapsed</th><th>Observation</th></tr></thead><tbody>${rows}</tbody></table>
      </body></html>`;
    const w = window.open("", "_blank");
    if (w) { w.document.write(html); w.document.close(); setTimeout(() => w.print(), 400); }
  };

  const mono = "'JetBrains Mono', monospace";
  const sans = "'Outfit', sans-serif";

  return (
    <div style={{
      minHeight: "100vh", height: "100vh", background: c.bg, color: c.text,
      fontFamily: sans, display: "flex", flexDirection: "column",
      transition: "background 0.3s, color 0.3s",
    }}>
      <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Outfit:wght@300;400;500;600&display=swap" rel="stylesheet" />

      {/* ── Header ── */}
      <div style={{
        padding: "28px 32px 22px", borderBottom: `1.5px solid ${c.border}`,
        display: "flex", alignItems: "flex-start", justifyContent: "space-between",
        flexWrap: "wrap", gap: 16, transition: "border-color 0.3s",
      }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {isEditingTitle ? (
              <input
                ref={titleRef} value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                onBlur={() => setIsEditingTitle(false)}
                onKeyDown={(e) => e.key === "Enter" && setIsEditingTitle(false)}
                placeholder="Session title..."
                style={{
                  fontFamily: sans, fontSize: 20, fontWeight: 500,
                  border: "none", borderBottom: `2px solid ${c.accent}`,
                  background: "transparent", outline: "none", padding: "0 0 4px",
                  color: c.text, width: "100%", maxWidth: 320,
                }}
                autoFocus
              />
            ) : (
              <h1
                onClick={() => { setIsEditingTitle(true); setTimeout(() => titleRef.current?.focus(), 0); }}
                style={{ fontSize: 20, fontWeight: 500, margin: 0, cursor: "pointer", letterSpacing: "-0.01em" }}
              >
                {sessionTitle || "Observation Session"}
              </h1>
            )}
            {isPaused && (
              <span style={{
                fontSize: 10, color: c.pauseText, fontFamily: mono,
                fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase",
                background: c.pauseBg, padding: "3px 8px", borderRadius: 3,
              }}>paused</span>
            )}
          </div>
          <p style={{ fontSize: 12, color: c.textMuted, margin: "6px 0 0", fontFamily: mono }}>
            {formatDate(sessionStart)} · {formatTime(sessionStart)}
          </p>
        </div>

        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          {/* Theme toggle */}
          <button
            onClick={() => setMode((m) => m === "light" ? "dark" : "light")}
            style={{
              width: 36, height: 36, borderRadius: "50%", border: `1.5px solid ${c.border}`,
              background: c.toggle, cursor: "pointer", display: "flex",
              alignItems: "center", justifyContent: "center", fontSize: 16,
              transition: "all 0.3s", padding: 0,
            }}
            title={mode === "light" ? "Dark mode" : "Light mode"}
          >
            {mode === "light" ? "●" : "○"}
          </button>

          <div style={{ width: 1, height: 20, background: c.border, margin: "0 4px" }} />

          <button onClick={handlePauseToggle} style={{
            padding: "7px 14px", fontSize: 12, fontWeight: 500, fontFamily: sans,
            background: isPaused ? c.accent : "transparent",
            color: isPaused ? (mode === "dark" ? "#141414" : "#fff") : c.textMuted,
            border: `1.5px solid ${isPaused ? c.accent : c.border}`,
            borderRadius: 6, cursor: "pointer", transition: "all 0.2s",
          }}>
            {isPaused ? "Resume" : "Pause"}
          </button>
          <button onClick={handleReset} style={{
            padding: "7px 14px", fontSize: 12, fontWeight: 500, fontFamily: sans,
            background: "transparent", color: c.textMuted,
            border: `1.5px solid ${c.border}`, borderRadius: 6, cursor: "pointer",
          }}>New</button>
          <button onClick={handleCSV} disabled={obs.length === 0} style={{
            padding: "7px 14px", fontSize: 12, fontWeight: 500, fontFamily: sans,
            background: "transparent", color: obs.length ? c.textMuted : c.textFaint,
            border: `1.5px solid ${c.border}`, borderRadius: 6,
            cursor: obs.length ? "pointer" : "default", opacity: obs.length ? 1 : 0.5,
          }}>CSV</button>
          <button onClick={handleExport} disabled={obs.length === 0} style={{
            padding: "7px 14px", fontSize: 12, fontWeight: 500, fontFamily: sans,
            background: obs.length ? c.accent : c.textFaint,
            color: mode === "dark" ? "#141414" : "#fff",
            border: "none", borderRadius: 6,
            cursor: obs.length ? "pointer" : "default", opacity: obs.length ? 1 : 0.5,
          }}>PDF</button>
        </div>
      </div>

      {/* ── Tags ── */}
      {allTags.length > 0 && (
        <div style={{
          padding: "12px 32px", display: "flex", gap: 6, flexWrap: "wrap",
          alignItems: "center", borderBottom: `1px solid ${c.border}`,
        }}>
          <span style={{ fontSize: 10, color: c.textFaint, fontFamily: mono, textTransform: "uppercase", letterSpacing: "0.08em", marginRight: 6 }}>
            Tags
          </span>
          {allTags.map((t) => (
            <span key={t} style={{
              display: "inline-block", background: c.tagBg, color: c.tagText,
              fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 3,
              fontFamily: mono, border: `1px solid ${c.tagBorder}`,
            }}>#{t}</span>
          ))}
        </div>
      )}

      {/* ── Entries (chat-anchored via spacer + auto-scroll) ── */}
      <div ref={scrollRef} style={{
        flex: 1, overflow: "auto", display: "flex", flexDirection: "column", padding: 0,
      }}>
        {entries.length === 0 ? (
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "32px", color: c.textFaint }}>
            <div style={{ textAlign: "center" }}>
              <p style={{ margin: "0 0 8px", fontSize: 17, fontWeight: 300 }}>No observations yet</p>
              <p style={{ margin: 0, fontSize: 12, fontFamily: mono }}>
                Enter to log · #tags inline
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Spacer pushes entries to the bottom when few */}
            <div style={{ flex: 1, minHeight: 0 }} />
            {/* Column labels */}
            <div style={{
              display: "grid", gridTemplateColumns: "48px 84px 84px 1fr",
              borderBottom: `1.5px solid ${c.border}`,
              position: "sticky", top: 0, background: c.bg, zIndex: 1,
              transition: "background 0.3s",
            }}>
              {["#", "Time", "Elapsed", "Observation"].map((h, i) => (
                <div key={h} style={{
                  padding: i === 0 ? "14px 16px 14px 32px" : "14px 16px",
                  fontSize: 10, fontWeight: 600, textTransform: "uppercase",
                  letterSpacing: "0.1em", color: c.textMuted, fontFamily: mono,
                }}>{h}</div>
              ))}
            </div>
            {/* Rows in chronological order */}
            {entries.map((entry) => {
              if (entry.type) {
                const isP = entry.type === "pause";
                return (
                  <div key={entry.id} style={{
                    padding: "10px 32px", borderBottom: `1px solid ${c.border}`,
                    color: isP ? c.pauseText : c.resumeText,
                    background: isP ? c.pauseBg : c.resumeBg,
                    fontSize: 11, fontFamily: mono, fontWeight: 600,
                    letterSpacing: "0.04em", transition: "background 0.3s",
                  }}>
                    {entry.clock} — {isP ? "paused" : "resumed"}
                  </div>
                );
              }
              const idx = entries.slice(0, entries.indexOf(entry) + 1).filter((e) => !e.type).length;
              return (
                <div key={entry.id} style={{
                  display: "grid",
                  gridTemplateColumns: "48px 84px 84px 1fr",
                  borderBottom: `1px solid ${c.border}`,
                  background: idx % 2 === 0 ? c.rowAlt : "transparent",
                  animation: "obsIn 0.15s ease-out",
                  transition: "background 0.3s",
                }}>
                  <div style={{
                    padding: "14px 16px 14px 32px",
                    fontVariantNumeric: "tabular-nums", color: c.textFaint,
                    fontSize: 12, fontFamily: mono,
                  }}>{idx}</div>
                  <div style={{
                    padding: "14px 16px",
                    fontFamily: mono, fontSize: 12, fontVariantNumeric: "tabular-nums",
                    whiteSpace: "nowrap",
                  }}>{entry.clock}</div>
                  <div style={{
                    padding: "14px 16px",
                    fontFamily: mono, fontSize: 12, fontVariantNumeric: "tabular-nums",
                    whiteSpace: "nowrap", color: c.textMuted,
                  }}>{entry.elapsed}</div>
                  <div style={{
                    padding: "14px 16px", textAlign: "left",
                    fontSize: 15, lineHeight: 1.65, fontWeight: 400,
                  }}><RenderObs text={entry.text} c={c} /></div>
                </div>
              );
            })}
          </>
        )}
      </div>

      {/* ── Input ── */}
      <div style={{
        padding: "20px 32px", borderTop: `1.5px solid ${c.border}`,
        background: c.bg, position: "sticky", bottom: 0,
        transition: "background 0.3s, border-color 0.3s",
      }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span style={{
            fontFamily: mono, fontSize: 12, fontWeight: 600,
            color: isPaused ? c.pauseText : c.accent,
            whiteSpace: "nowrap", minWidth: 56,
          }}>
            {isPaused ? "—:—" : formatMs(getElapsedMs(Date.now()))}
          </span>
          <input
            ref={inputRef} value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isPaused}
            placeholder={isPaused ? "Session paused" : "Log observation..."}
            style={{
              flex: 1, padding: "14px 18px", fontSize: 15,
              fontFamily: sans, fontWeight: 400,
              border: `1.5px solid ${c.border}`,
              borderRadius: 8, background: isPaused ? c.bg : c.inputBg,
              color: c.text, outline: "none",
              transition: "border-color 0.2s, background 0.3s",
              opacity: isPaused ? 0.4 : 1,
            }}
            onFocus={(e) => !isPaused && (e.target.style.borderColor = c.accent)}
            onBlur={(e) => (e.target.style.borderColor = c.border)}
          />
        </div>
        <p style={{
          fontSize: 11, color: c.textFaint, margin: "10px 0 0",
          textAlign: "right", fontFamily: mono,
        }}>
          {obs.length} obs{allTags.length > 0 ? ` · ${allTags.length} tags` : ""}
        </p>
      </div>

      <style>{`
        @keyframes obsIn {
          from { opacity: 0; transform: translateY(3px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
