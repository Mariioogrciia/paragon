import React from "react";
import { metaPublica } from "@/lib/seo";
import Link from "@/components/Enlace";
import { getTranslations } from "next-intl/server";
import { BackButton } from "@/components/BackButton";

export const metadata = metaPublica(
  "/aviso-legal",
  "Aviso legal · Paragon",
  "Quién está detrás de Paragon y cómo contactar: los datos que pide la Ley de Servicios de la Sociedad de la Información.",
);

/**
 * Aviso legal (30 nov 2026): los datos de identificación del titular que pide
 * el artículo 10 de la LSSI-CE a un sitio con actividad económica (anuncios,
 * apoyos en Ko-fi). El NIF y la dirección no van en el código: salen de
 * `PARAGON_TITULAR_NIF` y `PARAGON_TITULAR_DIRECCION` (ENV_PRODUCCION), y
 * solo se enseñan si están puestas.
 */
function Seccion({ num, title, children }: { num: string; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 text-sm leading-relaxed text-foreground/90">
      <h2 className="text-lg font-bold text-foreground">
        {num}. {title}
      </h2>
      {children}
    </section>
  );
}

export default async function AvisoLegalPage() {
  const t = await getTranslations("Shell.AvisoLegal");
  const tShell = await getTranslations("Shell.BackButton");
  const nif = process.env.PARAGON_TITULAR_NIF?.trim();
  const direccion = process.env.PARAGON_TITULAR_DIRECCION?.trim();

  const enlaces = {
    strong: (chunks: React.ReactNode) => <strong>{chunks}</strong>,
    email: (chunks: React.ReactNode) => (
      <a href="mailto:mario.meca2005@gmail.com" className="text-accent hover:underline">
        {chunks}
      </a>
    ),
    terminosLink: (chunks: React.ReactNode) => (
      <Link href="/terminos" className="text-accent hover:underline">
        {chunks}
      </Link>
    ),
    privacidadLink: (chunks: React.ReactNode) => (
      <Link href="/privacidad" className="text-accent hover:underline">
        {chunks}
      </Link>
    ),
    cookiesLink: (chunks: React.ReactNode) => (
      <Link href="/cookies" className="text-accent hover:underline">
        {chunks}
      </Link>
    ),
  };

  return (
    <div className="mx-auto max-w-3xl py-12 px-4 space-y-8">
      <BackButton fallbackHref="/" label={tShell("volverAlInicio")} />

      <div className="space-y-4">
        <h1 className="font-heading text-4xl font-bold uppercase tracking-wide">{t("titulo")}</h1>
        <p className="text-sm text-muted">{t("ultimaActualizacion")}</p>
      </div>

      <Seccion num="1" title={t("s1t")}>
        <p className="text-muted">{t("s1")}</p>
        <ul className="list-disc space-y-1.5 pl-5 text-muted">
          <li>{t.rich("titular", enlaces)}</li>
          {nif && <li>{t.rich("nif", { ...enlaces, valor: nif })}</li>}
          {direccion && <li>{t.rich("direccion", { ...enlaces, valor: direccion })}</li>}
          <li>{t.rich("contacto", enlaces)}</li>
          <li>{t.rich("sitio", enlaces)}</li>
        </ul>
      </Seccion>

      <Seccion num="2" title={t("s2t")}>
        <p className="text-muted">{t.rich("s2", enlaces)}</p>
      </Seccion>

      <Seccion num="3" title={t("s3t")}>
        <p className="text-muted">{t.rich("s3", enlaces)}</p>
      </Seccion>

      <Seccion num="4" title={t("s4t")}>
        <p className="text-muted">{t.rich("s4", enlaces)}</p>
      </Seccion>
    </div>
  );
}
