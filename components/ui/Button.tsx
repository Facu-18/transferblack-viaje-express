import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

// Igual que la app: el principal es `VIPButton` (pildora "electrum" de 56px) y el
// secundario, la pildora oscura con borde.
const VARIANTS: Record<Variant, string> = {
  primary: 'electrum text-obsidian font-bold active:opacity-80',
  secondary: 'surface-card text-platinum font-semibold active:opacity-80',
};

export function Button({ variant = 'primary', className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-base transition disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
