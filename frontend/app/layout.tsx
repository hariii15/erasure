import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SecureCycle AI · Data Sanitization Command Center",
  description:
    "Fleet-scale device sanitization simulation powered by the five-model SecureCycle pipeline: health scoring, failure risk, algorithm recommendation, wipe-time estimation and verification.",
  applicationName: "SecureCycle AI",
  keywords: [
    "SecureCycle",
    "data sanitization",
    "device lifecycle",
    "e-waste",
    "machine learning",
    "NIST 800-88",
  ],
};

export const viewport: Viewport = {
  themeColor: "#1e1e1e",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full bg-[#1e1e1e] text-[#cccccc] antialiased">
        {children}
      </body>
    </html>
  );
}
