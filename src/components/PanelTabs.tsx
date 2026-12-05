"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ADMIN = [
  { href: "/panel", label: "Agenda" },
  { href: "/panel/clientes", label: "Clientes" },
  { href: "/panel/caja", label: "Caja" },
  { href: "/panel/ajustes", label: "Ajustes" },
];
const BARBER = [
  { href: "/panel", label: "Mi agenda" },
  { href: "/panel/horarios", label: "Mis horarios" },
];

export function PanelTabs({ role }: { role: "admin" | "barber" }) {
  const path = usePathname();
  return (
    <>
      {(role === "admin" ? ADMIN : BARBER).map((t) => (
        <Link key={t.href} href={t.href} aria-current={path === t.href ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </>
  );
}
