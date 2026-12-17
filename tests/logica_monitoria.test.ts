/**
 * Provas de LÓGICA da Monitoria CdM.
 *
 * Cobre: os 6 estados do ciclo e os caminhos válidos entre eles, o
 * lado responsável em cada estado (a bola), o lado de cada transição,
 * as validações partilhadas ecrã/API (ordem e transição), a regra de
 * uma ordem aberta por máquina, o cronómetro do estado (dias, cores,
 * texto), as contagens por estado e as datas.
 */

import { describe, expect, test } from "bun:test";
import {
  COR_DIAS,
  ESTADOS,
  ETAPAS_MCSQ,
  LABEL_TRANSICAO,
  MAX_DESC_MCSQ,
  MAX_MATERIAIS_MCSQ,
  MAX_PESSOAL_MCSQ,
  TRANSICOES,
  contarPorEstado,
  corDias,
  dataISOValida,
  diasNoEstado,
  etiquetaEstado,
  fmtData,
  fmtDataHora,
  labelTransicao,
  ladoDaTransicao,
  ladoResponsavel,
  maquinaDuplicada,
  normalizaMaquina,
  num,
  problemaAprovacaoMcsq,
  problemaAvariaLinha,
  problemaDescricaoLinha,
  problemaMaterialLinha,
  problemaOrdem,
  problemaPessoalCdM,
  problemaPessoalLinha,
  problemaReentregaMcsq,
  problemaTransicao,
  podeTransitar,
  textoDias,
  CARGOS_CDM,
  type EstadoOrdem,
  type Ordem
} from "@/lib/monitoria";

/* ============ helpers de fixtures ============ */

const O = (parciais: Partial<Ordem>): Ordem => ({
  id: 1,
  n_maquina: "EQ-001",
  equipamento: "Compactador CAT CS54",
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
  estado_desde: "2026-12-16T08:00:00.000Z",
  observacoes: null,
  criado_por: "Filomeno",
  criado_em: "2026-12-10T08:00:00.000Z",
  atualizado_em: "2026-12-10T08:00:00.000Z",
  ...parciais
});

const AGORA = new Date("2026-12-16T12:00:00.000Z");

/* ============ os 6 estados e os caminhos ============ */

describe("os 6 estados do ciclo", () => {
  test("a lista do painel tem exactamente os 6 estados, pela ordem do ciclo", () => {
    expect(ESTADOS.map((e) => e.id)).toEqual([
      "recebida",
      "aguarda_obra",
      "com_obra",
      "operando",
      "devolvida_fechar",
      "fechada"
    ]);
  });
  test("cada estado tem etiqueta, nome curto, cor e descrição", () => {
    for (const e of ESTADOS) {
      expect(e.label.length).toBeGreaterThan(3);
      expect(e.curto.length).toBeGreaterThan(2);
      expect(e.cor).toContain("bg-");
      expect(e.descricao.length).toBeGreaterThan(5);
    }
  });
  test("só a fechada é terminal: todos os outros estados têm saída", () => {
    for (const e of ESTADOS) {
      if (e.id === "fechada") expect(TRANSICOES[e.id]).toEqual([]);
      else expect(TRANSICOES[e.id].length).toBeGreaterThan(0);
    }
  });
  test("caminhos válidos do ciclo da obra", () => {
    expect(podeTransitar("recebida", "aguarda_obra")).toBe(true);
    expect(podeTransitar("recebida", "com_obra")).toBe(true);
    expect(podeTransitar("aguarda_obra", "com_obra")).toBe(true);
    expect(podeTransitar("com_obra", "operando")).toBe(true);
    expect(podeTransitar("operando", "com_obra")).toBe(true);
    expect(podeTransitar("operando", "devolvida_fechar")).toBe(true);
    expect(podeTransitar("devolvida_fechar", "com_obra")).toBe(true);
    expect(podeTransitar("devolvida_fechar", "fechada")).toBe(true);
  });
  test("saltos impossíveis são rejeitados", () => {
    expect(podeTransitar("recebida", "fechada")).toBe(false);
    expect(podeTransitar("recebida", "operando")).toBe(false);
    expect(podeTransitar("aguarda_obra", "operando")).toBe(false);
    expect(podeTransitar("aguarda_obra", "devolvida_fechar")).toBe(false);
    expect(podeTransitar("com_obra", "fechada")).toBe(false);
    expect(podeTransitar("com_obra", "aguarda_obra")).toBe(false);
    expect(podeTransitar("fechada", "com_obra")).toBe(false);
    expect(podeTransitar("fechada", "recebida")).toBe(false);
  });
  test("todas as transições válidas têm nome (botão e histórico)", () => {
    for (const [de, paraS] of Object.entries(TRANSICOES)) {
      for (const para of paraS) {
        expect(labelTransicao(de as EstadoOrdem, para)).not.toBe("Mudar de estado");
        expect(LABEL_TRANSICAO[`${de}>${para}`]).toBeTruthy();
      }
    }
  });
});

/* ============ quem tem a bola ============ */

describe("quem tem a bola", () => {
  test("estados nossos, estados da CdM e o fim", () => {
    expect(ladoResponsavel("recebida")).toBe("danmo");
    expect(ladoResponsavel("com_obra")).toBe("danmo");
    expect(ladoResponsavel("operando")).toBe("danmo");
    expect(ladoResponsavel("aguarda_obra")).toBe("cdm");
    expect(ladoResponsavel("devolvida_fechar")).toBe("cdm");
    expect(ladoResponsavel("fechada")).toBeNull();
  });
  test("o lado da transição: dar/recusar obra e fechar/recusar fechar são da CdM", () => {
    expect(ladoDaTransicao("recebida", "aguarda_obra")).toBe("danmo");
    expect(ladoDaTransicao("recebida", "com_obra")).toBe("cdm");
    expect(ladoDaTransicao("aguarda_obra", "com_obra")).toBe("cdm");
    expect(ladoDaTransicao("com_obra", "operando")).toBe("danmo");
    expect(ladoDaTransicao("operando", "com_obra")).toBe("danmo");
    expect(ladoDaTransicao("operando", "devolvida_fechar")).toBe("danmo");
    expect(ladoDaTransicao("devolvida_fechar", "fechada")).toBe("cdm");
    expect(ladoDaTransicao("devolvida_fechar", "com_obra")).toBe("cdm");
  });
  test("a cor segue a bola: verde nossa, âmbar da CdM, cinza fechada", () => {
    for (const e of ESTADOS) {
      if (e.lado === "danmo") expect(e.cor).toContain("sucesso");
      if (e.lado === "cdm") expect(e.cor).toContain("ambar");
      if (e.lado === null) expect(e.cor).toContain("muted");
    }
  });
});

/* ============ validações ============ */

describe("validações da ordem", () => {
  test("ordem corretiva completa não tem problemas", () => {
    expect(
      problemaOrdem({
        n_maquina: "EQ-001",
        tipo_os: "corretiva",
        turno: "07/17",
        data_abertura: "2026-12-10",
        tempo_diag_horas: 2
      })
    ).toEqual([]);
  });
  test("preventiva dispensa o tempo de diagnóstico", () => {
    expect(
      problemaOrdem({
        n_maquina: "EQ-001",
        tipo_os: "preventiva",
        turno: "19/07",
        data_abertura: "2026-12-10"
      })
    ).toEqual([]);
  });
  test("sem máquina, tipo ou turno é bloqueante", () => {
    const p = problemaOrdem({ n_maquina: "", tipo_os: "", turno: "", data_abertura: "" });
    expect(p.join(" ")).toContain("máquina");
    expect(p.join(" ")).toContain("tipo de ordem");
    expect(p.join(" ")).toContain("turno");
  });
  test("corretiva sem tempo de diagnóstico não passa", () => {
    const p = problemaOrdem({
      n_maquina: "EQ-001",
      tipo_os: "corretiva",
      turno: "07/17",
      data_abertura: "2026-12-10"
    });
    expect(p.join(" ")).toContain("diagnóstico");
  });
  test("data de abertura em formato errado é apanhada", () => {
    const p = problemaOrdem({
      n_maquina: "EQ-001",
      tipo_os: "corretiva",
      turno: "07/17",
      data_abertura: "10/12/2026",
      tempo_diag_horas: 1
    });
    expect(p.join(" ")).toContain("data de abertura");
  });
  test("fecho antes da abertura não passa", () => {
    const p = problemaOrdem({
      n_maquina: "EQ-001",
      tipo_os: "corretiva",
      turno: "07/17",
      data_abertura: "2026-12-10",
      data_fecho: "2026-12-09",
      tempo_diag_horas: 1
    });
    expect(p.join(" ")).toContain("fecho");
  });
  test("transição para com_obra exige o nº de obra da CdM", () => {
    expect(problemaTransicao("aguarda_obra", "com_obra", "")).toHaveLength(1);
    expect(problemaTransicao("aguarda_obra", "com_obra", "OB-2026-1234", "aprovada")).toEqual([]);
    expect(problemaTransicao("devolvida_fechar", "fechada")).toEqual([]);
  });
});

/* ============ fase 3: as aprovações da CdM ============ */

describe("fase 3: as aprovações da CdM", () => {
  test("aprovar só um MCSQ entregue", () => {
    expect(problemaAprovacaoMcsq("entregue", "aprovada", null)).toEqual([]);
    expect(problemaAprovacaoMcsq("rascunho", "aprovada", null)).toHaveLength(1);
    expect(problemaAprovacaoMcsq("aprovada", "aprovada", null)).toHaveLength(1);
    expect(problemaAprovacaoMcsq(null, "aprovada", null)).toHaveLength(1);
  });
  test("rejeitar exige a nota que diz o que corrigir", () => {
    expect(
      problemaAprovacaoMcsq("entregue", "rejeitada", "Falta a linha do pessoal nº 3")
    ).toEqual([]);
    expect(problemaAprovacaoMcsq("entregue", "rejeitada", "")).toHaveLength(1);
    expect(problemaAprovacaoMcsq("entregue", "rejeitada", "   ")).toHaveLength(1);
    expect(problemaAprovacaoMcsq("entregue", "rejeitada", null)).toHaveLength(1);
  });
  test("re-entrega só de um MCSQ rejeitado, numa ordem à espera de obra", () => {
    expect(problemaReentregaMcsq("rejeitada", "aguarda_obra")).toEqual([]);
    expect(problemaReentregaMcsq("entregue", "aguarda_obra")).toHaveLength(1);
    expect(problemaReentregaMcsq("rascunho", "aguarda_obra")).toHaveLength(1);
    expect(problemaReentregaMcsq("rejeitada", "com_obra")).toHaveLength(1);
    expect(problemaReentregaMcsq("rejeitada", "recebida")).toHaveLength(1);
  });
  test("a obra só começa com o MCSQ aprovado (aguarda_obra -> com_obra)", () => {
    expect(problemaTransicao("aguarda_obra", "com_obra", "OB-1", "aprovada")).toEqual([]);
    expect(
      problemaTransicao("aguarda_obra", "com_obra", "OB-1", "entregue").join(" ")
    ).toContain("SEM decisão");
    expect(
      problemaTransicao("aguarda_obra", "com_obra", "OB-1", "rejeitada").join(" ")
    ).toContain("rejeitada");
    /* sem o estado do MCSQ conhecido, a regra não bloqueia aqui no
       navegador (o servidor obriga com o valor real) */
    expect(problemaTransicao("aguarda_obra", "com_obra", "OB-1", undefined)).toEqual([]);
    /* a entrada directa com obra não exige aprovação (o MCSQ entrega-se depois) */
    expect(problemaTransicao("recebida", "com_obra", "OB-2", "entregue")).toEqual([]);
  });
});

/* ============ fase 3b: o pessoal da CdM (o cadastre) ============ */

describe("fase 3b: o pessoal da CdM (o cadastre)", () => {
  test("nome e cargo são obrigatórios na linha do cadastre", () => {
    expect(problemaPessoalCdM({ nome: "Carlos Muita", cargo: "Superintendente de Manutenção" })).toEqual([]);
    expect(problemaPessoalCdM({ nome: "", cargo: "Gestor" })).toHaveLength(1);
    expect(problemaPessoalCdM({ nome: "Carlos Muita", cargo: "" })).toHaveLength(1);
    expect(problemaPessoalCdM({ nome: "   ", cargo: null })).toHaveLength(2);
  });
  test("os níveis sugeridos estão no datalist (a caracha é o código de login)", () => {
    expect(CARGOS_CDM).toContain("Estagiário");
    expect(CARGOS_CDM).toContain("Superintendente de Manutenção");
    expect(CARGOS_CDM).toContain("Chefe de Manutenção");
  });
});

/* ============ uma ordem aberta por máquina ============ */

describe("uma ordem aberta por máquina", () => {
  const lista = [
    O({ id: 1, n_maquina: "EQ-001", estado: "com_obra" }),
    O({ id: 2, n_maquina: "EQ-002", estado: "fechada" }),
    O({ id: 3, n_maquina: "EQ 003", estado: "recebida" })
  ];
  test("mesma máquina aberta duplica (com caixa e espaços diferentes)", () => {
    expect(maquinaDuplicada(lista, "EQ-001")).toBe(true);
    expect(maquinaDuplicada(lista, "eq-001")).toBe(true);
    expect(maquinaDuplicada(lista, "EQ 003")).toBe(true);
  });
  test("máquina fechada pode voltar (nova entrada, nova ordem)", () => {
    expect(maquinaDuplicada(lista, "EQ-002")).toBe(false);
  });
  test("a própria ordem não se apanha a si mesma ao editar", () => {
    expect(maquinaDuplicada(lista, "EQ-001", 1)).toBe(false);
  });
  test("normalizaMaquina: caixa alta e espaços únicos", () => {
    expect(normalizaMaquina("  eq-001 ")).toBe("EQ-001");
    expect(normalizaMaquina("EQ  001")).toBe("EQ 001");
  });
});

/* ============ o cronómetro do estado ============ */

describe("o cronómetro do estado", () => {
  test("diasNoEstado conta dias completos e perdoa lixo", () => {
    expect(diasNoEstado("2026-12-16T10:00:00.000Z", AGORA)).toBe(0);
    expect(diasNoEstado("2026-12-15T12:00:00.000Z", AGORA)).toBe(1);
    expect(diasNoEstado("2026-12-09T12:00:00.000Z", AGORA)).toBe(7);
    expect(diasNoEstado("data-lixo", AGORA)).toBe(0);
  });
  test("3+ dias chama a atenção (âmbar), 7+ é vermelho, resto cinza", () => {
    expect(corDias(0)).toBe("cinza");
    expect(corDias(2)).toBe("cinza");
    expect(corDias(3)).toBe("ambar");
    expect(corDias(6)).toBe("ambar");
    expect(corDias(7)).toBe("vermelho");
    expect(COR_DIAS.ambar).toContain("ambar");
    expect(COR_DIAS.vermelho).toContain("erro");
    expect(COR_DIAS.cinza).toContain("muted");
  });
  test("textoDias: hoje, 1 dia, N dias", () => {
    expect(textoDias(0)).toBe("hoje");
    expect(textoDias(1)).toBe("1 dia");
    expect(textoDias(4)).toBe("4 dias");
  });
  test("etiquetaEstado devolve o nome completo de cada estado", () => {
    expect(etiquetaEstado("recebida")).toBe("Connosco, sem nº de obra");
    expect(etiquetaEstado("aguarda_obra")).toBe("À espera do nº de obra (CdM)");
    expect(etiquetaEstado("operando")).toBe("Em circulação (máquina a operar)");
    expect(etiquetaEstado("fechada")).toBe("Fechada pela CdM");
  });
});

/* ============ contagens, números e datas ============ */

describe("contagens, números e datas", () => {
  const lista = [
    O({ id: 1, estado: "recebida" }),
    O({ id: 2, estado: "aguarda_obra" }),
    O({ id: 3, estado: "aguarda_obra" }),
    O({ id: 4, estado: "fechada" })
  ];
  test("contarPorEstado soma e o resto fica a zero", () => {
    const c = contarPorEstado(lista);
    expect(c.recebida).toBe(1);
    expect(c.aguarda_obra).toBe(2);
    expect(c.com_obra).toBe(0);
    expect(c.operando).toBe(0);
    expect(c.devolvida_fechar).toBe(0);
    expect(c.fechada).toBe(1);
  });
  test("abertas = tudo menos as fechadas (o filtro por defeito)", () => {
    const c = contarPorEstado(lista);
    const abertas = Object.entries(c)
      .filter(([k]) => k !== "fechada")
      .reduce((s, [, v]) => s + v, 0);
    expect(abertas).toBe(3);
  });
  test("num: vazio e lixo viram null, números decentes passam", () => {
    expect(num("")).toBeNull();
    expect(num(null)).toBeNull();
    expect(num("abc")).toBeNull();
    expect(num("40.5")).toBe(40.5);
    expect(num(0)).toBe(0);
  });
  test("fmtData: ISO curto vira DD/MM/AAAA", () => {
    expect(fmtData("2026-12-16")).toBe("16/12/2026");
    expect(fmtData(null)).toBe("");
  });
  test("fmtDataHora: ISO completo vira data e hora legíveis", () => {
    expect(fmtDataHora("2026-12-16T08:05:00.000Z")).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
    expect(fmtDataHora("lixo")).toBe("");
  });
});

/* ============ etapas de aprovação do MCSQ ============ */

describe("etapas de aprovação do MCSQ", () => {
  test("a sequência começa no nosso responsável e termina no chefe da CdM", () => {
    expect(ETAPAS_MCSQ).toHaveLength(4);
    expect(ETAPAS_MCSQ[0].lado).toBe("danmo");
    expect(ETAPAS_MCSQ[ETAPAS_MCSQ.length - 1].lado).toBe("cdm");
    expect(ETAPAS_MCSQ.map((e) => e.id)).toEqual([
      "mcsq_danmo",
      "mcsq_cdm_tecnico",
      "mcsq_cdm_superintendente",
      "mcsq_cdm_chefe"
    ]);
  });
});

/* ============ o MCSQ fiel ao papel da Cornelder ============ */

describe("o MCSQ fiel ao papel", () => {
  test("os limites do papel: 5 linhas de descrição, 5 de pessoal, 8 de materiais", () => {
    expect(MAX_DESC_MCSQ).toBe(5);
    expect(MAX_PESSOAL_MCSQ).toBe(5);
    expect(MAX_MATERIAIS_MCSQ).toBe(8);
  });
  test("linha de descrição sem texto não passa", () => {
    expect(problemaDescricaoLinha({ descricao: "Trocado o óleo do compressor" })).toEqual([]);
    expect(problemaDescricaoLinha({ descricao: "   " })).toHaveLength(1);
    expect(problemaDescricaoLinha({})).toHaveLength(1);
  });
  test("no pessoal, só o nome é obrigatório", () => {
    expect(problemaPessoalLinha({ nome: "Jones Gordo" })).toEqual([]);
    expect(problemaPessoalLinha({ nome: "" })).toHaveLength(1);
  });
  test("no material, descrição obrigatória e data/qty inválidas apanhadas", () => {
    expect(
      problemaMaterialLinha({ descricao: "Filtro hidráulico", data: "2026-12-16", quantidade: 2 })
    ).toEqual([]);
    expect(problemaMaterialLinha({ descricao: "Filtro hidráulico" })).toEqual([]);
    expect(problemaMaterialLinha({ descricao: "" })).toHaveLength(1);
    expect(problemaMaterialLinha({ descricao: "X", data: "16/12/2026" }).join(" ")).toContain("data");
    expect(problemaMaterialLinha({ descricao: "X", quantidade: "muita" }).join(" ")).toContain("quantidade");
  });
  test("na avaria, o motivo é obrigatório (causa/solução ficam à mão)", () => {
    expect(problemaAvariaLinha({ motivo: "Fuga no cilindro" })).toEqual([]);
    expect(problemaAvariaLinha({ motivo: "" })).toHaveLength(1);
  });
  test("dataISOValida aceita AAAA-MM-DD e recusa o resto", () => {
    expect(dataISOValida("2026-12-16")).toBe(true);
    expect(dataISOValida("16/12/2026")).toBe(false);
    expect(dataISOValida(null)).toBe(false);
    expect(dataISOValida("")).toBe(false);
  });
});
