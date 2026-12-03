/**
 * numeros-server.ts - Consultas dos números do Início ("Trabalho de hoje").
 *
 * Mesma doutrina do avisos-server.ts: lê a base servidor a servidor e
 * FALHA MACIO. Cada módulo corre isolado dentro de try/catch: o que
 * não responder fica SEM números no Home (o cartão continua lá, só não
 * mostra a conta) e NADA aqui pode partir o Início. As regras de cálculo
 * são as funções puras do numeros-home.ts, que usam os juízes de cada
 * módulo - nada de contas paralelas.
 *
 * Só corre quando a pessoa TEM permissão de ver o módulo (os gates
 * chegam do page.tsx, que já validou a matriz): quem não vê o Stock não
 * gera nem uma linha de consulta dele.
 */

import { chavesConfiguradas, query, queryTudo } from "@/lib/supabase";
import { dataHojeISO, type OrdemServico } from "@/lib/oficina";
import type { Material, MovimentoStock } from "@/lib/stock";
import type { CampanhaHST } from "@/lib/hst";
import {
  resumoFerramentaria,
  resumoHst,
  resumoOficina,
  resumoStock,
  type MovimentoRua,
  type NumerosHome
} from "@/lib/numeros-home";

/** Portas do Home: uma por cartão, decidida pelas permissões da pessoa. */
export type GatesHome = {
  oficina: boolean;
  stock: boolean;
  ferramentaria: boolean;
  hst: boolean;
  adminFerias: boolean;
  adminAquisicao: boolean;
};

/* ============ Um coletor por cartão (cada um falha macio) ============ */

async function numerosOficina(): Promise<NumerosHome["oficina"]> {
  try {
    // 2 colunas bastam: o juiz eObraNaOficina só olha o status_atual.
    const ordens = await queryTudo<OrdemServico>(
      "ordens_servico",
      "select=status_atual,status_fisico"
    );
    return resumoOficina(ordens);
  } catch {
    return undefined;
  }
}

async function numerosStock(): Promise<NumerosHome["stock"]> {
  try {
    const [movimentos, materiais] = await Promise.all([
      queryTudo<MovimentoStock>(
        "stock_movimentos",
        "select=material_id,tipo,estado,quantidade"
      ),
      queryTudo<Material>("materiais", "select=id,ativo,stock_minimo")
    ]);
    return resumoStock(movimentos, materiais);
  } catch {
    return undefined;
  }
}

async function numerosFerramentaria(): Promise<NumerosHome["ferramentaria"]> {
  try {
    // Só as linhas ABERTAS (sem devolução): é a lista da rua inteira,
    // a mesma doutrina do relatório "Na Rua" da Ferramentaria.
    const rua = await queryTudo<MovimentoRua>(
      "tool_movements",
      "select=tipo,data_devolucao,prazo_devolucao&tipo=eq.emprestimo&data_devolucao=is.null"
    );
    return resumoFerramentaria(rua, dataHojeISO());
  } catch {
    return undefined;
  }
}

async function numerosHst(): Promise<NumerosHome["hst"]> {
  try {
    const hoje = dataHojeISO();
    const abertas = await queryTudo<CampanhaHST>(
      "hst_tensao_campanhas",
      "select=id,numero,inicio&estado=eq.aberta&order=numero.desc"
    );
    const campanha = abertas[0] || null;
    let nomes: (string | null)[] = [];
    if (campanha) {
      const membros = await queryTudo<{ colaborador_nome: string | null }>(
        "hst_tensao_campanha",
        `select=colaborador_nome&campanha_id=eq.${campanha.id}&ativo=eq.true`
      );
      nomes = membros.map((m) => m.colaborador_nome);
    }
    const medicoesHoje = await query<{ colaborador_nome: string | null; data_medicao: string | null }>(
      "hst_medicoes_tensao",
      `select=colaborador_nome,data_medicao&data_medicao=gte.${hoje}`
    );
    return resumoHst({ campanha, membrosNomes: nomes, medicoes: medicoesHoje, hoje });
  } catch {
    return undefined;
  }
}

async function numerosAdmin(gates: { ferias: boolean; aquisicao: boolean }): Promise<NumerosHome["admin"]> {
  try {
    const hoje = dataHojeISO();
    const ano = Number(hoje.slice(0, 4));
    const mes = hoje.slice(0, 7);
    const [ferias, pedidos] = await Promise.all([
      gates.ferias
        ? query<{ id: string }>(
            "ferias_plano",
            `select=id&data_inicio=lte.${hoje}&data_fim=gte.${hoje}`
          ).catch(() => null)
        : Promise.resolve(null),
      gates.aquisicao
        ? query<{ data_pedido: string }>(
            "aquisicao_pedidos",
            `select=data_pedido&ano=eq.${ano}`
          ).catch(() => null)
        : Promise.resolve(null)
    ]);
    if (!ferias && !pedidos) return undefined;
    return {
      feriasHoje: ferias ? ferias.length : null,
      aquisicaoMes: pedidos
        ? pedidos.filter((p) => String(p.data_pedido || "").slice(0, 7) === mes).length
        : null
    };
  } catch {
    return undefined;
  }
}

/* ============ Coletor do Início (tudo em paralelo, falha macio) ============ */

export async function numerosDoHome(gates: GatesHome): Promise<NumerosHome> {
  if (!chavesConfiguradas()) return {};
  const [oficina, stock, ferramentaria, hst, admin] = await Promise.all([
    gates.oficina ? numerosOficina() : Promise.resolve(undefined),
    gates.stock ? numerosStock() : Promise.resolve(undefined),
    gates.ferramentaria ? numerosFerramentaria() : Promise.resolve(undefined),
    gates.hst ? numerosHst() : Promise.resolve(undefined),
    gates.adminFerias || gates.adminAquisicao
      ? numerosAdmin({ ferias: gates.adminFerias, aquisicao: gates.adminAquisicao })
      : Promise.resolve(undefined)
  ]);
  const saida: NumerosHome = {};
  if (oficina) saida.oficina = oficina;
  if (stock) saida.stock = stock;
  if (ferramentaria) saida.ferramentaria = ferramentaria;
  if (hst) saida.hst = hst;
  if (admin) saida.admin = admin;
  return saida;
}
