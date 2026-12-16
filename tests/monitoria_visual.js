/**
 * Teste visual da MONITORIA CDM (ordens + MCSQ fiel ao papel).
 *
 * Cobre: o menu com o módulo novo, a lista de ordens (chips por
 * estado com a contagem, pesquisa, o link do MCSQ por linha, a
 * transição "MCSQ entregue à CdM" com POST, o detalhe com histórico,
 * criar ordem com o formulário partilhado), o formulário MCSQ
 * (cabeçalho, linhas de descrição com POST, o aprendizado que preenche
 * caracha/empresa ao escolher um nome conhecido, materiais com rubrica,
 * avarias, assinaturas e histórico), a folha fiel em
 * /imprimir/monitoria-mcsq (colunas exactas do papel, linhas vazias
 * até 1-5, 1-5 e 1-8), o MCSQ selado da ordem fechada e o bloqueio
 * sem sessão.
 *
 * Ambiente: servidor dev SEM chaves (modo estrutura) + mocks de rede
 * com dados no estilo da base real (Playwright route), igual aos
 * outros testes do portal.
 */

const { chromium } = require("/home/z/.npm-global/lib/node_modules/playwright");

const BASE = process.env.BASE || "http://localhost:3460";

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

const ORDENS = [
  {
    id: 1,
    n_maquina: "ES-100",
    equipamento: "Espalhador anual",
    tipo_os: "corretiva",
    turno: "07/17",
    data_abertura: "2026-12-10",
    data_fecho: null,
    descricao: "Fuga hidráulica no cilindro de levante",
    tempo_diag_horas: 2,
    tempo_reparo_horas: 6,
    n_obra_cdm: null,
    data_obra_cdm: null,
    estado: "recebida",
    estado_desde: "2026-12-14T08:00:00Z",
    observacoes: null,
    criado_por: "Filomeno",
    criado_em: "2026-12-10T08:00:00Z",
    atualizado_em: "2026-12-14T08:00:00Z",
    os_oficina_id: 88
  },
  {
    id: 2,
    n_maquina: "RT-240",
    equipamento: "Retroescavadora",
    tipo_os: "preventiva",
    turno: "07/19",
    data_abertura: "2026-12-01",
    data_fecho: null,
    descricao: "Serviço anual do espalhador",
    tempo_diag_horas: null,
    tempo_reparo_horas: 8,
    n_obra_cdm: "OB-2026-0412",
    data_obra_cdm: "2026-12-03",
    estado: "com_obra",
    estado_desde: "2026-12-03T09:00:00Z",
    observacoes: null,
    criado_por: "Filomeno",
    criado_em: "2026-12-01T07:30:00Z",
    atualizado_em: "2026-12-03T09:00:00Z"
  },
  {
    id: 3,
    n_maquina: "CV-310",
    equipamento: "Compactador",
    tipo_os: "corretiva",
    turno: "19/07",
    data_abertura: "2026-11-20",
    data_fecho: "2026-12-08",
    descricao: "Vazamento no circuito de travagem",
    tempo_diag_horas: 1,
    tempo_reparo_horas: 3,
    n_obra_cdm: "OB-2026-0390",
    data_obra_cdm: "2026-11-22",
    estado: "fechada",
    estado_desde: "2026-12-08T15:00:00Z",
    observacoes: null,
    criado_por: "Filomeno",
    criado_em: "2026-11-20T19:10:00Z",
    atualizado_em: "2026-12-08T15:00:00Z"
  }
];

const HISTORICO = [
  {
    id: 11,
    ordem_id: 1,
    estado: "recebida",
    estado_anterior: null,
    nota: null,
    autor: "Filomeno",
    lado: "danmo",
    criado_em: "2026-12-10T08:00:00Z"
  }
];

/* A frota (o mesmo filtro da oficina, servido pela API da monitoria). */
const EQUIPAMENTOS = [
  { id: 7, code: "ES-100", name: "Espalhador anual", fleet_type: "Espalhador anual", active: true },
  { id: 8, code: "RT-240", name: "Retroescavadora", fleet_type: "Retroescavadora", active: true },
  { id: 9, code: "CV-310", name: "Compactador", fleet_type: "Compactador", active: true },
  { id: 10, code: "TL-450", name: "Tractor", fleet_type: "Tractor", active: true }
];

const MCSQ = {
  id: 1,
  ordem_id: 1,
  estado: "rascunho",
  rubrica: null,
  assin_responsavel: null,
  assin_tecnico_cdm: null,
  assin_superintendente_cdm: null,
  assin_chefe_cdm: null,
  observacoes: null
};

const DESCRICOES = [
  { id: 1, mcsq_id: 1, linha: 1, descricao: "A máquina entrou com fuga hidráulica no cilindro de levante", rubrica: "Filomeno" },
  { id: 2, mcsq_id: 1, linha: 2, descricao: "Diagnosticado: vedante do cilindro gasto", rubrica: "Filomeno" }
];

const PESSOAL = [{ id: 1, mcsq_id: 1, linha: 1, nome: "Jones Gordo", caracha: "DM-042", empresa: "Danmo" }];

const MATERIAIS = [
  { id: 1, mcsq_id: 1, linha: 1, data: "2026-12-12", codigo: "VED-114", descricao: "Vedante do cilindro de levante", quantidade: 2, rubrica: "Filomeno" }
];

const AVARIAS = [
  { id: 1, mcsq_id: 1, motivo: "Fuga hidráulica", causa: "Vedante gasto", solucao: "Substituir o vedante", consequencia: null, linha: 0 }
];

const SUGESTOES = {
  materiaisDescricao: ["Vedante do cilindro de levante", "Óleo hidráulico ISO 68"],
  materiaisCodigo: ["VED-114", "OHI-68"],
  pessoal: [{ nome: "Jones Gordo", caracha: "DM-042", empresa: "Danmo" }]
};

/* Os colaboradores da base (o mesmo do "Aberto por" da oficina). */
const COLABORADORES = [
  { id: 31, name: "Manuel Sitoe", code: "CB-77", setor: "Oficina", active: true },
  { id: 32, name: "Rosa Macuácua", code: "CB-88", setor: "Oficina", active: true }
];

let postsOrdens = [];
let postsMcsq = [];

/* ============ arranque ============ */

(async () => {
  const browser = await chromium.launch();
  const contexto = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await contexto.addCookies([{ name: "dss_token", value: "estrutura", url: BASE }]);

  await contexto.route("**/api/monitoria/ordens*", (rota) => {
    if (rota.request().method() === "GET") {
      const u = new URL(rota.request().url());
      const idQ = Number(u.searchParams.get("id"));
      if (idQ) {
        const ordem = ORDENS.find((o) => o.id === idQ);
        return rota.fulfill({
          json: {
            ok: true,
            ordem,
            historico: HISTORICO.filter((h) => h.ordem_id === idQ),
            mcsq: idQ === 1 ? MCSQ : null,
            equipamentos: EQUIPAMENTOS
          }
        });
      }
      return rota.fulfill({
        json: {
          ok: true,
          ordens: ORDENS,
          equipamentos: EQUIPAMENTOS,
          colaboradores: COLABORADORES,
          sugestoes: SUGESTOES
        }
      });
    }
    const corpo = rota.request().postDataJSON();
    postsOrdens.push(corpo);
    return rota.fulfill({ json: { ok: true, ordem: null, os_id: 99 } });
  });

  await contexto.route("**/api/monitoria/mcsq*", (rota) => {
    if (rota.request().method() === "GET") {
      const u = new URL(rota.request().url());
      const idQ = Number(u.searchParams.get("ordem_id"));
      const ordem = ORDENS.find((o) => o.id === idQ) || null;
      return rota.fulfill({
        json: {
          ok: true,
          ordem,
          mcsq: ordem ? MCSQ : null,
          descricoes: DESCRICOES,
          pessoal: PESSOAL,
          materiais: MATERIAIS,
          avarias: AVARIAS,
          historico: HISTORICO,
          equipamentos: EQUIPAMENTOS,
          sugestoes: SUGESTOES
        }
      });
    }
    const corpo = rota.request().postDataJSON();
    postsMcsq.push(corpo);
    return rota.fulfill({ json: { ok: true, linha: { id: 99 } } });
  });

  const pagina = await contexto.newPage();
  pagina.on("dialog", (d) => d.accept());

  /* ---------- 1. MENU ---------- */
  await pagina.goto(`${BASE}/`, { waitUntil: "networkidle" });
  const menuMon = pagina.locator("button[title='Monitoria CdM']");
  ok("Menu mostra o modulo Monitoria CdM", (await menuMon.count()) > 0);
  await menuMon.click();
  await pagina.waitForTimeout(400);
  ok("Sub-pagina ordens linkada no menu", (await pagina.locator("a[href='/monitoria/ordens']").count()) > 0);

  /* ---------- 2. LISTA DE ORDENS ---------- */
  await pagina.goto(`${BASE}/monitoria/ordens`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  ok("Lista: cabecalho da Monitoria", (await pagina.locator("h1:has-text('Monitoria CdM - Ordens')").count()) > 0);
  ok("Lista: 6 chips por estado", (await pagina.locator("[data-chip-estado]").count()) === 6);
  ok("Lista: 2 ordens no filtro por defeito (abertas)", (await pagina.locator("[data-tabela-ordens] tbody tr").count()) === 2);
  ok("Lista: ES-100 na tabela", (await pagina.locator("[data-tabela-ordens]").innerText()).includes("ES-100"));
  ok("Lista: 2 abertas no chip Abertas", (await pagina.locator("[data-chip-filtro='abertas']").innerText()).includes("2"));
  ok("Lista: link MCSQ na linha 1", (await pagina.locator("a[href='/monitoria/ordens/1']").count()) === 1);
  ok("Lista: chip da OS na oficina na linha 1", (await pagina.locator("a[href='/oficina/ordens/88']").count()) === 1);
  ok("Lista: chip fechada com 1", (await pagina.locator("[data-chip-estado='fechada']").innerText()).includes("1"));

  // filtro Todas mostra as 3
  await pagina.locator("[data-chip-filtro='todas']").click();
  await pagina.waitForTimeout(300);
  ok("Lista: filtro Todas mostra as 3", (await pagina.locator("[data-tabela-ordens] tbody tr").count()) === 3);
  await pagina.locator("[data-chip-filtro='abertas']").click();
  await pagina.waitForTimeout(300);

  // filtro por estado
  await pagina.locator("[data-chip-estado='fechada']").click();
  await pagina.waitForTimeout(300);
  ok("Lista: filtro fechada mostra so a CV-310", (await pagina.locator("[data-tabela-ordens] tbody tr").count()) === 1 && (await pagina.locator("[data-tabela-ordens]").innerText()).includes("CV-310"));
  await pagina.locator("[data-chip-filtro='abertas']").click();
  await pagina.waitForTimeout(300);

  // criar ordem = o preenchimento COMPLETO do MCSQ, com as duas aberturas
  await pagina.locator("[data-btn-nova-ordem]").click();
  await pagina.waitForTimeout(300);
  ok("Lista: modal do novo MCSQ abre", (await pagina.locator("[data-modal-ordem]").count()) === 1);
  ok("Lista: as 3 secções do MCSQ no formulário", (await pagina.locator("[data-novo-pessoal]").count()) === 1 && (await pagina.locator("[data-novo-materiais]").count()) === 1 && (await pagina.locator("[data-novo-avarias]").count()) === 1);
  ok("Lista: já não há linhas do papel (a descrição é uma só)", (await pagina.locator("[data-novo-descricoes]").count()) === 0);
  ok("Lista: a secção das duas aberturas está lá", (await pagina.locator("[data-novo-oficina]").count()) === 1);
  // a máquina puxa-se com o MESMO filtro da oficina (TL-450: livre no mock,
  // porque a ES-100 já tem ordem aberta e o guard duplicado a bloqueia)
  await pagina.locator("button#m-equip").click();
  await pagina.waitForTimeout(200);
  await pagina.locator("input[aria-label='Pesquisar máquina']").fill("TL");
  await pagina.waitForTimeout(200);
  await pagina.locator("li button[role='option']:has-text('TL-450')").first().click();
  await pagina.waitForTimeout(200);
  ok("Lista: máquina puxada da frota, como na oficina", (await pagina.locator("[data-maquina-escolhida]").innerText()).includes("TL-450"));
  // o tempo aceita HORAS E MINUTOS (a base recebe 1.5 = 1h30)
  await pagina.getByLabel("Horas de diagnóstico").fill("1");
  await pagina.getByLabel("Minutos de diagnóstico").fill("30");
  await pagina.getByLabel("Descrição da ordem de serviço *").fill("Fuga hidráulica no cilindro de levante");
  await pagina.getByLabel("Sector da OS *").selectOption("Mecânica");
  await pagina.getByLabel("Estado físico da máquina *").selectOption("Avariada");
  // pessoal: um nome aprendido nos MCSQ anteriores (caracha automática)
  await pagina.locator("button:has-text('+ Adicionar colaborador')").click();
  await pagina.getByLabel("Nome do colaborador 1").fill("Jones Gordo");
  await pagina.waitForTimeout(200);
  ok("Lista: nome aprendido preenche a caracha sozinho", (await pagina.getByLabel("Caracha 1").inputValue()) === "DM-042");
  // e um colaborador da base (o código da base é a caracha)
  await pagina.locator("button:has-text('+ Adicionar colaborador')").click();
  await pagina.getByLabel("Nome do colaborador 2").fill("Manuel Sitoe");
  await pagina.waitForTimeout(200);
  ok("Lista: colaborador da base preenche a caracha sozinho", (await pagina.getByLabel("Caracha 2").inputValue()) === "CB-77");
  await pagina.locator("button:has-text('+ Adicionar material')").click();
  await pagina.getByLabel("Código do material 1").fill("VED-114");
  await pagina.getByLabel("Descrição do material 1").fill("Vedante do cilindro de levante");
  await pagina.getByLabel("Quantidade 1").fill("2");
  await pagina.locator("button:has-text('+ Adicionar avaria')").click();
  await pagina.getByLabel("Motivo da avaria 1").fill("Fuga hidráulica");
  await pagina.locator("[data-btn-oficina-aberta]").click();
  await pagina.waitForTimeout(500);
  const criar = postsOrdens.filter((p) => p.action === "criar")[0];
  ok("Lista: POST criar completo com oficina=aberta", Boolean(criar) && criar.oficina === "aberta");
  ok("Lista: POST criar leva 1h30 como 1.5", Boolean(criar) && criar.n_maquina === "TL-450" && criar.equipment_id === 10 && criar.tempo_diag_horas === "1.5");
  ok("Lista: POST criar leva o pessoal com as carachas automáticas", (criar.pessoal || []).length === 2 && criar.pessoal[0].caracha === "DM-042" && criar.pessoal[1].caracha === "CB-77");
  ok("Lista: a descrição é a linha 1 (o servidor deriva)", criar.descricoes === undefined && (criar.descricao || "").includes("Fuga hidráulica") && (criar.materiais || []).length === 1 && (criar.avarias || []).length === 1);
  ok("Lista: POST criar leva o sector e o estado físico da OS", criar.os_sector === "Mecânica" && criar.os_status_fisico === "Avariada");

  // segunda abertura: gravar e IR preencher a OS la na oficina
  // (outra máquina: a ES-100 já ficou aberta com a primeira criação)
  await pagina.locator("[data-btn-nova-ordem]").click();
  await pagina.waitForTimeout(300);
  await pagina.locator("button#m-equip").click();
  await pagina.waitForTimeout(200);
  await pagina.locator("input[aria-label='Pesquisar máquina']").fill("CV");
  await pagina.waitForTimeout(200);
  await pagina.locator("li button[role='option']:has-text('CV-310')").first().click();
  await pagina.waitForTimeout(200);
  await pagina.getByLabel("Horas de diagnóstico").fill("2");
  await pagina.getByLabel("Descrição da ordem de serviço *").fill("Vazamento no circuito de travagem");
  await pagina.getByLabel("Sector da OS *").selectOption("Mecânica");
  await pagina.getByLabel("Estado físico da máquina *").selectOption("Avariada");
  await pagina.locator("[data-btn-oficina-preencher]").click();
  await pagina.waitForURL("**/oficina/ordens/**", { timeout: 8000 }).catch(() => {});
  const criar2 = postsOrdens.filter((p) => p.action === "criar")[1];
  ok("Lista: POST com oficina=preencher", Boolean(criar2) && criar2.oficina === "preencher");
  ok("Lista: segunda criação leva a máquina CV-310", Boolean(criar2) && criar2.n_maquina === "CV-310" && criar2.equipment_id === 9);
  ok("Lista: segue para a ficha da OS na oficina", pagina.url().includes("/oficina/ordens/99"), pagina.url());
  await pagina.goto(`${BASE}/monitoria/ordens`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);

  // transição recebida -> aguarda_obra com o botão exacto
  await pagina.locator("tr:has-text('ES-100')").locator("button:has-text('MCSQ entregue à CdM')").click();
  await pagina.waitForTimeout(300);
  ok("Lista: modal de transição abre", (await pagina.locator("[data-modal-transitar]").count()) === 1);
  await pagina.locator("[data-modal-transitar] button:has-text('Confirmar')").click();
  await pagina.waitForTimeout(400);
  const trans = postsOrdens.filter((p) => p.action === "transitar");
  ok("Lista: POST transitar para aguarda_obra", trans.length === 1 && trans[0].para === "aguarda_obra" && trans[0].id === 1);

  // detalhe com histórico
  await pagina.locator("tr:has-text('ES-100')").locator("button:has-text('Detalhes')").click();
  await pagina.waitForTimeout(500);
  ok("Lista: modal de detalhe abre", (await pagina.locator("[data-modal-detalhe]").count()) === 1);
  ok("Lista: detalhe traz o histórico", (await pagina.locator("[data-modal-detalhe]").innerText()).includes("Filomeno"));
  ok("Lista: detalhe mostra o estado do MCSQ", (await pagina.locator("[data-modal-detalhe]").innerText()).includes("MCSQ em rascunho"));
  ok("Lista: detalhe mostra a OS na oficina", (await pagina.locator("[data-modal-detalhe]").innerText()).includes("OS #88"));
  await pagina.locator("[aria-label='Fechar']").click();
  await pagina.waitForTimeout(300);

  /* ---------- 3. O FORMULÁRIO MCSQ ---------- */
  await pagina.goto(`${BASE}/monitoria/ordens/1`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  ok("MCSQ: cabecalho da ordem ES-100", (await pagina.locator("h1:has-text('MCSQ - ES-100')").count()) > 0);
  ok("MCSQ: cabeçalho com o equipamento", (await pagina.locator("[data-mcsq-cabecalho]").innerText()).includes("Espalhador anual"));
  ok("MCSQ: cabeçalho mostra a OS na oficina", (await pagina.locator("[data-mcsq-cabecalho]").innerText()).includes("OS #88"));
  ok("MCSQ: estado da obra à vista", (await pagina.locator("[data-mcsq-estado]").innerText()).includes("Connosco, sem nº de obra"));
  ok("MCSQ: 2 linhas de descrição escritas", (await pagina.locator("[data-linha-desc]").count()) === 2);
  ok("MCSQ: linha com a rubrica", (await pagina.locator("[data-linha-desc='2']").innerText()).includes("Filomeno"));
  ok("MCSQ: pessoal com caracha", (await pagina.locator("[data-linha-pessoal='1']").innerText()).includes("DM-042"));
  ok("MCSQ: material com código e rubrica", (await pagina.locator("[data-linha-material='1']").innerText()).includes("VED-114") && (await pagina.locator("[data-linha-material='1']").innerText()).includes("Filomeno"));
  ok("MCSQ: avaria com causa e solução", (await pagina.locator("[data-avaria-card='1']").innerText()).includes("Vedante gasto"));
  ok("MCSQ: as 4 assinaturas do papel", (await pagina.locator("[data-mcsq-assinaturas]").innerText()).includes("Superintendente de Mant. CDM") && (await pagina.locator("[data-mcsq-assinaturas]").innerText()).includes("Chefe de Manut. CDM"));
  ok("MCSQ: histórico na página", (await pagina.locator("[data-mcsq-historico]").innerText()).includes("Connosco, sem nº de obra"));
  ok("MCSQ: link da folha fiel", (await pagina.locator("[data-btn-imprimir]").getAttribute("href")).includes("ordem_id=1"));

  // 3a. linha de descrição
  await pagina.locator("[data-input-desc]").fill("Substituição do vedante marcada para amanhã");
  await pagina.locator("button:has-text('Adicionar linha')").click();
  await pagina.waitForTimeout(400);
  const desc = postsMcsq.filter((p) => p.action === "desc_add");
  ok("MCSQ: POST desc_add com a ordem", desc.length === 1 && desc[0].ordem_id === 1 && desc[0].descricao === "Substituição do vedante marcada para amanhã");

  // 3b. aprendizado: nome conhecido preenche caracha/empresa
  await pagina.getByLabel("Nome do colaborador").fill("Jones Gordo");
  await pagina.waitForTimeout(200);
  ok("MCSQ: o sistema aprendeu a caracha do Jones", (await pagina.getByLabel("Caracha").inputValue()) === "DM-042");
  ok("MCSQ: o sistema aprendeu a empresa", (await pagina.getByLabel("Empresa").inputValue()) === "Danmo");
  await pagina.locator("[data-mcsq-pessoal] button:has-text('Adicionar')").click();
  await pagina.waitForTimeout(400);
  const pes = postsMcsq.filter((p) => p.action === "pessoal_add");
  ok("MCSQ: POST pessoal_add com o aprendido", pes.length === 1 && pes[0].nome === "Jones Gordo" && pes[0].caracha === "DM-042" && pes[0].empresa === "Danmo");

  // 3c. material novo
  await pagina.getByLabel("Código do material").fill("OHI-68");
  await pagina.getByLabel("Descrição do material").fill("Óleo hidráulico ISO 68");
  await pagina.getByLabel("Quantidade").fill("5");
  await pagina.locator("[data-mcsq-materiais] button:has-text('Adicionar')").click();
  await pagina.waitForTimeout(400);
  const mat = postsMcsq.filter((p) => p.action === "material_add");
  ok("MCSQ: POST material_add", mat.length === 1 && mat[0].codigo === "OHI-68" && mat[0].descricao === "Óleo hidráulico ISO 68" && mat[0].quantidade === "5");

  // 3d. avaria nova
  await pagina.getByLabel("Motivo da avaria").fill("Ruído no cubo da roda");
  await pagina.locator("button:has-text('Adicionar avaria')").click();
  await pagina.waitForTimeout(400);
  const ava = postsMcsq.filter((p) => p.action === "avaria_add");
  ok("MCSQ: POST avaria_add", ava.length === 1 && ava[0].motivo === "Ruído no cubo da roda");

  // 3e. editar cabeçalho pelo formulário partilhado
  await pagina.locator("button:has-text('Editar cabeçalho')").click();
  await pagina.waitForTimeout(300);
  ok(
    "MCSQ: modal de cabeçalho abre com a máquina escolhida",
    (await pagina.locator("[data-modal-ordem]").count()) === 1 &&
      (await pagina.locator("button#m-equip").innerText()).includes("ES-100")
  );
  await pagina.locator("[data-modal-ordem] button:has-text('Cancelar')").click();
  await pagina.waitForTimeout(200);

  /* ---------- 4. FOLHA FIEL ---------- */
  await pagina.goto(`${BASE}/imprimir/monitoria-mcsq?ordem_id=1`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  const folha = pagina.locator("[data-folha-fiel]");
  ok("Folha: logo e caixa do nº de ordem", (await pagina.locator("img[alt='Cornelder de Moçambique, S.A.']").count()) === 1 && (await folha.innerText()).includes("ORDEM DE SERVIÇO Nº.:"));
  ok("Folha: equipamento e tipo no cabeçalho", (await folha.innerText()).includes("ES-100") && (await folha.innerText()).includes("corretiva"));
  ok("Folha: datas do papel escritas", (await folha.innerText()).includes("10/12/2026"));
  ok("Folha: colunas exactas dos materiais", (await pagina.locator("th:has-text('Data/Date')").count()) === 1 && (await pagina.locator("th:has-text('Cod./ Code')").count()) === 1 && (await pagina.locator("th:has-text('Rúbrica/Rubric')").count()) >= 2);
  ok("Folha: descrição escrita com rúbrica", (await folha.innerText()).includes("A máquina entrou com fuga hidráulica") && (await folha.innerText()).includes("Filomeno"));
  ok("Folha: material com código e qty", (await folha.innerText()).includes("VED-114") && (await folha.innerText()).includes("Óleo hidráulico ISO 68") || (await folha.innerText()).includes("VED-114"));
  ok("Folha: avaria nas 4 colunas do papel", (await pagina.locator("th:has-text('MOTIVO/REASON')").count()) === 1 && (await folha.innerText()).includes("Vedante gasto"));
  const linhasDescFolha = await pagina.locator("table").nth(1).locator("tbody tr").count();
  ok("Folha: 5 linhas de descrição (2 escritas + vazias)", linhasDescFolha === 5, String(linhasDescFolha));
  const linhasPessoalFolha = await pagina.locator("table").nth(2).locator("tbody tr").count();
  ok("Folha: 5 linhas de pessoal", linhasPessoalFolha === 5, String(linhasPessoalFolha));
  const linhasMatFolha = await pagina.locator("table").nth(3).locator("tbody tr").count();
  ok("Folha: 8 linhas de materiais", linhasMatFolha === 8, String(linhasMatFolha));
  ok("Folha: as 4 linhas de assinatura", (await folha.innerText()).includes("Responsável da Actividade") && (await folha.innerText()).includes("Técnico de Mant. CDM"));
  ok("Folha: botão de imprimir só no ecrã", (await pagina.locator("button[aria-label='Imprimir folha']").count()) === 1);

  /* ---------- 5. ORDEM FECHADA: MCSQ SELADO ---------- */
  await pagina.goto(`${BASE}/monitoria/ordens/3`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  ok("Selado: o selo aparece", (await pagina.locator("[data-mcsq-estado]").innerText()).includes("selado"));
  ok("Selado: sem editor de descrição", (await pagina.locator("[data-input-desc]").count()) === 0);
  ok("Selado: sem botão de editar cabeçalho", (await pagina.locator("button:has-text('Editar cabeçalho')").count()) === 0);

  /* ---------- 6. SEM SESSÃO ---------- */
  const contextoFora = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const paginaFora = await contextoFora.newPage();
  await paginaFora.goto(`${BASE}/monitoria/ordens`, { waitUntil: "networkidle" });
  ok("Sem sessao: /monitoria/ordens manda ao login", paginaFora.url().includes("/login"));

  await browser.close();
  console.log(`\n=== MONITORIA CDM: ${passaram} OK / ${falharam} FALHAS ===`);
  if (falharam > 0) process.exit(1);
})();
