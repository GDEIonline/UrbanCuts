"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/panel", label: "Agenda" },
  { href: "/panel/clientes", label: "Clientes" },
  { href: "/panel/caja", label: "Caja" },
  { href: "/panel/ajustes", label: "Ajustes" },
];

export function PanelTabs({ unread }: { unread: number }) {
  const path = usePathname();
  return (
    <>
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} aria-current={path === t.href ? "page" : undefined}>
          {t.label}
          {t.href === "/panel" && unread > 0 && <span className="pill r" style={{ marginLeft: 6 }}>{unread}</span>}
        </Link>
      ))}
    </>
  );
}
