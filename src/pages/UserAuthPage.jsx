import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { saveUserSession, storefrontFetch } from '../utils/api';
import { apiFetch, setToken } from '../admin/api';

export default function UserAuthPage({ mode = 'login' }) {
  const isRegister = mode === 'register';
  const navigate = useNavigate();
  const [view, setView] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      if (isRegister) {
        const data = await storefrontFetch('/api/users/register', {
          method: 'POST',
          body: { name, email, password },
        });
        saveUserSession(data.token, data.user);
        navigate('/');
        return;
      }
      try {
        const data = await storefrontFetch('/api/users/login', {
          method: 'POST',
          body: { email, password },
        });
        saveUserSession(data.token, data.user);
        navigate('/');
        return;
      } catch (userErr) {
        // Not a customer account: try the admin account on the same form.
        try {
          const data = await apiFetch('/api/admin/login', {
            method: 'POST',
            body: { email, password },
          });
          setToken(data.token);
          navigate('/admin/dashboard');
          return;
        } catch {
          setError(userErr.message);
        }
      }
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
    <div className="flex min-h-[70vh] items-center justify-center bg-light-surface-container-lowest px-4 py-12">
      <div className="w-full max-w-sm rounded border border-light-outline-variant bg-light-surface-container-lowest p-7">
        <h1 className="font-display text-headline-md text-light-on-surface">
          {isRegister ? 'Create Account' : view === 'forgot' ? 'Reset Password' : 'Login'}
        </h1>
        <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
          {isRegister
            ? 'Register to shop with Elara.'
            : view === 'forgot'
              ? 'Enter your admin email to get a reset link.'
              : 'Sign in to your account or the admin panel.'}
        </p>

        {error && (
          <p className="mt-4 rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 font-body text-body-sm text-[#963A2A]">
            {error}
          </p>
        )}
        {message && (
          <p className="mt-4 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 font-body text-body-sm text-emerald-800">
            {message}
          </p>
        )}

        {view === 'forgot' ? (
          <form onSubmit={handleForgot} className="mt-5 space-y-4" autoComplete="on">
            <div>
              <label className="mb-1 block font-label text-label-sm uppercase text-light-on-surface-variant">
                Admin Email
              </label>
              <input
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded border border-light-outline-variant bg-white px-3 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-0"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded bg-light-primary py-2.5 font-label text-label-md uppercase text-light-on-primary hover:bg-light-on-surface-variant disabled:opacity-50"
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
              className="block font-body text-body-sm text-light-on-surface-variant underline hover:text-light-on-surface"
            >
              Back to login
            </button>
          </form>
        ) : (
          <>
            <form onSubmit={handleSubmit} className="mt-5 space-y-4" autoComplete="on">
              {isRegister && (
                <div>
                  <label className="mb-1 block font-label text-label-sm uppercase text-light-on-surface-variant">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-white px-3 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-0"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block font-label text-label-sm uppercase text-light-on-surface-variant">
                  Email
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded border border-light-outline-variant bg-white px-3 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-0"
                />
              </div>
              <div>
                <label className="mb-1 block font-label text-label-sm uppercase text-light-on-surface-variant">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded border border-light-outline-variant bg-white px-3 py-2 pr-16 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-0"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-2 my-auto h-6 px-2 font-label text-[11px] font-bold uppercase text-light-on-surface-variant hover:text-light-on-surface"
                  >
                    {showPassword ? 'Hide' : 'View'}
                  </button>
                </div>
                {isRegister && (
                  <p className="mt-1 font-body text-[11px] text-light-on-surface-variant">At least 6 characters.</p>
                )}
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded bg-light-primary py-2.5 font-label text-label-md uppercase text-light-on-primary hover:bg-light-on-surface-variant disabled:opacity-50"
              >
                {loading ? 'Please wait…' : isRegister ? 'Register' : 'Login'}
              </button>
              {!isRegister && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMessage('');
                    setView('forgot');
                  }}
                  className="block font-body text-body-sm text-light-on-surface-variant underline hover:text-light-on-surface"
                >
                  Admin forgot password?
                </button>
              )}
            </form>

            <p className="mt-5 font-body text-body-sm text-light-on-surface-variant">
              {isRegister ? (
                <>
                  Already have an account?{' '}
                  <Link to="/login" className="underline text-light-on-surface">
                    Login
                  </Link>
                </>
              ) : (
                <>
                  New to Elara?{' '}
                  <Link to="/register" className="underline text-light-on-surface">
                    Register
                  </Link>
                </>
              )}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
