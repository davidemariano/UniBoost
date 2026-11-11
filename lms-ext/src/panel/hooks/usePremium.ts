// ─── Stato della licenza Premium ─────────────────────────────────────────────

import { useCallback, useEffect, useState } from 'react';
import { hasExtensionApis, readStorage, sendToBackground } from '../bridge';

export const usePremium = () => {
  const [isPremium, setIsPremium] = useState(false);
  const [licenseKey, setLicenseKey] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      if (!hasExtensionApis()) {
        // In anteprima si parte dal piano gratuito; per vedere la UI Premium
        // basta impostare `uniboost-preview-premium` in localStorage.
        try {
          setIsPremium(localStorage.getItem('uniboost-preview-premium') === '1');
        } catch {
          setIsPremium(false);
        }
        return;
      }
      const res = await sendToBackground<{ premium?: boolean }>({ type: 'CHECK_PREMIUM' });
      setIsPremium(Boolean(res?.premium));
      const saved = await readStorage<string>('lemon_license');
      if (saved) setLicenseKey(saved);
    })();
  }, []);

  const activate = useCallback(async () => {
    if (!licenseKey.trim()) return;
    setIsVerifying(true);
    setError(null);
    const res = await sendToBackground<{ success?: boolean; error?: string }>({
      type: 'VERIFY_PREMIUM_LICENSE',
      key: licenseKey.trim(),
    });
    setIsVerifying(false);
    if (res?.success) {
      setIsPremium(true);
      return true;
    }
    setError(res?.error ?? 'Licenza non valida o scaduta.');
    return false;
  }, [licenseKey]);

  return { isPremium, licenseKey, setLicenseKey, activate, isVerifying, error };
};
