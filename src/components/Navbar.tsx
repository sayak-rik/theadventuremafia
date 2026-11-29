"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { NAV_LINKS } from "@/data/site";
import { Logo } from "./Logo";
import { CategoryIcon } from "./marketplace/CategoryIcon";
import { cn } from "@/lib/cn";

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`) || (href.includes("/pelling") && pathname.startsWith(href.replace("/pelling", "")));

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-navy/95 backdrop-blur-md">
      <nav aria-label="Primary" className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" aria-label="The Adventure Mafia — home"><Logo /></Link>

        <ul className="hidden items-center gap-0.5 xl:flex">
          {NAV_LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} aria-current={isActive(l.href) ? "page" : undefined}
                className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-medium transition", isActive(l.href) ? "bg-white/10 text-green-300" : "text-cream/80 hover:text-cream")}>
                <CategoryIcon icon={l.icon} className="h-4 w-4 shrink-0" /> {l.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-1.5">
          <Link href="/book/find" className="hidden whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium text-cream/70 transition hover:text-cream sm:block">Find my booking</Link>
          <Link href="/rewards?mode=signin" className="whitespace-nowrap rounded-full bg-green-600 px-4 py-2 text-sm font-semibold text-navy transition hover:bg-green-500">Sign in</Link>
          {/* The nav row is capped at max-w-7xl regardless of viewport, so there's
              never "more room" past xl — business links and the itinerary link
              live only here, at every width, rather than fighting for inline space. */}
          <button type="button" className="rounded-md p-2 text-cream" aria-expanded={open} aria-controls="mobile-menu" aria-label="Menu" onClick={() => setOpen((v) => !v)}>
            {open ? <X className="h-6 w-6" aria-hidden /> : <Menu className="h-6 w-6" aria-hidden />}
          </button>
        </div>
      </nav>

      {open && (
        <ul id="mobile-menu" className="space-y-1 border-t border-white/10 bg-navy px-4 pb-4 pt-2">
          {/* Already shown as pills inline once there's room (xl+) — no need to repeat them here. */}
          {NAV_LINKS.map((l) => (
            <li key={l.href} className="xl:hidden">
              <Link href={l.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-cream/90 hover:bg-white/5">
                <CategoryIcon icon={l.icon} className="h-5 w-5 text-green-300" /> {l.label}
              </Link>
            </li>
          ))}
          <li><Link href="/itinerary" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-cream/90 hover:bg-white/5"><span className="w-5" /> 7-day Sikkim expedition</Link></li>
          <li className="sm:hidden"><Link href="/book/find" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-cream/90 hover:bg-white/5"><span className="w-5" /> Find my booking</Link></li>
          <li className="mt-2 border-t border-white/10 pt-2">
            <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-cream/40">For businesses</p>
          </li>
          <li><Link href="/partner" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-cream/70 hover:bg-white/5"><span className="w-5" /> List your business</Link></li>
          <li><Link href="/dashboard/login" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-cream/70 hover:bg-white/5"><span className="w-5" /> Partner sign in</Link></li>
        </ul>
      )}
    </header>
  );
}
