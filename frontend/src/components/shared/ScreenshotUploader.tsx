import React, { useState } from 'react';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Upload, X, FileText, Image as ImageIcon, Loader2 } from 'lucide-react';
import type { TradeAttachment } from '@tradebook/shared';
import { storage } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { SelectNative } from '@/components/ui/select';

interface ScreenshotUploaderProps {
  attachments: TradeAttachment[];
  onChange: (next: TradeAttachment[]) => void;
  tradeFolder?: string;
}

export const ScreenshotUploader: React.FC<ScreenshotUploaderProps> = ({
  attachments,
  onChange,
  tradeFolder = 'draft',
}) => {
  const { user } = useAuth();
  const [category, setCategory] = useState<TradeAttachment['category']>('before');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    if (file.size > 10 * 1024 * 1024) {
      setError('File must be smaller than 10 MB.');
      return;
    }
    if (!storage || !user) {
      setError('Firebase Storage is not configured or you are signed out.');
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storagePath = `users/${user.uid}/trades/${tradeFolder}/${id}_${safeName}`;
      const fileRef = ref(storage, storagePath);
      await uploadBytes(fileRef, file, { contentType: file.type });
      const url = await getDownloadURL(fileRef);

      onChange([
        ...attachments,
        {
          id,
          name: file.name,
          category,
          url,
          storagePath,
          contentType: file.type || 'application/octet-stream',
          size: file.size,
          uploadedAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Upload failed. Ensure Firebase Storage rules are deployed.',
      );
    } finally {
      setUploading(false);
    }
  };

  const remove = (id: string) => onChange(attachments.filter((a) => a.id !== id));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SelectNative
          value={category}
          onChange={(e) => setCategory(e.target.value as TradeAttachment['category'])}
          className="w-[170px] h-9 text-xs"
        >
          <option value="before">Before-Trade Screenshot</option>
          <option value="after">After-Trade Screenshot</option>
          <option value="chart">Chart Screenshot</option>
          <option value="document">Supporting Document</option>
        </SelectNative>

        <label className="cursor-pointer">
          <input
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={handleFiles}
            disabled={uploading}
          />
          <Button type="button" variant="outline" size="sm" asChild>
            <span>
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {uploading ? 'Uploading...' : 'Attach File'}
            </span>
          </Button>
        </label>
        <span className="text-[11px] text-zinc-500">Images or PDF up to 10 MB</span>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {attachments.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center gap-2.5 rounded-lg border border-white/[0.08] bg-white/[0.02] p-2"
            >
              {att.contentType.startsWith('image/') ? (
                <a href={att.url} target="_blank" rel="noreferrer" className="shrink-0">
                  <img
                    src={att.url}
                    alt={att.name}
                    className="h-10 w-10 rounded object-cover border border-white/10"
                  />
                </a>
              ) : (
                <div className="h-10 w-10 rounded bg-white/[0.05] flex items-center justify-center shrink-0">
                  {att.contentType === 'application/pdf' ? (
                    <FileText className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <ImageIcon className="h-4 w-4 text-zinc-400" />
                  )}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <a
                  href={att.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-zinc-200 hover:text-emerald-400 truncate block"
                >
                  {att.name}
                </a>
                <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                  {att.category}
                </span>
              </div>
              <button
                type="button"
                onClick={() => remove(att.id)}
                className="p-1 text-zinc-500 hover:text-red-400 transition-colors"
                title="Remove attachment"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
