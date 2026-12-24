import Header from '@/components/shared/header';
import Footer from '@/components/footer';

// Every page here shows the visitor's session, so it's made for each request.
// Saying so keeps the build from trying them first, which needs the database.
export const dynamic = 'force-dynamic';

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className='flex h-screen flex-col'>
      <Header />
      <main className='flex-1 wrapper'>{children}</main>
      <Footer />
    </div>
  );
}
