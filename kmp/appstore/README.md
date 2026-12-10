# Publicar Paragon en la App Store (iPhone)

Guía paso a paso (30 nov 2026), hermana de `kmp/play/README.md`. Lo que se
puede preparar desde el código ya está: la app iOS (`kmp/iosApp`, iOS 17+,
6 idiomas, widget), el workflow que firma y sube a TestFlight («Publicar en
las tiendas») y los textos de la ficha en `ficha/<idioma>/`. Lo que no se
puede hacer desde aquí es la cuenta de Apple, el pago y los formularios de
App Store Connect.

| Carpeta | Qué hay |
|---|---|
| `ficha/<idioma>/nombre.txt` | Nombre en la tienda (≤ 30) |
| `ficha/<idioma>/subtitulo.txt` | Subtítulo (≤ 30) |
| `ficha/<idioma>/palabras-clave.txt` | Palabras clave, separadas por comas (≤ 100) |
| `ficha/<idioma>/promocional.txt` | Texto promocional (≤ 170; se cambia sin nueva versión) |
| Descripción | La misma de Play: `../play/ficha/<idioma>/completa.txt` |

Idiomas: `es-ES`, `en-US`, `de-DE`, `fr-FR`, `it` y `pt-PT` (los códigos de
App Store Connect).

## 0. ⚠️ Antes de nada: «Iniciar sesión con Apple»

Paragon deja entrar con **Google y Discord**. La norma 4.8 de Apple obliga a
cualquier app con inicio de sesión de terceros a ofrecer **también**
«Iniciar sesión con Apple» (o una opción equivalente que solo pida nombre y
correo, deje ocultar el correo y no rastree). **Sin eso, la revisión la
rechaza casi seguro.** Hace falta la cuenta de pago (paso 1) para crear el
«Service ID» y la clave; después hay que:

1. Apple Developer → Certificates, IDs & Profiles → Identifiers:
   - En el App ID `com.paragon.app.kmp`, activar **Sign In with Apple**.
   - Crear un **Services ID** (p. ej. `com.paragon.web`) con Sign In with
     Apple, dominio `www.paragontrophies.com` y return URL
     `https://www.paragontrophies.com/api/auth/callback/apple`.
   - Keys → crear una clave con Sign In with Apple y descargar el `.p8`.
2. Pedirle a Claude que añada el proveedor `apple` de Auth.js (web y el
   botón en la app): con `AUTH_APPLE_ID` (el Services ID) y
   `AUTH_APPLE_SECRET` en `ENV_PRODUCCION`. La app inicia sesión por la web
   (`/movil/entrar/[provider]`), así que sirve el mismo proveedor.

## 1. Cuenta de desarrollador

1. https://developer.apple.com/programs → inscribirse como **persona
   física** (99 $ al año). Apple verifica la identidad; tarda de unas horas
   a un par de días.
2. Apunta el **Team ID** (Membership details): es el secreto
   `APPLE_TEAM_ID`.

## 2. La app en App Store Connect

1. https://appstoreconnect.apple.com → Apps → «+» → Nueva app:
   - Plataforma: iOS. Nombre: el de `ficha/es-ES/nombre.txt`.
   - Idioma principal: Español (España).
   - Bundle ID: `com.paragon.app.kmp` (lo crea el paso 3 si aún no existe;
     si no sale en la lista, créalo en Identifiers con ese mismo valor).
   - SKU: `paragon-ios` (cualquiera, no se ve).
2. Precio: gratis. Disponibilidad: todos los países (o los de la UE para
   empezar).

## 3. Claves para que GitHub firme y suba (una vez)

App Store Connect → Usuarios y acceso → **Integraciones** → App Store
Connect API → generar una clave con rol **App Manager**. Descarga el `.p8`
(solo se puede una vez) y apunta el *Key ID* y el *Issuer ID*.

Secretos del repo (Settings → Secrets and variables → Actions):

| Secreto | Valor |
|---|---|
| `ASC_KEY_ID` | El Key ID |
| `ASC_ISSUER_ID` | El Issuer ID |
| `ASC_KEY_P8` | El contenido entero del `.p8` |
| `APPLE_TEAM_ID` | El Team ID del paso 1 |

Con eso, Actions → «Publicar en las tiendas» → plataforma `ios` firma la app
(la firma automática de Xcode crea certificados y perfiles) y la **sube a
TestFlight**. El número de build es el de la ejecución, así que siempre sube.

### 3b. Push y enlaces de la web (una vez, en el servidor)

Sin esto la app sube y funciona, pero en el iPhone no llegan avisos y los
enlaces de la web abren Safari en vez de la app.

1. Apple Developer → Keys → «+» → marcar **Apple Push Notifications service
   (APNs)** (y, si aún no la tienes, **Sign In with Apple** en la misma
   clave). Descarga el `.p8` y apunta su Key ID.
2. En el secret `ENV_PRODUCCION` de GitHub añade `APNS_KEY` (el `.p8`, con
   los saltos de línea como `\n`), `APNS_KEY_ID`, `APNS_TEAM_ID` y
   `APPLE_TEAM_ID` (los dos, el Team ID del paso 1). Vuelve a lanzar
   «Desplegar en Cloud Run». Con `APPLE_TEAM_ID` la web sirve
   `/.well-known/apple-app-site-association` (Universal Links).

Ya está en el código (9 dic 2026): el **manifiesto de privacidad**
(`PrivacyInfo.xcprivacy` en la app y el widget), sin el que la subida
vuelve con «ITMS-91053», y el paso del workflow que elige **Xcode 26**,
obligatorio para subir desde el 28 abr 2026.

## 4. TestFlight (pruebas)

1. App Store Connect → TestFlight → la build aparece tras 10-30 min de
   «procesando». Rellena «Información de prueba» (qué probar, correo).
2. **Prueba interna** (hasta 100 personas de tu equipo): al momento.
3. **Prueba externa** (hasta 10.000, con enlace público): pasa una revisión
   corta de Apple. Es el sitio para pasarle la app a los amigos.

## 5. Ficha de la tienda (por idioma)

- Nombre, subtítulo, palabras clave y texto promocional: `ficha/<idioma>/`.
- Descripción: `../play/ficha/<idioma>/completa.txt`.
- URL de soporte: `https://www.paragontrophies.com/aviso-legal` (sale el
  contacto) · URL de marketing: `https://www.paragontrophies.com`.
- Categoría: **Entretenimiento** (secundaria: Redes sociales).
- Capturas: **obligatorias las de 6,9"** (1320 × 2868) o 6,7" (1290 × 2796),
  de 3 a 10. Salen del workflow `capturas-app.yml` (rama `capturas-app`) o
  del simulador de Xcode (iPhone 16 Pro Max).
- Copyright: `2026 Mario García`.

## 6. Privacidad de la app (las «etiquetas nutricionales»)

App Store Connect → Privacidad de la app → URL:
`https://www.paragontrophies.com/privacidad`. Datos que recoge (todos
**vinculados a la persona**, **ninguno para rastrear**):

| Tipo de dato | Para qué |
|---|---|
| Información de contacto → Nombre, Correo electrónico | Funcionalidad de la app (la cuenta, del inicio de sesión) |
| Identificadores → ID de usuario | Funcionalidad (el ID público de PlayStation/Steam/Xbox que vinculas) |
| Contenido del usuario → Fotos | Funcionalidad (la foto de perfil, solo si la subes) |
| Contenido del usuario → Otro contenido | Funcionalidad (reseñas, comentarios, notas) |
| Uso → Interacción con el producto | Funcionalidad (juegos, trofeos, progreso) |
| Identificadores → ID del dispositivo | Funcionalidad (el token de notificaciones push) |

«Rastreo»: **no** (iOS no lleva anuncios: no hace falta el aviso ATT).

## 7. Resto de formularios

- **Clasificación por edades**: todo «Ninguno» salvo «Contenido generado
  por usuarios»/interacción entre usuarios → **sí** (amigos, comentarios,
  clanes). Sale **12+**.
- **Cifrado**: la app ya declara `ITSAppUsesNonExemptEncryption = false`
  (solo HTTPS); App Store Connect no lo vuelve a preguntar.
- **Eliminación de la cuenta**: dentro de la app, Ajustes → «Eliminar
  cuenta» (Apple lo exige y ya está).
- **Notas para la revisión** (importante): *«Paragon requiere iniciar
  sesión. Cuenta de prueba: <una de Google creada solo para esto, con un
  ID de Steam público ya vinculado>. Tras entrar, el inicio muestra los
  juegos y trofeos de esa cuenta.»* Sin una cuenta de prueba con datos, la
  revisión suele volver con «no podemos probar la app».
- **Contenido de terceros**: los nombres e imágenes de juegos son de sus
  dueños y la app no está afiliada a Sony, Valve, Microsoft ni Epic (lo
  dice la descripción y el aviso legal). Si lo preguntan, es la respuesta.

## 8. Enviar a revisión

App Store Connect → la versión → elegir la build de TestFlight → «Enviar a
revisión». La primera revisión tarda de 1 a 3 días. Si la rechazan, el
mensaje dice la norma exacta: casi siempre es la 4.8 (paso 0), la cuenta de
prueba (paso 7) o las capturas.

## Resumen de lo que falta y quién lo hace

| Paso | Quién |
|---|---|
| Cuenta de Apple (99 $/año) y Team ID | Tú |
| Service ID y clave de Sign in with Apple | Tú (en Apple Developer) |
| Proveedor «Iniciar sesión con Apple» en Paragon | Claude, con esas claves |
| Clave de App Store Connect API y los 4 secretos | Tú |
| Clave de APNs y las 4 variables en `ENV_PRODUCCION` (3b) | Tú |
| Subir a TestFlight | El workflow, al lanzarlo |
| Ficha, privacidad, edades, notas de revisión | Tú, copiando de aquí |
