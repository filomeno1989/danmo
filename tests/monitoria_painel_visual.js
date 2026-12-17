/**
 * Teste visual da FASE 4 da Monitoria CdM: o Painel de Transparência
 * e o link público da CdM.
 *
 * Cobre: a página interna /monitoria/painel (os 4 grupos de KPIs -
 * Tempos, Paradas, Máquinas, Mensal - o quadro "quem tem a bola", as
 * frases de destaque e a caixa do link público com criar/copiar/
 * desactivar capturados), a página pública /painel-cdm (sem login, só
 * de leitura, com o mesmo desenho de números), o cartaz sem token, o
 * cartaz de link morto e o bloqueio sem sessão da página interna.
 *
 * Ambiente: servidor dev SEM chaves (modo estrutura) + mocks de rede
 * (Playwright route), igual aos outros testes do portal.
 */

const { chromium } = require("/home/z/.npm-global/lib/node_modules/playwright");

const BASE = process.env.BASE || "http://localhost:3460";
const TOKEN = "uuid-teste-123";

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

const RESUMO = {
  contagens: {
    recebida: 1,
    aguarda_obra: 1,
    com_obra: 1,
    operando: 0,
    devolvida_fechar: 0,
    fechada: 1
  },
  bolaAgora: { danmo: 2, cdm: 1 },
  tempos: { cicloMedioDias: 18, esperaObraDias: 3, fechoDias: 5, nossaDias: 3.2, ordensFechadas: 1 },
  paradas: { agora: 3, diasParadosAgora: 20.5, maiorParada: { maquina: "ES-100", dias: 12 } },
  maquinas: [
    { maquina: "ES-100", equipamento: "Espalhador anual", ordens: 2, abertas: 2, diasParados: 20.5, ultimaEntrada: "2026-12-10", estadoAtual: "aguarda_obra" },
    { maquina: "CV-310", equipamento: "Compactoro vibratório", ordens: 1, abertas: 1, diasParados: 6.5, ultimaEntrada: "2026-12-13", estadoAtual: "com_obra" },
    { maquina: "TL-450", equipamento: "Tractor leve", ordens: 1, abertas: 0, diasParados: 18, ultimaEntrada: "2026-11-20", estadoAtual: null }
  ],
  meses: Array.from({ length: 12 }, (_, i) => ({
    mes: i + 1,
    abertas: i === 10 ? 2 : i === 11 ? 3 : 0,
    fechadas: i === 11 ? 1 : 0
  }))
};

const LINK_ACTIVO = { ativo: true, token: TOKEN, criado_em: "2026-12-17T08:00:00Z", criado_por: "Filomeno" };
const LINK_MORTO = { ativo: false, token: null, criado_em: null, criado_por: null };

let postsLink = [];
let linkEstado = LINK_MORTO;

/* ============ arranque ============ */

(async () => {
  const browser = await chromium.launch();
  const contexto = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await contexto.addCookies([{ name: "dss_token", value: "estrutura", url: BASE }]);

  await contexto.route("**/api/monitoria/painel*", (rota) => {
    if (rota.request().method() === "GET") {
      return rota.fulfill({
        json: { ok: true, ano: 2026, resumo: RESUMO, link: linkEstado }
      });
    }
    return rota.fulfill({ json: { ok: true } });
  });

  await contexto.route("**/api/monitoria/link*", (rota) => {
    if (rota.request().method() === "POST") {
      const corpo = rota.request().postDataJSON();
      postsLink.push(corpo);
      if (corpo.action === "criar") {
        linkEstado = LINK_ACTIVO;
        return rota.fulfill({ json: { ok: true, link: LINK_ACTIVO } });
      }
      linkEstado = LINK_MORTO;
      return rota.fulfill({ json: { ok: true, link: LINK_MORTO } });
    }
    return rota.fulfill({ json: { ok: true } });
  });

  await contexto.route("**/api/monitoria/publico*", (rota) => {
    const u = new URL(rota.request().url());
    const token = u.searchParams.get("token");
    if (token === TOKEN) {
      return rota.fulfill({
        json: { ok: true, ano: 2026, gerado_em: "2026-12-17T09:30:00Z", resumo: RESUMO }
      });
    }
    return rota.fulfill(
      { json: { ok: false, erro: "Este link já não está activo. Pede um link novo à Danmo." } },
      { status: 403 }
    );
  });

  const pagina = await contexto.newPage();

  /* ---------- 1. O MENU E O PAINEL INTERNO ---------- */
  await pagina.goto(`${BASE}/`, { waitUntil: "networkidle" });
  const menuMon = pagina.locator("button[title='Monitoria CdM']");
  await menuMon.click();
  await pagina.waitForTimeout(400);
  ok("Menu: sub-pagina Painel (Transparência) linkada", (await pagina.locator("a[href='/monitoria/painel']").count()) === 1);
  ok("Menu: as 4 sub-paginas da Monitoria", (await pagina.locator("a[href*='/monitoria/']").count()) === 4);

  await pagina.goto(`${BASE}/monitoria/painel`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  ok("Painel: título", (await pagina.locator("h1:has-text('Painel (Transparência)')").count()) > 0);
  ok("Painel: 4 KPIs de tempos", (await pagina.locator("[data-kpis-tempos] > div").count()) === 4);
  ok("Painel: ciclo completo 18 dias", (await pagina.locator("[data-kpis-tempos]").innerText()).includes("18 dias"));
  ok("Painel: espera da CdM 3 dias", (await pagina.locator("[data-kpis-tempos]").innerText()).includes("3 dias"));

  ok("Painel: quadro da bola com 6 estados", (await pagina.locator("[data-bola-estado]").count()) === 6);
  ok("Painel: bola da CdM visível", (await pagina.locator("[data-bola]").innerText()).includes("CdM: 1"));

  ok("Painel: 3 KPIs de paradas", (await pagina.locator("[data-kpis-paradas] > div").count()) === 3);
  ok("Painel: parada mais antiga ES-100 · 12 dias", (await pagina.locator("[data-kpis-paradas]").innerText()).includes("ES-100") && (await pagina.locator("[data-kpis-paradas]").innerText()).includes("12 dias"));

  ok("Painel: gráfico mensal com 12 meses", (await pagina.locator("[data-mes-abertas]").count()) === 12 && (await pagina.locator("[data-mes-fechadas]").count()) === 12);

  ok("Painel: destaques com a frase da CdM", (await pagina.locator("[data-destaques]").innerText()).includes("A CdM levou 3 dias"));
  ok("Painel: tabela por máquina com 3 linhas", (await pagina.locator("[data-tabela-maquinas] tbody tr").count()) === 3);

  /* ---------- 2. A CAIXA DO LINK PÚBLICO ---------- */
  ok("Link: caixa presente", (await pagina.locator("[data-link-caixa]").count()) === 1);
  ok("Link: sem link activo nasce o botão de criar", (await pagina.locator("[data-btn-criar-link]").count()) === 1);
  await pagina.locator("[data-btn-criar-link]").click();
  await pagina.waitForTimeout(500);
  ok("Link: POST criar capturado", postsLink.some((p) => p.action === "criar"));
  ok("Link: URL público mostrado com o token", (await pagina.locator("[data-link-url]").innerText()).includes(`/painel-cdm?token=${TOKEN}`));
  ok("Link: etiqueta Link activo", (await pagina.locator("[data-link-caixa]").innerText()).includes("Link activo"));

  await pagina.locator("[data-btn-copiar]").click();
  await pagina.waitForTimeout(300);
  ok("Link: copiar dá o feedback Copiado!", (await pagina.locator("[data-btn-copiar]").innerText()).includes("Copiado"));

  ok("Link: botão de gerar novo link presente", (await pagina.locator("[data-btn-novo-link]").count()) === 1);
  ok("Link: botão de desactivar presente", (await pagina.locator("[data-btn-desactivar]").count()) === 1);
  await pagina.locator("[data-btn-desactivar]").click();
  await pagina.waitForTimeout(500);
  ok("Link: POST desactivar capturado", postsLink.some((p) => p.action === "desactivar"));
  ok("Link: desactivado volta ao botão de criar", (await pagina.locator("[data-btn-criar-link]").count()) === 1);

  await pagina.screenshot({ path: "tests/painel-monitoria.png", fullPage: true });

  /* ---------- 3. O LINK PÚBLICO (sem login) ---------- */
  await pagina.goto(`${BASE}/painel-cdm?token=${TOKEN}`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(400);
  ok("Público: título da transparência", (await pagina.locator("h1:has-text('Transparência das obras')").count()) > 0);
  ok("Público: quadro com os 6 estados", (await pagina.locator("[data-estado-publico]").count()) === 6);
  ok("Público: 4 KPIs (os mesmos números)", (await pagina.locator("[data-kpis-publicos] > div").count()) === 4 && (await pagina.locator("[data-kpis-publicos]").innerText()).includes("18 dias"));
  ok("Público: tabela de máquinas paradas", (await pagina.locator("[data-tabela-publica] tbody tr").count()) === 2 && (await pagina.locator("[data-tabela-publica]").innerText()).includes("ES-100"));
  ok("Público: lido a ... (hora da leitura)", (await pagina.locator("[data-atualizado-em]").count()) === 1);
  ok("Público: botão Actualizar", (await pagina.locator("[data-btn-actualizar]").count()) === 1);
  ok("Público: sem botões de decisão nem criação", (await pagina.locator("[data-btn-aprovar], [data-btn-rejeitar], [data-btn-criar-link]").count()) === 0);
  ok("Público: rodapé só de leitura", (await pagina.innerText("body")).includes("Painel só de leitura"));
  await pagina.screenshot({ path: "tests/painel-publico.png", fullPage: true });

  /* ---------- 4. SEM TOKEN E COM TOKEN MORTO ---------- */
  await pagina.goto(`${BASE}/painel-cdm`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(300);
  ok("Público: sem token mostra o cartaz a pedir o link", (await pagina.innerText("body")).includes("Falta o código do link"));

  await pagina.goto(`${BASE}/painel-cdm?token=link-velho-morto`, { waitUntil: "networkidle" });
  await pagina.waitForTimeout(300);
  ok("Público: token morto mostra o cartaz de link inactivo", (await pagina.innerText("body")).includes("Este link já não está activo"));

  /* ---------- 5. SEM SESSÃO NA PÁGINA INTERNA ---------- */
  await contexto.clearCookies();
  await pagina.goto(`${BASE}/monitoria/painel`, { waitUntil: "networkidle" });
  ok("Sem sessao: /monitoria/painel manda ao login", pagina.url().includes("/login"), pagina.url());

  /* ---------- resumo ---------- */
  await browser.close();
  console.log(`\n=== PAINEL TRANSPARENCIA: ${passaram} OK / ${falharam} FALHAS ===`);
  process.exit(falharam ? 1 : 0);
})().catch((e) => {
  console.error("ERRO NO TESTE:", e);
  process.exit(1);
});
