import type { WrapAnual } from "@/lib/wrapAnual";
import type { Game, Player } from "@/lib/types";

/**
 * Perfil de ejemplo de la portada.
 *
 * Datos inventados a mano, sin tocar la base ni ninguna API: la portada la ve
 * gente sin cuenta, y enseñarles el perfil real de un usuario de verdad para
 * "ver cómo queda" es meter a alguien de escaparate sin haberlo pedido.
 *
 * Las cifras están puestas para que se parezcan a una biblioteca real: algún
 * platino, cosas a medias, algo sin empezar y un juego de PC con horas. Si
 * fuera todo al 100%, la pantalla no enseñaría lo que la app hace de verdad,
 * que es decirte lo que te falta.
 */

const HOY = Date.now();
const DIA = 86_400_000;

/** Fecha relativa a hoy, para que el ejemplo no envejezca solo. */
function haceDias(dias: number): string {
  return new Date(HOY - dias * DIA).toISOString();
}

export const DEMO_HANDLE = "ejemplo";

/**
 * Lo del año en curso, aparte porque los juegos de aquí no llevan fecha por
 * trofeo. Va en este fichero, junto a los juegos, para que no se descuadre de
 * ellos: si el "este año" supera al total del perfil, el ejemplo se
 * contradice solo en la misma pantalla.
 */
export const DEMO_ANIO = { trofeos: 96, juegos: 5 };

export const DEMO_JUGADOR: Player = {
  id: "demo",
  name: "Alex Cazatrofeos",
  accounts: [],
};

export const DEMO_JUEGOS: Game[] = [
  {
    // Steam, Xbox y Epic con dos juegos cada una más o menos, para que el
    // ejemplo de las cuatro bibliotecas de la portada (landing/Convergencia)
    // salga de aquí mismo y no cuente otros juegos (auditoría 13 dic 2026).
    id: "steam-DEMO0001",
    platform: "steam",
    title: "Elden Ring",
    deviceLabel: "PC",
    iconUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/co4jni.jpg",
    lastPlayedAt: haceDias(2),
    progressPercent: 76,
    definedTotal: 42,
    earnedTotal: 32,
    playtimeMinutes: 7_260,
    rating: 5,
    developer: "FromSoftware",
    publisher: "Bandai Namco",
    genres: ["Rol", "Acción"],
  },
  {
    id: "psn-DEMO0002",
    platform: "psn",
    title: "Bloodborne",
    deviceLabel: "PS4",
    iconUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/cob99l.jpg",
    lastPlayedAt: haceDias(28),
    progressPercent: 100,
    definedTotal: 40,
    earnedTotal: 40,
    defined: { platinum: 1, gold: 5, silver: 8, bronze: 26 },
    earned: { platinum: 1, gold: 5, silver: 8, bronze: 26 },
    service: "trophy",
    rating: 5,
    developer: "FromSoftware",
    publisher: "Sony Interactive Entertainment",
    genres: ["Rol", "Acción"],
  },
  {
    id: "psn-DEMO0003",
    platform: "psn",
    title: "God of War Ragnarök",
    deviceLabel: "PS5",
    iconUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/coba3d.jpg",
    // A cuatro del platino (dos platas, un oro y el platino): es el «platino
    // más cercano» de la portada, con esos mismos trofeos (auditoría 13 dic
    // 2026: allí salía a medias y aquí platinado).
    lastPlayedAt: haceDias(6),
    progressPercent: 89,
    definedTotal: 36,
    earnedTotal: 32,
    defined: { platinum: 1, gold: 3, silver: 9, bronze: 23 },
    earned: { platinum: 0, gold: 2, silver: 7, bronze: 23 },
    service: "trophy2",
    rating: 5,
    developer: "Santa Monica Studio",
    publisher: "Sony Interactive Entertainment",
    genres: ["Acción", "Aventura"],
  },
  {
    id: "epic-DEMO0004",
    platform: "epic",
    title: "Returnal",
    deviceLabel: "PC",
    iconUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/co3wc1.jpg",
    lastPlayedAt: haceDias(9),
    progressPercent: 39,
    definedTotal: 31,
    earnedTotal: 12,
    rating: 4,
    developer: "Housemarque",
    publisher: "Sony Interactive Entertainment",
    genres: ["Acción", "Roguelike"],
  },
  {
    id: "steam-DEMO0005",
    platform: "steam",
    title: "Hollow Knight",
    deviceLabel: "PC",
    iconUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/cobfzp.jpg",
    lastPlayedAt: haceDias(5),
    progressPercent: 62,
    definedTotal: 63,
    earnedTotal: 39,
    playtimeMinutes: 5_580,
    rating: 5,
    developer: "Team Cherry",
    publisher: "Team Cherry",
    genres: ["Metroidvania", "Acción"],
  },
  {
    id: "psn-DEMO0006",
    platform: "psn",
    title: "Ghost of Tsushima",
    deviceLabel: "PS5",
    iconUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/co2crj.jpg",
    lastPlayedAt: haceDias(120),
    progressPercent: 100,
    definedTotal: 55,
    earnedTotal: 55,
    defined: { platinum: 1, gold: 3, silver: 10, bronze: 41 },
    earned: { platinum: 1, gold: 3, silver: 10, bronze: 41 },
    service: "trophy",
    rating: 4,
    developer: "Sucker Punch",
    publisher: "Sony Interactive Entertainment",
    genres: ["Acción", "Aventura"],
  },
  {
    id: "xbox-DEMO0007",
    platform: "xbox",
    title: "Silksong",
    deviceLabel: "Xbox Series",
    iconUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/cobebu.jpg",
    lastPlayedAt: haceDias(1),
    progressPercent: 4,
    definedTotal: 45,
    earnedTotal: 2,
    developer: "Team Cherry",
    publisher: "Team Cherry",
    genres: ["Metroidvania", "Acción"],
  },
  {
    // Xbox, para que el ejemplo enseñe lo que promete la portada (varias
    // plataformas en un perfil). Antes era un juego manual de Switch, y en
    // la línea de dispositivos salía «Switch», que no se puede vincular.
    id: "xbox-DEMO0008",
    platform: "xbox",
    title: "Forza Horizon 5",
    deviceLabel: "Xbox Series",
    iconUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/co3ofx.jpg",
    lastPlayedAt: haceDias(9),
    progressPercent: 50,
    definedTotal: 90,
    earnedTotal: 45,
    playtimeMinutes: 3_240,
    rating: 4,
    developer: "Playground Games",
    publisher: "Xbox Game Studios",
    genres: ["Carreras"],
  },
];

/**
 * El Wrap del año del perfil de ejemplo (21 oct 2026, ver lib/wrapAnual.ts):
 * sale de los propios juegos de aquí y suma lo mismo que `DEMO_ANIO`, para
 * que la página no se contradiga.
 */
export const DEMO_WRAP: WrapAnual = (() => {
  const reparto = [4, 6, 9, 3, 12, 8, 5, 14, 11, 16, 8, 0];
  const conTrofeos = [...DEMO_JUEGOS].filter((g) => g.earnedTotal > 0).sort((a, b) => b.earnedTotal - a.earnedTotal);
  return {
    anio: new Date(HOY).getFullYear(),
    porMes: reparto.map((total, i) => ({ mes: i + 1, total })),
    porMetal: { platinum: 2, gold: 9, silver: 21, bronze: 52, otros: 12 },
    topJuegos: conTrofeos.slice(0, 5).map((g, i) => ({
      gameId: g.id,
      titulo: g.title,
      iconUrl: g.iconUrl ?? null,
      trofeos: [31, 24, 18, 13, 10][i] ?? 5,
    })),
    platinos: DEMO_JUEGOS.filter((g) => (g.earned?.platinum ?? 0) > 0).map((g, i) => ({
      gameId: g.id,
      titulo: g.title,
      iconUrl: g.iconUrl ?? null,
      fecha: haceDias(40 + i * 60),
    })),
    masRaro: { nombre: "Señor de Elden", iconUrl: null, juego: "Elden Ring", rareza: 1.8, grado: null },
    generos: [
      { nombre: "Acción", juegos: 4 },
      { nombre: "Rol", juegos: 3 },
      { nombre: "Aventura", juegos: 2 },
    ],
  };
})();
