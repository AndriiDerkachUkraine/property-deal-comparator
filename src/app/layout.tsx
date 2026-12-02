import type { Metadata } from 'next';
import { Heebo } from 'next/font/google';
import './globals.css';

const heebo = Heebo({ subsets: ['hebrew', 'latin'], display: 'swap' });

export const metadata: Metadata = {
  title: 'השוואת מודעה לעסקאות שנסגרו',
  description: 'השוואת מחיר מבוקש לעסקאות דומות מתוך מדגם עסקאות — לא הערכת שווי',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  const repo = process.env.NEXT_PUBLIC_REPO_URL;
  return (
    <html lang="he" dir="rtl">
      <body className={`${heebo.className} min-h-full bg-slate-50 text-slate-900 antialiased`}>
        <header className="border-b bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-baseline justify-between gap-2 px-4 py-4">
            <div>
              <h1 className="text-xl font-bold">השוואת מודעה לעסקאות שנסגרו</h1>
              <p className="text-sm text-slate-600">משווים את המחיר המבוקש לעסקאות דומות מתוך מדגם — זו אינה הערכת שווי.</p>
            </div>
            {repo && <a className="text-sm text-slate-700 underline" href={repo} target="_blank" rel="noreferrer">איך זה עובד (GitHub)</a>}
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
