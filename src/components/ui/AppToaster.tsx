'use client';

import { CSSProperties } from 'react';
import { Toaster } from 'sonner';

// Sonner's dark theme reads these variables; point them at the Radix palette.
const paletteVars = {
   '--normal-bg': 'var(--slate-2)',
   '--normal-bg-hover': 'var(--slate-3)',
   '--normal-border': 'var(--slate-6)',
   '--normal-border-hover': 'var(--slate-7)',
   '--normal-text': 'var(--slate-12)',
   fontFamily: 'inherit',
} as CSSProperties;

export default function AppToaster() {
   return (
      <Toaster
         theme='dark'
         position='bottom-right'
         style={paletteVars}
         toastOptions={{
            style: { boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.04)' },
            classNames: {
               success: '[&_[data-icon]]:text-accent-green',
               error: '[&_[data-icon]]:text-accent-red',
            },
         }}
      />
   );
}
