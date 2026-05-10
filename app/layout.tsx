import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DocuChat — talk to your documents",
  description:
    "A retrieval-augmented document assistant. Upload a PDF or text file and ask questions; answers are grounded in your document.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,500;8..60,700&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
