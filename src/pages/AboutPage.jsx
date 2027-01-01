import { Link } from 'react-router-dom';
import Breadcrumbs from '../components/Breadcrumbs';

const PARAGRAPHS = [
  'Elara by Pragati was born from a feeling — that true luxury is quiet, personal, and worn every day.',
  'Founded in Hubli, Karnataka, two years ago, Elara was created for women who appreciate refinement without effort. Every piece is designed by us, with intention in every detail: timeless silhouettes, delicate proportions, and a finish that feels as luxurious as it looks.',
  'Our jewellery is crafted on a 316L stainless steel base with 18K gold PVD plating — waterproof, sweatproof, anti-tarnish, and hypoallergenic. It is made to be lived in: from morning to evening, occasion to everyday, without ever losing its grace.',
  'From signature chains and mangalsutras to earrings, bracelets, rings, and hair tiaras, each design is chosen to become part of your identity — elegant, effortless, and unmistakably yours. We do not follow trends; we design pieces that endure.',
  'In two years, Elara has earned the trust of 1000+ happy customers and shipped to 50+ cities across India. Every order is packed with care and sent with the same attention with which it was designed.',
  'Elara is more than jewellery. It is elegance, carried with grace — every single day.',
];

export default function AboutPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-10 md:py-16">
      <Breadcrumbs items={[{ label: 'ABOUT US' }]} />

      <article className="bg-light-surface-container-lowest border border-light-outline-variant px-6 py-10 sm:px-10 md:px-14 md:py-14">
        <header className="text-center border-b border-light-outline-variant pb-8 mb-8">
          <span className="font-label text-label-sm uppercase tracking-[2.4px] text-light-secondary">
            OUR STORY
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface mt-3 tracking-[0.06em]">
            ELARA BY PRAGATI
          </h1>
          <div className="w-16 h-px bg-accent mx-auto my-4" />
          <p className="font-display italic text-title-md md:text-title-lg text-accent">
            A Touch of Grace in Every Piece
          </p>
        </header>

        <div className="flex flex-col gap-5">
          {PARAGRAPHS.map((text, idx) => (
            <p
              key={idx}
              className="font-body text-body-lg text-light-on-surface-variant leading-relaxed"
            >
              {text}
            </p>
          ))}
        </div>

        <p className="font-display italic text-title-md text-light-on-surface text-right mt-10">
          — Pragati, Founder
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-t border-light-outline-variant mt-10 pt-8 text-center">
          <div>
            <p className="font-display text-headline-md text-light-on-surface">1000+</p>
            <p className="font-label text-label-sm uppercase text-light-on-surface-variant mt-1">
              Happy Customers
            </p>
          </div>
          <div>
            <p className="font-display text-headline-md text-light-on-surface">50+</p>
            <p className="font-label text-label-sm uppercase text-light-on-surface-variant mt-1">
              Cities Shipped
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="font-display text-headline-md text-light-on-surface">316L</p>
            <p className="font-label text-label-sm uppercase text-light-on-surface-variant mt-1">
              18K Gold PVD Steel
            </p>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-4">
          <Link
            to="/shop"
            className="font-label text-label-sm uppercase text-light-secondary hover:underline"
          >
            ← EXPLORE COLLECTION
          </Link>
          <Link
            to="/policies"
            className="font-label text-label-sm uppercase text-light-on-surface-variant hover:text-accent hover:underline"
          >
            VIEW POLICIES →
          </Link>
        </div>
      </article>
    </div>
  );
}
