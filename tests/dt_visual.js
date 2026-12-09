/**
 * Teste visual do DEPARTAMENTO TÉCNICO (Diário de Bordo de Viaturas).
 *
 * Cobre: o menu com o módulo novo (o fantasma "Gestão & Registos"
 * saiu), o Painel (KPIs, gráfico dos 12 meses, destaques, tabela por
 * viatura e o aviso do odómetro para trás), o Diário (folha do mês com
 * em curso/odómetro para trás, criação, edição, confirmação do
 * odómetro e apagar), Viaturas (criar, duplicado, desactivar), a folha
 * fiel em /imprimir/dt-diario e o bloqueio sem sessão.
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

const VIATURAS = [
  {
    id: 1,
    marca_modelo: "Toyota Hilux",
    matricula: "AO-33-LSD",
    condutor_habitual: "Jones Gordo",
    active: true,
    criado_em: "2026-09-01T08:00:00Z"
  },
  { id: 2, marca_modelo: "Nissan NP200", matricula: "AQ-45-SDA", condutor_habitual: null, active: true, criado_em: "2026-09-02T08:00:00Z" },
  { id: 3, marca_modelo: "Isuzu NPR", matricula: "AR-77-MOZ", condutor_habitual: null, active: false, criado_em: "2026-07-15T08:00:00Z" }
];

const VIAGENS = [
  { id: 11, viatura_id: 1, data: "2026-10-03", hora_saida: "08:29", km_saida: 31522, objetivo: "Trabalho na obra", local_saida: "Porto", hora_chegada: "10:36", local_chegada: "Porto", km_chegada: 31550, litros: null, valor_abastecimento: null, condutor: "Jones Gordo" },
  { id: 12, viatura_id: 1, data: "2026-10-10", hora_saida: "06:00", km_saida: 31550, objetivo: "Abastecimento na Kwan 4x", local_saida: "Porto", hora_chegada: "07:15", local_chegada: "Kwan 4x", km_chegada: 31590, litros: 40, valor_abastecimento: 2900, condutor: "Jones Gordo" },
  { id: 13, viatura_id: 1, data: "2026-10-15", hora_saida: "07:25", km_saida: 31590, objetivo: "Entrega de papeles a Manica", local_saida: "Beira", hora_chegada: null, local_chegada: null, km_chegada: null, litros: null, valor_abastecimento: null, condutor: "José Timóteo" },
  { id: 14, viatura_id: 1, data: "2026-10-20", hora_saida: "10:05", km_saida: 31620, objetivo: "Buscar os cabos no Armazém", local_saida: "Porto", hora_chegada: "11:40", local_chegada: "Porto", km_chegada: 31600, litros: null, valor_abastecimento: null, condutor: "Jones Gordo" },
  { id: 15, viatura_id: 1, data: "2026-09-12", hora_saida: "09:00", km_saida: 31400, objetivo: "Busca de correio", local_saida: "Porto", hora_chegada: "09:40", local_chegada: "Porto", km_chegada: 31494, litros: null, valor_abastecimento: null, condutor: "Jones Gordo" },
  { id: 21, viatura_id: 2, data: "2026-10-08", hora_saida: "07:00", km_saida: 1000, objetivo: "Entrega de ferramentas na obra", local_saida: "Munhava", hora_chegada: "08:10", local_chegada: "Porto", km_chegada: 1250, litros: null, valor_abastecimento: null, condutor: "Nelsinho da Rocha" },
  { id: 22, viatura_id: 2, data: "2026-09-05", hora_saida: "08:00", km_saida: 800, objetivo: "Levar os cabos ao técnico", local_saida: "Munhava", hora_chegada: "09:20", local_chegada: "Porto", km_chegada: 1000, litros: null, valor_abastecimento: null, condutor: "Nelsinho da Rocha" },
  { id: 31, viatura_id: 3, data: "2026-08-10", hora_saida: "06:30", km_saida: 5000, objetivo: "Material para a oficina", local_saida: "Dondo", hora_chegada: "09:00", local_chegada: "Beira", km_chegada: 5200, litros: null, valor_abastecimento: null, condutor: "Chunga Milorde" }
];

/* O painel do ano 2026 (o servidor agregaria com os mesmos helpers):
   812 km, 8 viagens, 40 l, 2 900 MTn, 1 odómetro para trás. */
const PAINEL = {
  ok: true,
  ano: 2026,
  porMes: Array.from({ length: 12 }, (_, i) => {
    const base = [
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [1, 200, 0, 0, 0], // Agosto
      [2, 294, 0, 0, 0], // Setembro
      [5, 318, 40, 2900, 1], // Outubro
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0]
    ][i];
    return { mes: i + 1, viagens: base[0], km: base[1], litros: base[2], custo: base[3], abastecimentos: base[4] };
  }),
  porViatura: [
    { id: 2, nome: "Nissan NP200", matricula: "AQ-45-SDA", active: true, viagens: 2, km: 450, litros: 0, custo: 0 },
    { id: 3, nome: "Isuzu NPR", matricula: "AR-77-MOZ", active: false, viagens: 1, km: 200, litros: 0, custo: 0 },
    { id: 1, nome: "Toyota Hilux", matricula: "AO-33-LSD", active: true, viagens: 5, km: 162, litros: 40, custo: 2900 }
  ],
  totais: { viagens: 8, km: 812, litros: 40, custo: 2900, abastecimentos: 1 },
  custoLitro: 72.5,
  odometroInvalido: 1
};

let postsDiario = [];
let postsViaturas = [];

/* ============ arranque ============ */

(async () => {
  const browser = await chromium.launch();
  const contexto = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await contexto.addCookies([{ name: "dss_token", value: "estrutura", url: BASE }]);

  await contexto.route("**/api/dt/painel*", (rota) => {
    return rota.fulfill({ json: PAINEL });
  });

  await contexto.route("**/api/dt/diario*", (rota) => {
    if (rota.request().method() === "GET") {
      const u = new URL(rota.request().url());
      const ano = Number(u.searchParams.get("ano") || 2026);
      const mes = u.searchParams.get("mes") ? Number(u.searchParams.get("mes")) : null;
      const vid = u.searchParams.get("viatura_id") ? Number(u.searchParams.get("viatura_id")) : null;
      let viagens = VIAGENS.filter((v) => String(v.data).slice(0, 4) === String(ano));
      if (vid) viagens = viagens.filter((v) => v.viatura_id === vid);
      if (mes) viagens = viagens.filter((v) => Number(String(v.data).slice(5, 7)) === mes);
      viagens = [...viagens].sort((a, b) => a.data.localeCompare(b.data) || a.hora_saida.localeCompare(b.hora_saida || ""));
      return rota.fulfill({ json: { ok: true, ano, mes, viaturas: VIATURAS, viagens } });
    }
    const corpo = rota.request().postDataJSON();
    postsDiario.push(corpo);
    if (corpo.action === "criar" || corpo.action === "editar") {
      if (
        corpo.km_chegada !== null &&
        corpo.km_chegada !== "" &&
        Number(corpo.km_chegada) < Number(corpo.km_saida) &&
        corpo.aceita_odometro !== true
      ) {
        return rota.fulfill({
          status: 409,
          json: {
            ok: false,
            precisaConfirmacao: true,
            erro: "O odómetro andou para trás nesta viagem (chegada < saída). Gravar na mesma?"
          }
        });
      }
      return rota.fulfill({ json: { ok: true, viagem: { id: corpo.id || 99, ...corpo } } });
    }
    return rota.fulfill({ json: { ok: true } });
  });

  await contexto.route("**/api/dt/viaturas*", (rota) => {
    if (rota.request().method() === "GET") {
      return rota.fulfill({ json: { ok: true, viaturas: VIATURAS } });
    }
    const corpo = rota.request().postDataJSON();
    postsViaturas.push(corpo);
    if (corpo.action === "criar") {
      return rota.fulfill({
        json: {
          ok: true,
          viatura: { id: 99, marca_modelo: corpo.marca_modelo, matricula: corpo.matricula, condutor_habitual: corpo.condutor_habitual || null, active: true }
        }
      });
    }
    return rota.fulfill({ json: { ok: true, viatura: null } });
  });

  const pagina = await contexto.newPage();
  pagina.on("dialog", (d) => d.accept());

  /* ---------- 1. MENU ---------- */
  await pagina.goto(`${BASE}/`, { waitUntil: "networkidle" });
  const menuDT = pagina.locator("button[title='Departamento Técnico']");
  ok("Menu mostra o modulo Departamento Técnico", (await menuDT.count()) > 0);
  ok("O fantasma Gestão & Registos saiu do menu", (await pagina.locator("text=Gestão & Registos").count()) === 0);
  await menuDT.click();
  await pagina.waitForTimeout(400);
  ok("Sub-paginas do DT no menu", (await pagina.locator("a[href='/dt']").count()) > 0);
  for (const s of ["diario", "viaturas"]) {
    ok(`Sub-pagina ${s} linkada no menu`, (await pagina.locator(`a[href='/dt/${s}']`).count()) > 0);
  }

  /* ---------- 2. PAINEL ---------- */
  await pagina.goto(`${BASE}/dt`, { waitUntil: "networkidle" });
  ok("Painel: cabecalho do DT", (await pagina.locator("h1:has-text('Departamento Técnico')").count()) > 0);
  ok("Painel: KPI km do ano 812", (await pagina.locator("text=/812/").count()) > 0);
  ok("Painel: KPI combustivel 40 l", (await pagina.locator("text=40 l").count()) > 0);
  ok("Painel: KPI custo 2 900,00 MTn", (await pagina.locator("text=2 900,00 MTn").count()) > 0);
  ok("Painel: custo por litro 72,5 na nota", (await pagina.locator("text=72,5 MTn por litro em média").count()) > 0);
  ok("Painel: aviso de odómetro para trás", (await pagina.locator("[data-odometro-aviso]").count()) === 1);
  ok("Painel: 12 barras do gráfico", (await pagina.locator("[data-mes-barra]").count()) === 12);
  ok("Painel: barra de Outubro desenhada", (await pagina.locator("[data-mes-barra='10']").count()) === 1);
  ok("Painel: destaque da viatura dominante 55%", (await pagina.locator("text=Nissan NP200 (AQ-45-SDA) concentrou 55% dos km do período.").count()) > 0);
  ok("Painel: destaque do mês mais rodado", (await pagina.locator("text=Outubro foi o mês mais rodado: 318 km.").count()) > 0);
  ok("Painel: 3 viaturas na tabela", (await pagina.locator("[data-tabela-viaturas] tbody tr").count()) === 3);
  ok("Painel: Toyota Hilux com os seus 162 km", (await pagina.locator("td:has-text('Toyota Hilux')").count()) > 0 && (await pagina.locator("[data-tabela-viaturas]").innerText()).includes("162"));
  ok("Painel: Isuzu inactiva marcada", (await pagina.locator("[data-tabela-viaturas]").innerText()).includes("inactiva"));

  /* ---------- 3. DIÁRIO ---------- */
  await pagina.goto(`${BASE}/dt/diario`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(600);
  ok("Diário: cabecalho com a viatura", (await pagina.locator("h1:has-text('Diário de Bordo')").count()) > 0);
  ok("Diário: viatura automática é a Hilux", (await pagina.locator("select[aria-label='Viatura']").inputValue()) === "1");
  // a folha abre no mês corrente (Dezembro); os fixtures vivem em Outubro
  await pagina.selectOption("select[aria-label='Mês']", "10");
  await pagina.waitForTimeout(400);
  ok("Diário: 4 viagens em Outubro", (await pagina.locator("[data-diario-tabela] tr[data-linha-viagem]").count()) === 4);
  ok("Diário: km feito da primeira viagem 28", (await pagina.locator("tr[data-linha-viagem='11']").innerText()).includes("28"));
  ok("Diário: abastecimento junto na linha (40 l · 2 900,00 MTn)", (await pagina.locator("tr[data-linha-viagem='12']").innerText()).includes("40 l") && (await pagina.locator("tr[data-linha-viagem='12']").innerText()).includes("2 900,00 MTn"));
  ok("Diário: viagem aberta marcada em curso", (await pagina.locator("tr[data-linha-viagem='13']").innerText()).includes("em curso"));
  ok("Diário: odómetro para trás apanhado", (await pagina.locator("tr[data-linha-viagem='14']").innerText()).includes("odómetro para trás"));
  ok("Diário: KPI km do mês 68", (await pagina.locator("[data-kpi-km]").innerText()).includes("68"));
  ok("Diário: comparação com Setembro -28%", (await pagina.locator("text=face a Setembro").count()) > 0 && (await pagina.locator("text=-28%").count()) > 0);

  // 3a. criar viagem normal
  await pagina.locator("[data-btn-nova-viagem]").click();
  await pagina.waitForTimeout(300);
  ok("Diário: modal de nova viagem abre", (await pagina.locator("[data-modal-viagem]").count()) === 1);
  await pagina.getByLabel("Data").fill("2026-10-25");
  await pagina.getByLabel("Hora de saída").fill("09:00");
  await pagina.getByLabel("Km de saída").fill("31600");
  await pagina.getByLabel("Objetivo de saída").fill("Busca de correio");
  await pagina.getByLabel("Local de saída").fill("Porto");
  await pagina.getByLabel("Hora de chegada").fill("10:00");
  await pagina.getByLabel("Local de chegada").fill("Porto");
  await pagina.getByLabel("Km de chegada").fill("31630");
  await pagina.locator("button:has-text('Registar viagem')").click();
  await pagina.waitForTimeout(400);
  ok("Diário: POST criar enviado", postsDiario.length === 1 && postsDiario[0].action === "criar");
  ok("Diário: POST criar leva a viatura e os campos do papel", postsDiario[0].viatura_id === 1 && postsDiario[0].objetivo === "Busca de correio" && postsDiario[0].km_saida === "31600");

  // 3b. odómetro para trás: 409 -> confirmação (diálogo aceite) -> aceita_odometro
  await pagina.locator("[data-btn-nova-viagem]").click();
  await pagina.getByLabel("Data").fill("2026-10-26");
  await pagina.getByLabel("Km de saída").fill("31700");
  await pagina.getByLabel("Km de chegada").fill("31650");
  await pagina.locator("button:has-text('Registar viagem')").click();
  await pagina.waitForTimeout(700);
  const retro = postsDiario.filter((p) => p.action === "criar" && p.km_chegada === "31650");
  ok(
    "Diário: odómetro para trás precisa confirmação (aceita_odometro)",
    retro.length >= 1 && retro[retro.length - 1].aceita_odometro === true,
    JSON.stringify(retro)
  );

  // 3c. editar a primeira viagem
  await pagina.locator("tr[data-linha-viagem='11']").click();
  await pagina.waitForTimeout(300);
  ok("Diário: modal de edição abre com o objetivo", (await pagina.locator("[data-modal-viagem]").count()) === 1 && (await pagina.getByLabel("Objetivo de saída").inputValue()) === "Trabalho na obra");
  await pagina.getByLabel("Objetivo de saída").fill("Trabalho na obra do Porto");
  await pagina.locator("button:has-text('Gravar alterações')").click();
  await pagina.waitForTimeout(400);
  ok("Diário: POST editar enviado", postsDiario.some((p) => p.action === "editar" && p.id === 11));

  // 3d. apagar a segunda viagem
  await pagina.locator("tr[data-linha-viagem='12']").click();
  await pagina.waitForTimeout(300);
  await pagina.locator("button:has-text('Apagar viagem')").click();
  await pagina.waitForTimeout(400);
  ok("Diário: POST apagar enviado", postsDiario.some((p) => p.action === "apagar" && p.id === 12));
  ok("Diário: botão de CSV disponível", (await pagina.locator("[aria-label='Exportar CSV']").count()) === 1);
  ok("Diário: link da folha fiel com mês", (await pagina.locator("a[aria-label='Imprimir folha fiel']").getAttribute("href")).includes("mes=10"));

  /* ---------- 4. VIATURAS ---------- */
  await pagina.goto(`${BASE}/dt/viaturas`, { waitUntil: "networkidle" });
  ok("Viaturas: 3 no cadastro", (await pagina.locator("[data-tabela-cadastro] tbody tr").count()) === 3);
  await pagina.locator("[data-btn-nova-viatura]").click();
  await pagina.getByLabel("Marca / Modelo").fill("Mitsubishi L200");
  await pagina.getByLabel("Matrícula").fill("AS-12-QA");
  await pagina.getByLabel("Condutor habitual").fill("Chunga Milorde");
  await pagina.locator("button:has-text('Registar')").click();
  await pagina.waitForTimeout(400);
  ok("Viaturas: POST criar enviado", postsViaturas.length === 1 && postsViaturas[0].action === "criar");

  // 4a. matrícula duplicada (client apanha, não vai à rede)
  await pagina.locator("[data-btn-nova-viatura]").click();
  await pagina.getByLabel("Marca / Modelo").fill("Cópia da Hilux");
  await pagina.getByLabel("Matrícula").fill("ao 33 lsd");
  await pagina.locator("button:has-text('Registar')").click();
  await pagina.waitForTimeout(400);
  ok("Viaturas: matrícula duplicada avisa sem POST", postsViaturas.length === 1 && (await pagina.locator("text=já está registada noutra viatura").count()) > 0);
  await pagina.locator("button:has-text('Cancelar')").click();

  // 4b. desactivar com confirmação
  await pagina.locator("tr:has-text('Nissan NP200')").locator("button:has-text('Desactivar')").click();
  await pagina.waitForTimeout(400);
  ok("Viaturas: POST desactivar enviado", postsViaturas.some((p) => p.action === "desactivar" && p.id === 2));

  /* ---------- 5. FOLHA FIEL ---------- */
  await pagina.goto(`${BASE}/imprimir/dt-diario?viatura_id=1&ano=2026&mes=10`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  ok("Folha: título do papel", (await pagina.locator("text=DIARIO DE BORDO - VIATURA LIGEIRA").count()) > 0);
  ok("Folha: identificação da viatura", (await pagina.locator("[data-folha-fiel]").innerText()).includes("Toyota Hilux") && (await pagina.locator("[data-folha-fiel]").innerText()).includes("AO-33-LSD"));
  ok("Folha: condutor habitual", (await pagina.locator("[data-folha-fiel]").innerText()).includes("Jones Gordo"));
  ok("Folha: colunas exactas do papel", (await pagina.locator("th:has-text('OBJETIVO DE SAIDA')").count()) > 0 && (await pagina.locator("th:has-text('Valor Abastecimento')").count()) > 0);
  ok("Folha: viagem escrita na linha", (await pagina.locator("[data-folha-fiel]").innerText()).includes("03/10/2026") && (await pagina.locator("[data-folha-fiel]").innerText()).includes("31 522"));
  ok("Folha: abastecimento em Litros-Valor", (await pagina.locator("[data-folha-fiel]").innerText()).includes("40 l - 2 900 MTn"));
  const totalLinhasFolha = await pagina.locator("[data-folha-fiel] tbody tr").count();
  ok("Folha: 4 viagens + 14 linhas vazias até ao papel", totalLinhasFolha === 18, String(totalLinhasFolha));
  ok("Folha: botão de imprimir só no ecrã", (await pagina.locator("button[aria-label='Imprimir folha']").count()) === 1);

  /* ---------- 6. SEM SESSÃO ---------- */
  const contextoFora = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const paginaFora = await contextoFora.newPage();
  await paginaFora.goto(`${BASE}/dt`, { waitUntil: "networkidle" });
  ok("Sem sessao: /dt manda ao login", paginaFora.url().includes("/login"));

  await browser.close();
  console.log(`\n=== DEPARTAMENTO TÉCNICO: ${passaram} OK / ${falharam} FALHAS ===`);
  if (falharam > 0) process.exit(1);
})();
