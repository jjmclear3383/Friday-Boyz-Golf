import type { Metadata, Viewport } from "next";
import branding from "@/lib/branding.json";
import Pwa from "./pwa";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: branding.name,
  description: branding.description,
  applicationName: branding.name,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: branding.shortName,
    statusBarStyle: "black-translucent",
    startupImage: branding.iosSplash.map(({ width, height, ratio }) => ({
      url: "/splash/iphone-" + width * ratio + "x" + height * ratio + ".png",
      media: "(device-width: " + width + "px) and (device-height: " + height + "px) and (-webkit-device-pixel-ratio: " + ratio + ") and (orientation: portrait)",
    })),
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: branding.themeColor,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <script
          dangerouslySetInnerHTML={{
            __html: "try{if(new URLSearchParams(location.search).get('code')){document.documentElement.setAttribute('data-invite-pending','');setTimeout(function(){document.documentElement.removeAttribute('data-invite-pending')},8000)}}catch(e){}",
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        {children}
        <Pwa />
      </body>
    </html>
  );
}
