import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Dukaan-Niti Business — Merchant Web',
  description: 'Multilingual AI Margin & Operations Copilot for Indian Retail',
};

export default function RootLayout({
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
