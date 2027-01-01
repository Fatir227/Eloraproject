import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { saveUserSession, storefrontFetch } from '../utils/api';

export default function UserAuthPage({ mode = 'login' }) {
  const isRegister = mode === 'register';
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await storefrontFetch(isRegister ? '/api/users/register' : '/api/users/login', {
        method: 'POST',
        body: isRegister ? { name, email, password } : { email, password },
      });
      saveUserSession(data.token, data.user);
      navigate('/');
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
          {isRegister ? 'Create Account' : 'Login'}
        </h1>
        <p className="mt-1 font-body text-body-sm text-light-on-surface-variant">
          {isRegister ? 'Register to shop with Elara.' : 'Sign in to your account.'}
        </p>

        {error && (
          <p className="mt-4 rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 font-body text-body-sm text-[#963A2A]">
            {error}
          </p>
        )}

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
      </div>
    </div>
  );
}
