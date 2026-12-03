/**
 * Provas de LÓGICA dos números do Início ("Trabalho de hoje").
 *
 * Os colectores puros do numeros-home.ts reutilizam os juízes de cada
 * módulo (eObraNaOficina da Oficina, estadoPosicao do Stock,
 * estaAtrasada da Ferramentaria, diasDeCampanha do HST). Aqui provamos
 * as contas que o Home mostra: obras avariadas, materiais em alerta
 * (pendentes nunca contam), ferramentas na rua com o prazo passado,
 * e quem da campanha já mediu hoje.
 */

import { describe, expect, test } from "bun:test";
import {
  resumoFerramentaria,
  resumoHst,
  resumoOficina,
  resumoStock,
  rotuloCampanhaHome,
  type MovimentoRua
} from "@/lib/numeros-home";
import type { OrdemServico } from "@/lib/oficina";
import type { Material, MovimentoStock } from "@/lib/stock";

function ordem(status_atual: string, status_fisico: string | null): OrdemServico {
  return {
    id: 1,
    equipment_id: 1,
    status_atual,
    status_fisico,
    active: true
  } as OrdemServico;
}

function material(id: string, stock_minimo: number | null, ativo = true): Material {
  return {
    id,
    referencia: `REF-${id}`,
    nome: `Material ${id}`,
    unidade: "Un",
    preco_mzn: null,
    ativo,
    stock_minimo
  };
}

function movimento(
  material_id: string,
  tipo: "entrada" | "saida",
  quantidade: number,
  estado: "pendente" | "confirmado" = "confirmado"
): MovimentoStock {
  return {
    id: `${material_id}-${tipo}-${quantidade}-${estado}`,
    tipo,
    estado,
    material_id,
    quantidade,
    data_movimento: "2026-12-01",
    data_confirmacao: estado === "confirmado" ? "2026-12-01" : null,
    fornecedor: null,
    numero_po: null,
    numero_requisicao: null,
    departamento: null,
    finalidade: null,
    colaborador_id: null,
    observacoes: null,
    criado_em: "2026-12-01T08:00:00Z",
    comprador_nome: null,
    recebedor_nome: null,
    fornecedor_saida: null,
    colaborador_nome: null,
    preco_unitario: null
  };
}

describe("numeros-home: oficina", () => {
  test("conta só as obras na oficina (Fechada e CdM ficam fora)", () => {
    const ordens = [
      ordem("Aberta (DTEC)", "Avariada"),
      ordem("Supervisão", "Avariada"),
      ordem("Chefe da Oficina", "Revisão/Manutenção"),
      ordem("Fechada", "Concluído"),
      ordem("CdM", "Concluído")
    ];
    const r = resumoOficina(ordens);
    expect(r.abertas).toBe(3);
    expect(r.avariadas).toBe(2);
  });

  test("sem avariadas, a conta fica a zero", () => {
    const r = resumoOficina([ordem("Supervisão", "Inspeção")]);
    expect(r.abertas).toBe(1);
    expect(r.avariadas).toBe(0);
  });

  test("base vazia dá zeros honestos", () => {
    expect(resumoOficina([])).toEqual({ abertas: 0, avariadas: 0 });
  });
});

describe("numeros-home: stock", () => {
  test("alerta conta baixo e esgotado; pendentes não mexem", () => {
    const materiais = [
      material("m1", 5), // 10 entradas, 8 saídas = 2 <= 5 -> Stock Baixo
      material("m2", 0), // só entrada pendente -> 0 -> Esgotado
      material("m3", 0, false), // inactivo -> fora da conta
      material("m4", 10) // 20 entradas -> OK
    ];
    const movimentos = [
      movimento("m1", "entrada", 10),
      movimento("m1", "saida", 8),
      movimento("m2", "entrada", 3, "pendente"),
      movimento("m4", "entrada", 20)
    ];
    const r = resumoStock(movimentos, materiais);
    expect(r.activos).toBe(3);
    expect(r.alerta).toBe(2);
    expect(r.esgotados).toBe(1);
  });

  test("tudo OK dá alerta zero", () => {
    const r = resumoStock(
      [movimento("m1", "entrada", 30)],
      [material("m1", 5)]
    );
    expect(r.alerta).toBe(0);
    expect(r.esgotados).toBe(0);
    expect(r.activos).toBe(1);
  });
});

describe("numeros-home: ferramentaria", () => {
  test("na rua e atrasadas (o mesmo juiz estaAtrasada do painel)", () => {
    const hoje = "2026-12-03";
    const movimentos: MovimentoRua[] = [
      { tipo: "emprestimo", data_devolucao: null, prazo_devolucao: "2026-12-01" }, // atrasada
      { tipo: "emprestimo", data_devolucao: null, prazo_devolucao: "2026-12-05" }, // na rua, no prazo
      { tipo: "emprestimo", data_devolucao: null, prazo_devolucao: hoje }, // vence hoje, ainda não atrasa
      { tipo: "emprestimo", data_devolucao: "2026-12-02", prazo_devolucao: "2026-11-30" }, // já voltou
      { tipo: "devolucao", data_devolucao: "2026-12-02", prazo_devolucao: null } // não é empréstimo
    ];
    const r = resumoFerramentaria(movimentos, hoje);
    expect(r.naRua).toBe(3);
    expect(r.atrasadas).toBe(1);
  });

  test("sem empréstimos abertos, zeros honestos", () => {
    expect(resumoFerramentaria([], "2026-12-03")).toEqual({ naRua: 0, atrasadas: 0 });
  });
});

describe("numeros-home: hst", () => {
  const hoje = "2026-12-03";

  test("campanha aberta: dia da campanha e quem já mediu hoje", () => {
    const r = resumoHst({
      campanha: { numero: 2, inicio: "2026-12-01" },
      membrosNomes: ["Ana", " Beto ", null, "   ", "Cila"],
      medicoes: [
        { colaborador_nome: "Ana", data_medicao: `${hoje}T08:00` },
        { colaborador_nome: "Beto", data_medicao: `${hoje}T09:00` },
        { colaborador_nome: "Cila", data_medicao: "2026-12-02T08:00" },
        { colaborador_nome: "Danilo", data_medicao: `${hoje}T07:00` }
      ],
      hoje
    });
    expect(r.campanhaNumero).toBe(2);
    expect(r.diasCampanha).toBe(3); // dia 1 = abertura
    expect(r.membros).toBe(3); // Ana, Beto, Cila (null e espaços fora)
    expect(r.medidosHoje).toBe(2); // Ana e Beto; Cila mediu ontem; Danilo não é membro
  });

  test("sem campanha aberta, números a zero e rótulo honesto", () => {
    const r = resumoHst({ campanha: null, membrosNomes: [], medicoes: [], hoje });
    expect(r.campanhaNumero).toBeNull();
    expect(r.diasCampanha).toBe(0);
    expect(r.membros).toBe(0);
    expect(r.medidosHoje).toBe(0);
    expect(rotuloCampanhaHome(r.campanhaNumero, r.diasCampanha)).toBe("Sem campanha aberta");
  });

  test("rótulo da campanha segue o padrão de 2 dígitos do módulo", () => {
    expect(rotuloCampanhaHome(1, 1)).toBe("Campanha 01 · dia 1");
    expect(rotuloCampanhaHome(12, 47)).toBe("Campanha 12 · dia 47");
    expect(rotuloCampanhaHome(3, 0)).toBe("Campanha 03");
  });
});
