/**
 * Nombres de IGDB para la pantalla (auditoría 13 dic 2026).
 *
 * Los géneros se guardan tal cual los da IGDB, en inglés («Role-playing
 * (RPG)», «Shooter»…), porque otras partes los comparan por ese nombre
 * (lib/trophyDna.ts, lib/estadoAnimo.ts). Solo se traducen al enseñarlos.
 * Uno que no esté aquí sale como viene.
 *
 * Las plataformas llegan con la abreviatura de IGDB («XONE», «Series X|S»,
 * «PS4»…), mezcladas y en cualquier orden. Aquí se les pone nombre completo y
 * un orden fijo: PlayStation, Xbox, Nintendo, PC y el resto.
 */

type Idioma = "es" | "en" | "de" | "fr" | "it" | "pt";

// [es, en, de, fr, it, pt]
const GENEROS: Record<string, [string, string, string, string, string, string]> = {
  "Adventure": ["Aventura", "Adventure", "Abenteuer", "Aventure", "Avventura", "Aventura"],
  "Arcade": ["Arcade", "Arcade", "Arcade", "Arcade", "Arcade", "Arcade"],
  "Card & Board Game": ["Cartas y tablero", "Card & board game", "Karten- und Brettspiel", "Cartes et plateau", "Carte e tavolo", "Cartas e tabuleiro"],
  "Fighting": ["Lucha", "Fighting", "Kampfspiel", "Combat", "Picchiaduro", "Luta"],
  "Hack and slash/Beat 'em up": ["Hack and slash / Beat 'em up", "Hack and slash / Beat 'em up", "Hack and Slash / Beat 'em up", "Hack and slash / Beat 'em up", "Hack and slash / Picchiaduro a scorrimento", "Hack and slash / Beat 'em up"],
  "Indie": ["Indie", "Indie", "Indie", "Indé", "Indie", "Indie"],
  "MOBA": ["MOBA", "MOBA", "MOBA", "MOBA", "MOBA", "MOBA"],
  "Music": ["Música", "Music", "Musik", "Musique", "Musicale", "Música"],
  "Pinball": ["Pinball", "Pinball", "Flipper", "Flipper", "Flipper", "Pinball"],
  "Platform": ["Plataformas", "Platformer", "Jump 'n' Run", "Plateformes", "Piattaforme", "Plataformas"],
  "Point-and-click": ["Point and click", "Point-and-click", "Point-and-Click", "Point-and-click", "Punta e clicca", "Point-and-click"],
  "Puzzle": ["Puzles", "Puzzle", "Rätsel", "Réflexion", "Rompicapo", "Quebra-cabeças"],
  "Quiz/Trivia": ["Preguntas", "Quiz / Trivia", "Quiz", "Quiz", "Quiz", "Quiz"],
  "Racing": ["Carreras", "Racing", "Rennspiel", "Course", "Corse", "Corrida"],
  "Real Time Strategy (RTS)": ["Estrategia en tiempo real", "Real-time strategy", "Echtzeitstrategie", "Stratégie en temps réel", "Strategia in tempo reale", "Estratégia em tempo real"],
  "Role-playing (RPG)": ["Rol (RPG)", "Role-playing (RPG)", "Rollenspiel", "Jeu de rôle", "Gioco di ruolo", "RPG"],
  "Shooter": ["Disparos", "Shooter", "Shooter", "Tir", "Sparatutto", "Tiro"],
  "Simulator": ["Simulación", "Simulator", "Simulation", "Simulation", "Simulazione", "Simulação"],
  "Sport": ["Deportes", "Sports", "Sport", "Sport", "Sport", "Desporto"],
  "Strategy": ["Estrategia", "Strategy", "Strategie", "Stratégie", "Strategia", "Estratégia"],
  "Tactical": ["Táctica", "Tactical", "Taktik", "Tactique", "Tattico", "Tática"],
  "Turn-based strategy (TBS)": ["Estrategia por turnos", "Turn-based strategy", "Rundenstrategie", "Stratégie au tour par tour", "Strategia a turni", "Estratégia por turnos"],
  "Visual Novel": ["Novela visual", "Visual novel", "Visual Novel", "Visual novel", "Visual novel", "Romance visual"],
};

const POS: Record<Idioma, number> = { es: 0, en: 1, de: 2, fr: 3, it: 4, pt: 5 };

export function nombreGenero(genero: string, idioma: string): string {
  const fila = GENEROS[genero];
  if (!fila) return genero;
  return fila[POS[idioma as Idioma] ?? 0];
}

// Abreviatura (o nombre) de IGDB → nombre que se enseña y su orden.
const PLATAFORMAS: Record<string, [string, number]> = {
  PS5: ["PS5", 10],
  PS4: ["PS4", 11],
  PS3: ["PS3", 12],
  PS2: ["PS2", 13],
  PS1: ["PS1", 14],
  PS: ["PS1", 14],
  PSVR2: ["PS VR2", 15],
  PSVR: ["PS VR", 16],
  Vita: ["PS Vita", 17],
  PSV: ["PS Vita", 17],
  PSP: ["PSP", 18],
  "Series X|S": ["Xbox Series X|S", 20],
  XONE: ["Xbox One", 21],
  X360: ["Xbox 360", 22],
  XBOX: ["Xbox", 23],
  "Switch 2": ["Switch 2", 30],
  Switch: ["Switch", 31],
  WiiU: ["Wii U", 32],
  "Wii U": ["Wii U", 32],
  Wii: ["Wii", 33],
  "3DS": ["3DS", 34],
  NDS: ["DS", 35],
  PC: ["PC", 40],
  Mac: ["Mac", 41],
  Linux: ["Linux", 42],
  iOS: ["iOS", 50],
  Android: ["Android", 51],
  Stadia: ["Stadia", 60],
};

/** Nombres completos, sin repetir y en orden fijo (PlayStation, Xbox, Nintendo, PC…). */
export function plataformasOrdenadas(plataformas: string[]): string[] {
  const vistas = new Map<string, number>();
  for (const p of plataformas) {
    const [nombre, orden] = PLATAFORMAS[p] ?? [p, 99];
    if (!vistas.has(nombre)) vistas.set(nombre, orden);
  }
  return [...vistas.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([n]) => n);
}
