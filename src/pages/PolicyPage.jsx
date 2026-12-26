import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { POLICIES } from '../data/policies';
import { useStore } from '../context/StoreContext';
import Breadcrumbs from '../components/Breadcrumbs';

export default function PolicyPage() {
  const { type } = useParams();
  const { showToast } = useStore();
  const policy = POLICIES[type] || POLICIES.privacy;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    setSent(true);
    setName('');
    setEmail('');
    setMessage('');
    showToast('Thank you! Your message has been recorded (demo).');
  };

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-10 md:py-16">
      <Breadcrumbs items={[{ label: policy.title.toUpperCase() }]} />

      <div className="border-b border-light-outline-variant pb-6 mb-8">
        <span className="font-label text-label-sm uppercase text-light-secondary">
          {policy.eyebrow}
        </span>
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface mt-2">
          {policy.title}
        </h1>
        <p className="font-body text-body-sm text-light-on-surface-variant mt-2">
          {policy.updated}
        </p>
      </div>

      <div className="flex flex-col gap-8">
        {policy.sections.map((section) => (
          <section key={section.heading} className="flex flex-col gap-2">
            <h2 className="font-title text-title-lg text-light-on-surface">{section.heading}</h2>
            <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
              {section.body}
            </p>
          </section>
        ))}

        {type === 'contact' && (
          <form
            onSubmit={handleSubmit}
            className="bg-light-surface-container border border-light-outline-variant p-6 md:p-8 flex flex-col gap-4 mt-4"
          >
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Send us a note
            </h2>
            {sent && (
              <p className="p-3 bg-light-surface-container-lowest border border-accent font-body text-body-sm text-light-on-surface">
                ✦ Thanks for reaching out. We’ll get back to you soon (demo confirmation).
              </p>
            )}
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                YOUR NAME
              </span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                EMAIL
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                MESSAGE
              </span>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md"
              />
            </label>
            <button
              type="submit"
              className="py-3.5 bg-light-primary text-light-on-primary font-label text-label-sm uppercase hover:bg-light-on-surface-variant"
            >
              SEND MESSAGE
            </button>
          </form>
        )}

        <div className="pt-4 border-t border-light-outline-variant">
          <Link
            to="/shop"
            className="font-label text-label-sm uppercase text-light-secondary hover:underline"
          >
            ← RETURN TO COLLECTION
          </Link>
        </div>
      </div>
    </div>
  );
}
