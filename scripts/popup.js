// Clique simples num pin do Mapas de Arton mostra um popup com o texto, como no Fichas de Nimb.
let popup = null;

function fechar() {
  popup?.remove();
  popup = null;
}

function abrir(note, x, y) {
  const { entry, page } = note.document;
  if (!entry || !page || !page.testUserPermission(game.user, "OBSERVER")) return;
  fechar();

  popup = document.createElement("div");
  popup.style.cssText = "position:fixed;z-index:10000;width:320px;max-height:40vh;overflow:auto;padding:12px 14px;"
    + "background:#1b1a22;color:#eee;border:1px solid #c9b14e;border-radius:8px;box-shadow:0 4px 18px #000a;font-size:14px;";

  const titulo = document.createElement("strong");
  titulo.textContent = `${page.name} (${entry.name})`;

  const x_ = document.createElement("a");
  x_.textContent = "✕";
  x_.style.cssText = "float:right;margin-left:8px;cursor:pointer;";
  x_.addEventListener("click", fechar);

  const texto = document.createElement("div");
  texto.innerHTML = page.text.content ?? "";

  const link = document.createElement("a");
  link.textContent = "Abrir no diário";
  link.style.cssText = "cursor:pointer;color:#c9b14e;";
  link.addEventListener("click", () => {
    entry.sheet.render(true, { pageId: page.id });
    fechar();
  });

  popup.append(x_, titulo, texto, link);
  document.body.append(popup);
  // mantém o popup dentro da janela
  popup.style.left = `${Math.max(8, Math.min(x + 12, window.innerWidth - popup.offsetWidth - 8))}px`;
  popup.style.top = `${Math.max(8, Math.min(y + 12, window.innerHeight - popup.offsetHeight - 8))}px`;
}

Hooks.on("drawNote", note => {
  if (note._arton) note.off("pointertap", note._arton);
  note._arton = event => {
    // com a camada de notas ativa o mestre está editando os pins
    if (event.button !== 0 || canvas.notes.active) return;
    if (note.document.entry?.folder?.name !== "Mapas de Arton") return;
    abrir(note, event.clientX, event.clientY);
  };
  note.on("pointertap", note._arton);
});

Hooks.on("canvasTearDown", fechar);
document.addEventListener("keydown", e => { if (e.key === "Escape") fechar(); });
