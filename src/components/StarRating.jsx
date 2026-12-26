export default function StarRating({
  rating = 5,
  interactive = false,
  onChange,
  size = 'text-body-sm',
  gap = 'gap-0.5',
}) {
  const stars = [1, 2, 3, 4, 5];

  if (interactive) {
    return (
      <div className={`flex items-center ${gap} text-accent`} role="radiogroup" aria-label="Rating">
        {stars.map((value) => {
          const filled = value <= rating;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={value === rating}
              aria-label={`Rate ${value} out of 5 stars`}
              onClick={() => onChange?.(value)}
              className="leading-none hover:scale-110 transition-transform duration-state-change"
            >
              <span
                className={`material-symbols-outlined ${size} ${
                  filled ? 'material-symbols-filled text-accent' : 'text-light-outline'
                }`}
              >
                star
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={`flex items-center ${gap} text-accent`}
      aria-label={`${rating} out of 5 stars`}
    >
      {stars.map((value) => (
        <span
          key={value}
          aria-hidden="true"
          className={`material-symbols-outlined ${size} ${
            value <= Math.round(rating) ? 'material-symbols-filled' : ''
          }`}
        >
          star
        </span>
      ))}
    </div>
  );
}
