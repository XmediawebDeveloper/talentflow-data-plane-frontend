import { Skeleton } from '@/components/ui/skeleton';

/**
 * Suspense fallback for the auth screens: a placeholder shaped like the auth
 * card (logo, title, input fields, submit button). Inside a `.tf-auth` root the
 * unlayered `.tf-auth-card` rule (AUTH_THEME_CSS) paints the card; elsewhere the
 * Tailwind classes do.
 */
export default function AuthCardSkeleton({ label, fields = 2 }: { label: string; fields?: number }) {
  return (
    <div
      className="tf-auth-card w-full max-w-[490px] rounded-3xl border border-gray-100 bg-white p-7 shadow-xl dark:border-slate-700 dark:bg-slate-900"
      aria-busy="true"
      aria-label={label}
    >
      <Skeleton className="mx-auto mb-6 h-8 w-44" />
      <Skeleton className="mb-2 h-7 w-48" />
      <Skeleton className="mb-6 h-3.5 w-64 max-w-full" />
      <div className="space-y-4">
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-11 w-full rounded-[10px]" />
          </div>
        ))}
      </div>
      <Skeleton className="mt-6 h-11 w-full rounded-[10px]" />
      <Skeleton className="mx-auto mt-5 h-3 w-40" />
    </div>
  );
}
