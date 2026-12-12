import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading...', fullScreen = false }) {
  const content = (
    <div className="flex flex-col items-center justify-center gap-3 text-slate-300">
      <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
      {label && <span className="text-sm font-medium text-slate-400">{label}</span>}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-navy-950">
        {content}
      </div>
    );
  }
  return <div className="flex items-center justify-center p-8">{content}</div>;
}
