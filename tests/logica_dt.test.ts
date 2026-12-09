/**
 * Provas de LÓGICA do Departamento Técnico (Diário de Bordo).
 *
 * Cobre: o juiz do odómetro (km percorridos, para trás, viagem em
 * curso), as validações partilhadas ecrã/API (viagem e viatura),
 * matrículas duplicadas sem acentos/espaços, períodos de mês, os
 * totais que o papel nunca deu (statsMes, série dos 12 meses, por
 * viatura com inactivas de auditoria), as frases dos destaques, o
 * CSV com BOM e a ordenação da folha fiel.
 */

import { describe, expect, test } from "bun:test";
import {
  MESES_PT,
  abasteceu,
  anoValido,
  chaveMatricula,
  csvDiario,
  custoLitroMedio,
  emCurso,
  fmtData,
  fmtKm,
  fmtMTn,
  frasesDestaques,
  fraseMesMaisPesado,
  kmPercorrido,
  linhasFiel,
  matriculaDuplicada,
  mesValido,
  num,
  odometroRetrocede,
  periodoDoMes,
  problemaViagem,
  problemaViatura,
  serieMensal,
  statsMes,
  statsPorViatura,
  viagensDoMes,
  type ViagemComViatura,
  type Viatura
} from "@/lib/dt";

/* ============ helpers de fixtures ============ */

const V = (parcelares: Partial<ViagemComViatura>): ViagemComViatura => ({
  id: 1,
  viatura_id: 1,
  data: "2026-10-03",
  hora_saida: "08:00",
  km_saida: 31500,
  objetivo: "Trabalho na obra",
  local_saida: "Porto",
  hora_chegada: "10:00",
  local_chegada: "Porto",
  km_chegada: 31530,
  litros: null,
  valor_abastecimento: null,
  condutor: "Jones Gordo",
  ...parcelares
});

const VIATURAS: Viatura[] = [
  { id: 1, marca_modelo: "Toyota Hilux", matricula: "AO-33-LSD", condutor_habitual: "Jones Gordo", active: true },
  { id: 2, marca_modelo: "Nissan NP200", matricula: "AQ-45-SDA", condutor_habitual: null, active: true },
  { id: 3, marca_modelo: "Isuzu NPR", matricula: "AR-77-MOZ", condutor_habitual: null, active: false }
];

/* ============ odómetro ============ */

describe("odómetro", () => {
  test("kmPercorrido: viagem fechada com odómetro certo", () => {
    expect(kmPercorrido(V({}))).toBe(30);
  });
  test("kmPercorrido: faltou o km de chegada (viagem em curso) -> null", () => {
    expect(kmPercorrido(V({ km_chegada: null }))).toBeNull();
  });
  test("kmPercorrido: odómetro para trás -> null (e não km negativo)", () => {
    expect(kmPercorrido(V({ km_saida: 31620, km_chegada: 31600 }))).toBeNull();
  });
  test("kmPercorrido: aceita km vindos como texto do PostgREST", () => {
    expect(kmPercorrido(V({ km_saida: "31500", km_chegada: "31530" }))).toBe(30);
  });
  test("odometroRetrocede marca exactamente a viagem contraditória", () => {
    expect(odometroRetrocede(V({ km_saida: 31620, km_chegada: 31600 }))).toBe(true);
    expect(odometroRetrocede(V({}))).toBe(false);
    expect(odometroRetrocede(V({ km_chegada: null }))).toBe(false);
  });
  test("emCurso: saiu mas não chegou", () => {
    expect(emCurso(V({ hora_chegada: null, km_chegada: null }))).toBe(true);
    expect(emCurso(V({}))).toBe(false);
    expect(emCurso(V({ hora_chegada: "10:00", km_chegada: null }))).toBe(false);
  });
  test("abasteceu: litros ou valor, nunca os dois vazios", () => {
    expect(abasteceu(V({ litros: 40, valor_abastecimento: 2900 }))).toBe(true);
    expect(abasteceu(V({ litros: 0, valor_abastecimento: 100 }))).toBe(true);
    expect(abasteceu(V({}))).toBe(false);
  });
  test("num: vazio e lixo viram null, números decentes passam", () => {
    expect(num("")).toBeNull();
    expect(num(null)).toBeNull();
    expect(num("abc")).toBeNull();
    expect(num("40.5")).toBe(40.5);
    expect(num(0)).toBe(0);
  });
});

/* ============ validações ============ */

describe("validações", () => {
  test("viagem boa não tem problemas", () => {
    expect(
      problemaViagem({ data: "2026-10-03", viatura_id: 1, km_saida: 100, km_chegada: 150 })
    ).toEqual([]);
  });
  test("sem data e sem viatura são bloqueantes", () => {
    const p = problemaViagem({ data: "", viatura_id: null });
    expect(p.join(" ")).toContain("Data");
    expect(p.join(" ")).toContain("viatura");
  });
  test("hora com formato errado é apanhada", () => {
    const p = problemaViagem({ data: "2026-10-03", viatura_id: 1, hora_saida: "8h30" });
    expect(p.join(" ")).toContain("HH:MM");
  });
  test("km negativo e lixo numérico são apanhados", () => {
    const p = problemaViagem({
      data: "2026-10-03",
      viatura_id: 1,
      km_saida: -5,
      litros: "quarenta"
    });
    expect(p.length).toBe(2);
  });
  test("odómetro para trás vira problema próprio (confirmável)", () => {
    const p = problemaViagem({
      data: "2026-10-03",
      viatura_id: 1,
      km_saida: 31620,
      km_chegada: 31600
    });
    expect(p.length).toBe(1);
    expect(p[0].startsWith("O odómetro")).toBe(true);
  });
  test("viatura sem marca/matrícula não passa", () => {
    expect(problemaViatura({ marca_modelo: "", matricula: "" }).length).toBe(2);
    expect(problemaViatura({ marca_modelo: "Toyota Hilux", matricula: "AO" }).length).toBe(1);
    expect(problemaViatura({ marca_modelo: "Toyota Hilux", matricula: "AO-33-LSD" })).toEqual([]);
  });
  test("chaveMatricula: só letras e números, maiúsculas, sem acentos", () => {
    expect(chaveMatricula("ao-33-lsd")).toBe("AO33LSD");
    expect(chaveMatricula("  AO   33 LSD ")).toBe("AO33LSD");
  });
  test("matriculaDuplicada acha por chave e ignora a própria linha", () => {
    expect(matriculaDuplicada(VIATURAS, "ao 33 lsd")).toBe(true);
    expect(matriculaDuplicada(VIATURAS, "AS-12-QA")).toBe(false);
    expect(matriculaDuplicada(VIATURAS, "AO-33-LSD", 1)).toBe(false);
  });
});

/* ============ períodos ============ */

describe("períodos", () => {
  test("periodoDoMes respeita 28, 29, 30 e 31 dias", () => {
    expect(periodoDoMes(2026, 2).ate).toBe("2026-02-28");
    expect(periodoDoMes(2024, 2).ate).toBe("2024-02-29");
    expect(periodoDoMes(2026, 4).ate).toBe("2026-04-30");
    expect(periodoDoMes(2026, 10).ate).toBe("2026-10-31");
    expect(periodoDoMes(2026, 10).de).toBe("2026-10-01");
  });
  test("mesValido e anoValido", () => {
    expect(mesValido(10)).toBe(10);
    expect(mesValido(0)).toBeNull();
    expect(mesValido(13)).toBeNull();
    expect(mesValido("x")).toBeNull();
    expect(anoValido("2026")).toBe(2026);
    expect(anoValido("lixo")).toBeGreaterThan(2000);
  });
  test("viagensDoMes filtra e ordena por data e hora de saída", () => {
    const viagens = [
      V({ id: 2, data: "2026-10-10", hora_saida: "06:00" }),
      V({ id: 1, data: "2026-10-10", hora_saida: "05:00" }),
      V({ id: 3, data: "2026-09-30" }),
      V({ id: 4, data: "2026-11-01" })
    ];
    const mes = viagensDoMes(viagens, 2026, 10);
    expect(mes.map((v) => v.id)).toEqual([1, 2]);
  });
});

/* ============ estatísticas ============ */

describe("estatísticas", () => {
  const VIAGENS = [
    V({ id: 11, data: "2026-10-03", km_saida: 31522, km_chegada: 31550 }), // 28 km
    V({
      id: 12,
      data: "2026-10-10",
      km_saida: 31550,
      km_chegada: 31590, // 40 km
      litros: 40,
      valor_abastecimento: 2900
    }),
    V({ id: 13, data: "2026-10-15", hora_chegada: null, km_chegada: null }), // em curso
    V({ id: 14, data: "2026-10-20", km_saida: 31620, km_chegada: 31600 }), // para trás
    V({ id: 21, viatura_id: 2, data: "2026-09-05", km_saida: 800, km_chegada: 1000 }), // 200
    V({ id: 31, viatura_id: 3, data: "2026-08-10", km_saida: 5000, km_chegada: 5200 }) // 200
  ];

  test("statsMes: km reais só de viagens válidas, litros e custo contados", () => {
    const s = statsMes(VIAGENS);
    expect(s.viagens).toBe(6);
    expect(s.km).toBe(28 + 40 + 200 + 200);
    expect(s.litros).toBe(40);
    expect(s.custo).toBe(2900);
    expect(s.abastecimentos).toBe(1);
  });
  test("custoLitroMedio: só nas viagens com litros E valor", () => {
    expect(custoLitroMedio(VIAGENS)).toBe(72.5);
    expect(custoLitroMedio([V({ litros: 40, valor_abastecimento: null })])).toBeNull();
  });
  test("serieMensal: 12 meses com os valores no mês certo", () => {
    const serie = serieMensal(VIAGENS, 2026);
    expect(serie.length).toBe(12);
    expect(serie[7].km).toBe(200); // Agosto
    expect(serie[8].km).toBe(200); // Setembro
    expect(serie[9].km).toBe(68); // Outubro
    expect(serie[9].abastecimentos).toBe(1);
    expect(serie[11].km).toBe(0);
    const serie2025 = serieMensal(VIAGENS, 2025);
    expect(serie2025.every((m) => m.km === 0)).toBe(true);
  });
  test("statsPorViatura: a mais rodada no topo, activas sem dados entram, inactivas sem dados não", () => {
    const linhas = statsPorViatura(VIAGENS, VIATURAS);
    expect(linhas[0].id).toBe(2); // 200 km
    expect(linhas.map((l) => l.id)).toContain(1);
    expect(linhas.find((l) => l.id === 1)?.km).toBe(68);
    expect(linhas.find((l) => l.id === 3)?.active).toBe(false);
    expect(linhas.find((l) => l.id === 3)?.km).toBe(200);
    // viatura activa nova sem viagens entra com zeros
    const comNova = statsPorViatura(VIAGENS, [
      ...VIATURAS,
      { id: 4, marca_modelo: "Mitsubishi L200", matricula: "AS-12-QA", active: true }
    ]);
    expect(comNova.find((l) => l.id === 4)?.km).toBe(0);
  });
});

/* ============ destaques ============ */

describe("destaques", () => {
  const totais = { viagens: 8, km: 812, litros: 40, custo: 2900, abastecimentos: 1 };
  const porViatura = [
    { id: 2, nome: "Nissan NP200", matricula: "AQ-45-SDA", active: true, viagens: 2, km: 450, litros: 0, custo: 0 },
    { id: 1, nome: "Toyota Hilux", matricula: "AO-33-LSD", active: true, viagens: 5, km: 162, litros: 40, custo: 2900 },
    { id: 3, nome: "Isuzu NPR", matricula: "AR-77-MOZ", active: false, viagens: 1, km: 200, litros: 0, custo: 0 }
  ];

  test("viatura dominante (>= 50%) entra na frase", () => {
    const frases = frasesDestaques(totais, null, porViatura, null, 72.5);
    expect(frases.join(" | ")).toContain("Nissan NP200 (AQ-45-SDA) concentrou 55%");
    expect(frases.join(" | ")).toContain("72,5 MTn por litro");
  });
  test("comparação com o mês anterior sobe e desce", () => {
    const anterior = { viagens: 1, km: 400, litros: 0, custo: 0, abastecimentos: 0 };
    const subiu = frasesDestaques(totais, anterior, [], "Setembro");
    expect(subiu.join(" ")).toContain("Km subiram 103% face a Setembro");
    const desceu = frasesDestaques(
      { ...totais, km: 300 },
      anterior,
      [],
      "Setembro"
    );
    expect(desceu.join(" ")).toContain("Km desceram 25% face a Setembro");
  });
  test("sem dados não há frase", () => {
    const zero = { viagens: 0, km: 0, litros: 0, custo: 0, abastecimentos: 0 };
    expect(frasesDestaques(zero, null, [], null)).toEqual([]);
  });
  test("fraseMesMaisPesado: o mês mais rodado e nada sem dados", () => {
    const frase = fraseMesMaisPesado([
      { mes: 9, km: 294 },
      { mes: 10, km: 318 },
      { mes: 8, km: 200 }
    ]);
    expect(frase).toBe(`Outubro foi o mês mais rodado: 318 km.`);
    expect(fraseMesMaisPesado([{ mes: 10, km: 0 }])).toBeNull();
  });
});

/* ============ folha fiel e CSV ============ */

describe("folha fiel e CSV", () => {
  test("linhasFiel: data e hora de saída ascendentes", () => {
    const ordenadas = linhasFiel([
      V({ id: 2, data: "2026-10-10", hora_saida: "06:00" }),
      V({ id: 1, data: "2026-10-03" }),
      V({ id: 3, data: "2026-10-10", hora_saida: "05:00" })
    ]);
    expect(ordenadas.map((v) => v.id)).toEqual([1, 3, 2]);
  });
  test("csvDiario: começa com BOM, separa com ; e traz km feito", () => {
    const csv = csvDiario([
      V({ id: 11, data: "2026-10-03", hora_saida: "08:29", km_saida: 31522, km_chegada: 31550, litros: 40, valor_abastecimento: 2900 })
    ]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("Data;Hora saída;Km saída");
    expect(csv).toContain("2026-10-03;08:29;31522");
    expect(csv).toContain("Trabalho na obra");
    expect(csv).toContain("28;Jones Gordo;40;2900");
  });
});

/* ============ formatos ============ */

describe("formatos", () => {
  test("fmtKm agrupa com espaços", () => {
    expect(fmtKm(31522)).toBe("31 522");
    expect(fmtKm(812)).toBe("812");
    expect(fmtKm(null)).toBe("0");
  });
  test("fmtData em DD/MM/YYYY", () => {
    expect(fmtData("2026-10-03")).toBe("03/10/2026");
    expect(fmtData(null)).toBe("");
    expect(fmtData("lixo")).toBe("");
  });
  test("MESES_PT e fmtMTn reexportados batem com as libs de origem", () => {
    expect(MESES_PT[9]).toBe("Outubro");
    expect(fmtMTn(2900)).toBe("2 900,00 MTn");
  });
});
