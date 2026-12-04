import type { Metadata } from 'next';
import './globals.css';
import { MerchantProviders } from '../context/MerchantSessionContext';
import { MerchantAppShell } from '../components/MerchantAppShell';

export const metadata: Metadata = {
  title: 'Dukaan-Niti Business — Merchant OS',
  description: 'Multilingual AI Margin & Operations Operating System for Indian Retail',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <MerchantProviders>
          <MerchantAppShell>{children}</MerchantAppShell>
        </MerchantProviders>
      </body>
    </html>
  );
}
