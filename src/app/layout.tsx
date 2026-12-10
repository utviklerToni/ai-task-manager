import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
// Radix dark scales: each file defines --<name>-1..12 under .dark.
import '@radix-ui/colors/slate-dark.css';
import '@radix-ui/colors/indigo-dark.css';
import '@radix-ui/colors/red-dark.css';
import '@radix-ui/colors/amber-dark.css';
import '@radix-ui/colors/green-dark.css';
import '@radix-ui/colors/purple-dark.css';
import '@radix-ui/colors/cyan-dark.css';
import './globals.css';
import { SessionProvider } from 'next-auth/react';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
   title: 'AI Task Manager',
   description: 'Manage your tasks with AI assistance',
};

export default function RootLayout({
   children,
}: {
   children: React.ReactNode;
}) {
   // className='dark' activates the Radix dark scales (scoped to .dark).
   return (
      <html lang='en' className='dark'>
         <body className={inter.className}>
            {/* wrapper to make session data available to any Client Component that calls useSession() */}
            <SessionProvider>{children}</SessionProvider>
         </body>
      </html>
   );
}
