import "@fontsource/anton/latin-400.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Last Standing State — Daily Indian State Elimination Game",
  description:
    "Every day, players vote to eliminate one Indian state or union territory from the map and guess who the country picks next until only one remains.",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('lss_theme');if(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches){t='light';}if(t==='light'){document.documentElement.dataset.theme='light';}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
