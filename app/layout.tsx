import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Mind Tree — A little clarity for your big ideas",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  description: "Your goals, connected. A calm space to map ideas, track tasks, and make progress.",
};
// layout
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
