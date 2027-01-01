import { useEffect, useState } from 'react';
import { apiFetch, imageUrl } from '../api';

export default function ContentPage() {
  const [content, setContent] = useState({ hero: {}, banners: [], categoryCovers: [], general: [] });
  const [heroTitle, setHeroTitle] = useState('');
  const [heroSubtitle, setHeroSubtitle] = useState('');
  const [heroFile, setHeroFile] = useState(null);
  const [bannerFile, setBannerFile] = useState(null);
  const [bannerLink, setBannerLink] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const applyContent = (data) => {
    setContent(data);
    setHeroTitle(data.hero?.title || '');
    setHeroSubtitle(data.hero?.subtitle || '');
  };

  const load = async () => {
    try {
      const data = await apiFetch('/api/admin/content');
      applyContent(data);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSaveHero = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('title', heroTitle);
      fd.append('subtitle', heroSubtitle);
      if (heroFile) fd.append('image', heroFile);
      const data = await apiFetch('/api/admin/content/hero', { method: 'PUT', body: fd });
      applyContent(data);
      setHeroFile(null);
      setNotice('Hero updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddBanner = async (e) => {
    e.preventDefault();
    if (!bannerFile) return setError('Select a banner image.');
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('image', bannerFile);
      if (bannerLink.trim()) fd.append('link_url', bannerLink.trim());
      const data = await apiFetch('/api/admin/content/banners', { method: 'POST', body: fd });
      applyContent(data);
      setBannerFile(null);
      setBannerLink('');
      setNotice('Banner added.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdateBanner = async (id, { file, linkUrl }) => {
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      if (file) fd.append('image', file);
      if (linkUrl !== undefined) fd.append('link_url', linkUrl);
      const data = await apiFetch(`/api/admin/content/banners/${id}`, { method: 'PUT', body: fd });
      applyContent(data);
      setNotice('Banner updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteBanner = async (id) => {
    if (!window.confirm('Remove this banner?')) return;
    setError('');
    try {
      const data = await apiFetch(`/api/admin/content/banners/${id}`, { method: 'DELETE' });
      applyContent(data);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUploadCategory = async (category, file) => {
    if (!file) return;
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('image', file);
      const data = await apiFetch(`/api/admin/content/category-covers/${category}`, { method: 'PUT', body: fd });
      applyContent(data);
      setNotice(`Updated ${category} cover.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUploadGeneral = async (slot, file) => {
    if (!file) return;
    setError('');
    setNotice('');
    try {
      const fd = new FormData();
      fd.append('image', file);
      const data = await apiFetch(`/api/admin/content/general/${slot}`, { method: 'PUT', body: fd });
      applyContent(data);
      setNotice(`Updated ${slot} image.`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-8">
      <h1 className="font-display text-3xl font-semibold">Content &amp; Storefront Images</h1>

      {error && (
        <p className="rounded border border-[#E7BEB6] bg-[#FBECE9] px-3 py-2 text-xs text-[#963A2A]">{error}</p>
      )}
      {notice && (
        <p className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{notice}</p>
      )}

      {/* 1. Hero Section */}
      <form onSubmit={handleSaveHero} className="space-y-4 rounded border border-[#E4D5BE] bg-[#FFFDF9] p-5">
        <h2 className="font-display text-xl font-semibold">Hero Section</h2>
        {content.hero?.image_url && (
          <img src={imageUrl(content.hero.image_url)} alt="Hero" className="h-36 w-full max-w-md rounded border border-[#E4D5BE] object-cover" />
        )}
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Heading</label>
          <input
            type="text"
            value={heroTitle}
            onChange={(e) => setHeroTitle(e.target.value)}
            className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Subtext</label>
          <textarea
            rows={2}
            value={heroSubtitle}
            onChange={(e) => setHeroSubtitle(e.target.value)}
            className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Hero Image</label>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setHeroFile(e.target.files?.[0] || null)} className="text-xs" />
        </div>
        <button type="submit" className="rounded bg-[#432A15] px-5 py-2 text-xs font-bold uppercase text-white hover:bg-[#2F1D0E]">
          Save Hero
        </button>
      </form>

      {/* 2. Banners */}
      <div className="space-y-4 rounded border border-[#E4D5BE] bg-[#FFFDF9] p-5">
        <h2 className="font-display text-xl font-semibold">Promotional Banners</h2>
        <form onSubmit={handleAddBanner} className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Image</label>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setBannerFile(e.target.files?.[0] || null)} className="text-xs" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-[#6E553D]">Link (optional)</label>
            <input
              type="text"
              value={bannerLink}
              onChange={(e) => setBannerLink(e.target.value)}
              placeholder="/shop"
              className="w-full rounded border border-[#E4D5BE] bg-white px-3 py-2 text-sm focus:border-[#A67C3D] focus:ring-0"
            />
          </div>
          <button type="submit" className="rounded bg-[#432A15] px-4 py-2 text-xs font-bold uppercase text-white hover:bg-[#2F1D0E]">
            Add Banner
          </button>
        </form>

        <div className="space-y-3">
          {content.banners.map((b) => (
            <BannerRow key={b.id} banner={b} onUpdate={handleUpdateBanner} onDelete={handleDeleteBanner} />
          ))}
        </div>
      </div>

      {/* 3. Category Covers */}
      <div className="space-y-4 rounded border border-[#E4D5BE] bg-[#FFFDF9] p-5">
        <h2 className="font-display text-xl font-semibold">Category Covers</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {content.categoryCovers.map((cc) => (
            <div key={cc.category} className="flex items-center gap-4 rounded border border-[#E4D5BE] bg-white p-3">
              {cc.image_url ? (
                <img src={imageUrl(cc.image_url)} alt={cc.category} className="h-16 w-16 rounded object-cover border border-[#E4D5BE]" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded border border-[#E4D5BE] text-[10px] text-[#6E553D]">None</div>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-semibold capitalize">{cc.category}</p>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleUploadCategory(cc.category, e.target.files?.[0])}
                  className="block w-full text-[11px]"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. General Storefront Images */}
      <div className="space-y-4 rounded border border-[#E4D5BE] bg-[#FFFDF9] p-5">
        <h2 className="font-display text-xl font-semibold">General Storefront Images</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {content.general.map((g) => (
            <div key={g.slot} className="flex items-center gap-4 rounded border border-[#E4D5BE] bg-white p-3">
              {g.image_url ? (
                <img src={imageUrl(g.image_url)} alt={g.slot} className="h-16 w-16 rounded object-cover border border-[#E4D5BE]" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded border border-[#E4D5BE] text-[10px] text-[#6E553D]">None</div>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-semibold capitalize">{g.slot} Image</p>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleUploadGeneral(g.slot, e.target.files?.[0])}
                  className="block w-full text-[11px]"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function BannerRow({ banner, onUpdate, onDelete }) {
  const [linkUrl, setLinkUrl] = useState(banner.link_url || '');
  return (
    <div className="flex flex-col gap-3 rounded border border-[#E4D5BE] bg-white p-3 sm:flex-row sm:items-center">
      <img src={imageUrl(banner.image_url)} alt="Banner" className="h-16 w-28 rounded object-cover border border-[#E4D5BE] shrink-0" />
      <div className="flex-1 space-y-1.5">
        <input
          type="text"
          value={linkUrl}
          onChange={(e) => setLinkUrl(e.target.value)}
          placeholder="Optional link"
          className="w-full rounded border border-[#E4D5BE] px-2.5 py-1 text-xs focus:border-[#A67C3D] focus:ring-0"
        />
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => onUpdate(banner.id, { file: e.target.files?.[0], linkUrl })}
          className="block text-[11px]"
        />
      </div>
      <div className="flex gap-2 shrink-0">
        <button type="button" onClick={() => onUpdate(banner.id, { linkUrl })} className="text-xs font-semibold text-[#A67C3D] hover:underline">
          Save Link
        </button>
        <button type="button" onClick={() => onDelete(banner.id)} className="text-xs font-semibold text-[#963A2A] hover:underline">
          Remove
        </button>
      </div>
    </div>
  );
}
