import { Link } from 'react-router-dom';

export default function Breadcrumbs({ items = [] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6">
      <ol className="flex flex-wrap items-center gap-2 font-label text-label-sm uppercase text-light-on-surface-variant">
        <li>
          <Link
            to="/"
            className="hover:text-light-on-surface transition-colors duration-state-change"
          >
            HOME
          </Link>
        </li>
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="flex items-center gap-2">
              <span aria-hidden="true" className="text-light-outline">
                /
              </span>
              {item.to && !isLast ? (
                <Link
                  to={item.to}
                  className="hover:text-light-on-surface transition-colors duration-state-change"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="text-light-on-surface" aria-current="page">
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
