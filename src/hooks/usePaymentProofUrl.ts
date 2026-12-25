import { useEffect, useState } from 'react';
import { resolvePaymentProofSignedUrl } from '../services/supabaseApi';

export function usePaymentProofUrl(rawProofUrl?: string | null): string | null {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!rawProofUrl) {
      setResolvedUrl(null);
      return;
    }

    resolvePaymentProofSignedUrl(rawProofUrl)
      .then((url) => {
        if (active) setResolvedUrl(url);
      })
      .catch(() => {
        if (active) setResolvedUrl(null);
      });

    return () => {
      active = false;
    };
  }, [rawProofUrl]);

  return resolvedUrl;
}
