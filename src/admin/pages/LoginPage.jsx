import { useState } from 'react';
import { apiFetch, setToken } from '../api';
import { DEMO_CREDENTIALS } from '../demoStore';

export default function LoginPage({ onLogin }) {
  const [email, setEmail] = useState(DEMO_CREDENTIALS.email);
  const [password, setPassword] = useState(DEMO_CREDENTIALS.password);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/admin/login', {
        method: 'POST',
        body: { email, password },
      });
      setToken(data.token);
      onLogin(data.admin);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF5EB] px-4">
      <div className="w-full max-w-sm rounded border border-[#E4D5BE] bg-[#FFFDF9] p-7">
        <h1 className="font-display text-3xl font-semibold text-[#432A15]">ELARA Admin</h1>
        <p className="mt-1 text-xs text-[#6E553D]">Sign in to continue.</p>

        {error && (
          <p className="mt-4 rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 text-xs text-[#963A2A]">
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">
              Email / Username
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded bg-[#432A15] py-2.5 text-xs font-bold uppercase tracking-[1.4px] text-white hover:bg-[#2F1D0E] disabled:opacity-50"
          >
            {loading ? 'Signing in…' : 'Login'}
          </button>
        </form>

        <div className="mt-5 rounded border border-[#E4D5BE] bg-[#FAF5EB] p-3 text-xs text-[#6E553D]">
          <p className="font-bold uppercase tracking-wider text-[#432A15]">Demo Admin Login</p>
          <p className="mt-1 font-mono text-[11px]">Email: {DEMO_CREDENTIALS.email}</p>
          <p className="font-mono text-[11px]">Password: {DEMO_CREDENTIALS.password}</p>
          <p className="mt-1 text-[11px]">
            Works locally in browser preview when the Express + MySQL server is offline.
          </p>
        </div>
      </div>
    </div>
  );
}
