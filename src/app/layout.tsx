import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Surf Dummy",
  description: "Funny beginner-friendly surf forecast summaries."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>): React.JSX.Element {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
