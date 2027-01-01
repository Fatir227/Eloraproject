import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/api/admin/reset-password', {
        method: 'POST',
        body: { token, newPassword },
      });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF5EB] px-4">
      <div className="w-full max-w-sm rounded border border-[#E4D5BE] bg-[#FFFDF9] p-7">
        <h1 className="font-display text-3xl font-semibold text-[#432A15]">Reset Password</h1>
        <p className="mt-1 text-xs text-[#6E553D]">Set a new password for your admin account.</p>

        {error && (
          <p className="mt-4 rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 text-xs text-[#963A2A]">
            {error}
          </p>
        )}

        {done ? (
          <div className="mt-5 space-y-4">
            <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              Password updated. You can now log in with the new password.
            </p>
            <Link
              to="/admin/login"
              className="block w-full rounded bg-[#432A15] py-2.5 text-center text-xs font-bold uppercase tracking-[1.4px] text-white hover:bg-[#2F1D0E]"
            >
              Go to Login
            </Link>
          </div>
        ) : !token ? (
          <div className="mt-5 space-y-4">
            <p className="rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 text-xs text-[#963A2A]">
              This reset link is invalid. Please request a new one.
            </p>
            <Link to="/admin/login" className="block text-xs text-[#6E553D] underline hover:text-[#432A15]">
              Back to login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">
                New Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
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
              <p className="mt-1 text-[11px] text-[#6E553D]">At least 6 characters.</p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">
                Confirm New Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded bg-[#432A15] py-2.5 text-xs font-bold uppercase tracking-[1.4px] text-white hover:bg-[#2F1D0E] disabled:opacity-50"
            >
              {loading ? 'Saving…' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
