import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { CheckSquare } from 'lucide-react';
import { Toaster } from 'react-hot-toast';
import SignOutButton from '@/components/ui/SignOutButton';

export default async function DashboardLayout({
   children,
}: {
   children: React.ReactNode;
}) {
   const session = await auth();
   if (!session) redirect('/auth/login');

   return (
      <div className='min-h-screen bg-dark-page'>
         <nav className='bg-dark-card border-b border-dark-border px-4 py-3'>
            <div className='max-w-6xl mx-auto flex items-center justify-between'>
               <Link href='/dashboard' className='flex items-center gap-2.5'>
                  <CheckSquare className='w-5 h-5 text-accent-blue' />
                  <span className='font-semibold text-content-primary text-sm'>
                     AI Task Manager
                  </span>
               </Link>

               <div className='flex items-center gap-3'>
                  <span className='text-sm text-content-secondary'>
                     {session.user?.name || session.user?.email}
                  </span>
                  <SignOutButton />
               </div>
            </div>
         </nav>

         <main className='max-w-6xl mx-auto p-4 md:p-6'>{children}</main>
         <Toaster
            position='bottom-right'
            toastOptions={{
               style: {
                  background: 'var(--slate-2)',
                  color: 'var(--slate-12)',
                  border: '1px solid var(--slate-6)',
                  boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.04)',
               },
               success: {
                  iconTheme: {
                     primary: 'var(--green-9)',
                     secondary: 'var(--slate-1)',
                  },
               },
               error: {
                  iconTheme: {
                     primary: 'var(--red-9)',
                     secondary: 'var(--slate-1)',
                  },
               },
            }}
         />
      </div>
   );
}
