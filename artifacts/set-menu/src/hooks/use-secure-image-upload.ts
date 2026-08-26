import { useCallback, useState } from "react";

interface UploadResponse {
  objectPath: string;
  metadata: {
    name: string;
    size: number;
    contentType: string;
  };
}

interface Options {
  onSuccess?: (response: UploadResponse) => void;
  onError?: (error: Error) => void;
}

export function useSecureImageUpload(options: Options = {}) {
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [progress, setProgress] = useState(0);

  const uploadFile = useCallback(async (file: File): Promise<UploadResponse | null> => {
    setIsUploading(true);
    setError(null);
    setProgress(10);
    try {
      const response = await fetch("/api/storage/uploads/image", {
        method: "POST",
        headers: {
          "Content-Type": file.type,
          "X-File-Name": file.name,
        },
        body: file,
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error ?? "فشل رفع الصورة");
      }
      const result = await response.json() as UploadResponse;
      setProgress(100);
      options.onSuccess?.(result);
      return result;
    } catch (uploadError) {
      const normalized = uploadError instanceof Error ? uploadError : new Error("فشل رفع الصورة");
      setError(normalized);
      options.onError?.(normalized);
      return null;
    } finally {
      setIsUploading(false);
    }
  }, [options]);

  return { uploadFile, isUploading, error, progress };
}