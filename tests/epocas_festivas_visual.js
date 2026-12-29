/**
 * Teste visual das ÉPOCAS FESTIVAS (Fase 13) - o ambiente festivo do
 * portal pedido pelo Filomeno (12/2026): liga-se o "Natal e Fim de
 * Ano" e TODAS as páginas vestem a época; desliga-se nas Definições
 * depois de entrarmos em 2027, sem tocar em código.
 *
 * Cobre: a faixa festiva + decoração no topo das páginas (Início), a
 * nova página Definições > Épocas Festivas (cartões das 11 épocas
 * predefinidas com os 10 feriados de Moçambique, pílula "Em vigor
 * agora", interruptor Activa que grava, predefinidos que preenchem o
 * formulário, gravação de uma época nova e o apagar de 2 cliques) e o
 * atalho novo da barra lateral + menu do utilizador (só administração).
 *
 * Ambiente: servidor dev SEM chaves (modo estrutura) na porta 3458 -
 * a lista de épocas é a de demonstração da própria aplicação
 * (EPOCAS_ESTRUTURA), com o Natal e Fim de Ano activa e forçada para
 * aparecer em qualquer dia do ano.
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

/* ============ arranque ============ */

(async () => {
  const browser = await chromium.launch();

  /* ---------- 0. Bloqueio sem sessão ---------- */
  const ctxSem = await browser.newContext({
    viewport: { width: 1400, height: 900 },
    reducedMotion: "reduce"
  });
  const pgSem = await ctxSem.newPage();
  await pgSem.goto(`${BASE}/admin/epocas-festivas`, { waitUntil: "domcontentloaded" });
  await pgSem.waitForTimeout(500);
  ok("Sem sessao: /admin/epocas-festivas manda ao login", pgSem.url().includes("/login"), pgSem.url());
  await ctxSem.close();

  /* ---------- contexto com sessão de estrutura + mocks ---------- */
  const contexto = await browser.newContext({
    viewport: { width: 1400, height: 900 },
    reducedMotion: "reduce"
  });
  await contexto.addCookies([{ name: "dss_token", value: "estrutura", url: BASE }]);

  const postsEpocas = [];
  await contexto.route("**/api/portal/epocas-festivas", async (rota) => {
    if (rota.request().method() === "GET") {
      // Modo estrutura: deixa passar para a aplicação responder a si
      // própria (EPOCAS_ESTRUTURA) - é o mesmo contrato da base real.
      return rota.continue();
    }
    postsEpocas.push(rota.request().postDataJSON());
    return rota.fulfill({ json: { ok: true, id: "ep-novo" } });
  });

  const pg = await contexto.newPage();

  /* ---------- 1. Ambiente festivo nas páginas do portal ---------- */
  await pg.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);

  const faixa = pg.locator('[data-test="faixa-festiva"]');
  ok("Início: faixa festiva presente", (await faixa.count()) > 0);
  const textoFaixa = (await faixa.first().innerText()).replace(/\s+/g, " ");
  ok(
    "Início: faixa com a mensagem do Natal e Fim de Ano",
    textoFaixa.includes("Boas Festas e um Próspero Ano 2027"),
    textoFaixa
  );
  ok(
    "Início: faixa dentro do conteúdo (depois da topbar)",
    await faixa.first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.width > 300;
    })
  );
  const itensFaixa = await pg.locator('[data-test="faixa-festiva-item"]').count();
  ok("Início: exatamente 1 época em vigor", itensFaixa === 1, `(${itensFaixa})`);
  const decoracao = pg.locator('[data-test="decoracao-festiva"] span');
  const particulas = await decoracao.count();
  ok("Início: decoração com partículas do tema", particulas >= 6, `(${particulas})`);
  ok(
    "Início: partículas não clicáveis (pointer-events none)",
    await decoracao.first().evaluate((el) => getComputedStyle(el.parentElement).pointerEvents === "none")
  );
  ok(
    "Início: faixa com o atalho Gerir (sessão de admin)",
    (await faixa.locator('a[href="/admin/epocas-festivas"]').count()) === 1
  );

  /* ---------- 2. Atalhos no menu (só administração) ---------- */
  ok(
    "Barra lateral: atalho Épocas Festivas para admin",
    (await pg.locator('nav a[href="/admin/epocas-festivas"]').count()) === 1
  );
  await pg.locator('button[aria-label="Menu do utilizador"]').click();
  await pg.waitForTimeout(300);
  ok(
    "Menu do utilizador: item Épocas Festivas para admin",
    (await pg.getByRole("menu").locator('a[href="/admin/epocas-festivas"]').count()) === 1
  );
  await pg.keyboard.press("Escape");
  await pg.waitForTimeout(200);

  /* ---------- 3. Página de gestão ---------- */
  await pg.goto(`${BASE}/admin/epocas-festivas`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  ok(
    "Página: título Épocas Festivas",
    (await pg.getByRole("heading", { name: "Épocas Festivas" }).count()) > 0
  );
  ok("Página: campo da chave de administração", (await pg.locator("#chave-epocas").count()) === 1);

  const cards = pg.locator('[data-test^="epoca-card-"]');
  await cards.first().waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  const nCards = await cards.count();
  ok("Página: 11 épocas predefinidas (10 feriados + Natal e Fim de Ano)", nCards === 11, `(${nCards})`);

  const idsFeriados = [
    "ano_novo",
    "herois_mocambicanos",
    "mulher_mocambicana",
    "trabalhadores",
    "independencia",
    "cidade_beira",
    "vitoria",
    "forcas_armadas",
    "paz_reconciliacao",
    "natal"
  ];
  for (const id of idsFeriados) {
    if ((await pg.locator(`[data-test="epoca-card-${id}"]`).count()) !== 1) {
      ok(`Página: cartão do feriado ${id} presente`, false);
    }
  }
  ok("Página: os 10 feriados de Moçambique presentes", true);
  ok(
    "Página: Natal e Fim de Ano com as datas que viram o ano",
    (await pg
      .locator('[data-test="epoca-card-natal_fim_ano"]')
      .innerText()).includes("15 de Dezembro → 2 de Janeiro")
  );
  ok(
    "Página: pílula 'Em vigor agora' no Natal e Fim de Ano (activa e forçada)",
    (await pg
      .locator('[data-test="pill-natal_fim_ano"]')
      .innerText()).includes("Em vigor")
  );
  ok(
    "Página: Ano Novo desligado nasce com pílula Desligada",
    (await pg
      .locator('[data-test="pill-ano_novo"]')
      .innerText()).includes("Desligada")
  );
  ok(
    "Página: épocas em vigor aparecem no topo da lista",
    (await pg.locator('[data-test^="epoca-card-"]').first().getAttribute("data-test")).includes(
      "natal_fim_ano"
    )
  );

  /* ---------- 4. Interruptor Activa grava (com a chave no topo) ---------- */
  // Sem chave: o interruptor avisa e NÃO grava
  await pg.locator('[data-test="ativa-ano_novo"]').click();
  await pg.waitForTimeout(400);
  ok("Sem chave: nenhum POST de gravação", postsEpocas.length === 0, `(${postsEpocas.length})`);

  await pg.locator("#chave-epocas").fill("chave-de-prova");
  await pg.locator('[data-test="ativa-ano_novo"]').click();
  await pg.waitForTimeout(600);
  const postAtiva = postsEpocas.find((p) => p.id === "ano_novo");
  ok("Interruptor Activa: POST guardar com a época certa", Boolean(postAtiva), JSON.stringify(postAtiva));
  ok(
    "Interruptor Activa: nasce ligado (o estado antigo era false)",
    postAtiva && postAtiva.ativa === true && postAtiva.action === "guardar"
  );
  ok(
    "Interruptor Activa: leva a chave de administração",
    postAtiva && postAtiva.chave === "chave-de-prova"
  );

  /* ---------- 5. Predefinidos preenchem o formulário ---------- */
  await pg.locator('[data-test="botao-predefinidos"]').click();
  await pg.waitForTimeout(300);
  const itensMenu = await pg.locator('[data-test^="predefinido-"]').count();
  ok("Predefinidos: 10 feriados no menu", itensMenu === 10, `(${itensMenu})`);
  await pg.locator('[data-test="predefinido-herois_mocambicanos"]').click();
  await pg.waitForTimeout(300);
  ok(
    "Predefinido: formulário preenchido com o Heróis Moçambicanos",
    (await pg.locator('[data-test="campo-nome-epoca"]').inputValue()) ===
      "Heróis Moçambicanos"
  );
  ok(
    "Predefinido: mês do início pré-escolhido (3 de Fevereiro)",
    (await pg.locator('[data-test="campo-mes-inicio"]').inputValue()) === "2"
  );
  await pg.locator('[data-test="botao-gravar-epoca"]').waitFor({ state: "visible" });
  await pg.locator('[data-test="botao-gravar-epoca"]').click();
  await pg.waitForTimeout(600);
  const postPredef = postsEpocas.find(
    (p) => p.id === "herois_mocambicanos" && p.action === "guardar"
  );
  ok("Predefinido: POST guardar com as datas mes-dia", postPredef && postPredef.inicio === "02-03" && postPredef.fim === "02-03");

  /* ---------- 6. Nova época à mão ---------- */
  await pg.locator('[data-test="botao-nova-epoca"]').click();
  await pg.waitForTimeout(200);
  await pg.locator('[data-test="campo-nome-epoca"]').fill("Aniversário da Danmo");
  await pg.locator('[data-test="campo-dia-inicio"]').selectOption("10");
  await pg.locator('[data-test="campo-mes-inicio"]').selectOption("8");
  await pg.locator('[data-test="campo-dia-fim"]').selectOption("12");
  await pg.locator('[data-test="campo-mes-fim"]').selectOption("8");
  await pg.locator('[data-test="campo-ativa"]').check();
  await pg.locator('[data-test="botao-gravar-epoca"]').click();
  await pg.waitForTimeout(600);
  const postNova = postsEpocas.find((p) => p.nome === "Aniversário da Danmo");
  ok("Nova época: POST sem id (o servidor gera)", postNova && postNova.id === "" && postNova.inicio === "08-10" && postNova.fim === "08-12");

  /* ---------- 7. Apagar em 2 cliques ---------- */
  await pg.locator('[data-test="apagar-ano_novo"]').click();
  await pg.waitForTimeout(200);
  ok(
    "Apagar: 1o clique só confirma (botão passa a Confirmar)",
    (await pg.locator('[data-test="apagar-ano_novo"]').innerText()).includes("Confirmar")
  );
  const postsAntes = postsEpocas.length;
  await pg.locator('[data-test="apagar-ano_novo"]').click();
  await pg.waitForTimeout(600);
  ok(
    "Apagar: 2o clique manda action apagar",
    postsEpocas.length === postsAntes + 1 &&
      postsEpocas[postsEpocas.length - 1].action === "apagar" &&
      postsEpocas[postsEpocas.length - 1].id === "ano_novo"
  );

  /* ---------- 8. A faixa segue noutra página do portal ---------- */
  await pg.goto(`${BASE}/faturacao`, { waitUntil: "domcontentloaded" });
  await pg.waitForTimeout(900);
  ok(
    "Faturação: ambiente festivo também no topo da Faturação",
    (await pg.locator('[data-test="faixa-festiva-item"]').count()) === 1
  );

  await browser.close();

  console.log(`\n${passaram} passaram, ${falharam} falharam`);
  process.exit(falharam > 0 ? 1 : 0);
})().catch((e) => {
  console.error("ERRO no teste:", e);
  process.exit(1);
});
