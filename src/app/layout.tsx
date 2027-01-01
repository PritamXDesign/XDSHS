import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Smart Health Solution — XD Studio",
  description: "Clinic and hospital management, one system. Privacy-first scheduling maintained by XD Studio.",
  authors: [{ name: "XD Studio" }],
  creator: "XD Studio",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#2563eb",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-[100dvh] overflow-x-hidden">{children}</body>
    </html>
  );
}
