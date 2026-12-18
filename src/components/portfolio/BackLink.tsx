"use client";

import Link from "next/link";

export default function BackLink() {
  return (
    <Link
      href="/#colecciones"
      // Tell the homepage to skip the door animation and land on the collections.
      onClick={() => {
        try {
          sessionStorage.setItem("chamberi54-skip-entrance", "1");
        } catch {
          /* storage unavailable: the #colecciones hash still skips it */
        }
      }}
      className="font-mono text-xs tracking-[0.1em] text-ink-soft uppercase transition-colors hover:text-ink"
    >
      ← Colecciones
    </Link>
  );
}
