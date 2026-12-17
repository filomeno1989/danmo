/**
 * Provas de LÓGICA do Painel de Transparência (fase 4 da Monitoria).
 *
 * Cobre: as durações por estado tiradas do histórico imutável (com
 * re-entradas do com_obra contadas em passagens separadas), os tempos
 * médios (ciclo completo, a espera da CdM, o fecho da CdM, a nossa
 * parte), as paradas (agora, somadas, a mais antiga), a tabela por
 * máquina (topo por dias parados, máquina normalizada), os 12 meses
 * do ano e as frases de destaque - sempre sem inventar número: sem
 * dado, a frase não aparece.
 */

import { describe, expect, test } from "bun:test";
import {
  agregarPainel,
  duracoesPorEstado,
  fmtDias,
  frasesPainel,
  type OrdemPainel
} from "@/lib/monitoria-painel";
import type { Ordem, TransicaoEstado } from "@/lib/monitoria";

/* ============ helpers de fixtures ============ */

const O = (parciais: Partial<Ordem>): Ordem => ({
  id: 1,
  n_maquina: "EQ-001",
  equipamento: "Espalhador anual",
  tipo_os: "corretiva",
  turno: "07/17",
  data_abertura: "2026-11-20",
  data_fecho: null,
  descricao: "Fuga hidráulica",
  tempo_diag_horas: 2,
  tempo_reparo_horas: 6,
  n_obra_cdm: null,
  data_obra_cdm: null,
  estado: "recebida",
  estado_desde: "2026-12-18T08:00:00.000Z",
  observacoes: null,
  criado_por: "Filomeno",
  criado_em: "2026-11-20T08:00:00.000Z",
  atualizado_em: "2026-11-20T08:00:00.000Z",
  os_oficina_id: null,
  ...parciais
});

const T = (parciais: Partial<TransicaoEstado>): TransicaoEstado => ({
  id: 1,
  ordem_id: 1,
  estado: "recebida",
  estado_anterior: null,
  nota: null,
  autor: "Filomeno",
  lado: "danmo",
  criado_em: "2026-11-20T08:00:00.000Z",
  ...parciais
});

/* A ordem 1 percorre o ciclo inteiro:
   recebida 1 dia -> aguarda_obra 4 dias -> com_obra 6 dias ->
   operando 2 dias -> devolvida_fechar 5 dias -> fechada.
   Ciclo completo: 20/11 -> 08/12 = 18 dias. */
const O1 = O({
  id: 1,
  n_maquina: "EQ-001",
  data_abertura: "2026-11-20",
  data_fecho: "2026-12-08",
  estado: "fechada",
  estado_desde: "2026-12-08T08:00:00.000Z",
  equipamento: "Espalhador anual"
});
const H1: TransicaoEstado[] = [
  T({ id: 11, ordem_id: 1, estado: "recebida", criado_em: "2026-11-20T08:00:00.000Z" }),
  T({ id: 12, ordem_id: 1, estado: "aguarda_obra", estado_anterior: "recebida", criado_em: "2026-11-21T08:00:00.000Z" }),
  T({ id: 13, ordem_id: 1, estado: "com_obra", estado_anterior: "aguarda_obra", criado_em: "2026-11-25T08:00:00.000Z" }),
  T({ id: 14, ordem_id: 1, estado: "operando", estado_anterior: "com_obra", criado_em: "2026-12-01T08:00:00.000Z" }),
  T({ id: 15, ordem_id: 1, estado: "devolvida_fechar", estado_anterior: "operando", criado_em: "2026-12-03T08:00:00.000Z" }),
  T({ id: 16, ordem_id: 1, estado: "fechada", estado_anterior: "devolvida_fechar", criado_em: "2026-12-08T08:00:00.000Z" })
];

/* A ordem 2 está à espera do nº de obra (bola da CdM há 2 dias). */
const O2 = O({
  id: 2,
  n_maquina: "EQ-002",
  data_abertura: "2026-12-14",
  estado: "aguarda_obra",
  estado_desde: "2026-12-16T08:00:00.000Z"
});
const H2: TransicaoEstado[] = [
  T({ id: 21, ordem_id: 2, estado: "recebida", criado_em: "2026-12-14T08:00:00.000Z" }),
  T({ id: 22, ordem_id: 2, estado: "aguarda_obra", criado_em: "2026-12-16T08:00:00.000Z" })
];

/* A ordem 3 está com nº de obra há 7 dias (bola nossa). */
const O3 = O({
  id: 3,
  n_maquina: "EQ-003",
  data_abertura: "2026-12-10",
  estado: "com_obra",
  estado_desde: "2026-12-11T08:00:00.000Z",
  equipamento: "Compactador"
});
const H3: TransicaoEstado[] = [
  T({ id: 31, ordem_id: 3, estado: "recebida", criado_em: "2026-12-10T08:00:00.000Z" }),
  T({ id: 32, ordem_id: 3, estado: "com_obra", criado_em: "2026-12-11T08:00:00.000Z" })
];

const ORDENS = [O1, O2, O3];
const HISTORICO = [...H1, ...H2, ...H3];
const AGORA = new Date("2026-12-18T08:00:00.000Z");

/* ============ durações por estado ============ */

describe("duracoesPorEstado: o histórico cronometra", () => {
  test("cada estado soma as suas passagens em dias", () => {
    const dur = duracoesPorEstado(HISTORICO, AGORA);
    expect(dur.aguarda_obra).toEqual([4, 2]);
    expect(dur.devolvida_fechar).toEqual([5]);
    expect(dur.recebida).toEqual([1, 2, 1]);
  });
  test("o estado actual conta até ao agora (ordem 3: 7 dias em com_obra)", () => {
    const dur = duracoesPorEstado(HISTORICO, AGORA);
    expect(dur.com_obra).toEqual([6, 7]);
  });
  test("re-entrada no com_obra cria passagens separadas", () => {
    const h = [
      T({ id: 1, ordem_id: 9, estado: "recebida", criado_em: "2026-12-01T00:00:00.000Z" }),
      T({ id: 2, ordem_id: 9, estado: "com_obra", criado_em: "2026-12-02T00:00:00.000Z" }),
      T({ id: 3, ordem_id: 9, estado: "operando", criado_em: "2026-12-04T00:00:00.000Z" }),
      T({ id: 4, ordem_id: 9, estado: "com_obra", criado_em: "2026-12-07T00:00:00.000Z" })
    ];
    const dur = duracoesPorEstado(h, new Date("2026-12-10T00:00:00.000Z"));
    expect(dur.com_obra).toEqual([2, 3]);
    expect(dur.operando).toEqual([3]);
  });
});

/* ============ fmtDias ============ */

describe("fmtDias: o vírgula do papel", () => {
  test("null viro '-' e o ponto vira vírgula", () => {
    expect(fmtDias(null)).toBe("-");
    expect(fmtDias(18)).toBe("18 dias");
    expect(fmtDias(6.5)).toBe("6,5 dias");
    expect(fmtDias(0)).toBe("0 dias");
  });
});

/* ============ a agregação completa ============ */

describe("agregarPainel: os 4 grupos de números", () => {
  const r = agregarPainel(ORDENS, HISTORICO, 2026, AGORA);

  test("o quadro dos 6 estados conta as ordens", () => {
    expect(r.contagens.fechada).toBe(1);
    expect(r.contagens.aguarda_obra).toBe(1);
    expect(r.contagens.com_obra).toBe(1);
    expect(r.contagens.recebida).toBe(0);
  });

  test("quem tem a bola: 1 nossa, 1 da CdM (a fechada não tem bola)", () => {
    expect(r.bolaAgora).toEqual({ danmo: 1, cdm: 1 });
  });

  test("TEMPOS: ciclo completo 18 dias; CdM a dar obra 3; CdM a fechar 5; nossa parte 3,2", () => {
    expect(r.tempos.cicloMedioDias).toBe(18);
    expect(r.tempos.esperaObraDias).toBe(3);
    expect(r.tempos.fechoDias).toBe(5);
    expect(r.tempos.nossaDias).toBe(3.2);
    expect(r.tempos.ordensFechadas).toBe(1);
  });

  test("PARADAS: 2 máquinas paradas, 12 dias somados, a mais antiga é a EQ-003", () => {
    expect(r.paradas.agora).toBe(2);
    expect(r.paradas.diasParadosAgora).toBe(12);
    expect(r.paradas.maiorParada).toEqual({ maquina: "EQ-003", dias: 8 });
  });

  test("MÁQUINAS: topo pelos dias parados, a fechada conta para o histórico", () => {
    expect(r.maquinas.map((m) => m.maquina)).toEqual(["EQ-001", "EQ-003", "EQ-002"]);
    expect(r.maquinas[0].diasParados).toBe(18);
    expect(r.maquinas[0].abertas).toBe(0);
    expect(r.maquinas[0].estadoAtual).toBeNull();
    expect(r.maquinas[1].estadoAtual).toBe("com_obra");
    expect(r.maquinas[1].equipamento).toBe("Compactador");
    expect(r.maquinas[1].ultimaEntrada).toBe("2026-12-10");
  });

  test("a máquina normaliza-se: 'eq-001' e 'EQ-001' somam à mesma linha", () => {
    const r2 = agregarPainel(
      [O1, O({ id: 9, n_maquina: " eq-001 ", estado: "recebida", data_abertura: "2026-12-01" })],
      [...H1, T({ id: 99, ordem_id: 9, estado: "recebida", criado_em: "2026-12-01T00:00:00.000Z" })],
      2026,
      AGORA
    );
    expect(r2.maquinas.map((m) => m.maquina)).toEqual(["EQ-001"]);
    expect(r2.maquinas[0].ordens).toBe(2);
  });

  test("MENSAL: 1 aberta em Novembro, 2 abertas e 1 fechada em Dezembro", () => {
    expect(r.meses[10]).toEqual({ mes: 11, abertas: 1, fechadas: 0 });
    expect(r.meses[11]).toEqual({ mes: 12, abertas: 2, fechadas: 1 });
    expect(r.meses[0].abertas).toBe(0);
  });

  test("aceita o subset de colunas do link público (sem reclamar tipos)", () => {
    const sub: OrdemPainel[] = ORDENS.map((o) => ({
      n_maquina: o.n_maquina,
      equipamento: o.equipamento,
      data_abertura: o.data_abertura,
      data_fecho: o.data_fecho,
      estado: o.estado
    }));
    const r2 = agregarPainel(sub, HISTORICO, 2026, AGORA);
    expect(r2.tempos.cicloMedioDias).toBe(18);
    expect(r2.paradas.agora).toBe(2);
  });
});

/* ============ casos sem dados ============ */

describe("sem dados não se inventa número", () => {
  test("tabela vazia: médias null, paradas zero, frases só com a bola", () => {
    const r = agregarPainel([], [], 2026, AGORA);
    expect(r.tempos.cicloMedioDias).toBeNull();
    expect(r.tempos.esperaObraDias).toBeNull();
    expect(r.paradas.agora).toBe(0);
    expect(r.paradas.maiorParada).toBeNull();
    expect(r.maquinas).toEqual([]);
    const fr = frasesPainel(r);
    expect(fr).toHaveLength(1);
    expect(fr[0]).toContain("0 ordem(ns) do lado da Danmo");
  });
  test("obra fechada sem data de fecho não entra no ciclo", () => {
    const r = agregarPainel(
      [O({ estado: "fechada", data_fecho: null })],
      [],
      2026,
      AGORA
    );
    expect(r.tempos.cicloMedioDias).toBeNull();
    expect(r.tempos.ordensFechadas).toBe(1);
  });
});

/* ============ as frases de destaque ============ */

describe("frasesPainel: o que os dados dizem", () => {
  const r = agregarPainel(ORDENS, HISTORICO, 2026, AGORA);
  const fr = frasesPainel(r);

  test("contam o ciclo, o lado da CdM e a nossa parte", () => {
    expect(fr.some((f) => f.includes("ciclo completo") && f.includes("18 dias"))).toBe(true);
    expect(fr.some((f) => f.includes("A CdM levou 3 dias") && f.includes("nº de obra"))).toBe(true);
    expect(fr.some((f) => f.includes("fechou em 5 dias"))).toBe(true);
    expect(fr.some((f) => f.includes("3,2 dias por passagem"))).toBe(true);
  });
  test("contam as paradas e a bola, com o nome da máquina mais antiga", () => {
    expect(fr.some((f) => f.includes("2 máquina(s)") && f.includes("EQ-003") && f.includes("8 dias"))).toBe(true);
    expect(fr.some((f) => f.includes("Quem tem a bola agora: 1 ordem(ns) do lado da Danmo e 1 do lado da CdM"))).toBe(true);
  });
});
