import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ALL_POLICY_LIST, POLICIES } from '../data/policies';
import { useStore } from '../context/StoreContext';
import Breadcrumbs from '../components/Breadcrumbs';

export default function PolicyPage() {
  const { type } = useParams();
  const { showToast } = useStore();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const isContact = type === 'contact';
  const contactPolicy = POLICIES.contact;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;
    setSent(true);
    setName('');
    setEmail('');
    setMessage('');
    showToast('Thank you! Your message has been recorded (demo).');
  };

  if (isContact) {
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-8 py-10 md:py-16">
        <Breadcrumbs items={[{ label: 'CONTACT US' }]} />

        <div className="border-b border-light-outline-variant pb-6 mb-8">
          <span className="font-label text-label-sm uppercase text-light-secondary">
            {contactPolicy.eyebrow}
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface mt-2">
            {contactPolicy.title}
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-2">
            {contactPolicy.intro}
          </p>
        </div>

        <div className="flex flex-col gap-8">
          {contactPolicy.sections.map((section) => (
            <section key={section.heading} className="flex flex-col gap-2">
              <h2 className="font-title text-title-lg text-light-on-surface">{section.heading}</h2>
              {section.points.map((pt, i) => (
                <p key={i} className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
                  {pt}
                </p>
              ))}
            </section>
          ))}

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

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-10 md:py-16">
      <Breadcrumbs items={[{ label: 'POLICIES' }]} />

      <div className="border-b border-light-outline-variant pb-6 mb-8">
        <span className="font-label text-label-sm uppercase text-light-secondary">
          ELARA BY PRAGATI
        </span>
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface mt-2">
          Policies
        </h1>
        <p className="font-body text-body-sm text-light-on-surface-variant mt-2">
          Shipping, Returns &amp; Refunds, and Privacy Policy.
        </p>
      </div>

      <div className="flex flex-col gap-12">
        {ALL_POLICY_LIST.map((policy) => (
          <article
            key={policy.id}
            id={policy.id}
            className="bg-light-surface-container-lowest border border-light-outline-variant p-6 md:p-8 flex flex-col gap-6"
          >
            <header className="border-b border-light-outline-variant pb-4">
              <span className="font-label text-label-sm uppercase text-light-secondary">
                {policy.eyebrow}
              </span>
              <h2 className="font-headline text-headline-md text-light-on-surface mt-1">
                {policy.title}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant mt-2 leading-relaxed">
                {policy.intro}
              </p>
            </header>

            <div className="flex flex-col gap-5">
              {policy.sections.map((section) => (
                <section key={section.heading} className="flex flex-col gap-2">
                  <h3 className="font-title text-title-md text-light-on-surface">
                    {section.heading}
                  </h3>
                  <ul className="list-disc pl-5 flex flex-col gap-1.5 font-body text-body-md text-light-on-surface-variant leading-relaxed">
                    {section.points.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </article>
        ))}

        <div className="pt-4 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-4">
          <Link
            to="/shop"
            className="font-label text-label-sm uppercase text-light-secondary hover:underline"
          >
            ← RETURN TO COLLECTION
          </Link>
          <Link
            to="/about"
            className="font-label text-label-sm uppercase text-light-on-surface-variant hover:text-accent hover:underline"
          >
            ABOUT US →
          </Link>
        </div>
      </div>
    </div>
  );
}
