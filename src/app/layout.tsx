import type { Metadata, Viewport } from "next";
import { Golos_Text } from "next/font/google";
import { Providers } from "@/components/Providers";
import "./globals.css";

const golos = Golos_Text({
  variable: "--font-golos",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "Bloom — мой сад",
  description: "Домашние упражнения для руки в форме игры: каждое движение выращивает ваш сад.",
};

export const viewport: Viewport = {
  themeColor: "#e6efe2",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ru" className={`${golos.variable} h-full antialiased`}>
      <body className="aida min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
