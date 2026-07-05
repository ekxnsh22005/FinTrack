import { useState } from 'react';
import { supabase } from '../lib/supabase';

/** Magic-link (passwordless) sign-in screen for the single user. */
export function Auth() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus('sending');
    setError('');
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) {
      setError(error.message);
      setStatus('error');
    } else {
      setStatus('sent');
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
      <div className="text-5xl mb-3">💸</div>
      <h1 className="text-2xl font-bold mb-1">Fintrack</h1>
      <p className="text-slate-400 mb-8 text-sm">Your private, offline-first money tracker</p>

      {status === 'sent' ? (
        <div className="card max-w-sm w-full">
          <p className="text-emerald-400 font-medium mb-1">Check your inbox ✉️</p>
          <p className="text-sm text-slate-400">
            We sent a magic link to <span className="text-slate-200">{email}</span>. Open it
            on this device to sign in.
          </p>
          <button
            className="btn-ghost mt-4 text-sm"
            onClick={() => setStatus('idle')}
          >
            Use a different email
          </button>
        </div>
      ) : (
        <form onSubmit={sendLink} className="card max-w-sm w-full space-y-3">
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input text-center"
          />
          <button type="submit" className="btn-primary w-full" disabled={status === 'sending'}>
            {status === 'sending' ? 'Sending…' : 'Send magic link'}
          </button>
          {status === 'error' && <p className="text-red-400 text-sm">{error}</p>}
          <p className="text-xs text-slate-500">
            No password. We email you a one-time sign-in link.
          </p>
        </form>
      )}
    </div>
  );
}
