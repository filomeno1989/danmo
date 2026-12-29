/**
 * Testes da lógica pura das ÉPOCAS FESTIVAS (Fase 13): fuso de Maputo
 * no formato mês-dia, vigor com extremos incluídos, épocas que viram o
 * ano (Natal e Fim de Ano), interruptor forçar e normalização das
 * linhas da base. Correm com: bun test tests/logica_epocas_festivas.test.ts
 */

import { describe, expect, test } from "bun:test";

const {
  epocaEmVigor,
  epocasEmVigor,
  mesDiaValido,
  mmDiaMaputo,
  mensagemDaEpoca,
  normalizarEpoca,
  EPOCAS_ESTRUTURA
} = await import("@/lib/epocas-festivas");
import type { EpocaFestiva } from "@/lib/epocas-festivas";

function epoca(parcial: Partial<EpocaFestiva>): EpocaFestiva {
  return {
    id: "ep-teste",
    nome: "Época de teste",
    mensagem: "",
    tema: "festa",
    inicio: "12-25",
    fim: "12-26",
    ativa: true,
    forcar: false,
    ...parcial
  };
}

describe("mesDiaValido", () => {
  test("aceita mes-dia reais (1-12, 1-31)", () => {
    expect(mesDiaValido("01-01")).toBe(true);
    expect(mesDiaValido("12-25")).toBe(true);
    expect(mesDiaValido("02-29")).toBe(true); // formato: dia até 31
  });
  test("recusa formatos e intervalos errados", () => {
    expect(mesDiaValido("2026-12-25")).toBe(false);
    expect(mesDiaValido("25-12")).toBe(false);
    expect(mesDiaValido("13-01")).toBe(false);
    expect(mesDiaValido("00-10")).toBe(false);
    expect(mesDiaValido("12-32")).toBe(false);
    expect(mesDiaValido("")).toBe(false);
    expect(mesDiaValido(null)).toBe(false);
    expect(mesDiaValido(undefined)).toBe(false);
  });
});

describe("mmDiaMaputo (fuso do portal, nunca a hora do aparelho)", () => {
  test("meio-dia em Maputo = mesmo dia", () => {
    expect(mmDiaMaputo(new Date("2026-12-29T10:00:00Z"))).toBe("12-29");
  });
  test("23:30 UTC ainda é o mesmo dia em Maputo (UTC+2)", () => {
    expect(mmDiaMaputo(new Date("2026-03-05T21:30:00Z"))).toBe("03-05");
  });
  test("viragem do ano: 23:00 UTC de 31/12 já é 1 de Janeiro em Maputo", () => {
    expect(mmDiaMaputo(new Date("2026-12-31T23:00:00Z"))).toBe("01-01");
  });
});

describe("epocaEmVigor", () => {
  test("desligada: nunca entra em vigor", () => {
    expect(epocaEmVigor(epoca({ ativa: false }), "12-25")).toBe(false);
  });
  test("forçada: entra em vigor em qualquer dia", () => {
    expect(epocaEmVigor(epoca({ forcar: true }), "07-15")).toBe(true);
  });
  test("intervalo normal com extremos incluídos", () => {
    const e = epoca({ inicio: "12-15", fim: "12-20" });
    expect(epocaEmVigor(e, "12-14")).toBe(false);
    expect(epocaEmVigor(e, "12-15")).toBe(true);
    expect(epocaEmVigor(e, "12-18")).toBe(true);
    expect(epocaEmVigor(e, "12-20")).toBe(true);
    expect(epocaEmVigor(e, "12-21")).toBe(false);
  });
  test("época de um dia só", () => {
    const e = epoca({ inicio: "01-01", fim: "01-01" });
    expect(epocaEmVigor(e, "01-01")).toBe(true);
    expect(epocaEmVigor(e, "01-02")).toBe(false);
    expect(epocaEmVigor(e, "12-31")).toBe(false);
  });
  test("época que VIRA O ANO (Natal e Fim de Ano: 12-15 -> 01-02)", () => {
    const e = epoca({ inicio: "12-15", fim: "01-02" });
    expect(epocaEmVigor(e, "12-14")).toBe(false);
    expect(epocaEmVigor(e, "12-15")).toBe(true);
    expect(epocaEmVigor(e, "12-29")).toBe(true);
    expect(epocaEmVigor(e, "12-31")).toBe(true);
    expect(epocaEmVigor(e, "01-01")).toBe(true);
    expect(epocaEmVigor(e, "01-02")).toBe(true);
    expect(epocaEmVigor(e, "01-03")).toBe(false);
    expect(epocaEmVigor(e, "07-01")).toBe(false);
  });
  test("datas inválidas: não entra em vigor (a não ser forçada)", () => {
    expect(epocaEmVigor(epoca({ inicio: "lixo" }), "12-25")).toBe(false);
    expect(epocaEmVigor(epoca({ inicio: "lixo", forcar: true }), "12-25")).toBe(true);
  });
});

describe("epocasEmVigor", () => {
  test("filtra e ignora lista inexistente", () => {
    const lista = [
      epoca({ id: "a", inicio: "12-01", fim: "12-31" }),
      epoca({ id: "b", ativa: false }),
      epoca({ id: "c", inicio: "01-01", fim: "01-05" })
    ];
    const r = epocasEmVigor(lista, "12-25");
    expect(r.map((e) => e.id)).toEqual(["a"]);
    expect(epocasEmVigor(null as unknown as EpocaFestiva[], "12-25")).toEqual([]);
  });
});

describe("mensagemDaEpoca", () => {
  test("usa a mensagem quando existe e cai para o nome quando não", () => {
    expect(mensagemDaEpoca(epoca({ mensagem: "Boas Festas!" }))).toBe("Boas Festas!");
    expect(mensagemDaEpoca(epoca({ mensagem: "   " }))).toBe("Época de teste");
  });
});

describe("normalizarEpoca (linhas da config_sistema)", () => {
  test("linha completa passa e é cortada aos limites", () => {
    const r = normalizarEpoca({
      id: " natal_fim_ano ",
      nome: "Natal e Fim de Ano",
      mensagem: "  Boas Festas e um Próspero Ano 2027! ",
      tema: "natal",
      inicio: "12-15",
      fim: "01-02",
      ativa: true,
      forcar: false
    });
    expect(r).toEqual({
      id: "natal_fim_ano",
      nome: "Natal e Fim de Ano",
      mensagem: "Boas Festas e um Próspero Ano 2027!",
      tema: "natal",
      inicio: "12-15",
      fim: "01-02",
      ativa: true,
      forcar: false
    });
  });
  test("tema estranho cai para festa; datas estranhas caem para 12-25", () => {
    const r = normalizarEpoca({ id: "x", nome: "X", tema: "carnaval", inicio: "?", fim: null });
    expect(r?.tema).toBe("festa");
    expect(r?.inicio).toBe("12-25");
    expect(r?.fim).toBe("12-25");
  });
  test("booleanos vindo como texto também são aceites", () => {
    const r = normalizarEpoca({ id: "x", nome: "X", ativa: "true", forcar: "true" });
    expect(r?.ativa).toBe(true);
    expect(r?.forcar).toBe(true);
  });
  test("sem id ou sem nome: devolve null (linha inutilizável)", () => {
    expect(normalizarEpoca(null)).toBeNull();
    expect(normalizarEpoca("lixo")).toBeNull();
    expect(normalizarEpoca({ nome: "sem id" })).toBeNull();
    expect(normalizarEpoca({ id: "sem nome" })).toBeNull();
  });
});

describe("modo estrutura (testes visuais e dev sem chaves)", () => {
  test("traz os 10 feriados de Moçambique + Natal e Fim de Ano activa e forçada", () => {
    expect(EPOCAS_ESTRUTURA.length).toBe(11);
    const natalFimAno = EPOCAS_ESTRUTURA.find((e) => e.id === "natal_fim_ano");
    expect(natalFimAno?.ativa).toBe(true);
    expect(natalFimAno?.forcar).toBe(true);
    expect(natalFimAno?.inicio).toBe("12-15");
    expect(natalFimAno?.fim).toBe("01-02");
    const feriados = EPOCAS_ESTRUTURA.filter((e) => e.id !== "natal_fim_ano");
    expect(feriados.every((e) => !e.ativa && !e.forcar)).toBe(true);
    // Os 10 feriados oficiais que o Filomeno indicou, todos presentes:
    const ids = EPOCAS_ESTRUTURA.map((e) => e.id);
    expect(ids).toEqual([
      "ano_novo",
      "herois_mocambicanos",
      "mulher_mocambicana",
      "trabalhadores",
      "independencia",
      "cidade_beira",
      "vitoria",
      "forcas_armadas",
      "paz_reconciliacao",
      "natal",
      "natal_fim_ano"
    ]);
  });
});
