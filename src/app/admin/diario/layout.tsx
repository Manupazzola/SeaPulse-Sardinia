import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Diario di calibrazione · SeaPulse",
  robots: { index: false, follow: false },
};

export default function DiarioLayout({ children }: { children: ReactNode }) {
  return children;
}
