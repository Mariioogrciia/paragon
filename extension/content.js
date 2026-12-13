// Corre solo en /movil/enlazar-extension* (ver manifest.json "matches"). El
// token solo sale después de pulsar «Conectar» en esa página: la respuesta de
// /movil/enlazar-extension/conectar (src/app/(app)/movil/enlazar-extension/
// conectar/route.ts) ya autenticó al usuario con SU cookie normal de Paragon
// y generó un token propio de la extensión — este script solo lo lee del DOM
// y se lo pasa al background, para no tener que copiarlo a mano.
const elemento = document.getElementById("paragon-extension-token");
const token = elemento?.dataset.token;

if (token) {
  chrome.runtime.sendMessage({ type: "PARAGON_TOKEN", token });
}
