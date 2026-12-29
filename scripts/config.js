const MOD = "mapas-de-arton";
const PACK = `${MOD}.mapas`;
const PASTA = "Mapas de Arton";

// ---------- jogadores veem os textos? ----------
async function aplicarPermissao(ligado) {
  if (game.users.activeGM?.id !== game.user.id) return;
  const { NONE, OBSERVER } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  const nivel = ligado ? OBSERVER : NONE;
  const updates = game.journal
    .filter(j => j.folder?.name === PASTA && j.ownership.default !== nivel)
    .map(j => ({ _id: j.id, "ownership.default": nivel }));
  if (updates.length) await JournalEntry.implementation.updateDocuments(updates);
}

Hooks.once("init", () => {
  game.settings.register(MOD, "jogadoresVeem", {
    name: "Jogadores veem os textos dos mapas",
    hint: "Ligado: os jogadores ganham permissão de Observador nos diários dos mapas. Desligado: só o mestre vê.",
    scope: "world", config: true, type: Boolean, default: false,
    onChange: aplicarPermissao
  });
});

// mapas importados depois (ou reimportados) seguem a configuração
function aoImportar(adventure) {
  if (adventure.pack === PACK && game.settings.get(MOD, "jogadoresVeem")) aplicarPermissao(true);
}
Hooks.on("importAdventure", aoImportar);
Hooks.once("ready", () => { if (game.settings.get(MOD, "jogadoresVeem")) aplicarPermissao(true); });

// ---------- escolher o que importar ----------
const escolhas = new Map(); // id da aventura -> { Scene, JournalEntry }

function adicionarEscolhas(app, element) {
  const adventure = app.document ?? app.adventure;
  if (adventure?.pack !== PACK) return;
  const root = element instanceof HTMLElement ? element : element[0];
  escolhas.delete(adventure.id);
  if (root.querySelector(".arton-escolhas")) root.querySelector(".arton-escolhas").remove();
  // se o Foundry já mostra caixas por tipo de conteúdo, não duplica
  if (root.querySelectorAll('input[type="checkbox"]').length > 1) return;

  const escolha = { Scene: true, JournalEntry: true };
  escolhas.set(adventure.id, escolha);
  const bloco = document.createElement("fieldset");
  bloco.className = "arton-escolhas";
  bloco.innerHTML = "<legend>O que importar</legend>";
  for (const [tipo, rotulo] of [["Scene", "Cena (mapa e pins)"], ["JournalEntry", "Diário (textos)"]]) {
    const label = document.createElement("label");
    label.style.display = "block";
    const caixa = document.createElement("input");
    caixa.type = "checkbox";
    caixa.checked = true;
    caixa.addEventListener("change", () => escolha[tipo] = caixa.checked);
    label.append(caixa, ` ${rotulo}`);
    bloco.append(label);
  }
  const rodape = root.querySelector('footer, button[type="submit"]');
  if (rodape) rodape.before(bloco);
  else (root.querySelector("form") ?? root).append(bloco);
}
Hooks.on("renderAdventureImporterV2", adicionarEscolhas);
Hooks.on("renderAdventureImporter", adicionarEscolhas);

Hooks.on("preImportAdventure", (adventure, _options, toCreate, toUpdate) => {
  const escolha = escolhas.get(adventure.id);
  if (!escolha) return;
  for (const lote of [toCreate, toUpdate]) {
    for (const [tipo, incluir] of Object.entries(escolha)) {
      if (incluir) continue;
      delete lote[tipo];
      if (lote.Folder) lote.Folder = lote.Folder.filter(f => f.type !== tipo);
    }
  }
});
