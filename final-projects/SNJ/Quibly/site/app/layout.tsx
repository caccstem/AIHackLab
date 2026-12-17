import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quibly — Event workspaces",
  description: "Answer event questions using your own notes and local Ollama model.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
