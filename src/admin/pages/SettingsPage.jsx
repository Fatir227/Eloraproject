import { useState } from 'react';
import { apiFetch } from '../api';

export default function SettingsPage() {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setSaving(true);
    try {
      await apiFetch('/api/admin/change-password', {
        method: 'POST',
        body: { oldPassword, newPassword },
      });
      setOldPassword('');
      setNewPassword('');
      setMessage('Password updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-md space-y-5">
      <h1 className="font-display text-3xl font-semibold">Change Password</h1>

      {error && (
        <p className="rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 text-xs text-[#963A2A]">{error}</p>
      )}
      {message && (
        <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{message}</p>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 rounded border border-[#E4D5BE] bg-[#FFFDF9] p-6">
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">
            Old Password
          </label>
          <input
            type="password"
            required
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
            className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">
            New Password
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded bg-[#432A15] px-5 py-2 text-xs font-bold uppercase tracking-[1.2px] text-white hover:bg-[#2F1D0E] disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Update Password'}
        </button>
      </form>
    </div>
  );
}
