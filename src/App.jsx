import { useCallback, useEffect, useState } from "react";
import { API_BASE, AUTH_STORAGE_KEY, clearAuth, getRemainingMs, isExpired, loadAuth, saveAuth } from "./auth";
import AuthPage from "./AuthPage";
import PdfExtractor from "./PdfExtractor";

const VIEW_TITLES = {
  extract: "PDF Extractor",
  profile: "My Profile",
};

function LogoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="13" y2="17" />
    </svg>
  );
}

function ExtractIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function getInitials(user) {
  const name = (user?.full_name || "").trim();
  if (name) {
    const parts = name.split(/\s+/);
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
  }
  return (user?.mobile || "U").slice(-2);
}

function readInitialSession() {
  const saved = loadAuth();
  if (!saved || !saved.user?.mobile) {
    if (saved) clearAuth();
    return { auth: null, notice: "" };
  }
  if (isExpired(saved.expires_at)) {
    clearAuth();
    return {
      auth: null,
      notice: "Your session expired after 7 days. Please log in again.",
    };
  }
  return { auth: saved, notice: "" };
}

const THEME_KEY = "docextract_theme";

const THEMES = [
  { id: "aurora", label: "Aurora", swatch: "linear-gradient(135deg, #6366f1, #ec4899, #06b6d4)" },
  { id: "sunset", label: "Sunset", swatch: "linear-gradient(135deg, #f97316, #ec4899, #8b5cf6)" },
  { id: "emerald", label: "Emerald", swatch: "linear-gradient(135deg, #0d9488, #10b981, #38bdf8)" },
  { id: "ocean", label: "Ocean", swatch: "linear-gradient(135deg, #2563eb, #06b6d4, #6366f1)" },
];

function readInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return THEMES.some((t) => t.id === saved) ? saved : "aurora";
  } catch {
    return "aurora";
  }
}

export default function App() {
  const [initial] = useState(readInitialSession);
  const [auth, setAuth] = useState(initial.auth);
  const [notice, setNotice] = useState(initial.notice);
  const [activeView, setActiveView] = useState("extract");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState(readInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const [pName, setPName] = useState(initial.auth?.user?.full_name || "");
  const [pMobile, setPMobile] = useState(initial.auth?.user?.mobile || "");
  const [pEmail, setPEmail] = useState(initial.auth?.user?.email || "");
  const [pBusy, setPBusy] = useState(false);
  const [pMsg, setPMsg] = useState("");
  const [pErr, setPErr] = useState("");

  const syncProfileForm = useCallback((user) => {
    setPName(user?.full_name || "");
    setPMobile(user?.mobile || "");
    setPEmail(user?.email || "");
  }, []);

  const navigate = useCallback((view) => {
    setActiveView(view);
    setSidebarOpen(false);
    if (view === "profile") {
      setPMsg("");
      setPErr("");
    }
  }, []);

  const forceLogout = useCallback((message = "") => {
    clearAuth();
    setAuth(null);
    setSidebarOpen(false);
    setActiveView("extract");
    setNotice(message);
  }, []);

  const handleAuth = useCallback((data) => {
    saveAuth(data);
    setAuth(data);
    syncProfileForm(data.user);
    setActiveView("extract");
    setNotice("");
    setPMsg("");
    setPErr("");
  }, [syncProfileForm]);

  const handleLogout = useCallback(async () => {
    const token = auth?.token;
    if (token) {
      await fetch(`${API_BASE}/auth/logout/`, {
        method: "POST",
        headers: { Authorization: `Token ${token}` },
      }).catch(() => {});
    }
    forceLogout("You have been logged out.");
  }, [auth, forceLogout]);

  // Verify saved token and refresh user profile on login/reload.
  useEffect(() => {
    if (!auth?.token) return;
    let cancelled = false;
    fetch(`${API_BASE}/auth/me/`, {
      headers: { Authorization: `Token ${auth.token}` },
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          forceLogout("Your session expired or is no longer valid. Please log in again.");
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            const updated = { ...auth, user: data.user, expires_at: data.expires_at };
            saveAuth(updated);
            setAuth(updated);
            syncProfileForm(data.user);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [auth?.token, forceLogout, syncProfileForm]);

  // Automatically log out as soon as the 7-day token expires.
  useEffect(() => {
    if (!auth?.expires_at) return;
    const remaining = getRemainingMs(auth.expires_at);
    if (remaining <= 0) {
      forceLogout("Your session expired after 7 days. Please log in again.");
      return;
    }
    const timer = setTimeout(() => {
      forceLogout("Your session expired after 7 days. Please log in again.");
    }, remaining);
    return () => clearTimeout(timer);
  }, [auth?.expires_at, forceLogout]);

  // Sync logout/login across multiple browser tabs.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== AUTH_STORAGE_KEY) return;
      const saved = loadAuth();
      if (!saved || isExpired(saved.expires_at)) {
        setAuth(null);
      } else {
        setAuth(saved);
        syncProfileForm(saved.user);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [syncProfileForm]);

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!auth?.token) return;
    setPBusy(true);
    setPMsg("");
    setPErr("");
    try {
      const res = await fetch(`${API_BASE}/auth/profile/`, {
        method: "PATCH",
        headers: {
          Authorization: `Token ${auth.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          full_name: pName.trim(),
          mobile: pMobile.trim(),
          email: pEmail.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 401) {
        forceLogout(body.detail || "Your session expired. Please log in again.");
        return;
      }
      if (!res.ok) {
        throw new Error(body.error || body.detail || `Update failed (${res.status})`);
      }
      const updated = { ...auth, user: body.user };
      saveAuth(updated);
      setAuth(updated);
      syncProfileForm(body.user);
      setPMsg(body.message || "Profile updated successfully.");
    } catch (err) {
      setPErr(err.message);
    } finally {
      setPBusy(false);
    }
  }

  if (!auth) {
    return <AuthPage onAuth={handleAuth} notice={notice} />;
  }

  const expiryShort = new Date(auth.expires_at).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const expiryFull = new Date(auth.expires_at).toLocaleString();
  const displayName = auth.user?.full_name || auth.user?.mobile;
  const initials = getInitials(auth.user);
  const joinedText = auth.user?.date_joined
    ? new Date(auth.user.date_joined).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar${sidebarOpen ? " open" : ""}`} aria-label="Sidebar navigation">
        <div className="sidebar-top">
          <div className="brand">
            <div className="brand-mark"><LogoIcon /></div>
            <div>
              <span className="brand-name">DocExtract</span>
              <span className="brand-tag">PDF &amp; RC Tool</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm sidebar-close"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="sidebar-section-label">Workspace</div>
        <nav className="nav-list">
          <button
            type="button"
            className={`nav-item${activeView === "extract" ? " active" : ""}`}
            onClick={() => navigate("extract")}
          >
            <ExtractIcon />
            <span>PDF Extractor</span>
          </button>

          <button
            type="button"
            className={`nav-item${activeView === "profile" ? " active" : ""}`}
            onClick={() => {
              syncProfileForm(auth.user);
              navigate("profile");
            }}
          >
            <UserIcon />
            <span>My Profile</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="session-card" title={`Session expires ${expiryFull}`}>
            <span className="session-dot" />
            <span>Active until <strong>{expiryShort}</strong></span>
          </div>

          <button
            type="button"
            className="sidebar-user"
            onClick={() => {
              syncProfileForm(auth.user);
              navigate("profile");
            }}
          >
            <div className="avatar">{initials}</div>
            <div className="user-text">
              <span className="user-name">{displayName}</span>
              <span className="user-sub">{auth.user?.mobile}</span>
            </div>
          </button>

          <button type="button" className="btn btn-secondary btn-sm btn-block" onClick={handleLogout}>
            <LogoutIcon />
            Logout
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-inner">
            <div className="topbar-left">
              <button
                type="button"
                className="btn btn-ghost btn-sm menu-btn"
                aria-label="Open menu"
                onClick={() => setSidebarOpen(true)}
              >
                <MenuIcon />
              </button>
              <span className="page-crumb">{VIEW_TITLES[activeView]}</span>
            </div>
            <div className="user-area">
              <div className="theme-switcher" role="group" aria-label="Color theme">
                <span className="theme-label">Theme</span>
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`theme-dot${theme === t.id ? " active" : ""}`}
                    title={`${t.label} theme`}
                    aria-label={`${t.label} theme`}
                    style={{ background: t.swatch }}
                    onClick={() => setTheme(t.id)}
                  />
                ))}
              </div>
            </div>
          </div>
        </header>

        <div style={{ display: activeView === "extract" ? "block" : "none" }}>
          <PdfExtractor
            headers={{ Authorization: `Token ${auth.token}` }}
            onUnauthorized={(msg) => forceLogout(msg || "Your session expired. Please log in again.")}
          />
        </div>

        {activeView === "profile" && (
          <main className="workspace">
            <div className="hero">
              <div>
                <h1>My Profile</h1>
                <p>Update your name, mobile login number, or email address.</p>
              </div>
            </div>

            <section className="card profile-card-max">
              <div className="profile-summary">
                <div className="avatar avatar-lg">{initials}</div>
                <div>
                  <div className="profile-summary-name">{displayName}</div>
                  <div className="profile-summary-meta">
                    {auth.user?.mobile}
                    {joinedText ? ` • Joined ${joinedText}` : ""}
                  </div>
                </div>
              </div>

              <form className="auth-form" onSubmit={handleSaveProfile}>
                <div className="field">
                  <label htmlFor="prof-name">Full name</label>
                  <input
                    id="prof-name"
                    className="input"
                    type="text"
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    placeholder="Enter your name"
                  />
                </div>
                <div className="field">
                  <label htmlFor="prof-mobile">Mobile number</label>
                  <input
                    id="prof-mobile"
                    className="input"
                    type="tel"
                    inputMode="numeric"
                    value={pMobile}
                    onChange={(e) => setPMobile(e.target.value)}
                    placeholder="10-digit mobile number"
                  />
                </div>
                <div className="field">
                  <label htmlFor="prof-email">Email</label>
                  <input
                    id="prof-email"
                    className="input"
                    type="email"
                    value={pEmail}
                    onChange={(e) => setPEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>

                <div className="alert alert-info" style={{ fontSize: 12.5 }}>
                  Session expires automatically on <strong>{expiryFull}</strong>.
                </div>

                {pMsg && <div className="alert alert-success" role="status">{pMsg}</div>}
                {pErr && <div className="alert alert-error" role="alert">{pErr}</div>}

                <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 4 }}>
                  <button type="submit" className="btn btn-primary" disabled={pBusy}>
                    {pBusy ? (
                      <>
                        <span className="spinner" />
                        Saving…
                      </>
                    ) : (
                      "Save changes"
                    )}
                  </button>
                </div>
              </form>
            </section>
          </main>
        )}
      </div>
    </div>
  );
}
