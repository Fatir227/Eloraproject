import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, setToken } from '../api';

export default function LoginPage({ onLogin }) {
  const [view, setView] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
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

  const handleForgot = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/admin/forgot-password', {
        method: 'POST',
        body: { email },
      });
      setMessage(data.message || 'If this email is the admin email, a reset link has been sent.');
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
        <p className="mt-1 text-xs text-[#6E553D]">
          {view === 'login' ? 'Sign in to continue.' : 'Enter your admin email to get a reset link.'}
        </p>

        {error && (
          <p className="mt-4 rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 text-xs text-[#963A2A]">
            {error}
          </p>
        )}
        {message && (
          <p className="mt-4 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            {message}
          </p>
        )}

        {view === 'login' ? (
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
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 pr-16 text-sm focus:border-[#A67C3D] focus:ring-0"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-2 my-auto h-6 px-2 text-[11px] font-bold uppercase tracking-wider text-[#6E553D] hover:text-[#432A15]"
                >
                  {showPassword ? 'Hide' : 'View'}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded bg-[#432A15] py-2.5 text-xs font-bold uppercase tracking-[1.4px] text-white hover:bg-[#2F1D0E] disabled:opacity-50"
            >
              {loading ? 'Signing in…' : 'Login'}
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setMessage('');
                setView('forgot');
              }}
              className="block text-xs text-[#6E553D] underline hover:text-[#432A15]"
            >
              Forgot password?
            </button>
          </form>
        ) : (
          <form onSubmit={handleForgot} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">
                Admin Email
              </label>
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded bg-[#432A15] py-2.5 text-xs font-bold uppercase tracking-[1.4px] text-white hover:bg-[#2F1D0E] disabled:opacity-50"
            >
              {loading ? 'Sending…' : 'Send Reset Link'}
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setMessage('');
                setView('login');
              }}
              className="block text-xs text-[#6E553D] underline hover:text-[#432A15]"
            >
              Back to login
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
