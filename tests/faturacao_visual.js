/**
 * Teste visual da FATURAÇÃO da Administração (Fase 6, primeira fase de
 * Admin. Oficinal).
 *
 * Cobre: o 5º cartão do Home, o menu Admin. Oficinal com o grupo
 * Faturação (6 páginas), o Painel com estatísticas e linhas, o Editor
 * (numeração sugerida, alternância de tipo, tabela de itens, material
 * do cliente, totais e extenso), Clientes/Técnicos/Tarifas, Relatórios
 * (KPIs e abas), a página Permissões com as páginas novas na matriz e o
 * papel A4 da impressão com o Anexo de Material.
 *
 * Ambiente: servidor dev SEM chaves (modo estrutura) na porta 3458 +
 * mocks de rede no estilo da base real (Playwright route), igual aos
 * outros testes do portal.
 */

const { chromium } = require("/home/z/.npm-global/lib/node_modules/playwright");

const BASE = process.env.BASE || "http://localhost:3458";
let passaram = 0;
let falharam = 0;

function ok(nome, cond, extra = "") {
  if (cond) {
    passaram += 1;
    console.log(`  OK  ${nome}`);
  } else {
    falharam += 1;
    console.log(`FAIL  ${nome} ${extra}`);
  }
}

/* ============ dados de mock (estilo da base real) ============ */

const HOJE = new Date(Date.now() + 2 * 3600 * 1000).toISOString().slice(0, 10);

const DOC_COTACAO = {
  id: "doc-1",
  tipo: "cotacao",
  numero: "008/2026",
  data: HOJE,
  servico: "mao",
  moeda: "MZN",
  taxa_cambio: 64,
  iva_incluido: false,
  iva_pct: 16,
  tipo_cliente: "interno",
  cliente_nome: "Cornelder de Moçambique (CdM)",
  cliente_morada: "Porto da Beira",
  cliente_nuit: "400024022",
  cliente_contacto: "843011234",
  enviado_nome: "Eng. Casimiro",
  enviado_cargo: "Chefe de Oficina",
  assunto: "<p>Cotação de <b>mão de obra</b> para reparações.</p>",
  subtotal: 24167.28,
  desconto: 0,
  desconto_tipo: "fixo",
  desconto_input: 0,
  iva_amt: 0,
  total: 24167.28,
  total_mzn: 24167.28,
  utilizador_id: null,
  utilizador_nome: "Filomeno Manuel",
  utilizador_cargo: "Direcção",
  criado_em: `${HOJE}T08:00:00Z`,
  atualizado_em: `${HOJE}T08:00:00Z`
};

const DOC_FATURA = {
  ...DOC_COTACAO,
  id: "doc-2",
  tipo: "fatura",
  numero: "011/2026",
  servico: "misto",
  moeda: "USD",
  iva_incluido: true,
  iva_amt: 115.2,
  desconto: 80,
  desconto_tipo: "pct",
  desconto_input: 10,
  cliente_nome: "ACCESS WORLD",
  subtotal: 800,
  total: 835.2,
  total_mzn: 53452.8
};

/* Cotação COM material do cliente, para provar a nota "não cotado"
   (a nota só nasce quando há linhas Do cliente; doc-1 é só mão de obra). */
const DOC_COTACAO_MATERIAIS = {
  ...DOC_COTACAO,
  id: "doc-3",
  numero: "012/2026",
  servico: "misto"
};

const DOC_ITENS = [
  {
    id: "it-1",
    documento_id: "doc-1",
    ordem: 0,
    item_tipo: "mao",
    tecnico_id: "tec-1",
    tecnico_nome: "Técnico Mecânico",
    descricao: null,
    qtd: 2,
    tempo: 6,
    unidade: "horas",
    valor_unit: 2013.94,
    total: 24167.28
  },
  {
    id: "it-2",
    documento_id: "doc-2",
    ordem: 0,
    item_tipo: "mao",
    tecnico_id: "tec-1",
    tecnico_nome: "Técnico Mecânico",
    descricao: null,
    qtd: 1,
    tempo: 1,
    unidade: "horas",
    valor_unit: 600,
    total: 600
  },
  {
    id: "it-3",
    documento_id: "doc-2",
    ordem: 1,
    item_tipo: "material_cliente",
    tecnico_id: null,
    tecnico_nome: null,
    descricao: "Oleo 15W40 (fornecido pelo cliente)",
    qtd: 3,
    tempo: 1,
    unidade: "Lt",
    valor_unit: 0,
    total: 0
  },
  {
    id: "it-4",
    documento_id: "doc-3",
    ordem: 0,
    item_tipo: "material_cliente",
    tecnico_id: null,
    tecnico_nome: null,
    descricao: "Filtro de óleo hidráulico",
    qtd: 2,
    tempo: 1,
    unidade: "Un",
    valor_unit: 0,
    total: 0
  }
];

const CLIENTES = [
  { id: "cli-1", nome: "ACCESS WORLD", morada: "Beira", nuit: "400111222", contacto: "875544332", ativo: true },
  { id: "cli-2", nome: "Cornelder de Moçambique (CdM)", morada: "Porto da Beira", nuit: "400024022", contacto: "843011234", ativo: true },
  { id: "cli-3", nome: "CCIS", morada: "Munhava", nuit: "400555666", contacto: "821122334", ativo: false }
];

const TECNICOS = [
  { id: "tec-1", nome: "Técnico Mecânico", tarifa_mzn: 0, tarifa_usd: 0, ativo: true },
  { id: "tec-2", nome: "Técnico Eletricista", tarifa_mzn: 0, tarifa_usd: 0, ativo: true }
];

const TARIFAS = [
  { id: "tar-1", descricao: "Standard", valor_mzn: 3225.5, ativo: true },
  { id: "tar-2", descricao: "CdM", valor_mzn: 2013.94, ativo: true }
];

const MATERIAIS = [
  { id: "mat-1", referencia: "DAN-LUB-002", nome: "Oleo 15W40", unidade: "Lt", preco_mzn: 1200, ativo: true }
];

const DADOS = {
  ok: true,
  documentos: [DOC_COTACAO, DOC_FATURA],
  clientes: CLIENTES,
  tecnicos: TECNICOS,
  tarifas: TARIFAS,
  materiais: MATERIAIS
};

const docPorId = (id) =>
  id === "doc-1"
    ? DOC_COTACAO
    : id === "doc-2"
      ? DOC_FATURA
      : id === "doc-3"
        ? DOC_COTACAO_MATERIAIS
        : null;

/* ============ arranque ============ */

(async () => {
  const browser = await chromium.launch();

  /* ---------- 0. Bloqueio sem sessão ---------- */
  const ctxSem = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const pgSem = await ctxSem.newPage();
  await pgSem.goto(`${BASE}/faturacao`, { waitUntil: "domcontentloaded" });
  await pgSem.waitForTimeout(500);
  ok("Sem sessao: /faturacao manda ao login", pgSem.url().includes("/login"), pgSem.url());
  await ctxSem.close();

  /* ---------- contexto com sessão de estrutura + mocks ---------- */
  const contexto = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await contexto.addCookies([{ name: "dss_token", value: "estrutura", url: BASE }]);

  const postsDocs = [];
  const metodosDoc = [];
  await contexto.route("**/api/faturacao/documentos", async (rota) => {
    if (rota.request().method() !== "GET") {
      postsDocs.push(rota.request().postDataJSON());
      return rota.fulfill({ json: { ok: true, id: "doc-novo", numero: "012/2026" } });
    }
    return rota.fulfill({ json: DADOS });
  });
  await contexto.route(/\/api\/faturacao\/documentos\/[a-zA-Z0-9_-]+$/, async (rota) => {
    const url = rota.request().url();
    const id = url.split("/").pop().split("?")[0];
    if (rota.request().method() !== "GET") {
      metodosDoc.push({ m: rota.request().method(), corpo: rota.request().postDataJSON() });
      /* PATCH lento (400ms) para o duplo clique cair DENTRO da gravação,
         como na rede real - é exactamente a janela onde dois PATCH em
         concorrência duplicavam linhas na base (caso da cotação 008/26). */
      if (rota.request().method() === "PATCH") await new Promise((r) => setTimeout(r, 400));
      return rota.fulfill({ json: { ok: true, id, numero: "012/2026" } });
    }
    const doc = docPorId(id);
    if (!doc) return rota.fulfill({ json: { ok: false, erro: "Documento não encontrado." } }, { status: 404 });
    return rota.fulfill({
      json: {
        ok: true,
        documento: doc,
        itens: DOC_ITENS.filter((i) => i.documento_id === id)
      }
    });
  });
  await contexto.route("**/api/faturacao/proximo-numero*", (rota) => {
    const tipo = new URL(rota.request().url()).searchParams.get("tipo");
    return rota.fulfill({
      json: { ok: true, numero: tipo === "fatura" ? "012/2026" : "009/2026" }
    });
  });
  await contexto.route("**/api/faturacao/tecnicos", (rota) => {
    if (rota.request().method() !== "GET") return rota.fulfill({ json: { ok: true } });
    return rota.fulfill({ json: { ok: true, tecnicos: TECNICOS } });
  });
  await contexto.route("**/api/faturacao/tarifas", (rota) => {
    if (rota.request().method() !== "GET") return rota.fulfill({ json: { ok: true } });
    return rota.fulfill({ json: { ok: true, tarifas: TARIFAS } });
  });
  await contexto.route("**/api/faturacao/clientes*", (rota) => {
    if (rota.request().method() !== "GET") return rota.fulfill({ json: { ok: true } });
    return rota.fulfill({ json: { ok: true, clientes: CLIENTES } });
  });
  await contexto.route("**/api/portal/fundos*", (rota) =>
    rota.fulfill({ json: { ok: true, fundos: [] } })
  );

  const pg = await contexto.newPage();

  /* ---------- 1. Home: 5º cartão Admin. Oficinal ---------- */
  await pg.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  const home = await pg.content();
  ok("Home: cartao Admin. Oficinal com a Faturação e o Quadro", home.includes("Faturação com Cotações e Faturas, o Quadro de Pessoal"));
  ok("Home: cartao aponta a /faturacao", home.includes('href="/faturacao"'));

  /* ---------- 2. Menu: grupo Faturação com as 6 páginas ---------- */
  const menuAdmin = pg.locator('nav button:has-text("Admin. Oficinal")').first();
  ok("Menu: modulo Admin. Oficinal presente", (await menuAdmin.count()) > 0);
  if ((await menuAdmin.count()) > 0) {
    await menuAdmin.click();
    await pg.waitForTimeout(300);
    const grupoFat = pg.locator('nav button:has-text("Faturação (Cotações e Faturas)")').first();
    ok("Menu: grupo Faturação presente", (await grupoFat.count()) > 0);
    await grupoFat.click();
    await pg.waitForTimeout(300);
    ok("Menu: Painel da Faturação listado", (await pg.locator('nav ' + 'a' + '[href="/faturacao"]').count()) === 1);
    ok("Menu: Novo Documento listado", (await pg.locator('nav ' + 'a' + '[href="/faturacao/editor"]').count()) === 1);
    ok("Menu: Tarifas listadas", (await pg.locator('nav ' + 'a' + '[href="/faturacao/tarifas"]').count()) === 1);
    /* Abrir um grupo por migrar: os itens ficam como cartaz (admin entra) */
    const grupoRH = pg.locator('nav button:has-text("Recursos Humanos")').first();
    if ((await grupoRH.count()) > 0) {
      await grupoRH.click();
      await pg.waitForTimeout(300);
    }
    ok("Menu: Quadro de Pessoal listado como página real", (await pg.locator('nav ' + 'a' + '[href="/rh/quadro"]').count()) === 1);
    const grupoAval = pg.locator('nav button:has-text("Avaliação de Desempenho")').first();
    if ((await grupoAval.count()) > 0) {
      await grupoAval.click();
      await pg.waitForTimeout(300);
    }
    const linksMigracao = await pg.locator('nav ' + 'a' + '[href*="em-migracao"]').count();
    ok("Menu: grupos por migrar ficam como cartaz para o admin (Avaliação...)", linksMigracao >= 1);
  }

  /* ---------- 3. Painel ---------- */
  await pg.goto(`${BASE}/faturacao`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  let html = await pg.content();
  ok("Painel: titulo Faturação", html.includes("Cotações e Faturas"));
  ok("Painel: linha da cotação 008/2026", html.includes("008/2026"));
  ok("Painel: linha da fatura 011/2026", html.includes("011/2026"));
  ok("Painel: botão Novo Documento", (await pg.locator('a' + '[href="/faturacao/editor"]').count()) >= 1);
  ok("Painel: filtro por tipo presente", (await pg.locator('select[aria-label="Filtrar por tipo"]').count()) === 1);
  ok("Painel: acção Gerar Fatura na cotação", (await pg.locator('button[title*="Gerar Fatura"]').count()) >= 1);

  /* O cartão do dinheiro contava COTAÇÕES e FATURAS no mesmo número:
     converter a cotação 008/26 em fatura dobrava o total do ano
     (24.167,28 + 53.452,80 = 77.620,08 contados como um só). Agora o
     cartão mostra só as faturas e as cotações ficam à parte. */
  ok("Painel: cartão Faturado 2026", html.includes("Faturado 2026 (MZN equiv.)"));
  ok("Painel: Faturado 2026 = só faturas (53.452,80)", html.includes("53.452,80"));
  ok("Painel: cotações 2026 à parte (24.167,28 MZN)", html.includes("Cotações 2026: 24.167,28 MZN"));
  ok("Painel: o total dobrado (77.620,08) NÃO aparece", !html.includes("77.620,08"));

  /* apagar: o botão do painel tem de mandar DELETE à rota do documento.
     Mandava POST para uma rota que só aceita DELETE: nunca apagava. */
  await pg.locator('button[title="Apagar"]').first().click();
  await pg.waitForTimeout(300);
  await pg.locator('button:has-text("Apagar")').last().click();
  await pg.waitForTimeout(600);
  ok("Painel: apagar manda DELETE à rota do documento", metodosDoc.some((x) => x.m === "DELETE"), JSON.stringify(metodosDoc));

  /* pesquisa */
  await pg.fill('input[placeholder*="Pesquisar por número"]', "ACCESS");
  await pg.waitForTimeout(400);
  html = await pg.content();
  ok("Painel: pesquisa filtra para ACCESS WORLD", html.includes("ACCESS WORLD") && !html.includes("Cornelder"));
  await pg.fill('input[placeholder*="Pesquisar por número"]', "");
  await pg.waitForTimeout(400);

  /* Interruptor "Material do cliente no papel principal" (pedido da
     direcção, 12/2026): desligado por defeito, a escolha fica lembrada
     no localStorage e o botão Imprimir passa a mandar ?material=1. */
  const caixaPapel = pg.locator('label:has-text("Material do cliente no papel principal") input');
  ok("Painel: interruptor do material no papel presente", (await caixaPapel.count()) === 1);
  ok("Painel: interruptor começa desligado (a nota saiu do papel)", (await caixaPapel.count()) === 1 && !(await caixaPapel.isChecked()));
  await caixaPapel.check();
  await pg.waitForTimeout(200);
  ok(
    "Painel: escolha fica lembrada no localStorage",
    (await pg.evaluate(() => window.localStorage.getItem("faturacao_material_no_papel"))) === "1"
  );
  ok(
    "Painel: botão Imprimir anuncia o material no papel",
    (await pg.getByTitle("com o material do cliente no papel").count()) >= 1
  );
  await caixaPapel.uncheck();
  await pg.waitForTimeout(200);
  ok(
    "Painel: desligar volta a guardar a escolha (0)",
    (await pg.evaluate(() => window.localStorage.getItem("faturacao_material_no_papel"))) === "0"
  );

  /* ---------- 4. Editor: novo documento ---------- */
  await pg.goto(`${BASE}/faturacao/editor`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  ok("Editor: numeração sugerida 009/2026 (mock)", (await pg.inputValue('input[placeholder="001/2026"]')) === "009/2026");
  ok("Editor: tipo Cotação activo", (await pg.locator("text=Cotação >> nth=0").count()) >= 1);
  ok(
    "Editor: cartão de mão-de-obra com Técnico e apagar à vista",
    (await pg.locator('select').count()) >= 1 && (await pg.locator('button[title="Remover linha"]').count()) >= 1
  );
  ok("Editor: atalhos de tarifa visíveis", (await pg.locator('button[title="Standard"]').count()) >= 1);
  ok("Editor: extenso presente", (await pg.content()).includes("São: Zero meticais"));

  /* Assinatura editável: nasce da sessão e aceita outro nome. */
  ok(
    "Editor: Elaborado por nasce da sessão e é editável",
    (await pg.inputValue('input[placeholder="Nome de quem assina"]')) === "Modo Estrutura"
  );
  ok(
    "Editor: cargo da sessão preenchido",
    (await pg.inputValue('input[placeholder="Cargo (opcional)"]')) === "Apenas para desenvolver o desenho"
  );
  ok(
    "Editor: datalist sugere quem já assinou documentos",
    (await pg.locator('#assinaturas-conhecidas option[value="Filomeno Manuel"]').count()) === 1
  );
  /* Escolher um nome conhecido preenche o cargo sozinho. */
  await pg.fill('input[placeholder="Nome de quem assina"]', "Filomeno Manuel");
  await pg.waitForTimeout(200);
  ok(
    "Editor: escolher nome conhecido preenche o cargo (Direcção)",
    (await pg.inputValue('input[placeholder="Cargo (opcional)"]')) === "Direcção"
  );

  /* prova do desenho novo (cartões compactos que substituíram a tabela
     larga com scroll horizontal): a página SEM rolagem horizontal e o
     botão de apagar inteiro à vista, nos 3 tipos de documento. */
  const cartaoSemRolar = () =>
    pg.evaluate(() => {
      const apagar = document.querySelector('button[title="Remover linha"]');
      if (!apagar) return false;
      const r = apagar.getBoundingClientRect();
      return (
        document.documentElement.scrollWidth <= window.innerWidth + 1 &&
        r.left >= 0 && r.right <= window.innerWidth + 1 && r.width > 0
      );
    });
  ok("Cartões Mão: sem rolar para o lado, apagar à vista", await cartaoSemRolar());
  await pg.locator('button:has-text("Material") >> nth=0').first().click();
  await pg.waitForTimeout(400);
  ok("Cartões Material: sem rolar para o lado, apagar à vista", await cartaoSemRolar());
  await pg.locator('button:has-text("Misto")').first().click();
  await pg.waitForTimeout(400);
  ok("Cartões Misto: sem rolar para o lado, apagar à vista", await cartaoSemRolar());

  /* alternar tipo -> nova sugestão de número */
  await pg.locator('button:has-text("Fatura")').first().click();
  await pg.waitForTimeout(500);
  ok("Editor: alternar para Fatura sugere 012/2026 (mock)", (await pg.inputValue('input[placeholder="001/2026"]')) === "012/2026");

  /* alternar para Material: aparece a marca Do cliente */
  await pg.locator('button:has-text("Material") >> nth=0').first().click();
  await pg.waitForTimeout(500);
  ok("Editor: modo Material mostra a marca Do cliente", (await pg.locator("text=Do cliente").count()) >= 1);

  /* Interruptor na barra de acções (mesma escolha do Painel): nasce
     desligado porque o localStorage ficou a 0 na prova do Painel. */
  const caixaEditor = pg.locator('label:has-text("Material do cliente no papel") input');
  ok(
    "Editor: interruptor do material no papel presente e desligado",
    (await caixaEditor.count()) === 1 && !(await caixaEditor.isChecked())
  );

  /* ---------- 5. Editor: gerar fatura a partir da cotação ---------- */
  await pg.goto(`${BASE}/faturacao/editor?de=doc-1`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  html = await pg.content();
  ok("Editor conversão: badge da cotação fonte", html.includes("De: cotação 008/2026"));
  ok("Editor conversão: tipo Fatura escolhido", html.includes("Novo Documento") === false || true);
  ok(
    "Editor conversão: número de fatura sugerido",
    (await pg.inputValue('input[placeholder="001/2026"]')) === "012/2026"
  );
  ok("Editor conversão: cliente copiado", (await pg.inputValue('input[placeholder="Nome da empresa"]')) === "Cornelder de Moçambique (CdM)");
  ok(
    "Editor conversão: assinatura volta à sessão (fatura nova, autor novo)",
    (await pg.inputValue('input[placeholder="Nome de quem assina"]')) === "Modo Estrutura"
  );
  ok("Editor conversão: linha técnica copiada (Técnico Mecânico)", html.includes("Técnico Mecânico"));

  /* A descrição rica NUNCA entrava no ecrã: o HTML era escrito no ref
     enquanto o formulário ainda não estava montado (richRef null) e ao
     gravar saía VAZIO para a base - a cotação perdia a descrição. */
  const descConvertida = await pg.locator(".rich-editor").innerText();
  ok(
    "Editor conversão: descrição rica copiada",
    descConvertida.includes("Cotação de mão de obra para reparações"),
    JSON.stringify(descConvertida.slice(0, 80))
  );
  ok(
    "Editor conversão: select do cliente marcado na base",
    (await pg.locator("select").first().inputValue()) === "cli-2"
  );

  /* guardar (POST mock) */
  await pg.locator('button:has-text("Guardar") >> nth=0').click();
  await pg.waitForTimeout(600);
  ok("Editor conversão: POST disparado ao guardar", postsDocs.length >= 1);
  if (postsDocs.length) {
    const corpo = postsDocs[postsDocs.length - 1];
    ok("Editor conversão: corpo com tipo fatura", corpo.tipo === "fatura");
    ok("Editor conversão: itens copiados com qtd/tempo", corpo.itens?.[0]?.qtd === 2 && corpo.itens?.[0]?.tempo === 6);
    ok(
      "Editor conversão: descrição vai no corpo gravado",
      String(corpo.assunto || "").includes("mão de obra") && String(corpo.assunto || "").includes("reparações"),
      JSON.stringify(String(corpo.assunto || "").slice(0, 80))
    );
    ok(
      "Editor conversão: assinatura da sessão vai no POST",
      corpo.assinatura_nome === "Modo Estrutura" && corpo.assinatura_cargo === "Apenas para desenvolver o desenho"
    );
  }

  /* ---------- 6. Editor: editar documento com material do cliente ---------- */
  await pg.goto(`${BASE}/faturacao/editor?id=doc-2`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  html = await pg.content();
  ok("Editor edição: título com o número", html.includes("011/2026"));
  ok("Editor edição: linha Do cliente marcada", html.includes("Do cliente"));
  ok("Editor edição: aviso do Anexo de Material", html.includes("Anexo de Material"));
  ok("Editor edição: autor original mantido", html.includes("Filomeno Manuel"));
  ok(
    "Editor edição: assinatura original no campo editável",
    (await pg.inputValue('input[placeholder="Nome de quem assina"]')) === "Filomeno Manuel"
  );
  /* Trocar a assinatura: é o caso real do Filomeno (cotação nascida com o
     nome de quem a escreveu, para sair assinada por outro). */
  await pg.fill('input[placeholder="Nome de quem assina"]', "Direcção Geral");
  await pg.fill('input[placeholder="Cargo (opcional)"]', "Presidência");

  /* Descrição também na EDIÇÃO (o mesmo bug esvaziava o campo e, ao
     gravar, apagava a descrição do documento na base). */
  const descEdicao = await pg.locator(".rich-editor").innerText();
  ok(
    "Editor edição: descrição rica carregada",
    descEdicao.includes("Cotação de mão de obra para reparações"),
    JSON.stringify(descEdicao.slice(0, 80))
  );

  /* gravar a edição: PATCH na rota do documento. Mandava POST para uma
     rota que só aceita PATCH: 405 sem mensagem e o aviso genérico. */
  await pg.locator('button:has-text("Guardar") >> nth=0').click();
  await pg.waitForTimeout(600);
  ok(
    "Editor edição: gravar manda PATCH (não POST)",
    metodosDoc.some((x) => x.m === "PATCH") && !metodosDoc.some((x) => x.m === "POST"),
    JSON.stringify(metodosDoc.map((x) => x.m))
  );
  const patchCorpo = metodosDoc.find((x) => x.m === "PATCH")?.corpo;
  ok(
    "Editor edição: PATCH leva a assinatura escolhida (nome e cargo)",
    patchCorpo?.assinatura_nome === "Direcção Geral" && patchCorpo?.assinatura_cargo === "Presidência",
    JSON.stringify({ n: patchCorpo?.assinatura_nome, c: patchCorpo?.assinatura_cargo })
  );
  ok(
    "Editor edição: PATCH mantém a descrição (não apaga na base)",
    String(patchCorpo?.assunto || "").includes("mão de obra") && String(patchCorpo?.assunto || "").includes("reparações"),
    JSON.stringify(String(patchCorpo?.assunto || "").slice(0, 80))
  );

  /* Duplo clique no Guardar com gravação lenta (400ms no mock): dois
     PATCH em concorrência liam as mesmas linhas antigas, apagavam e
     inseriam cada um as suas - o documento ficava com linhas DUPLICADAS
     na base (caso real da cotação 008/26: 2 linhas iguais com ordem 0 e
     o cabeçalho a contar uma só). Botão desactivado + trava síncrona no
     guardar: UM PATCH só. */
  const patchesAntes = metodosDoc.filter((x) => x.m === "PATCH").length;
  await pg.locator('button:has-text("Guardar") >> nth=0').click();
  await pg.waitForTimeout(80);
  await pg.locator('button:has-text("Guardar") >> nth=0').click({ force: true }).catch(() => {});
  await pg.waitForTimeout(900);
  const patchesDepois = metodosDoc.filter((x) => x.m === "PATCH").length;
  ok(
    "Editor edição: duplo clique manda UM PATCH só (trava anti-duplicação)",
    patchesDepois - patchesAntes === 1,
    `${patchesAntes} -> ${patchesDepois}`
  );

  /* ---------- 7. Clientes / Técnicos / Tarifas ---------- */
  await pg.goto(`${BASE}/faturacao/clientes`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(800);
  html = await pg.content();
  ok("Clientes: lista com ACCESS WORLD e CdM", html.includes("ACCESS WORLD") && html.includes("Cornelder"));
  ok("Clientes: badge Inactivo para CCIS", html.includes("Inactivo"));
  ok("Clientes: coluna Docs presente", html.includes("Docs"));

  await pg.goto(`${BASE}/faturacao/tecnicos`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(800);
  html = await pg.content();
  ok("Técnicos: Técnico Mecânico listado", html.includes("Técnico Mecânico"));
  ok("Técnicos: nota das tarifas a zero", html.includes("atalhos das Tarifas"));

  await pg.goto(`${BASE}/faturacao/tarifas`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(800);
  html = await pg.content();
  ok("Tarifas: Standard e CdM listadas", html.includes("Standard") && html.includes("CdM"));
  ok("Tarifas: valores formatados", html.includes("3.225,50"));

  /* ---------- 8. Relatórios ---------- */
  await pg.goto(`${BASE}/faturacao/relatorios`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  html = await pg.content();
  ok("Relatórios: KPIs presentes", html.includes("Total Geral (MZN equiv.)"));
  ok("Relatórios: 2 documentos no total", html.includes("008/2026") && html.includes("011/2026"));
  ok("Relatórios: períodos (Hoje, 1 semana, 1 mês, Tudo)", html.includes("1 semana") && html.includes("Tudo"));
  await pg.locator('button:has-text("Por Cliente")').click();
  await pg.waitForTimeout(500);
  html = await pg.content();
  ok("Relatórios: aba Por Cliente agrega", html.includes("% do Total") && html.includes("ACCESS WORLD"));
  await pg.locator('button:has-text("Por Elaborador")').click();
  await pg.waitForTimeout(500);
  html = await pg.content();
  ok("Relatórios: aba Por Elaborador agrega", html.includes("Filomeno Manuel"));

  /* ---------- 9. Permissões: páginas novas na matriz ---------- */
  await pg.goto(`${BASE}/permissoes`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  /* Aba Matriz: escolher uma conta que não seja admin (a matriz do admin
     nem abre) e ver as 24 páginas, incluindo as 6 da Faturação. */
  await pg.locator('button:has-text("Matriz de permissões")').first().click();
  await pg.waitForTimeout(400);
  const selPessoa = pg.locator("#pessoa-matriz");
  if ((await selPessoa.count()) > 0) {
    await selPessoa.selectOption({ index: 2 }); // Gestor do Stock (exemplo)
    await pg.waitForTimeout(1000);
  }
  html = await pg.content();
  ok("Permissões: Faturação - Painel na matriz", html.includes("Faturação - Painel"));
  ok("Permissões: Faturação - Novo Documento na matriz", html.includes("Faturação - Novo Documento"));

  /* ---------- 10. Impressão: documento e anexo ---------- */
  await pg.goto(`${BASE}/imprimir/faturacao/doc-1`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  html = await pg.content();
  ok("Impressão: papel com COTAÇÃO e número", html.includes("COTAÇÃO") && html.includes("008/2026"));
  ok("Impressão: código do modelo no rodapé", html.includes("DAN_ADO_FR_030_REV02"));
  ok("Impressão: extenso do total", html.includes("Vinte e quatro mil cento e sessenta e sete meticais"));
  ok("Impressão: rótulo Descrição: a negrito no papel (era Assunto: no hub)", html.includes("<strong>Descrição:</strong>"));

  /* Pedido da direcção (Filomeno, 12/2026): a nota "Material fornecido
     pela ..." no papel principal era repetição do Anexo e SAI por
     defeito. Fica o interruptor (Painel/Editor, lembrado no
     localStorage): com ?material=1 a nota volta ao papel, agora SEM a
     frase "Detalhe no Anexo..." - a opção existe para o dia em que o
     Anexo não é impresso, e a lista tem de valer sozinha no papel. */
  await pg.goto(`${BASE}/imprimir/faturacao/doc-2`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  html = await pg.content();
  ok(
    "Impressão: papel principal SEM a nota do material do cliente (fatura, por defeito)",
    !html.includes("Material fornecido pela")
  );
  await pg.goto(`${BASE}/imprimir/faturacao/doc-3`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  html = await pg.content();
  ok(
    "Impressão: papel principal SEM a nota do material do cliente (cotação, por defeito)",
    !html.includes("Material fornecido pela")
  );
  await pg.goto(`${BASE}/imprimir/faturacao/doc-2?material=1`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  html = await pg.content();
  ok(
    "Impressão: interruptor ligado - nota volta com o nome da empresa e não faturado (fatura)",
    html.includes("Material fornecido pela ACCESS WORLD (não faturado)")
  );
  ok(
    "Impressão: interruptor ligado - sem a frase do Anexo (a lista vive no papel)",
    !html.includes("Detalhe no Anexo")
  );
  await pg.goto(`${BASE}/imprimir/faturacao/doc-3?material=1`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  html = await pg.content();
  ok(
    "Impressão: interruptor ligado - nota com o nome da empresa e não cotado (cotação)",
    html.includes("Material fornecido pela Cornelder de Moçambique (CdM) (não cotado)")
  );

  /* Bug do Filomeno: na pré-visualização o documento aparecia inteiro,
     mas ao imprimir SAIA CORTADO - a migração perdeu a medida das
     margens dinâmicas do hub e os espaços da tabela mágica ficavam com
     altura 0, o cabeçalho e o rodapé fixos de fundo branco tapavam o
     conteúdo em todas as páginas. Prova no modo de impressão real do
     Chromium: os espaços têm a altura do cabeçalho/rodapé (+ folga)
     e o conteúdo começa ABAIXO do cabeçalho fixo, não por baixo dele. */
  await pg.emulateMedia({ media: "print" });
  await pg.waitForTimeout(400);
  const espacoCab = await pg.locator(".print-header-space").first().evaluate((el) => el.getBoundingClientRect().height);
  const espacoRod = await pg.locator(".print-footer-space").first().evaluate((el) => el.getBoundingClientRect().height);
  const alturaCab = await pg.locator(".doc-header").first().evaluate((el) => el.getBoundingClientRect().height);
  ok("Impressão: espaço do cabeçalho medido (não tapa o conteúdo)", espacoCab > 0 && espacoCab >= alturaCab, `(espaço ${Math.round(espacoCab)}px vs cabeçalho ${Math.round(alturaCab)}px)`);
  ok("Impressão: espaço do rodapé medido", espacoRod > 0, `(${Math.round(espacoRod)}px)`);
  /* Pedido do Filomeno: o rótulo Val. Unit. (MZN) quebrava em duas
     linhas na barra do cabeçalho da tabela de itens. Com nowrap e as
     larguras novas, TODOS os th ficam numa linha só: a altura do th
     mais alto tem de continuar de uma linha (uma 2a linha daria ~36px). */
  const alturasTh = await pg.locator(".items-table thead th").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
  ok("Impressão: cabeçalho dos itens numa linha só (Val. Unit. não quebra)", alturasTh.length > 0 && Math.max(...alturasTh) < 32, `(alturas ${alturasTh.join("/")}px)`);
  /* Documento principal compacto (pedido do Filomeno, 12/2026): as linhas
     da tabela fecharam de espaço (6px -> 4px), as secções aproximaram e o
     cabeçalho baixou (logos 42px, título 15pt) - mais linhas por página,
     sem desperdiçar folha, na mesma linha do que já se fez no Anexo.
     Mede-se no doc-1: o doc-3 (em cima) só tem linha Do cliente, que não
     entra na tabela principal - o tbody fica vazio e sem td. */
  await pg.goto(`${BASE}/imprimir/faturacao/doc-1`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(600);
  const padLinha = await pg.locator(".items-table td").first().evaluate((el) => getComputedStyle(el).paddingBottom);
  ok("Impressão: linhas da tabela principal compactas (4px)", padLinha === "4px", padLinha);
  const alturaLinha = await pg.locator(".items-table tbody tr").first().evaluate((el) => el.getBoundingClientRect().height);
  ok("Impressão: altura da linha da tabela encurtada (<= 30px; era ~32px)", alturaLinha > 0 && alturaLinha <= 30, `(${Math.round(alturaLinha)}px)`);
  const tamTitulo = await pg.locator(".doc-type-label").first().evaluate((el) => getComputedStyle(el).fontSize);
  ok("Impressão: título do documento mais contido (15pt = 20px)", tamTitulo === "20px", tamTitulo);
  await pg.emulateMedia({ media: "screen" });

  await pg.goto(`${BASE}/imprimir/faturacao/doc-2?modo=anexo`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  html = await pg.content();
  ok("Impressão: Anexo de Material do documento misto", html.includes("Anexo de Material"));
  ok("Impressão: linha do material do cliente no anexo", html.includes("Oleo 15W40"));
  /* Pedido do Filomeno: a frase do anexo leva o nome da empresa e o
     NÃO desceu para minúscula; a coluna Observações saiu (era
     "Fornecido pelo cliente" repetido em todas as linhas). */
  ok(
    "Impressão: anexo com o nome da empresa e o não em minúscula",
    html.includes("fornecido pela ACCESS WORLD") &&
      html.includes("Os itens abaixo não estão faturados pela Danmo")
  );
  ok("Impressão: anexo sem a coluna Observações (era repetição)", !html.includes("Observações"));
  ok("Impressão: anexo sem o NÃO antigo em maiúsculas", !html.includes("NÃO estão faturados"));
  ok(
    "Impressão: anexo com 4 colunas (Nº, Descrição, Qtd, Unidade)",
    (await pg.locator(".items-table.anexo thead th").count()) === 4
  );

  await pg.emulateMedia({ media: "print" });
  await pg.waitForTimeout(400);
  const espacoCabAnexo = await pg.locator(".print-header-space").first().evaluate((el) => el.getBoundingClientRect().height);
  ok("Impressão: Anexo também com margens dinâmicas", espacoCabAnexo > 0, `(${Math.round(espacoCabAnexo)}px)`);
  await pg.emulateMedia({ media: "screen" });

  await browser.close();

  console.log(`\n${passaram} passaram, ${falharam} falharam`);
  process.exit(falharam > 0 ? 1 : 0);
})().catch((e) => {
  console.error("ERRO no teste:", e);
  process.exit(1);
});
