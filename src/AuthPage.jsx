import { useState } from "react";
import { API_BASE } from "./auth";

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

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export default function AuthPage({ onAuth, notice = "" }) {
  const [mode, setMode] = useState("login");
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function switchMode(next) {
    setMode(next);
    setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const digits = mobile.replace(/[\s\-().+]+/g, "");
    if (!/^\d{10,15}$/.test(digits)) {
      setError("Please enter a valid mobile number (10 to 15 digits).");
      return;
    }
    if (!password) {
      setError("Password is required.");
      return;
    }

    if (mode === "register") {
      if (password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirm) {
        setError("Passwords do not match.");
        return;
      }
    }

    setBusy(true);
    try {
      const payload =
        mode === "register"
          ? {
              full_name: fullName.trim(),
              mobile: mobile.trim(),
              email: email.trim(),
              password,
            }
          : { mobile: mobile.trim(), password };

      const res = await fetch(`${API_BASE}/auth/${mode}/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || body.detail || `Request failed (${res.status})`);
      }
      onAuth(body);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <div className="auth-layout">
        <aside className="auth-hero">
          <div className="brand">
            <div className="brand-mark"><LogoIcon /></div>
            <div>
              <span className="brand-name">DocExtract</span>
              <span className="brand-tag">Smart PDF &amp; RC Extraction</span>
            </div>
          </div>

          <div>
            <h2>Turn hundreds of PDFs into clean spreadsheets in seconds.</h2>
            <p>
              Teach the extractor once with a sample PDF and key/value pairs, then run it across an entire ZIP batch.
            </p>
            <ul className="auth-features">
              <li>
                <span className="auth-feat-icon"><CheckIcon /></span>
                Sample PDF layout &amp; pattern learning
              </li>
              <li>
                <span className="auth-feat-icon"><CheckIcon /></span>
                Batch extract up to 400 PDFs per ZIP
              </li>
              <li>
                <span className="auth-feat-icon"><CheckIcon /></span>
                Export cleanly to PDF, CSV, and Excel
              </li>
              <li>
                <span className="auth-feat-icon"><CheckIcon /></span>
                Secure 7-day token session with auto-logout
              </li>
            </ul>
          </div>

          <div className="auth-hero-foot">Mobile-number login • Encrypted token auth</div>
        </aside>

        <section className="auth-panel">
          {notice && (
            <div className="alert alert-warn" role="status" style={{ marginBottom: 18 }}>
              {notice}
            </div>
          )}

          <h1>{mode === "register" ? "Create your account" : "Welcome back"}</h1>
          <p className="auth-panel-sub">
            {mode === "register"
              ? "Register with your mobile number to get started."
              : "Sign in with your mobile number to continue."}
          </p>

          <div className="segmented" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`seg-btn${mode === "login" ? " active" : ""}`}
              onClick={() => switchMode("login")}
            >
              Login
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`seg-btn${mode === "register" ? " active" : ""}`}
              onClick={() => switchMode("register")}
            >
              Register
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === "register" && (
              <div className="field">
                <label htmlFor="auth-fullname">Full name (optional)</label>
                <input
                  id="auth-fullname"
                  className="input"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your name"
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="auth-mobile">Mobile number</label>
              <input
                id="auth-mobile"
                className="input"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="e.g. 9876543210"
              />
            </div>

            {mode === "register" && (
              <div className="field">
                <label htmlFor="auth-email">Email (optional)</label>
                <input
                  id="auth-email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                className="input"
                type="password"
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "register" ? "At least 6 characters" : "Enter password"}
              />
            </div>

            {mode === "register" && (
              <div className="field">
                <label htmlFor="auth-confirm">Confirm password</label>
                <input
                  id="auth-confirm"
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Re-enter password"
                />
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
              {busy ? (
                <>
                  <span className="spinner" />
                  Please wait…
                </>
              ) : mode === "register" ? (
                "Create account"
              ) : (
                "Sign in"
              )}
            </button>

            {error && <div className="alert alert-error" role="alert">{error}</div>}
          </form>

          <p className="auth-foot">
            Sessions automatically expire after 7 days for your security.
          </p>
        </section>
      </div>
    </main>
  );
}
