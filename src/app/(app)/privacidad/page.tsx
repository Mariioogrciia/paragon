import React from "react";
import { metaPublica } from "@/lib/seo";
import Link from "@/components/Enlace";
import { anunciosActivos } from "@/lib/publicidad";
import { getTranslations } from "next-intl/server";
import { BackButton } from "@/components/BackButton";

export const metadata = metaPublica(
  "/privacidad",
  "Política de privacidad · Paragon",
  "Qué datos trata Paragon, para qué, con qué base legal, con quién se comparten y cómo ejercer tus derechos.",
);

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

export default async function PrivacidadPage() {
  const t = await getTranslations("Shell.Privacidad");
  const tShell = await getTranslations("Shell.BackButton");

  const richTags = {
    strong: (chunks: React.ReactNode) => <strong>{chunks}</strong>,
    em: (chunks: React.ReactNode) => <em>{chunks}</em>,
    email: (chunks: React.ReactNode) => (
      <a href="mailto:mario.meca2005@gmail.com" className="text-accent hover:underline">
        {chunks}
      </a>
    ),
  };

  return (
    <div className="mx-auto max-w-3xl py-12 px-4 space-y-8">
      <BackButton fallbackHref="/" label={tShell("volverAlInicio")} />

      <div className="space-y-4">
        <h1 className="font-heading text-4xl font-bold uppercase tracking-wide">
          {t("titulo")}
        </h1>
        <p className="text-sm text-muted">{t("ultimaActualizacion")}</p>
      </div>

      <Seccion num="1" title={t("s1t")}>
        <p className="text-muted">
          {t.rich("s1", richTags)}
        </p>
      </Seccion>

      <Seccion num="2" title={t("s2t")}>
        <p>{t("s2intro")}</p>
        <ul className="list-disc pl-5 space-y-1.5 text-muted">
          <li>{t.rich("s2li1", richTags)}</li>
          <li>{t.rich("s2li2", richTags)}</li>
          <li>{t.rich("s2li3", richTags)}</li>
          <li>{t.rich("s2li4", richTags)}</li>
          <li>{t.rich("s2li5", richTags)}</li>
          <li>{t.rich("s2li6", richTags)}</li>
          <li>{t.rich("s2li7", richTags)}</li>
        </ul>
      </Seccion>

      <Seccion num="3" title={t("s3t")}>
        <ul className="list-disc pl-5 space-y-1 text-muted">
          <li>{t("s3li1")}</li>
          <li>{t("s3li2")}</li>
          <li>{t("s3li3")}</li>
          <li>{t("s3li4")}</li>
        </ul>
        <h3 className="pt-2 font-semibold text-foreground">{t("s3baseT")}</h3>
        <ul className="list-disc pl-5 space-y-1.5 text-muted">
          <li>{t.rich("s3base1", richTags)}</li>
          <li>{t.rich("s3base2", richTags)}</li>
          <li>{t.rich("s3base3", richTags)}</li>
        </ul>
        <p className="text-muted">
          {t.rich(anunciosActivos() ? "s3pAnuncios" : "s3p", {
            ...richTags,
            cookiesLink: (chunks) => <Link href="/cookies" className="text-accent hover:underline">{chunks}</Link>,
          })}
        </p>
      </Seccion>

      <Seccion num="4" title={t("s4t")}>
        <p className="text-muted">{t("s4intro")}</p>
        <ul className="list-disc pl-5 space-y-1.5 text-muted">
          <li>{t.rich("s4li1", richTags)}</li>
          <li>{t.rich("s4li2", richTags)}</li>
          <li>{t.rich("s4li3", richTags)}</li>
          <li>{t.rich("s4liEpic", richTags)}</li>
          <li>{t.rich("s4liSteam", richTags)}</li>
          <li>{t.rich("s4li4", richTags)}</li>
          <li>{t.rich("s4li5", richTags)}</li>
          <li>{t.rich("s4liExtras", richTags)}</li>
          {anunciosActivos() && <li>{t.rich("s4liAnuncios", richTags)}</li>}
          {/* Siempre (auditoría de las apps, 13 dic 2026): la app de Android lleva
              AdMob aunque la web no tenga ADMOB_APP_ID, y la política es una sola. */}
          <li>{t.rich("s4liAdMob", richTags)}</li>
        </ul>
        <p className="text-muted">{t("s4transfer")}</p>
      </Seccion>

      <Seccion num="5" title={t("s5t")}>
        <p className="text-muted">{t("s5")}</p>
      </Seccion>

      <Seccion num="6" title={t("s6t")}>
        <p className="text-muted">
          {t.rich("s6", {
            ...richTags,
            ajustesLink: (chunks) => <Link href="/ajustes/seguridad" className="text-accent hover:underline">{chunks}</Link>,
          })}
        </p>
      </Seccion>

      <Seccion num="7" title={t("s7t")}>
        <p className="text-muted">
          {t.rich("s7", richTags)}
        </p>
      </Seccion>

      <Seccion num="8" title={t("s8t")}>
        <p className="text-muted">{t("s8")}</p>
      </Seccion>

      <Seccion num="9" title={t("s9t")}>
        <p className="text-muted">{t("s9")}</p>
      </Seccion>
    </div>
  );
}
