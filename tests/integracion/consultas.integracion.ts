import { afterAll, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { sessions, userGames } from "@/db/schema";
import { crearJuego, crearUsuario, darJuego, trofeos } from "./datos";
import { platinosMasRapidos } from "@/lib/platinoRapido";
import { clasificacionEvento } from "@/lib/eventosComunidad";
import { cambiarSeguir, estadoSeguir, idsQueSigo, SeguirError } from "@/lib/seguir";
import { getMobileUserId, huellaToken } from "@/lib/mobileAuth";
import { dentroDelLimite } from "@/lib/rateLimit";
import { apuntarMiembroServidor, miembrosParagonDelServidor, titulosParaAutocompletar } from "@/lib/discordServidor";
import { registrarPago, esApoyo } from "@/lib/apoyo";
import { getLigaMensual } from "@/lib/ligas";
import type { EventoMes } from "@/lib/eventos";
import { SQL_FALSOS_100 } from "@/lib/porcentaje";
import { avisarUnoParaPlatino } from "@/lib/avisosAutomaticos";
import { notificationLog } from "@/db/schema";

afterAll(async () => {
  // Cierra la conexión compartida para que vitest termine.
  const g = globalThis as unknown as { conn?: { end: () => Promise<void> } };
  await g.conn?.end();
});

describe("platinos más rápidos", () => {
  it("ordena por duración, deja fuera las marcas de menos de 10 min y cuenta Steam al 100 %", async () => {
    const juego = await crearJuego("psn");
    const lento = await crearUsuario();
    const rapido = await crearUsuario();
    const tramposo = await crearUsuario();
    const sinPlatino = await crearUsuario();
    for (const u of [lento, rapido, tramposo]) await darJuego(u.id, juego, { earned: { platinum: 1, gold: 0, silver: 0, bronze: 0 } });
    await darJuego(sinPlatino.id, juego, { earned: { platinum: 0, gold: 0, silver: 0, bronze: 1 } });
    await trofeos(juego, lento.id, [{ id: "1", earnedAt: "2026-01-01T00:00:00Z" }, { id: "P", grade: "platinum", earnedAt: "2026-01-11T00:00:00Z" }]);
    await trofeos(juego, rapido.id, [{ id: "1", earnedAt: "2026-02-01T00:00:00Z" }, { id: "P", grade: "platinum", earnedAt: "2026-02-02T00:00:00Z" }]);
    await trofeos(juego, tramposo.id, [{ id: "1", earnedAt: "2026-03-01T00:00:00Z" }, { id: "P", grade: "platinum", earnedAt: "2026-03-01T00:01:00Z" }]);
    await trofeos(juego, sinPlatino.id, [{ id: "1", earnedAt: "2026-03-01T00:00:00Z" }]);

    const lista = await platinosMasRapidos(juego);
    expect(lista.map((p) => p.userId)).toEqual([rapido.id, lento.id]);
    expect(lista[0].duracionMs).toBe(86_400_000);

    const steam = await crearJuego("steam");
    const completo = await crearUsuario();
    await darJuego(completo.id, steam, { progressPercent: 100 });
    await trofeos(steam, completo.id, [{ id: "a", earnedAt: "2026-04-01T00:00:00Z" }, { id: "b", earnedAt: "2026-04-01T05:00:00Z" }]);
    expect((await platinosMasRapidos(steam)).map((p) => p.duracionMs)).toEqual([5 * 3_600_000]);
  });

  it("une las versiones del mismo juego por igdbId y se queda con la mejor marca", async () => {
    const igdb = Math.floor(Math.random() * 1e9);
    const ps = await crearJuego("psn", { igdbId: igdb });
    const st = await crearJuego("steam", { igdbId: igdb });
    const u = await crearUsuario();
    await darJuego(u.id, ps, { earned: { platinum: 1, gold: 0, silver: 0, bronze: 0 } });
    await darJuego(u.id, st, { progressPercent: 100 });
    await trofeos(ps, u.id, [{ id: "1", earnedAt: "2026-01-01T00:00:00Z" }, { id: "P", grade: "platinum", earnedAt: "2026-01-05T00:00:00Z" }]);
    await trofeos(st, u.id, [{ id: "a", earnedAt: "2026-01-01T00:00:00Z" }, { id: "b", earnedAt: "2026-01-02T00:00:00Z" }]);
    const lista = await platinosMasRapidos(String(igdb));
    expect(lista).toHaveLength(1);
    expect(lista[0].platform).toBe("steam");
  });
});

describe("evento del mes", () => {
  it("solo puntúan los trofeos del mes en juegos del género, y Epic no", async () => {
    const evento: EventoMes = { clave: "2030-05", categoria: "rpg", generos: ["Role-playing (RPG)"], inicio: new Date("2030-05-01T00:00:00Z"), fin: new Date("2030-06-01T00:00:00Z") };
    const rpg = await crearJuego("psn", { genres: ["Role-playing (RPG)", "Adventure"] });
    const accion = await crearJuego("psn", { genres: ["Shooter"] });
    const epic = await crearJuego("epic", { genres: ["Role-playing (RPG)"] });
    const u = await crearUsuario();
    for (const j of [rpg, accion, epic]) await darJuego(u.id, j);
    await trofeos(rpg, u.id, [{ id: "1", grade: "gold", earnedAt: "2030-05-03T00:00:00Z" }, { id: "2", earnedAt: "2030-04-30T23:00:00Z" }, { id: "P", grade: "platinum", earnedAt: "2030-05-20T00:00:00Z" }]);
    await trofeos(accion, u.id, [{ id: "1", grade: "gold", earnedAt: "2030-05-03T00:00:00Z" }]);
    await trofeos(epic, u.id, [{ id: "1", earnedAt: "2030-05-03T00:00:00Z" }]);
    const r = (await clasificacionEvento(evento)).find((p) => p.userId === u.id);
    expect(r).toMatchObject({ puntos: 150, trofeos: 2, platinos: 1 });
  });
});

describe("seguir", () => {
  it("sigue, cuenta, deja de seguir y no deja seguir perfiles privados ni a uno mismo", async () => {
    const yo = await crearUsuario();
    const otro = await crearUsuario();
    const privado = await crearUsuario({ isPublicProfile: false });
    await cambiarSeguir(yo.id, otro.id, true);
    await cambiarSeguir(yo.id, otro.id, true); // dos veces no duplica
    expect(await estadoSeguir(yo.id, otro.id)).toEqual({ sigo: true, seguidores: 1, siguiendo: 0 });
    expect(await idsQueSigo(yo.id)).toEqual([otro.id]);
    await expect(cambiarSeguir(yo.id, privado.id, true)).rejects.toBeInstanceOf(SeguirError);
    await expect(cambiarSeguir(yo.id, yo.id, true)).rejects.toBeInstanceOf(SeguirError);
    await cambiarSeguir(yo.id, otro.id, false);
    expect((await estadoSeguir(yo.id, otro.id)).sigo).toBe(false);
  });
});

describe("tokens de la app", () => {
  it("encuentra los nuevos por su huella y los antiguos guardados tal cual", async () => {
    const u = await crearUsuario();
    const manana = new Date(Date.now() + 86_400_000);
    const nuevo = `nuevo-${u.id}`;
    const viejo = `viejo-${u.id}`;
    await db.insert(sessions).values([
      { sessionToken: huellaToken(nuevo), userId: u.id, expires: manana },
      { sessionToken: viejo, userId: u.id, expires: manana },
    ]);
    const pedir = (t: string) => new Request("http://x.test", { headers: { authorization: `Bearer ${t}` } });
    expect(await getMobileUserId(pedir(nuevo))).toBe(u.id);
    expect(await getMobileUserId(pedir(viejo))).toBe(u.id);
    // La huella copiada de la base no sirve como token.
    expect(await getMobileUserId(pedir(huellaToken(nuevo)))).toBeNull();
  });

  it("renueva la sesión con el uso, una vez al día como mucho", async () => {
    const u = await crearUsuario();
    const token = `renovable-${u.id}`;
    const enDiezDias = new Date(Date.now() + 10 * 86_400_000);
    await db.insert(sessions).values({ sessionToken: huellaToken(token), userId: u.id, expires: enDiezDias });
    const pedir = new Request("http://x.test", { headers: { authorization: `Bearer ${token}` } });
    expect(await getMobileUserId(pedir)).toBe(u.id);
    // La renovación va sin esperar: se le da un momento.
    await new Promise((r) => setTimeout(r, 200));
    const [fila] = await db.select({ expires: sessions.expires }).from(sessions).where(eq(sessions.sessionToken, huellaToken(token)));
    expect(fila.expires.getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
  });
});

describe("límite de peticiones", () => {
  it("deja pasar hasta el máximo de la ventana", async () => {
    const clave = `prueba:${Math.random()}`;
    const r = [];
    for (let i = 0; i < 4; i++) r.push(await dentroDelLimite(clave, 3, 60));
    expect(r).toEqual([true, true, true, false]);
  });
});

describe("Discord: servidor y autocompletado", () => {
  it("apunta a quien usa el bot y busca títulos sin los deseados", async () => {
    const u = await crearUsuario();
    const { accounts } = await import("@/db/schema");
    const discordId = String(Math.floor(Math.random() * 1e15));
    await db.insert(accounts).values({ userId: u.id, type: "oauth", provider: "discord", providerAccountId: discordId });
    const servidor = `g${Math.random()}`;
    await apuntarMiembroServidor(servidor, discordId);
    await apuntarMiembroServidor(servidor, discordId);
    expect((await miembrosParagonDelServidor(servidor)).map((m) => m.userId)).toEqual([u.id]);

    const elden = await crearJuego("psn", { title: "Elden Ring" });
    const deseado = await crearJuego("psn", { title: "Elden Ring Nightreign" });
    await darJuego(u.id, elden);
    await darJuego(u.id, deseado, { isWishlist: true });
    expect(await titulosParaAutocompletar(u.id, "elden")).toEqual(["Elden Ring"]);
  });
});

describe("Paragon+", () => {
  it("asocia el pago por correo, no lo cuenta dos veces y da la insignia", async () => {
    const u = await crearUsuario();
    const pago = { id: `tx-${Math.random()}`, email: `${u.handle}@prueba.test`, nombre: "Ana", mensaje: null, tipo: "Donation", importe: "3.00", moneda: "EUR", suscripcion: false, publico: true, tokenVerificacion: "t" };
    expect(await registrarPago(pago)).toEqual({ nuevo: true, userId: u.id });
    expect((await registrarPago(pago)).nuevo).toBe(false);
    expect(await esApoyo(u.id)).toBe(true);
  });
});

describe("liga mensual", () => {
  it("platino 100, oro 50, plata 25 y el resto 10, solo del mes", async () => {
    const juego = await crearJuego("psn");
    const u = await crearUsuario();
    await darJuego(u.id, juego);
    await trofeos(juego, u.id, [
      { id: "P", grade: "platinum", earnedAt: "2031-03-10T12:00:00Z" },
      { id: "G", grade: "gold", earnedAt: "2031-03-11T12:00:00Z" },
      { id: "S", grade: "silver", earnedAt: "2031-03-12T12:00:00Z" },
      { id: "B", grade: "bronze", earnedAt: "2031-03-13T12:00:00Z" },
      { id: "X", grade: "gold", earnedAt: "2031-02-10T12:00:00Z" },
    ]);
    const liga = await getLigaMensual(new Date("2031-03-15T12:00:00Z"));
    expect(liga.find((l) => l.userId === u.id)?.points).toBe(185);
  });
});

describe("calendario personal", () => {
  it("lleva los objetivos con fecha y el cierre de la liga mensual", async () => {
    const { gameGoals } = await import("@/db/schema");
    const { calendarioDe } = await import("@/lib/calendarioPersonal");
    const u = await crearUsuario();
    const juego = await crearJuego("psn", { title: "Hollow Knight" });
    await darJuego(u.id, juego);
    const dentroDeUnMes = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    await db.insert(gameGoals).values({ userId: u.id, gameId: juego, fechaObjetivo: dentroDeUnMes });
    const ics = await calendarioDe(u.id);
    expect(ics).toContain("SUMMARY:Objetivo: platinar Hollow Knight");
    expect(ics).toContain(`DTSTART;VALUE=DATE:${dentroDeUnMes.replace(/-/g, "")}`);
    expect(ics).toContain("SUMMARY:Cierra la liga mensual de Paragon");
  });
});

describe("Telegram", () => {
  it("conecta con el código del enlace una sola vez y desconecta", async () => {
    process.env.TELEGRAM_BOT_TOKEN = "prueba";
    process.env.TELEGRAM_BOT_USERNAME = "ParagonPruebaBot";
    const { estadoTelegram, vincularChat, usuarioDeChat, desvincularChat } = await import("@/lib/telegram");
    const u = await crearUsuario();
    const { enlace } = await estadoTelegram(u.id);
    const codigo = new URL(enlace!).searchParams.get("start")!;
    expect((await estadoTelegram(u.id)).enlace).toBe(enlace); // el mismo código mientras no se conecta
    const chat = String(Math.floor(Math.random() * 1e12));
    expect(await vincularChat(codigo, chat)).toBeTruthy();
    expect(await vincularChat(codigo, chat)).toBeNull(); // el código ya no vale
    expect(await usuarioDeChat(chat)).toBe(u.id);
    expect((await estadoTelegram(u.id)).vinculado).toBe(true);
    await desvincularChat(chat);
    expect(await usuarioDeChat(chat)).toBeNull();
    delete process.env.TELEGRAM_BOT_TOKEN;
  });
});

describe("correo semanal", () => {
  it("alta y baja", async () => {
    const { cambiarSuscripcion, estaSuscrito } = await import("@/lib/correo");
    const u = await crearUsuario();
    expect(await estaSuscrito(u.id)).toBe(false);
    await cambiarSuscripcion(u.id, true);
    await cambiarSuscripcion(u.id, true);
    expect(await estaSuscrito(u.id)).toBe(true);
    await cambiarSuscripcion(u.id, false);
    expect(await estaSuscrito(u.id)).toBe(false);
  });
});

describe("lista de coleccionables", () => {
  it("guarda nombres y marcados, mueve el contador y ofrece la lista a los demás", async () => {
    const { guardarColeccionables, getColeccionables } = await import("@/lib/coleccionables");
    const { userTrophies } = await import("@/db/schema");
    const { and, eq } = await import("drizzle-orm");
    const juego = await crearJuego("psn");
    const ana = await crearUsuario();
    const beto = await crearUsuario();
    for (const u of [ana, beto]) await darJuego(u.id, juego);
    const lista = await guardarColeccionables(ana.id, juego, "7", { nombres: ["Grillo A", "Grillo B", "Grillo C"], marcados: [2, 0, 9], total: 1 });
    expect(lista).toEqual({ nombres: ["Grillo A", "Grillo B", "Grillo C"], marcados: [0, 2], total: 3 });
    const [contador] = await db
      .select({ c: userTrophies.manualProgressCurrent, m: userTrophies.manualProgressTarget })
      .from(userTrophies)
      .where(and(eq(userTrophies.userId, ana.id), eq(userTrophies.gameId, juego), eq(userTrophies.trophyId, "7")));
    expect(contador).toEqual({ c: 2, m: 3 });
    const deBeto = await getColeccionables(beto.id, juego, "7");
    expect(deBeto.propia).toBeNull();
    expect(deBeto.comunidad).toEqual(["Grillo A", "Grillo B", "Grillo C"]);
    // Sin nombres: casillas numeradas.
    expect((await guardarColeccionables(beto.id, juego, "7", { nombres: [], marcados: [1], total: 16 })).total).toBe(16);
  });
});

describe("reservar el próximo platino", () => {
  it("anclar lo reserva, reservar lo ancla, y el número es tus platinos + 1", async () => {
    const { togglePinnedGame } = await import("@/lib/profiles");
    const { toggleReservedMilestone, getHitoReservado, proximoHito } = await import("@/lib/milestones");
    const { users, userGames } = await import("@/db/schema");
    const u = await crearUsuario();
    const a = await crearJuego("psn");
    const b = await crearJuego("psn");
    await darJuego(u.id, a);
    await darJuego(u.id, b);
    const estado = async () => {
      const [fila] = await db.select({ r: users.reservedMilestoneGameId }).from(users).where(eq(users.id, u.id));
      const anclados = await db.select({ g: userGames.gameId }).from(userGames).where(eq(userGames.userId, u.id));
      const conPin = await db.select({ g: userGames.gameId, p: userGames.pinnedAt }).from(userGames).where(eq(userGames.userId, u.id));
      return { reservado: fila.r, anclado: conPin.find((x) => x.p)?.g ?? null, total: anclados.length };
    };

    expect(proximoHito(87)).toBe(88);
    await togglePinnedGame(u.id, a);
    expect(await estado()).toMatchObject({ reservado: a, anclado: a });
    expect((await getHitoReservado(u.id, 87))?.numero).toBe(88);

    await toggleReservedMilestone(u.id, b);
    expect(await estado()).toMatchObject({ reservado: b, anclado: b });

    await togglePinnedGame(u.id, b);
    expect(await estado()).toMatchObject({ reservado: null, anclado: null });
  });
});

describe("lo que ya no tienes", () => {
  it("guarda consolas (en mayúsculas) y juegos, y se pueden quitar", async () => {
    const { cambiarRetirado, getRetirados } = await import("@/lib/retirados");
    const u = await crearUsuario();
    await cambiarRetirado(u.id, "dispositivo", "ps3", true);
    await cambiarRetirado(u.id, "juego", "psn-x", true);
    await cambiarRetirado(u.id, "juego", "psn-x", true); // dos veces no rompe
    let r = await getRetirados(u.id);
    expect([...r.dispositivos]).toEqual(["PS3"]);
    expect([...r.juegos]).toEqual(["psn-x"]);
    await cambiarRetirado(u.id, "dispositivo", "PS3", false);
    r = await getRetirados(u.id);
    expect(r.dispositivos.size).toBe(0);
  });
});

describe("juegos al 100 % sin estar completos (30 nov 2026)", () => {
  it("los baja a su porcentaje de verdad, salvo PSN y los completos, y una segunda pasada no toca nada", async () => {
    const u = await crearUsuario();
    const steam = await crearJuego("steam", { definedTotal: 200 });
    const steamCompleto = await crearJuego("steam", { definedTotal: 50 });
    const psn = await crearJuego("psn", { definedTotal: 40 });
    await darJuego(u.id, steam, { progressPercent: 100, earnedTotal: 199 });
    await darJuego(u.id, steamCompleto, { progressPercent: 100, earnedTotal: 50 });
    await darJuego(u.id, psn, { progressPercent: 100, earnedTotal: 39 });

    await db.execute(sql.raw(SQL_FALSOS_100));
    const pct = async (gameId: string) =>
      (await db.select({ p: userGames.progressPercent }).from(userGames).where(and(eq(userGames.userId, u.id), eq(userGames.gameId, gameId))))[0].p;
    expect(await pct(steam)).toBe(99);
    expect(await pct(steamCompleto)).toBe(100);
    expect(await pct(psn)).toBe(100);

    await db.execute(sql.raw(SQL_FALSOS_100));
    expect(await pct(steam)).toBe(99);
  });
});

describe("aviso «a un trofeo del platino» (30 nov 2026)", () => {
  it("avisa del que está a uno (PSN con platino y Steam al 100 %), no del que está a dos, y no repite", async () => {
    const u = await crearUsuario();
    const ahora = new Date();
    const conPlatino = await crearJuego("psn", { definedTotal: 4, defined: { platinum: 1, gold: 0, silver: 0, bronze: 3 } });
    const aDos = await crearJuego("psn", { definedTotal: 5, defined: { platinum: 1, gold: 0, silver: 0, bronze: 4 } });
    const steam = await crearJuego("steam", { definedTotal: 10 });
    // PSN: 2 de 3 bronces (falta 1 + el platino).
    await darJuego(u.id, conPlatino, { earnedTotal: 2, progressPercent: 50, lastPlayedAt: ahora, earned: { platinum: 0, gold: 0, silver: 0, bronze: 2 } });
    await trofeos(conPlatino, u.id, [
      { id: "1", grade: "bronze", earnedAt: "2026-11-01T10:00:00Z" },
      { id: "2", grade: "bronze", earnedAt: "2026-11-02T10:00:00Z" },
      { id: "3", grade: "bronze" },
      { id: "0", grade: "platinum" },
    ]);
    // PSN a dos: no.
    await darJuego(u.id, aDos, { earnedTotal: 2, progressPercent: 40, lastPlayedAt: ahora, earned: { platinum: 0, gold: 0, silver: 0, bronze: 2 } });
    // Steam: 9 de 10.
    await darJuego(u.id, steam, { earnedTotal: 9, progressPercent: 90, lastPlayedAt: ahora });

    const enviados = await avisarUnoParaPlatino(Date.now() + 30_000, 20, ahora);
    const avisados = await db
      .select({ clave: notificationLog.clave })
      .from(notificationLog)
      .where(and(eq(notificationLog.userId, u.id), eq(notificationLog.tipo, "uno-platino")));
    expect(enviados).toBe(2);
    expect(avisados.map((a) => a.clave).sort()).toEqual([conPlatino, steam].sort());

    expect(await avisarUnoParaPlatino(Date.now() + 30_000, 20, ahora)).toBe(0);
  });
});
