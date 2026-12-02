import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { BrandPanel } from './Login.jsx';
import { Button, Chip, ErrorNote, Field } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

export const YEARS = ['1st year', '2nd year', '3rd year', '4th year', '5th year+', 'Grad student'];

/** First sign-in: name (from Google), year, optional major. */
export default function Welcome() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState(user.name || '');
  const [year, setYear] = useState('');
  const [major, setMajor] = useState(user.major || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user.year) return <Navigate to="/" replace />;

  const save = async (event) => {
    event.preventDefault();
    if (!year) return setError('Pick your year');
    setBusy(true);
    setError('');
    try {
      await api('/me', { method: 'PATCH', body: { name, year, major } });
      await refresh();
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
    return undefined;
  };

  return (
    <div className="flex min-h-screen flex-col bg-page lg:flex-row">
      <BrandPanel />
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-8 lg:px-10">
        <form onSubmit={save} className="flex w-full max-w-[560px] flex-col gap-5 rounded-[20px] border border-line bg-surface px-6 py-10 lg:px-10 lg:py-14">
          <h1 className="text-[34px] font-bold text-navy">Set up your profile</h1>
          <p className="text-lg text-muted">This is what other students see when you host or join an outing.</p>
          <Field label="Name" value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} />
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-muted">Year</span>
            <div className="flex flex-wrap gap-2">
              {YEARS.map((y) => <Chip key={y} selected={year === y} onClick={() => setYear(y)}>{y}</Chip>)}
            </div>
          </div>
          <Field label="Major (optional)" value={major} maxLength={80} placeholder="e.g. Data Science" onChange={(e) => setMajor(e.target.value)} />
          <ErrorNote>{error}</ErrorNote>
          <Button type="submit" className="w-full" disabled={busy}>Continue</Button>
        </form>
      </main>
    </div>
  );
}
