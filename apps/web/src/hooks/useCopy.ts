import { useEffect, useRef, useState } from 'react';
import { copyText } from '../state/clipboard';

/**
 * Copies `text`, and says for a moment how it went: null before, then whether it did.
 */
export function useCopy(text: string) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  // Another text has not been copied.
  useEffect(() => setCopied(null), [text]);

  const copy = async () => {
    setCopied(await copyText(text));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 2000);
  };
  return { copied, copy };
}
