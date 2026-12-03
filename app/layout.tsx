import type { Metadata } from "next";
import "./globals.css";
import MainNav from "./components/MainNav";
import { ToastProvider } from "./components/Toast";

export const metadata: Metadata = {
  title: "Spending Tracker",
  description: "Manage and track your spending",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>
          <MainNav />
          <main className="container main-content">
            {children}
          </main>
        </ToastProvider>
      </body>
    </html>
  );
}
