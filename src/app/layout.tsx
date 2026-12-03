import type { Metadata, Viewport } from "next";
import { Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

// iPhone and iPad startup images (public/splash, built by scripts/build-splash-images.mjs).
// iOS only uses one whose pixel size matches the screen exactly, so each gets a media query.
const STARTUP_IMAGES = [
  [375, 667, 2], [414, 736, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3],
  [390, 844, 3], [428, 926, 3], [393, 852, 3], [430, 932, 3], [402, 874, 3],
  [420, 912, 3], [440, 956, 3], [744, 1133, 2], [810, 1080, 2], [820, 1180, 2],
  [834, 1194, 2], [1024, 1366, 2],
].map(([w, h, dpr]) => ({
  url: `/splash/launch-${w * dpr}x${h * dpr}.png`,
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)`,
}));

export const metadata: Metadata = {
  metadataBase: new URL("https://lamp119.app"),
  applicationName: "Lamp",
  title: "Lamp — Bible Word Study & Sermon Notes",
  description:
    "Your word is a lamp to my feet (Psalm 119:105). Read Scripture with Hebrew & Greek interlinear word studies, record sermons, summarize YouTube teachings, and scan printed Bible pages.",
  manifest: "/manifest.json?v=3",
  appleWebApp: {
    capable: true,
    title: "Lamp",
    statusBarStyle: "default",
    startupImage: STARTUP_IMAGES,
  },
  icons: {
    icon: [
      { url: "/icon.svg?v=3", type: "image/svg+xml" },
      { url: "/favicon-32.png?v=3", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/favicon-32.png?v=3",
    apple: [
      { url: "/apple-touch-icon.png?v=3", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF7F2" },
    { media: "(prefers-color-scheme: dark)", color: "#141210" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${jakarta.variable}`}
      suppressHydrationWarning
    >
      <body className="font-sans min-h-screen">
        {/* Hold Chrome's install event if it fires before the app's JavaScript loads (src/lib/install-prompt.ts picks it up). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__lampInstallEvent=e;});",
          }}
        />
        {children}
      </body>
    </html>
  );
}
