import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Validasi Rekening — Bank & E-Wallet",
  description: "Validasi nama rekening bank dan e-wallet dengan API key, saldo transparan, dan dashboard yang mudah digunakan.",
  icons: { icon: "/brand-mark.svg" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
