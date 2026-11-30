'use client';

import { useEffect, useState } from 'react';

/** Segundos que faltan desde `seconds`, bajando de a uno. Arranca de nuevo al montar el componente. */
export function useCountdown(seconds: number): number {
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setTimeout(() => setRemaining((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);

  return remaining;
}
