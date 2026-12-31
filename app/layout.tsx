import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IoT Energy Dashboard",
  description: "Realtime-Monitoring",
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
