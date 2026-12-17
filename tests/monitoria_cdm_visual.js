/**
 * Teste visual da FASE 3 da Monitoria CdM: as aprovações da CdM.
 *
 * Cobre: o visor /monitoria/cdm (chips de decisão com contagens, a
 * tabela com o estado do MCSQ de cada ordem e o link para decidir), a
 * barra de decisão na página do MCSQ (aprovar; rejeitar exige a nota,
 * o botão nasce bloqueado sem ela), a timeline imutável das decisões,
 * a re-entrega da Danmo depois de uma rejeição (POST capturado) e o
 * bloqueio sem sessão.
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
    estado: "aguarda_obra",
    estado_desde: "2026-12-14T08:00:00Z",
    n_obra_cdm: null,
    descricao: "Fuga hidráulica no cilindro de levante",
    os_oficina_id: 88
  },
  {
    id: 2,
    n_maquina: "CV-310",
    equipamento: "Compactoro vibratório",
    tipo_os: "preventiva",
    turno: "07/17",
    data_abertura: "2026-12-08",
    estado: "com_obra",
    estado_desde: "2026-12-13T10:00:00Z",
    n_obra_cdm: "OB-2026-001",
    descricao: "Revisão dos 500 horas",
    os_oficina_id: null
  },
  {
    id: 3,
    n_maquina: "TL-450",
    equipamento: "Tractor leve",
    tipo_os: "corretiva",
    turno: "19/07",
    data_abertura: "2026-12-11",
    estado: "aguarda_obra",
    estado_desde: "2026-12-15T14:00:00Z",
    n_obra_cdm: null,
    descricao: "Sistema eléctrico com falhas intermitentes",
    os_oficina_id: null
  },
  {
    id: 4,
    n_maquina: "OS-700",
    equipamento: "Ósmose reversa",
    tipo_os: "preventiva",
    turno: "07/17",
    data_abertura: "2026-12-16",
    estado: "recebida",
    estado_desde: "2026-12-16T09:00:00Z",
    n_obra_cdm: null,
    descricao: "Revisão anual dos filtros",
    os_oficina_id: null
  }
];

const MCSQ_POR_ORDEM = {
  1: { id: 11, ordem_id: 1, estado: "entregue" },
  2: { id: 22, ordem_id: 2, estado: "aprovada" },
  3: { id: 33, ordem_id: 3, estado: "rejeitada" }
};

const APROVACOES = [
  {
    id: 1,
    ordem_id: 2,
    mcsq_id: 22,
    decisao: "entregue",
    nota: null,
    autor: "Filomeno",
    cargo: "Técnico DTEC",
    criado_em: "2026-12-12T09:00:00Z"
  },
  {
    id: 2,
    ordem_id: 2,
    mcsq_id: 22,
    decisao: "aprovada",
    nota: null,
    autor: "Carlos Muita (CdM)",
    cargo: "Superintendente de Manutenção",
    criado_em: "2026-12-13T08:30:00Z"
  },
  {
    id: 3,
    ordem_id: 3,
    mcsq_id: 33,
    decisao: "entregue",
    nota: null,
    autor: "Filomeno",
    cargo: "Técnico DTEC",
    criado_em: "2026-12-15T15:00:00Z"
  },
  {
    id: 4,
    ordem_id: 3,
    mcsq_id: 33,
    decisao: "rejeitada",
    nota: "Falta a linha 3 do pessoal: a caracha não bate certo.",
    autor: "Carlos Muita (CdM)",
    cargo: "Superintendente de Manutenção",
    criado_em: "2026-12-15T16:20:00Z"
  },
  {
    id: 5,
    ordem_id: 1,
    mcsq_id: 11,
    decisao: "entregue",
    nota: null,
    autor: "Filomeno",
    cargo: "Técnico DTEC",
    criado_em: "2026-12-14T08:00:00Z"
  }
];

const DESCRICOES = [
  { id: 1, mcsq_id: 11, ordem_id: 1, linha: 1, descricao: "Fuga hidráulica no cilindro de levante", rubrica: "FM" }
];

let postsMcsq = [];

/* ============ arranque ============ */

(async () => {
  const browser = await chromium.launch();
  const contexto = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await contexto.addCookies([{ name: "dss_token", value: "estrutura", url: BASE }]);

  await contexto.route("**/api/monitoria/ordens*", (rota) => {
    if (rota.request().method() === "GET") {
      return rota.fulfill({
        json: {
          ok: true,
          ordens: ORDENS,
          equipamentos: [],
          colaboradores: [],
          mcsqEstados: [
            { ordem_id: 1, estado: "entregue" },
            { ordem_id: 2, estado: "aprovada" },
            { ordem_id: 3, estado: "rejeitada" },
            { ordem_id: 4, estado: "rascunho" }
          ],
          sugestoes: { pessoal: [] }
        }
      });
    }
    return rota.fulfill({ json: { ok: true } });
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
          mcsq: ordem ? MCSQ_POR_ORDEM[ordem.id] : null,
          descricoes: ordem && ordem.id === 1 ? DESCRICOES : [],
          pessoal: [],
          materiais: [],
          avarias: [],
          historico: [],
          aprovacoes: APROVACOES.filter((a) => a.ordem_id === idQ),
          equipamentos: [],
          sugestoes: { materiaisDescricao: [], materiaisCodigo: [], pessoal: [] }
        }
      });
    }
    const corpo = rota.request().postDataJSON();
    postsMcsq.push(corpo);
    return rota.fulfill({ json: { ok: true } });
  });

  const pagina = await contexto.newPage();

  /* ---------- 1. O MENU E O VISOR DA CDM ---------- */
  await pagina.goto(`${BASE}/`, { waitUntil: "networkidle" });
  const menuMon = pagina.locator("button[title='Monitoria CdM']");
  await menuMon.click();
  await pagina.waitForTimeout(400);
  ok("Menu: sub-pagina Aprovações CdM linkada", (await pagina.locator("a[href='/monitoria/cdm']").count()) === 1);

  await pagina.goto(`${BASE}/monitoria/cdm`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  ok("Visor: título das aprovações", (await pagina.locator("h1:has-text('Monitoria CdM - Aprovações')").count()) > 0);
  ok("Visor: 5 chips de decisão", (await pagina.locator("[data-chip-cdm]").count()) === 5);
  ok("Visor: 1 à espera de decisão", (await pagina.locator("[data-chip-cdm='espera']").innerText()).includes("1"));
  ok("Visor: 1 aprovado", (await pagina.locator("[data-chip-cdm='aprovados']").innerText()).includes("1"));
  ok("Visor: 1 rejeitado", (await pagina.locator("[data-chip-cdm='rejeitados']").innerText()).includes("1"));
  ok("Visor: 1 rascunho da Danmo", (await pagina.locator("[data-chip-cdm='rascunhos']").innerText()).includes("1"));
  ok("Visor: tabela só com a ES-100 à espera", (await pagina.locator("[data-tabela-cdm] tbody tr").count()) === 1 && (await pagina.locator("[data-tabela-cdm]").innerText()).includes("ES-100"));
  ok("Visor: chip do MCSQ entregue na linha", (await pagina.locator("[data-tabela-cdm]").innerText()).includes("MCSQ entregue à CdM"));
  ok("Visor: link 'Abrir e decidir' para a ficha", (await pagina.locator("a[data-link-cdm-mcsq='1']:has-text('Abrir e decidir')").count()) === 1);

  await pagina.locator("[data-chip-cdm='aprovados']").click();
  await pagina.waitForTimeout(300);
  ok("Visor: filtro Aprovados mostra a CV-310 com 'Abrir o MCSQ'", (await pagina.locator("[data-tabela-cdm] tbody tr").count()) === 1 && (await pagina.locator("[data-tabela-cdm]").innerText()).includes("CV-310") && (await pagina.locator("a[data-link-cdm-mcsq='2']:has-text('Abrir o MCSQ')").count()) === 1);
  await pagina.locator("[data-chip-cdm='rejeitados']").click();
  await pagina.waitForTimeout(300);
  ok("Visor: filtro Rejeitados mostra a TL-450", (await pagina.locator("[data-tabela-cdm] tbody tr").count()) === 1 && (await pagina.locator("[data-tabela-cdm]").innerText()).includes("TL-450"));
  await pagina.locator("[data-chip-cdm='rascunhos']").click();
  await pagina.waitForTimeout(300);
  ok("Visor: filtro Rascunhos mostra a OS-700 (as ordens ainda não entregues)", (await pagina.locator("[data-tabela-cdm] tbody tr").count()) === 1 && (await pagina.locator("[data-tabela-cdm]").innerText()).includes("OS-700"));
  await pagina.locator("[data-chip-cdm='todos']").click();
  await pagina.waitForTimeout(300);
  ok("Visor: Todas as ordens mostra as 4", (await pagina.locator("[data-tabela-cdm] tbody tr").count()) === 4);
  await pagina.screenshot({ path: "tests/cdm-visor.png", fullPage: true });

  /* ---------- 2. A BARRA DE DECISÃO NA ORDEM 1 (entregue) ---------- */
  await pagina.goto(`${BASE}/monitoria/ordens/1`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  ok("MCSQ: secção das decisões da CdM", (await pagina.locator("[data-mcsq-aprovacoes]").count()) === 1);
  ok("MCSQ: chip do estado entregue", (await pagina.locator("[data-mcsq-aprovacoes]").count()) === 1 && (await pagina.getByText("MCSQ entregue à CdM").count()) > 0);
  ok("MCSQ: botão Aprovar à espera", (await pagina.locator("[data-btn-aprovar]").count()) === 1);
  ok("MCSQ: Rejeitar nasce bloqueado sem nota", (await pagina.locator("[data-btn-rejeitar]").isDisabled()) === true);
  await pagina.getByLabel("Nota da decisão").fill("Verificado na oficina, sem falta.");
  ok("MCSQ: Rejeitar desbloqueia com nota", (await pagina.locator("[data-btn-rejeitar]").isEnabled()) === true);
  await pagina.locator("[data-btn-rejeitar]").click();
  await pagina.waitForTimeout(500);
  const rejeit = postsMcsq.filter((p) => p.action === "rejeitada")[0];
  ok("MCSQ: POST rejeitada com a nota e a ordem", Boolean(rejeit) && rejeit.ordem_id === 1 && rejeit.nota === "Verificado na oficina, sem falta.");
  await pagina.getByLabel("Nota da decisão").fill("Tudo conforme o papel.");
  await pagina.locator("[data-btn-aprovar]").click();
  await pagina.waitForTimeout(500);
  const aprov = postsMcsq.filter((p) => p.action === "aprovada")[0];
  ok("MCSQ: POST aprovada com a nota e a ordem", Boolean(aprov) && aprov.ordem_id === 1 && aprov.nota === "Tudo conforme o papel.");
  ok("MCSQ: timeline mostra a entrega com o autor", (await pagina.locator("[data-mcsq-aprovacoes]").innerText()).includes("entregue à CdM") && (await pagina.locator("[data-mcsq-aprovacoes]").innerText()).includes("Filomeno"));

  /* ---------- 3. A ORDEM 2 (aprovada) ---------- */
  await pagina.goto(`${BASE}/monitoria/ordens/2`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  ok("MCSQ aprovado: sem barra de decisão", (await pagina.locator("[data-btn-aprovar]").count()) === 0);
  ok("MCSQ aprovado: chip no topo", (await pagina.getByText("MCSQ aprovado").count()) > 0);
  ok("MCSQ aprovado: timeline com a decisão da CdM e o cargo de quem decidiu", (await pagina.locator("[data-mcsq-aprovacoes]").innerText()).includes("APROVADO pela CdM") && (await pagina.locator("[data-mcsq-aprovacoes]").innerText()).includes("Carlos Muita (CdM)") && (await pagina.locator("[data-mcsq-aprovacoes]").innerText()).includes("Superintendente de Manutenção"));

  /* ---------- 4. A ORDEM 3 (rejeitada: a Danmo re-entrega) ---------- */
  await pagina.goto(`${BASE}/monitoria/ordens/3`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  ok("MCSQ rejeitado: sem barra de decisão", (await pagina.locator("[data-btn-aprovar]").count()) === 0);
  ok("MCSQ rejeitado: timeline com a nota da rejeição", (await pagina.locator("[data-mcsq-aprovacoes]").innerText()).includes("REJEITADO pela CdM") && (await pagina.locator("[data-mcsq-aprovacoes]").innerText()).includes("a caracha não bate certo"));
  ok("MCSQ rejeitado: botão de voltar a entregar", (await pagina.locator("[data-btn-reentregar]").count()) === 1);
  await pagina.locator("[data-btn-reentregar]").click();
  await pagina.waitForTimeout(500);
  const reent = postsMcsq.filter((p) => p.action === "entregar")[0];
  ok("MCSQ rejeitado: POST entregar com a ordem", Boolean(reent) && reent.ordem_id === 3);
  await pagina.screenshot({ path: "tests/cdm-mcsq-decisoes.png", fullPage: true });

  /* ---------- 5. SEM SESSÃO ---------- */
  await contexto.clearCookies();
  await pagina.goto(`${BASE}/monitoria/cdm`, { waitUntil: "networkidle" });
  ok("Sem sessao: /monitoria/cdm manda ao login", pagina.url().includes("/login"), pagina.url());

  /* ---------- resumo ---------- */
  await browser.close();
  console.log(`\n=== APROVACOES CDM: ${passaram} OK / ${falharam} FALHAS ===`);
  process.exit(falharam ? 1 : 0);
})().catch((e) => {
  console.error("ERRO NO TESTE:", e);
  process.exit(1);
});
