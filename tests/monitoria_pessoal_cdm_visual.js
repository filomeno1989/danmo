/**
 * Teste visual da FASE 3B da Monitoria CdM: o Pessoal CdM (o cadastre).
 *
 * Cobre: o menu com a página nova, o cadastre (a linha nova com nome,
 * cargo com o datalist dos níveis, caracha, área e contacto com POST
 * capturado, a tabela, a pesquisa, arquivar/activar), a edição no
 * modal e o PREENCHIMENTO AUTOMÁTICO no diário de pessoal do MCSQ:
 * escolher um nome do cadastre traz a caracha e a empresa "Cornelder"
 * postas sozinhas.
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

let PESSOAL = [
  {
    id: 1,
    nome: "Carlos Muita",
    cargo: "Superintendente de Manutenção",
    caracha: "CDM-0007",
    area: "Manutenção",
    contacto: "cmuita@cornelder.co.mz",
    active: true
  },
  {
    id: 2,
    nome: "Ana Chissano",
    cargo: "Técnico de Manutenção",
    caracha: "CDM-0042",
    area: "Manutenção",
    contacto: null,
    active: true
  },
  {
    id: 3,
    nome: "Jorge Bila",
    cargo: "Estagiário",
    caracha: "CDM-0100",
    area: "Operações",
    contacto: null,
    active: false
  }
];

let postsPessoal = [];

/* ============ arranque ============ */

(async () => {
  const browser = await chromium.launch();
  const contexto = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await contexto.addCookies([{ name: "dss_token", value: "estrutura", url: BASE }]);

  await contexto.route("**/api/monitoria/pessoal-cdm*", (rota) => {
    if (rota.request().method() === "GET") {
      return rota.fulfill({ json: { ok: true, pessoal: PESSOAL } });
    }
    const corpo = rota.request().postDataJSON();
    postsPessoal.push(corpo);
    if (corpo.action === "add") {
      PESSOAL = [
        ...PESSOAL,
        {
          id: 99,
          nome: corpo.nome,
          cargo: corpo.cargo,
          caracha: corpo.caracha || null,
          area: corpo.area || null,
          contacto: corpo.contacto || null,
          active: true
        }
      ];
    }
    if (corpo.action === "edit") {
      PESSOAL = PESSOAL.map((p) =>
        p.id === Number(corpo.id)
          ? { ...p, nome: corpo.nome, cargo: corpo.cargo, caracha: corpo.caracha || null, area: corpo.area || null, contacto: corpo.contacto || null }
          : p
      );
    }
    if (corpo.action === "arquivar" || corpo.action === "activar") {
      PESSOAL = PESSOAL.map((p) => (p.id === Number(corpo.id) ? { ...p, active: corpo.action === "activar" } : p));
    }
    return rota.fulfill({ json: { ok: true } });
  });

  const ORDEM = {
    id: 1,
    n_maquina: "ES-100",
    equipamento: "Espalhador anual",
    tipo_os: "corretiva",
    turno: "07/17",
    data_abertura: "2026-12-10",
    estado: "aguarda_obra",
    estado_desde: "2026-12-14T08:00:00Z",
    n_obra_cdm: null
  };

  await contexto.route("**/api/monitoria/mcsq*", (rota) => {
    if (rota.request().method() === "GET") {
      return rota.fulfill({
        json: {
          ok: true,
          ordem: ORDEM,
          mcsq: { id: 11, ordem_id: 1, estado: "entregue" },
          descricoes: [],
          pessoal: [],
          materiais: [],
          avarias: [],
          historico: [],
          aprovacoes: [],
          equipamentos: [],
          sugestoes: {
            materiaisDescricao: [],
            materiaisCodigo: [],
            /* O aprendizado local (vazio) + o cadastre do pessoal da CdM:
               a empresa "Cornelder" e a caracha vêm da base. */
            pessoal: [
              { nome: "Carlos Muita", caracha: "CDM-0007", empresa: "Cornelder" },
              { nome: "Ana Chissano", caracha: "CDM-0042", empresa: "Cornelder" }
            ]
          }
        }
      });
    }
    return rota.fulfill({ json: { ok: true } });
  });

  await contexto.route("**/api/monitoria/ordens*", (rota) =>
    rota.fulfill({
      json: { ok: true, ordens: [ORDEM], equipamentos: [], colaboradores: [], mcsqEstados: [], sugestoes: { pessoal: [] } }
    })
  );

  const pagina = await contexto.newPage();

  /* ---------- 1. O MENU E O CADASTRE ---------- */
  await pagina.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await pagina.locator("button[title='Monitoria CdM']").click();
  await pagina.waitForTimeout(400);
  ok("Menu: Pessoal CdM linkado", (await pagina.locator("a[href='/monitoria/pessoal-cdm']").count()) === 1);

  await pagina.goto(`${BASE}/monitoria/pessoal-cdm`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  ok("Cadastro: título", (await pagina.locator("h1:has-text('Monitoria CdM - Pessoal CdM')").count()) > 0);
  ok("Cadastro: subtitulo com 2 activos", (await pagina.getByText("2 pessoas activas no cadastre da Cornelder").count()) > 0);
  ok("Cadastro: 3 linhas na tabela", (await pagina.locator("[data-tabela-pessoal] tbody tr").count()) === 3);
  ok("Cadastro: linha arquivada com etiqueta", (await pagina.locator("[data-linha-pessoal='3']").innerText()).includes("arquivado"));
  ok("Cadastro: datalist dos cargos tem Estagiário e Superintendente", (await pagina.locator("datalist#cargos-cdm option[value='Estagiário']").count()) === 1 && (await pagina.locator("datalist#cargos-cdm option[value='Superintendente de Manutenção']").count()) === 1);

  /* ---------- 2. A LINHA NOVA (POST capturado) ---------- */
  await pagina.locator("[data-nova-nome]").fill("Salomão Macuácua");
  await pagina.locator("[data-nova-cargo]").fill("Coordenador");
  await pagina.locator("[data-nova-caracha]").fill("CDM-0155");
  await pagina.locator("[data-nova-area]").fill("Operações");
  await pagina.locator("[data-nova-contacto]").fill("smacuacua@cornelder.co.mz");
  await pagina.locator("[data-btn-add-pessoal]").click();
  await pagina.waitForTimeout(500);
  const add = postsPessoal.filter((p) => p.action === "add")[0];
  ok("Cadastro: POST add com nome, cargo, caracha e área", Boolean(add) && add.nome === "Salomão Macuácua" && add.cargo === "Coordenador" && add.caracha === "CDM-0155" && add.area === "Operações");
  ok("Cadastro: a 4ª linha aparece", (await pagina.locator("[data-tabela-pessoal] tbody tr").count()) === 4 && (await pagina.locator("[data-tabela-pessoal]").innerText()).includes("Salomão Macuácua"));

  /* ---------- 3. A PESQUISA ---------- */
  await pagina.getByLabel("Pesquisar pessoal da CdM").fill("chissano");
  await pagina.waitForTimeout(300);
  ok("Cadastro: pesquisa sem acentos acha a Ana", (await pagina.locator("[data-tabela-pessoal] tbody tr").count()) === 1 && (await pagina.locator("[data-tabela-pessoal]").innerText()).includes("Ana Chissano"));
  await pagina.getByLabel("Pesquisar pessoal da CdM").fill("");
  await pagina.waitForTimeout(300);

  /* ---------- 4. ARQUIVAR E ACTIVAR ---------- */
  await pagina.locator("[data-btn-arquivar='2']").click();
  await pagina.waitForTimeout(500);
  const arq = postsPessoal.filter((p) => p.action === "arquivar")[0];
  ok("Cadastro: POST arquivar da linha 2", Boolean(arq) && arq.id === 2);
  ok("Cadastro: a Ana fica arquivada", (await pagina.locator("[data-linha-pessoal='2']").innerText()).includes("arquivado"));
  await pagina.locator("[data-btn-activar='2']").click();
  await pagina.waitForTimeout(500);
  ok("Cadastro: a Ana volta a activo", (await pagina.locator("[data-linha-pessoal='2']").innerText()).includes("activo"));

  /* ---------- 5. A EDIÇÃO NO MODAL ---------- */
  await pagina.locator("[data-btn-editar='1']").click();
  await pagina.waitForTimeout(300);
  await pagina.locator("[data-editar-cargo]").fill("Chefe de Manutenção");
  await pagina.locator("[data-btn-gravar-editar]").click();
  await pagina.waitForTimeout(500);
  const edit = postsPessoal.filter((p) => p.action === "edit")[0];
  ok("Cadastro: POST edit com o cargo corrigido", Boolean(edit) && edit.id === 1 && edit.cargo === "Chefe de Manutenção");
  ok("Cadastro: a linha mostra o cargo novo", (await pagina.locator("[data-linha-pessoal='1']").innerText()).includes("Chefe de Manutenção"));
  await pagina.screenshot({ path: "tests/pessoal-cdm.png", fullPage: true });

  /* ---------- 6. O PREENCHIMENTO AUTOMÁTICO NO MCSQ ---------- */
  await pagina.goto(`${BASE}/monitoria/ordens/1`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  const nomeInput = pagina.getByLabel("Nome do colaborador");
  await nomeInput.fill("Carlos Muita");
  await pagina.waitForTimeout(300);
  const carachaVal = await pagina.getByLabel("Caracha", { exact: true }).inputValue();
  const empresaVal = await pagina.getByLabel("Empresa", { exact: true }).inputValue();
  ok("MCSQ: escolher o nome traz a caracha do cadastre", carachaVal === "CDM-0007", carachaVal);
  ok("MCSQ: a empresa 'Cornelder' posta sozinha", empresaVal === "Cornelder", empresaVal);
  const opcoes = await pagina.locator("datalist#sugestoes-pessoal option").count();
  ok("MCSQ: o datalist do pessoal traz o pessoal da CdM", opcoes === 2);

  /* ---------- 7. SEM SESSÃO ---------- */
  await contexto.clearCookies();
  await pagina.goto(`${BASE}/monitoria/pessoal-cdm`, { waitUntil: "networkidle" });
  ok("Sem sessao: /monitoria/pessoal-cdm manda ao login", pagina.url().includes("/login"), pagina.url());

  /* ---------- resumo ---------- */
  await browser.close();
  console.log(`\n=== PESSOAL CDM: ${passaram} OK / ${falharam} FALHAS ===`);
  process.exit(falharam ? 1 : 0);
})().catch((e) => {
  console.error("ERRO NO TESTE:", e);
  process.exit(1);
});
