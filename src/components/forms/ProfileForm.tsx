"use client";

/* eslint-disable @next/next/no-img-element -- imágenes de CDNs externos (PSN, Steam, Xbox, IGDB...), como en el resto de la web: next/image gastaría la cuota de optimización del plan Hobby */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Selector } from "@/components/ui/Selector";
import { ProfileSectionOrderEditor } from "@/components/ProfileSectionOrderEditor";
import { normalizeSectionOrder } from "@/lib/profileSections";
import { BADGE_DEFINITIONS } from "@/components/Badges";
import { marcoDisponible } from "@/lib/level";
import { TITULOS, TITULO_POR_CLAVE, tituloDesbloqueado } from "@/lib/titulos";
import { EFECTOS_NOMBRE, EFECTO_POR_CLAVE, efectoDisponible } from "@/lib/efectosNombre";
import { AvatarFrame } from "@/components/AvatarFrame";
import { Avatar } from "@/components/Avatar";
import { BannerPresetPicker, PlatformBanner } from "@/components/BannerPresets";
import { bannerPresetKey } from "@/lib/bannerPresets";

interface ProfileFormUser {
  id: string;
  name: string | null;
  image: string | null;
  handle: string | null;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  timezone: string | null;
  profileTitle?: string | null;
  profileBackgroundGameId?: string | null;
  profileBannerUrl?: string | null;
  profileColor?: string | null;
  profileFrame?: string | null;
  statusText?: string | null;
  tituloDesbloqueado?: string | null;
  efectoNombre?: string | null;
  theme?: string | null;
  profileSectionOrder?: string[] | null;
  discordDmEnabled?: boolean;
}

export function ProfileForm({
  user,
  nivel = 0,
  badges = [],
  juegos = [],
  favoritos = [],
  cuentasVinculadas = [],
}: {
  user: ProfileFormUser;
  /** Nivel Paragon real del usuario — decide qué marcos puede elegir de
   * verdad (el servidor también lo comprueba en /api/profile/update, esto
   * es solo para no ofrecer algo que luego se va a descartar). */
  nivel?: number;
  /** Insignias ya ganadas, para sugerir títulos coherentes con ellas. */
  badges?: string[];
  /** Biblioteca (sin deseados, solo lo que tiene carátula) para el selector
   * visual de "juego para el fondo" — antes había que escribir el ID a mano. */
  juegos?: { id: string; title: string; iconUrl: string }[];
  /** IDs de los juegos favoritos del usuario, para ponerlos primero en el
   * selector — el fondo "basado en tu juego favorito" que se pidió. */
  favoritos?: string[];
  /** Cuentas vinculadas que tienen avatar disponible, para poder elegirlo. */
  cuentasVinculadas?: { platform: string; avatarUrl: string }[];
}) {
  const t = useTranslations("Onboarding");
  const tp = useTranslations("Perfil");

  const FRAMES = [
    { value: "", label: t("profileForm.frames.none") },
    { value: "neon", label: t("profileForm.frames.neon") },
    { value: "gold", label: t("profileForm.frames.gold") },
    { value: "circuito", label: t("profileForm.frames.circuito") },
    { value: "platinum", label: t("profileForm.frames.platinum") },
    { value: "fire", label: t("profileForm.frames.fire") },
    { value: "cristal", label: t("profileForm.frames.cristal") },
    { value: "laurel", label: t("profileForm.frames.laurel") },
    { value: "aurora", label: t("profileForm.frames.aurora") },
    { value: "eclipse", label: t("profileForm.frames.eclipse") },
  ];

  const TEMAS_PERFIL = [
    { value: "dark", label: t("profileForm.themes.dark") },
    { value: "light", label: t("profileForm.themes.light") },
    { value: "oled", label: t("profileForm.themes.oled") },
    { value: "high-contrast", label: t("profileForm.themes.highContrast") },
  ];

  const [titulo, setTitulo] = useState(user.profileTitle ?? "");
  const tituloEspecialValido = (clave: string | null | undefined) => {
    const encontrado = clave ? TITULO_POR_CLAVE.get(clave) : undefined;
    return encontrado && tituloDesbloqueado(encontrado, nivel, badges) ? encontrado.clave : "";
  };
  const [tituloEspecial, setTituloEspecial] = useState(tituloEspecialValido(user.tituloDesbloqueado));
  const efectoValido = (clave: string | null | undefined) => {
    const e = clave ? EFECTO_POR_CLAVE.get(clave) : undefined;
    return e && efectoDisponible(e, nivel, badges) ? e.clave : "";
  };
  const [efecto, setEfecto] = useState(efectoValido(user.efectoNombre));
  const marcoBloqueado = (v: string) => v !== "" && !marcoDisponible(v, nivel, badges);
  const [marco, setMarco] = useState(marcoBloqueado(user.profileFrame ?? "") ? "" : (user.profileFrame ?? ""));
  const [fondoJuegoId, setFondoJuegoId] = useState(user.profileBackgroundGameId ?? "");
  // Qué se despliega del formulario (21 oct 2026, ver el bloque de títulos).
  const [verIdeas, setVerIdeas] = useState(false);
  const [verTitulosBloqueados, setVerTitulosBloqueados] = useState(false);
  const [verEfectosBloqueados, setVerEfectosBloqueados] = useState(false);
  const titulosBloqueados = TITULOS.filter((tit) => !tituloDesbloqueado(tit, nivel, badges)).length;
  const efectosBloqueados = EFECTOS_NOMBRE.filter((e) => !efectoDisponible(e, nivel, badges)).length;
  const titulosSugeridos = badges
    .map((id) => BADGE_DEFINITIONS[id]?.name)
    .filter((n): n is string => Boolean(n));

  const router = useRouter();
  const [isUploading, setIsUploading] = useState(false);
  const [avatar, setAvatar] = useState(user.image);

  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [banner, setBanner] = useState(user.profileBannerUrl);
  // Motivo del último rechazo de /api/upload (formato, tamaño...) — antes
  // un fallo de subida no enseñaba nada, el botón volvía a su estado y ya.
  const [errorSubida, setErrorSubida] = useState<string | null>(null);

  // Resto de campos del formulario grande, controlados solo para poder
  // saber si hay algo distinto de lo guardado — antes "Guardar cambios"
  // estaba siempre activo, aunque no se hubiera tocado nada. Los valores
  // iniciales (memorizados una vez) son la base de comparación.
  // Sin nombre y apellido propios, se parte el nombre que dio Google o
  // Discord (17 nov 2026): es el que se ve en el perfil, y así guardar otra
  // cosa (el fondo, el color) no lo cambia sin querer.
  const [nombreOAuth, ...apellidosOAuth] = (user.name ?? "").trim().split(/\s+/);
  // Si el nombre visible es el @ (lo pone el servidor al dejarlos vacíos),
  // no se copia: guardarlo como nombre lo dejaría fijo aunque cambie el @.
  const sinNombrePropio = user.firstName == null && user.lastName == null && user.name !== user.handle;
  const inicial = useState(() => ({
    handle: user.handle ?? "",
    firstName: user.firstName ?? (sinNombrePropio ? nombreOAuth ?? "" : ""),
    lastName: user.lastName ?? (sinNombrePropio ? apellidosOAuth.join(" ") : ""),
    statusText: user.statusText ?? "",
    profileColor: user.profileColor ?? "#3b82f6",
    theme: user.theme ?? "dark",
    timezone: user.timezone ?? "Europe/Madrid",
    profileSectionOrder: JSON.stringify(normalizeSectionOrder(user.profileSectionOrder)),
  }))[0];

  const [handle, setHandle] = useState(inicial.handle);
  const [firstName, setFirstName] = useState(inicial.firstName);
  const [lastName, setLastName] = useState(inicial.lastName);
  const [statusText, setStatusText] = useState(inicial.statusText);
  const [profileColor, setProfileColor] = useState(inicial.profileColor);
  const [theme, setTheme] = useState(inicial.theme);
  const [timezone, setTimezone] = useState(inicial.timezone);
  const [sectionOrderJson, setSectionOrderJson] = useState(inicial.profileSectionOrder);

  // Fuerza el remontado de `ProfileSectionOrderEditor` al restablecer: su
  // orden es estado interno propio (arrastrable con framer-motion), sembrado
  // una sola vez de `initialOrder` — cambiar `sectionOrderJson` desde fuera
  // no reordena su UI, así que hace falta un `key` nuevo para que vuelva a
  // arrancar desde el valor original.
  const [resetKey, setResetKey] = useState(0);

  function restablecer() {
    setHandle(inicial.handle);
    setFirstName(inicial.firstName);
    setLastName(inicial.lastName);
    setStatusText(inicial.statusText);
    setProfileColor(inicial.profileColor);
    setTheme(inicial.theme);
    setTimezone(inicial.timezone);
    setSectionOrderJson(inicial.profileSectionOrder);
    setTitulo(user.profileTitle ?? "");
    setTituloEspecial(tituloEspecialValido(user.tituloDesbloqueado));
    setEfecto(efectoValido(user.efectoNombre));
    setMarco(marcoBloqueado(user.profileFrame ?? "") ? "" : (user.profileFrame ?? ""));
    setFondoJuegoId(user.profileBackgroundGameId ?? "");
    setBanner(user.profileBannerUrl);
    setResetKey((k) => k + 1);
  }

  const hayCambiosSinGuardar =
    handle !== inicial.handle ||
    firstName !== inicial.firstName ||
    lastName !== inicial.lastName ||
    statusText !== inicial.statusText ||
    profileColor !== inicial.profileColor ||
    theme !== inicial.theme ||
    timezone !== inicial.timezone ||
    sectionOrderJson !== inicial.profileSectionOrder ||
    titulo !== (user.profileTitle ?? "") ||
    tituloEspecial !== tituloEspecialValido(user.tituloDesbloqueado) ||
    efecto !== efectoValido(user.efectoNombre) ||
    marco !== (marcoBloqueado(user.profileFrame ?? "") ? "" : (user.profileFrame ?? "")) ||
    fondoJuegoId !== (user.profileBackgroundGameId ?? "") ||
    banner !== user.profileBannerUrl ||
    avatar !== user.image;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setErrorSubida(null);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("kind", "avatar");

    const res = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });

    if (res.ok) {
      const data = await res.json();
      setAvatar(data.url);
      router.refresh();
    } else {
      const data = await res.json().catch(() => null);
      setErrorSubida(data?.error ?? t("profileForm.avatar.errorSubida"));
    }
    setIsUploading(false);
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingBanner(true);
    setErrorSubida(null);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("kind", "banner");

    const res = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });

    if (res.ok) {
      const data = await res.json();
      setBanner(data.url);
      // Actualizamos el input oculto o directamente dejamos que el form mande la URL (lo haremos con input hidden)
    } else {
      const data = await res.json().catch(() => null);
      setErrorSubida(data?.error ?? t("profileForm.avatar.errorSubida"));
    }
    setIsUploadingBanner(false);
  };

  const nombreVista = `${firstName} ${lastName}`.trim() || user.name || `@${handle}`;
  const efectoVista = efecto ? EFECTO_POR_CLAVE.get(efecto) : undefined;
  const presetVista = bannerPresetKey(banner);

  return (
    <div className="ajustes-con-vista">
    <div className="flex min-w-0 flex-col gap-8">
      <div>
        <h1 className="font-heading text-2xl font-bold mb-2">{t("profileForm.title")}</h1>
        <p className="text-sm text-muted">{t("profileForm.description")}</p>
      </div>

      <section className="ajustes-grupo">
        <h2 className="font-semibold mb-4">{t("profileForm.avatar.title")}</h2>
        <div className="flex items-center gap-6">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full bg-surface-2 border border-border flex items-center justify-center">
            {avatar ? (
              <img src={avatar} alt="Avatar" className="h-full w-full object-cover" />
            ) : (
              <span className="text-2xl text-muted">{user.name?.charAt(0).toUpperCase() || "?"}</span>
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer rounded-lg bg-[#5865F2] px-4 py-2 text-sm font-medium text-white hover:bg-[#4752C4] transition-colors">
                {isUploading ? t("profileForm.avatar.uploading") : t("profileForm.avatar.uploadButton")}
                <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} disabled={isUploading} />
              </label>
              
              {cuentasVinculadas && cuentasVinculadas.length > 0 && (
                <div className="flex items-center gap-2 border-l border-border pl-3">
                  <span className="text-xs text-muted mr-1">O usa de:</span>
                  {cuentasVinculadas.map((acc) => (
                    <button
                      key={acc.platform}
                      type="button"
                      onClick={() => setAvatar(acc.avatarUrl)}
                      className={`h-8 w-8 overflow-hidden rounded-full border-2 transition-all hover:scale-110 ${
                        avatar === acc.avatarUrl ? "border-accent" : "border-transparent opacity-70 hover:opacity-100"
                      }`}
                      title={t("profileForm.avatar.usarAvatarDe", { plataforma: acc.platform })}
                    >
                      <img src={acc.avatarUrl} alt={acc.platform} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="mt-2 text-xs text-muted">{t("profileForm.avatar.hint")}</p>
          </div>
        </div>
      </section>

      <section className="ajustes-grupo">
        <h2 className="font-semibold mb-4">{t("profileForm.banner.title")}</h2>
        <div className="flex flex-col gap-4">
          <div className="h-32 w-full shrink-0 overflow-hidden rounded-xl bg-surface-2 border border-border flex items-center justify-center">
            {bannerPresetKey(banner) ? (
              <PlatformBanner preset={bannerPresetKey(banner)!} className="h-full w-full" />
            ) : banner ? (
              /\.(mp4|webm)$/i.test(banner) ? (
                <video src={banner} className="h-full w-full object-cover" autoPlay muted loop playsInline />
              ) : (
                <img src={banner} alt="Banner" className="h-full w-full object-cover" />
              )
            ) : (
              <span className="text-muted text-sm">{t("profileForm.banner.empty")}</span>
            )}
          </div>
          <div>
            <label className="inline-block cursor-pointer rounded-lg bg-[#5865F2] px-4 py-2 text-sm font-medium text-white hover:bg-[#4752C4] transition-colors">
              {isUploadingBanner ? t("profileForm.banner.uploading") : t("profileForm.banner.uploadButton")}
              <input type="file" accept="image/*,video/mp4,video/webm" className="hidden" onChange={handleBannerUpload} disabled={isUploadingBanner} />
            </label>
            <p className="mt-2 text-xs text-muted">{t("profileForm.banner.hint")}</p>
          </div>
        </div>
      </section>
      {errorSubida && (
        <p role="alert" className="-mt-4 text-sm font-semibold text-red-400">
          {errorSubida}
        </p>
      )}

      <form id="profile-form" action="/api/profile/update" method="POST" className="flex flex-col gap-8">
        <input type="hidden" name="profileBannerUrl" value={banner ?? ""} />
        <input type="hidden" name="image" value={avatar ?? ""} />
        <section className="ajustes-grupo">
          <h2 className="font-semibold mb-4">{t("profileForm.details.title")}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.details.usernameLabel")}</label>
              <input name="handle" value={handle} onChange={(e) => setHandle(e.target.value)} className="w-full rounded-xl border border-border bg-[var(--surface)] px-4 py-3 text-sm focus:border-accent focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.details.emailLabel")}</label>
              <input name="email" defaultValue={user.email ?? ""} disabled className="w-full rounded-xl border border-border bg-[var(--surface)]/50 px-4 py-3 text-sm text-muted cursor-not-allowed focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.details.firstNameLabel")}</label>
              <input name="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full rounded-xl border border-border bg-[var(--surface)] px-4 py-3 text-sm focus:border-accent focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.details.lastNameLabel")}</label>
              <input name="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full rounded-xl border border-border bg-[var(--surface)] px-4 py-3 text-sm focus:border-accent focus:outline-none" />
            </div>
            {/* El nombre que ven los demás (17 nov 2026): antes estos campos no
                cambiaban nada y en el perfil salía siempre el nombre de Google. */}
            <p className="-mt-2 text-xs text-muted sm:col-span-2">{t("profileForm.details.nombreVisibleAyuda")}</p>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.details.profileTitleLabel")}</label>
              <input
                name="profileTitle"
                maxLength={60}
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder={t("profileForm.details.profileTitlePlaceholder")}
                className="w-full rounded-xl border border-border bg-[var(--surface)] px-4 py-3 text-sm focus:border-accent focus:outline-none"
              />
              {/* Formulario aligerado (21 oct 2026): de las ideas de título
                  salen unas pocas, y de títulos especiales y efectos, los
                  que ya puedes usar; lo bloqueado se despliega aparte. Antes
                  el título especial y el efecto estaban DENTRO del bloque de
                  ideas, así que sin insignias ni se veían. */}
              {titulosSugeridos.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(verIdeas ? titulosSugeridos : titulosSugeridos.slice(0, IDEAS_VISIBLES)).map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => setTitulo(idea)}
                      className="rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold transition-colors hover:text-foreground"
                      style={{ border: "1px solid var(--border)", color: "var(--muted)" }}
                    >
                      {idea}
                    </button>
                  ))}
                  {titulosSugeridos.length > IDEAS_VISIBLES && (
                    <BotonPlegar abierto={verIdeas} onClick={() => setVerIdeas((v) => !v)}>
                      {verIdeas ? t("profileForm.verMenos") : t("profileForm.masIdeas", { n: titulosSugeridos.length - IDEAS_VISIBLES })}
                    </BotonPlegar>
                  )}
                </div>
              )}
              <div className="mt-5">
                <input type="hidden" name="tituloDesbloqueado" value={tituloEspecial} />
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">{tp("TituloEspecial.label")}</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTituloEspecial("")}
                    aria-pressed={tituloEspecial === ""}
                    className="rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold transition-colors hover:text-foreground"
                    style={{ border: `1px solid ${tituloEspecial === "" ? "var(--accent)" : "var(--border)"}`, color: "var(--muted)" }}
                  >
                    {tp("TituloEspecial.ninguno")}
                  </button>
                  {TITULOS.filter((tit) => verTitulosBloqueados || tituloDesbloqueado(tit, nivel, badges)).map((tit) => {
                    const libre = tituloDesbloqueado(tit, nivel, badges);
                    const requisito = "nivel" in tit.requisito
                      ? tp("TituloEspecial.nivel", { n: tit.requisito.nivel })
                      : tp("TituloEspecial.insignia", { nombre: tp(`Badges.items.${tit.requisito.insignia}.name`) });
                    return (
                      <button
                        key={tit.clave}
                        type="button"
                        disabled={!libre}
                        onClick={() => setTituloEspecial(tit.clave)}
                        aria-pressed={tituloEspecial === tit.clave}
                        title={libre ? undefined : requisito}
                        className="rounded-full px-2.5 py-1 text-[0.6875rem] font-bold uppercase tracking-wide transition-opacity enabled:hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-35"
                        style={{
                          color: tit.color,
                          border: `1px solid ${tituloEspecial === tit.clave ? tit.color : `color-mix(in srgb, ${tit.color} 35%, transparent)`}`,
                          background: tituloEspecial === tit.clave ? `color-mix(in srgb, ${tit.color} 16%, transparent)` : "transparent",
                        }}
                      >
                        {libre ? "" : "🔒 "}
                        {tp(`Titulos.${tit.clave}`)}
                      </button>
                    );
                  })}
                  {titulosBloqueados > 0 && (
                    <BotonPlegar abierto={verTitulosBloqueados} onClick={() => setVerTitulosBloqueados((v) => !v)}>
                      {verTitulosBloqueados ? t("profileForm.ocultarBloqueados") : t("profileForm.verBloqueados", { n: titulosBloqueados })}
                    </BotonPlegar>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-muted">{tp("TituloEspecial.ayuda")}</p>
              </div>
              <div className="mt-5">
                <input type="hidden" name="efectoNombre" value={efecto} />
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">{tp("EfectosNombre.label")}</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEfecto("")}
                    aria-pressed={efecto === ""}
                    className="rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold transition-colors hover:text-foreground"
                    style={{ border: `1px solid ${efecto === "" ? "var(--accent)" : "var(--border)"}`, color: "var(--muted)" }}
                  >
                    {tp("TituloEspecial.ninguno")}
                  </button>
                  {EFECTOS_NOMBRE.filter((e) => verEfectosBloqueados || efectoDisponible(e, nivel, badges)).map((e) => {
                    const libre = efectoDisponible(e, nivel, badges);
                    const requisito = "nivel" in e.requisito
                      ? tp("TituloEspecial.nivel", { n: e.requisito.nivel })
                      : tp("TituloEspecial.insignia", { nombre: tp(`Badges.items.${e.requisito.insignia}.name`) });
                    return (
                      <button
                        key={e.clave}
                        type="button"
                        disabled={!libre}
                        onClick={() => setEfecto(e.clave)}
                        aria-pressed={efecto === e.clave}
                        title={libre ? undefined : requisito}
                        className="rounded-full px-3 py-1 text-[0.75rem] font-bold transition-opacity enabled:hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-35"
                        style={{ border: `1px solid ${efecto === e.clave ? "var(--accent)" : "var(--border)"}` }}
                      >
                        {libre ? "" : "🔒 "}
                        <span className="nombre-efecto" style={{ backgroundImage: e.degradado }}>
                          {tp(`EfectosNombre.${e.clave}`)}
                        </span>
                      </button>
                    );
                  })}
                  {efectosBloqueados > 0 && (
                    <BotonPlegar abierto={verEfectosBloqueados} onClick={() => setVerEfectosBloqueados((v) => !v)}>
                      {verEfectosBloqueados ? t("profileForm.ocultarBloqueados") : t("profileForm.verBloqueados", { n: efectosBloqueados })}
                    </BotonPlegar>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-muted">{tp("EfectosNombre.ayuda")}</p>
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.details.backgroundGameLabel")}</label>
              <BackgroundGamePicker
                juegos={juegos}
                favoritos={favoritos}
                value={fondoJuegoId}
                onChange={setFondoJuegoId}
              />
              <input type="hidden" name="profileBackgroundGameId" value={fondoJuegoId} />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.details.statusLabel")}</label>
              <input name="statusText" maxLength={100} value={statusText} onChange={(e) => setStatusText(e.target.value)} placeholder={t("profileForm.details.statusPlaceholder")} className="w-full rounded-xl border border-border bg-[var(--surface)] px-4 py-3 text-sm focus:border-accent focus:outline-none" />
            </div>
          </div>
        </section>

        <section className="ajustes-grupo">
          <h2 className="font-semibold mb-4">{t("profileForm.visual.title")}</h2>

          {/* Previsualización en vivo: marco, título y color se elegían en
              desplegables sueltos sin ver cómo quedan juntos hasta guardar
              y visitar tu propio perfil. Aquí se combinan los tres a la vez,
              con los mismos valores de estado que ya alimentan el formulario
              — no es una copia, es la misma fuente de verdad. */}
          <div
            className="mb-6 flex items-center gap-4 rounded-2xl p-4"
            style={{ border: `1px solid ${profileColor}55`, background: `linear-gradient(135deg, ${profileColor}22, transparent)` }}
          >
            <div className="shrink-0">
              <AvatarFrame frame={marco}>
                <Avatar src={avatar} name={user.name ?? "?"} size={56} />
              </AvatarFrame>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-heading text-base font-bold">{firstName || user.name || t("profileForm.visual.previewFallbackName")}</p>
              <p className="truncate text-[0.8125rem] font-semibold" style={{ color: profileColor }}>
                {titulo || t("profileForm.visual.previewFallbackTitle")}
              </p>
              {statusText && <p className="mt-0.5 truncate text-xs text-muted">{statusText}</p>}
            </div>
            <span className="shrink-0 rounded-full px-2.5 py-1 text-[0.6875rem] font-bold uppercase tracking-wide" style={{ border: "1px solid var(--border)", color: "var(--muted)" }}>
              {t("profileForm.visual.previewLabel")}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.visual.colorLabel")}</label>
              <div className="flex gap-2">
                <input type="color" name="profileColor" value={profileColor} onChange={(e) => setProfileColor(e.target.value)} className="h-11 w-11 rounded-lg border-0 bg-transparent p-0 cursor-pointer" />
                <span className="text-xs text-muted self-center">{t("profileForm.visual.colorHint")}</span>
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.visual.themeLabel")}</label>
              <Selector name="theme" value={theme} onChange={setTheme} options={TEMAS_PERFIL} />
              <p className="mt-1.5 text-xs text-muted">{t("profileForm.visual.themeHint")}</p>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.visual.frameLabel")}</label>
              <div className="flex items-center gap-3">
                {/* Avatar, no un <img> suelto: un <img> es inline por defecto y,
                    dentro del div sin flex de Nucleo (AvatarFrame.tsx), dejaba
                    un hueco fino abajo (el espacio de línea de base) — la foto
                    no llegaba a rellenar el círculo del marco. Avatar ya
                    centra con flex, igual que en el perfil público. */}
                <div className="shrink-0">
                  <AvatarFrame frame={marco}>
                    <Avatar src={avatar} name={user.name ?? "?"} size={44} />
                  </AvatarFrame>
                </div>
                <div className="min-w-0 flex-1">
                  <Selector
                    name="profileFrame"
                    value={marco}
                    onChange={setMarco}
                    options={FRAMES.map((f) => (marcoBloqueado(f.value) ? { ...f, icono: "🔒" } : f))}
                  />
                </div>
              </div>
              <p className="mt-1.5 text-xs text-muted">{t("profileForm.visual.frameHint", { nivel })}</p>
            </div>
          </div>

          <div className="mt-6">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.visual.bannerLabel")}</label>
            <BannerPresetPicker value={banner} onChange={setBanner} nivel={nivel} />
            <p className="mt-1.5 text-xs text-muted">{t("profileForm.visual.bannerHint")}</p>
          </div>

          <div className="mt-6">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.visual.sectionOrderLabel")}</label>
            <ProfileSectionOrderEditor key={resetKey} initialOrder={user.profileSectionOrder} onChange={setSectionOrderJson} />
          </div>
        </section>

        <section className="ajustes-grupo">
          <h2 className="font-semibold mb-4">{t("profileForm.regional.title")}</h2>
          <div className="max-w-sm">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted">{t("profileForm.regional.timezoneLabel")}</label>
            <Selector
              name="timezone"
              value={timezone}
              onChange={setTimezone}
              options={[
                { value: "Europe/Madrid", label: "(GMT+01:00) Madrid" },
              ]}
            />
          </div>
        </section>

      </form>

      {/* Barra flotante: antes había que bajar hasta el final del formulario
          (bastante largo) para encontrar el botón de guardar, sin ninguna
          pista de que hubiera cambios sin guardar hasta llegar ahí. El
          botón vive fuera del <form> (`form="profile-form"` lo asocia por
          id) porque esta barra es hermana de todo lo demás, no descendiente
          del formulario. */}
      <div
        aria-hidden={!hayCambiosSinGuardar}
        className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-4 transition-all duration-300"
        style={
          hayCambiosSinGuardar
            ? { opacity: 1, transform: "translateY(0)", pointerEvents: "auto" }
            : { opacity: 0, transform: "translateY(16px)", pointerEvents: "none" }
        }
      >
        <div
          className="flex w-full max-w-2xl items-center justify-between gap-4 rounded-2xl px-5 py-3.5 shadow-2xl"
          style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
        >
          <p className="text-sm font-semibold text-foreground">{t("profileForm.unsavedChanges")}</p>
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={restablecer}
              className="rounded-xl px-4 py-2.5 text-sm font-semibold text-muted transition-colors hover:text-foreground"
            >
              {t("profileForm.resetButton")}
            </button>
            <button
              type="submit"
              form="profile-form"
              className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-all hover:-translate-y-0.5 hover:shadow-[0_0_20px_rgb(var(--accent-rgb)_/_40%)]"
            >
              {t("profileForm.saveButton")}
            </button>
          </div>
        </div>
      </div>

      {/* Los DM de Discord y las notificaciones del navegador están en
          Ajustes → Avisos (app/ajustes/avisos) desde el 20 oct 2026. */}
    </div>

      {/* Vista previa del perfil: lee el estado del formulario, así cambia
          mientras se edita (antes había que guardar e ir al perfil). */}
      <aside className="ajustes-vista" aria-label={t("profileForm.previewTitle")}>
        <p className="ajustes-vista-rotulo">{t("profileForm.previewTitle")}</p>
        <div className="overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)]">
          <div className="relative h-20 overflow-hidden" style={{ background: `linear-gradient(135deg, ${profileColor}, var(--surface-2))` }}>
            {presetVista ? (
              <PlatformBanner preset={presetVista} className="h-full w-full" />
            ) : banner && !/\.(mp4|webm)$/i.test(banner) ? (
              <img src={banner} alt="" className="h-full w-full object-cover" />
            ) : null}
          </div>
          <div className="px-4 pb-4">
            <div className="-mt-8 w-fit rounded-full ring-4 ring-[var(--surface)]">
              <AvatarFrame frame={marco}>
                <Avatar src={avatar ?? undefined} name={nombreVista} size={60} />
              </AvatarFrame>
            </div>
            <p className="font-heading mt-2 truncate text-lg font-bold leading-tight">
              {efectoVista ? (
                <span className="nombre-efecto" style={{ backgroundImage: efectoVista.degradado }}>{nombreVista}</span>
              ) : (
                nombreVista
              )}
            </p>
            <p className="truncate text-xs text-muted">@{handle || "…"}</p>
            {titulo && (
              <p className="mt-2 w-fit max-w-full truncate rounded-full px-2 py-0.5 text-[0.6875rem] font-bold" style={{ background: "var(--accent-soft)", color: "var(--accent-text)" }}>
                {titulo}
              </p>
            )}
            {statusText && <p className="mt-2 line-clamp-2 text-xs text-muted">“{statusText}”</p>}
          </div>
        </div>
        <p className="mt-2.5 text-xs text-muted">{t("profileForm.previewHint")}</p>
      </aside>
    </div>
  );
}


/**
 * Selector visual de "juego para el fondo" del perfil — antes había que
 * escribir el ID a mano en un campo de texto ("ID del juego de tu
 * biblioteca"), sin ninguna pista de qué formato quería. Los favoritos van
 * primero, marcados aparte: es la forma más directa de "banner basado en tu
 * juego favorito" sin inventar un campo nuevo — `u/[handle]/page.tsx` ya
 * usa `profileBackgroundGameId` para el fondo del perfil, con `games[0]`
 * como último recurso si no se elige nada.
 */
function BackgroundGamePicker({
  juegos,
  favoritos,
  value,
  onChange,
}: {
  juegos: { id: string; title: string; iconUrl: string }[];
  favoritos: string[];
  value: string;
  onChange: (id: string) => void;
}) {
  const t = useTranslations("Onboarding");
  const [verTodos, setVerTodos] = useState(false);
  const favoritosSet = new Set(favoritos);
  // Sin carátula no hay nada que elegir: salían casillas grises vacías.
  const ordenados = juegos.filter((g) => g.iconUrl).sort((a, b) => {
    const aFav = favoritosSet.has(a.id) ? 0 : 1;
    const bFav = favoritosSet.has(b.id) ? 0 : 1;
    return aFav - bFav;
  });

  if (ordenados.length === 0) {
    return <p className="text-xs text-muted">{t("profileForm.backgroundPicker.empty")}</p>;
  }

  // Plegado (21 oct 2026): primero los favoritos y unos pocos más; el
  // elegido sale siempre aunque esté más abajo. Desplegado, hasta 48.
  const visibles = verTodos ? ordenados.slice(0, 48) : ordenados.slice(0, FONDOS_VISIBLES);
  const elegido = ordenados.find((g) => g.id === value);
  if (!verTodos && elegido && !visibles.includes(elegido)) visibles.push(elegido);

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => onChange("")}
        className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg text-[0.6875rem] font-semibold text-muted transition-colors hover:text-foreground"
        style={{ border: `2px solid ${value === "" ? "var(--accent)" : "var(--border)"}` }}
        title={t("profileForm.backgroundPicker.autoTitle")}
      >
        {t("profileForm.backgroundPicker.auto")}
      </button>
      {visibles.map((g) => (
        <button
          key={g.id}
          type="button"
          onClick={() => onChange(g.id)}
          title={g.title}
          className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg transition-transform hover:scale-105"
          style={{ border: `2px solid ${value === g.id ? "var(--accent)" : "var(--border)"}` }}
        >
          <img
            src={g.iconUrl}
            alt=""
            className="h-full w-full object-cover"
            // Carátula rota (CDN que ya no la sirve): fuera la casilla, que salía gris.
            onError={(e) => {
              const casilla = e.currentTarget.parentElement;
              if (casilla) casilla.style.display = "none";
            }}
          />
          {favoritosSet.has(g.id) && (
            <span className="absolute right-0.5 top-0.5 text-[0.6875rem] drop-shadow">⭐</span>
          )}
        </button>
      ))}
      {ordenados.length > FONDOS_VISIBLES && (
        <button
          type="button"
          onClick={() => setVerTodos((v) => !v)}
          aria-expanded={verTodos}
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-[var(--border)] px-1 text-center text-[0.6875rem] font-semibold text-muted transition-colors hover:border-accent hover:text-foreground"
        >
          {verTodos ? t("profileForm.verMenos") : t("profileForm.backgroundPicker.verTodos", { n: ordenados.length })}
        </button>
      )}
    </div>
  );
}

/** Cuántas ideas de título salen sin desplegar. */
const IDEAS_VISIBLES = 4;

/** Cuántos juegos de fondo salen sin desplegar (dos filas con "Auto" y "Ver todos"). */
const FONDOS_VISIBLES = 10;

/** El botón de "ver más / ver menos" de las listas de chips del formulario. */
function BotonPlegar({ abierto, onClick, children }: { abierto: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={abierto}
      className="rounded-full border border-dashed border-[var(--border)] px-2.5 py-1 text-[0.6875rem] font-semibold text-muted transition-colors hover:border-accent hover:text-foreground"
    >
      {children}
    </button>
  );
}
