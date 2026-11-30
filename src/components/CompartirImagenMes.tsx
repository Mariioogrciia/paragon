"use client";

import { useLocale } from "next-intl";
import { CompartirImagen } from "@/components/CompartirImagen";

/**
 * «Compartir imagen» del mes en /ritmo (30 nov 2026): la imagen de
 * api/mes/[handle], en el idioma de quien la comparte. Envoltorio fino
 * sobre CompartirImagen, como el del Wrap.
 */
export function CompartirImagenMes({ handle, mes, tituloCompartir }: { handle: string; mes: string; tituloCompartir: string }) {
  const locale = useLocale();
  return (
    <CompartirImagen
      url={`/api/mes/${handle}?mes=${mes}&idioma=${locale}`}
      nombreArchivo={`paragon-${handle}-${mes}.png`}
      tituloCompartir={tituloCompartir}
    />
  );
}
