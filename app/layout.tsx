import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#436ca9",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "MiTS Energy Monitoring",
  description: "Sistem Informasi Energi Listrik PT Mekatrika Integra Solusindo",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "MiTS Energy",
  },
  icons: {
    icon: "/icons/icon-192x192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
