/** @type {import('tailwindcss').Config} */

// Colours come from the @radix-ui/colors dark scales, imported in
// src/app/layout.tsx and scoped to <html class="dark">. Each token points at
// a Radix CSS variable. color-mix keeps Tailwind's opacity modifiers working
// (e.g. bg-dark-card/50): <alpha-value> is 1 when no modifier is given.
const radix = (name) =>
   `color-mix(in srgb, var(--${name}) calc(<alpha-value> * 100%), transparent)`;

module.exports = {
   content: [
      './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
      './src/components/**/*.{js,ts,jsx,tsx,mdx}',
      './src/app/**/*.{js,ts,jsx,tsx,mdx}',
   ],
   theme: {
      extend: {
         colors: {
            dark: {
               page: radix('slate-1'),
               card: radix('slate-2'),
               hover: radix('slate-3'), // hover / raised surfaces
               input: radix('slate-3'), // inputs and select triggers
               border: radix('slate-6'),
               border2: radix('slate-7'), // hover border
            },
            content: {
               primary: radix('slate-12'),
               secondary: radix('slate-11'),
               muted: radix('slate-11'), // slate-10 fails AA on slate-2
            },
            // Step 11: readable as text/icons on slate-1..3 (AA).
            accent: {
               blue: radix('blue-11'),
               purple: radix('purple-11'),
               green: radix('green-11'),
               amber: radix('amber-11'),
               red: radix('red-11'),
               cyan: radix('cyan-11'),
            },
            // Solid fills (step 9, hover step 10).
            primary: { DEFAULT: radix('blue-9'), hover: radix('blue-10') },
            danger: { DEFAULT: radix('red-9'), hover: radix('red-10') },
            ai: {
               DEFAULT: radix('purple-9'),
               hover: radix('purple-10'),
               subtle: radix('purple-3'),
            },
            success: { DEFAULT: radix('green-9'), hover: radix('green-10') },
            focus: radix('blue-8'),
         },
         boxShadow: {
            // 1px top inner highlight on cards.
            card: 'inset 0 1px 0 rgba(255, 255, 255, 0.04)',
         },
      },
   },
   plugins: [],
};
