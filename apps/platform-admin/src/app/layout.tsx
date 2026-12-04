import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Dukaan-Niti Platform Admin',
  description: 'Internal Operations & Tenant Governance Console',
};

export default function AdminRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
