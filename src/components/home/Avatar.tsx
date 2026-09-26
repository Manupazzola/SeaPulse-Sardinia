"use client";

import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import { avatarUrl } from "@/lib/home/avatar";

type Props = {
  user: User;
  /** Lato in px. */
  size: number;
  className?: string;
};

/** Foto profilo (scelta in SeaPulse o di Google), altrimenti l'iniziale dell'email. */
export function Avatar({ user, size, className = "" }: Props) {
  const src = avatarUrl(user);
  // se la foto non si carica (link Google scaduto, rete) si torna all'iniziale
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (src && src !== failedSrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- miniatura remota di pochi KB, next/image non serve
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(src)}
        className={`rounded-full object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className={`flex items-center justify-center rounded-full font-semibold uppercase text-ink ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
    >
      {user.email?.[0] ?? "?"}
    </span>
  );
}
