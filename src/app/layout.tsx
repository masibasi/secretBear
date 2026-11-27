import type { Metadata, Viewport } from "next";
import "./globals.css";
import Snow from "@/components/Snow";

export const metadata: Metadata = {
  title: "Secret Bear 🐻 빅베어 마니또",
  description: "빅베어 땡스기빙 여행 비밀 마니또 게임",
  robots: { index: false, follow: false },
  openGraph: { title: "Secret Bear 🐻 빅베어 마니또", description: "링크를 눌러 내 이름을 고르고 선물 상자를 열어보세요 🎁" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1f4d3a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <Snow />
        <main className="relative z-10 mx-auto w-full max-w-md px-4 pb-16 pt-6">{children}</main>
      </body>
    </html>
  );
}
