import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Casa Inteligente",
  description: "Controle local de dispositivos Tuya.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
