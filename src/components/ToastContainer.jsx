import { useStore } from '../context/StoreContext';

export default function ToastContainer() {
  const { toasts, dismissToast } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 left-4 z-[70] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] sm:w-auto"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`flex items-center justify-between gap-4 px-4 py-3 border rounded-none ${
            toast.tone === 'error'
              ? 'bg-light-error text-light-on-error border-light-error'
              : 'bg-light-inverse-surface text-light-inverse-on-surface border-light-outline'
          }`}
        >
          <span className="font-body text-body-sm">{toast.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="text-light-inverse-on-surface/80 hover:text-light-inverse-on-surface shrink-0 leading-none"
          >
            <span className="material-symbols-outlined text-body-md">close</span>
          </button>
        </div>
      ))}
    </div>
  );
}
