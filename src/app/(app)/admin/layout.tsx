import type { Metadata } from "next";

// El panel no se indexa nunca (auditoría 13 dic 2026), aunque robots.txt ya lo
// excluye: `noindex` también vale si alguien enlaza la dirección desde fuera.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
