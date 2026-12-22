# App nativa «Vitrina» (22 dic 2026)

Rediseño de la app móvil. Decisiones de Mario del 22 de diciembre de 2026:

- **Tecnología**: iPhone en SwiftUI con los controles de Apple; Android sigue en
  Compose. Las dos comparten datos, sesión y textos (`kmp/shared`). Nada de web
  embebida: ni hoy la hay ni se añade.
- **Diseño «Vitrina»**: el juego que cazas llena la pantalla con su portada y su
  color. Debajo, el trofeo que toca ahora y el botón para ir a por él.
- **Cuatro pestañas**: Hoy, Juegos, Club y Tú. No se quita nada: cada cosa pasa
  al sitio donde se usa.
- **Funciones nuevas**: Descubrir con noticias y eSports, y la celebración de
  platino con la vitrina 3D. Descartados por ahora: «Modo caza en vivo» y retos
  entre amigos.

Sustituye a la parte de `PLAN-NATIVA.md` que descartaba reescribir en Swift.

## Dónde queda cada cosa

| Pestaña | Contenido |
| --- | --- |
| Hoy | Tus cazas a pantalla completa, próxima sesión, sigue jugando, a un paso del platino, últimos trofeos, meta y rival |
| Juegos | Biblioteca, carpetas, ofertas de platinos y Descubrir (qué jugar, noticias, eSports) |
| Club | Muro, sesiones, ligas, amigos y clan, con el lector de QR |
| Tú | Tarjeta, vitrina 3D, estadísticas, ritmo, Modo Enfoque, atascados, asistente y ajustes |

«Ocultar funciones sociales» quita la pestaña Club entera.

## Fases

1. Android: cuatro pestañas e Inicio Vitrina.
2. API móvil de Descubrir, noticias y eSports, con sus pantallas.
3. Celebración de platino y vitrina 3D.
4. iPhone: base en SwiftUI con las cuatro pestañas. Las pantallas que aún no
   estén en SwiftUI se abren con su versión de Compose, que también es nativa,
   y se van sustituyendo una a una.

Los endpoints nuevos solo responden en la app real cuando estén desplegados
desde `master`. Hasta entonces la app enseña el aviso de error con «Reintentar».
