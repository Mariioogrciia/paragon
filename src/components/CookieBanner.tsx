"use client";

import Link from "@/components/Enlace";
import { anunciosActivos } from "@/lib/publicidad";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

const CLAVE = "platinos:cookies-aceptadas";

/**
 * Aviso de cookies. Puramente informativo: Paragon solo usa la cookie de
 * sesión (imprescindible, sin consentimiento exigible por ley — ver
 * /cookies) y no tiene ninguna cookie de analítica ni publicidad que
 * aceptar o rechazar — Vercel Analytics (añadido el 16 de septiembre de
 * 2026) no usa cookies ni guarda nada identificable, ver /cookies para el
 * detalle real de qué mide. Aun así se enseña una vez, guardado en
 * localStorage (no en una cookie: no tendría sentido usar una cookie para
 * recordar el consentimiento de cookies), para ser transparentes desde el
 * principio en vez de esconderlo solo en el footer.
 */
export function CookieBanner() {
  const t = useTranslations("Shell.CookieBanner");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage solo existe en el cliente: leerlo al montar evita el desajuste de hidratación.
      if (!localStorage.getItem(CLAVE)) setVisible(true);
    } catch {
      // Almacenamiento bloqueado (privado, política del navegador): no
      // insistimos, simplemente no se enseña el aviso.
    }
  }, []);

  function aceptar() {
    try {
      localStorage.setItem(CLAVE, "1");
    } catch {}
    setVisible(false);
  }

  // Con anuncios, el aviso es el de Google (CMP certificado, lib/publicidad.ts):
  // este, que solo informa, sobraría y taparía el otro.
  if (!visible || anunciosActivos()) return null;

  const enlaceCookies = (chunks: React.ReactNode) => (
    <Link href="/cookies" className="text-accent hover:underline">
      {chunks}
    </Link>
  );

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border px-3 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-4 sm:py-4"
      style={{ background: "color-mix(in srgb, var(--background) 92%, transparent)" }}
      role="region"
      aria-label={t("ariaLabel")}
    >
      {/* En móvil, texto corto y botón en la misma fila: el texto completo
          ocupaba seis líneas y tapaba una quinta parte de la pantalla. */}
      <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-3 sm:flex-wrap">
        {/* Más compacto en móvil (auditoría 13 dic 2026: tapaba ~110 px). */}
        <p className="text-[0.6875rem] leading-snug text-muted sm:hidden">
          {t.rich("textoCorto", { cookiesLink: enlaceCookies })}
        </p>
        <p className="hidden text-[0.8125rem] text-muted sm:block">
          {t.rich("texto", { cookiesLink: enlaceCookies })}
        </p>
        <button
          onClick={aceptar}
          className="min-h-9 shrink-0 rounded-lg px-3 py-1.5 text-[0.8125rem] font-bold text-background transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_0_20px_rgb(var(--accent-rgb) / 0.5)] sm:px-4 sm:py-2"
          style={{ background: "var(--accent-grad)" }}
        >
          {t("entendido")}
        </button>
      </div>
    </div>
  );
}
