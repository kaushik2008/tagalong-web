import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button, ErrorNote, INPUT } from '../components/ui.jsx';
import { api, getConfig } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

const GIS_SRC = 'https://accounts.google.com/gsi/client';

function loadGoogle() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const existing = document.querySelector(`script[src="${GIS_SRC}"]`);
    const script = existing || document.createElement('script');
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => reject(new Error('Could not load Google sign-in')));
    if (!existing) {
      script.src = GIS_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
    return undefined;
  });
}

export function BrandPanel() {
  return (
    <div className="flex shrink-0 flex-col justify-center gap-5 bg-navy px-6 py-10 lg:min-h-screen lg:w-[640px] lg:px-20">
      <div className="flex size-16 items-center justify-center rounded-[18px] bg-gold text-[26px] font-bold text-navy">TA</div>
      <p className="text-4xl font-bold text-white lg:text-[52px]">Find people to tag along with.</p>
      <p className="text-lg text-subtle">
        Target runs, dinners, study sessions and South Bay trips, with verified Berkeley students.
      </p>
    </div>
  );
}

export default function Login() {
  const { user, loading, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from || '/';
  const [config, setConfig] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('kaushik@berkeley.edu');
  const googleSlot = useRef(null);

  const finish = async (token) => {
    await signIn(token);
    navigate(from, { replace: true });
  };

  useEffect(() => {
    getConfig().then(setConfig).catch((err) => setError(err.message));
  }, []);

  // The official Google button is rendered invisibly on top of our styled button, so a click
  // on "Continue with Google" opens Google's own account chooser.
  useEffect(() => {
    if (!config?.googleClientId) return undefined;
    let cancelled = false;
    loadGoogle().then(() => {
      if (cancelled || !googleSlot.current) return;
      window.google.accounts.id.initialize({
        client_id: config.googleClientId,
        hd: 'berkeley.edu',
        callback: async ({ credential }) => {
          setBusy(true);
          setError('');
          try {
            const { token } = await api('/auth/google', { method: 'POST', body: { credential } });
            await finish(token);
          } catch (err) {
            setError(err.message);
          } finally {
            setBusy(false);
          }
        },
      });
      window.google.accounts.id.renderButton(googleSlot.current, {
        type: 'standard', size: 'large', width: Math.min(400, googleSlot.current.offsetWidth || 400),
      });
    }).catch((err) => setError(err.message));
    return () => { cancelled = true; };
  }, [config]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!loading && user) return <Navigate to={from} replace />;

  const devSignIn = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { token } = await api('/auth/dev', { method: 'POST', body: { email } });
      await finish(token);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const googleReady = Boolean(config?.googleClientId);

  return (
    <div className="flex min-h-screen flex-col bg-page lg:flex-row">
      <BrandPanel />
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-8 lg:px-10">
        <div className="flex w-full max-w-[560px] flex-col gap-6 rounded-[20px] border border-line bg-surface px-6 py-10 lg:px-10 lg:py-14">
          <h1 className="text-[34px] font-bold text-navy">Sign in to TagAlong</h1>
          <p className="text-lg text-muted">Use your Berkeley Google account. Only @berkeley.edu emails can sign in.</p>

          <div className="relative w-full">
            <Button className="w-full" disabled={!googleReady || busy} tabIndex={googleReady ? -1 : 0}>
              Continue with Google
            </Button>
            {googleReady ? (
              <div ref={googleSlot} className="absolute inset-0 flex items-center justify-center overflow-hidden opacity-[0.01]" />
            ) : null}
          </div>
          {config && !googleReady ? (
            <p className="text-sm text-muted">
              Google sign-in is not set up on this server yet (add <code>GOOGLE_CLIENT_ID</code>).
              {config.devLogin ? ' Use the dev sign-in below for now.' : ''}
            </p>
          ) : null}

          <ErrorNote>{error}</ErrorNote>
          <p className="text-[15px] text-muted">New here? Your profile is created on first sign-in.</p>

          {config?.devLogin ? (
            <form onSubmit={devSignIn} className="flex flex-col gap-3 rounded-[14px] bg-subtle p-4">
              <label htmlFor="dev-email" className="text-[13px] font-semibold text-muted">
                Dev sign-in (local testing only, no password)
              </label>
              <div className="flex flex-wrap gap-[10px]">
                <input
                  id="dev-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@berkeley.edu"
                  className={`${INPUT} min-w-0 flex-1 !py-[11px]`}
                />
                <Button type="submit" variant="small-primary" disabled={busy}>Sign in</Button>
              </div>
              <p className="text-[13px] text-muted">
                {config.demoData
                  ? 'Seeded demo accounts: kaushik, maya, jordan, priya, alex, sam, dev, ana, ben, chloe, noah, lily (all @berkeley.edu).'
                  : 'Any @berkeley.edu address works. A new one starts with an empty profile.'}
              </p>
            </form>
          ) : null}
        </div>
      </main>
    </div>
  );
}
