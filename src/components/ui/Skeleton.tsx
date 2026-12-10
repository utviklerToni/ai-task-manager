// Presentational placeholder bar. The shimmer lives in globals.css (.skeleton)
// and is disabled under prefers-reduced-motion.
export default function Skeleton({ className = '' }: { className?: string }) {
   return <div aria-hidden className={`skeleton ${className}`} />;
}
