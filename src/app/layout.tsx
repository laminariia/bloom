import type { Metadata, Viewport } from "next";
import "@fontsource-variable/golos-text";
import { Providers } from "@/components/Providers";
import "./globals.css";


export const metadata: Metadata = {
  title: "Bloom — занятия для руки",
  description: "Занятия для руки, история практики и игровой сад Bloom.",
};

export const viewport: Viewport = {
  themeColor: "#e6efe2",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className="h-full antialiased">
      <body className="aida min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
