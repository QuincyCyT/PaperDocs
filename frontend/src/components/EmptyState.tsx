import { Upload } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  showUploadCta: boolean;
  onOpenUpload: () => void;
}

export function EmptyState({ title, description, showUploadCta, onOpenUpload }: EmptyStateProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg px-6 py-16 text-center">
      <div className="mx-auto max-w-md space-y-2">
        <h3 className="font-display text-base font-semibold text-slate-900">{title}</h3>
        <p className="text-sm text-slate-500 leading-relaxed">{description}</p>
        {showUploadCta && (
          <div className="pt-3">
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-md bg-cobalt-700 hover:bg-cobalt-800 text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Upload First Document</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
