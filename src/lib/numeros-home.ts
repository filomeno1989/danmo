/**
 * numeros-home.ts - Cérebro dos números do Início ("Trabalho de hoje").
 *
 * Funções PURAS (sem importar servidor nem navegador): juntam as
 * decisões que JÁ existem nas libs dos módulos (o juiz único de cada
 * módulo continua a ser ele) e devolvem os contadores que o Home mostra
 * em cada cartão. As consultas à base vivem no numeros-server.ts, que
 * chama estas funções dentro de try/catch e FALHA MACIO: um módulo sem
 * resposta simplesmente não mostra números, nunca parte o Início.
 *
 * O progresso de migração SAIU do Início (decisão do Filomeno): no
 * lugar de cartões "No ar" entraram números vivos do trabalho real.
 */

import { eObraNaOficina, type OrdemServico } from "@/lib/oficina";
import { estaAtrasada, type Movimento } from "@/lib/ferramentaria";
import {
  ESTADO_ESGOTADO,
  ESTADO_OK,
  calcularPosicoes,
  estadoPosicao,
  type Material,
  type MovimentoStock
} from "@/lib/stock";
import {
  diaTensao,
  diasDeCampanha
} from "@/lib/hst";

/* ============ Tipos que o Home recebe ============ */

export type NumerosOficina = { abertas: number; avariadas: number };
export type NumerosStock = { alerta: number; esgotados: number; activos: number };
export type NumerosFerramentaria = { naRua: number; atrasadas: number };

export type NumerosHst = {
  campanhaNumero: number | null; // null = sem campanha aberta
  diasCampanha: number; // dia N da campanha (0 sem campanha)
  membros: number; // pessoas no controle
  medidosHoje: number; // delas, quantas já têm medição hoje
};

export type NumerosAdmin = {
  feriasHoje: number | null; // null = sem permissão ou sem resposta
  aquisicaoMes: number | null;
};

export type NumerosHome = {
  oficina?: NumerosOficina;
  stock?: NumerosStock;
  ferramentaria?: NumerosFerramentaria;
  hst?: NumerosHst;
  admin?: NumerosAdmin;
};

/* ============ Juízes de cada cartão ============ */

/**
 * Oficina: obras "na oficina" (nem Fechada nem CdM, a MESMA regra do
 * painel) e quantas dessas estão com o estado físico Avariada.
 */
export function resumoOficina(ordens: OrdemServico[]): NumerosOficina {
  const abertas = ordens.filter(eObraNaOficina);
  return {
    abertas: abertas.length,
    avariadas: abertas.filter((o) => (o.status_fisico || "") === "Avariada").length
  };
}

/**
 * Stock: materiais ACTIVOS em alerta (Stock Baixo ou Esgotado) a partir
 * das posições calculadas pelos movimentos CONFIRMADOS (os pendentes
 * não mexem no stock, como sempre).
 */
export function resumoStock(movimentos: MovimentoStock[], materiais: Material[]): NumerosStock {
  const posicoes = calcularPosicoes(movimentos);
  const activos = materiais.filter((m) => m.ativo !== false);
  const estados = activos.map((m) => estadoPosicao(posicoes[m.id] || 0, m.stock_minimo));
  return {
    activos: activos.length,
    alerta: estados.filter((e) => e !== ESTADO_OK).length,
    esgotados: estados.filter((e) => e === ESTADO_ESGOTADO).length
  };
}

/** Movimento da ferramentaria com só as colunas que o juiz precisa. */
export type MovimentoRua = Pick<Movimento, "tipo" | "data_devolucao" | "prazo_devolucao">;

/**
 * Ferramentaria: empréstimos sem devolução ("na rua") e quantos com o
 * prazo já passado (o mesmo juiz estaAtrasada do painel).
 */
export function resumoFerramentaria(movimentos: MovimentoRua[], hoje: string): NumerosFerramentaria {
  const naRua = movimentos.filter((m) => m.tipo === "emprestimo" && !m.data_devolucao);
  return {
    naRua: naRua.length,
    atrasadas: naRua.filter((m) => estaAtrasada(m.prazo_devolucao, hoje)).length
  };
}

/**
 * Medição de tensão com as colunas mínimas para o Início. Os campos
 * aceitam null porque vêm directos da base (a linha pode ter vindo
 * incompleta de outra era do sistema).
 */
export type MedicaoHomeHST = {
  colaborador_nome: string | null;
  data_medicao: string | null;
};

/**
 * HST: a campanha de tensão aberta (número e "dia N"), quantas pessoas
 * estão no controle e quantas DELAS já têm medição hoje. Medições de
 * gente fora da campanha não contam (o controle é do pessoal escolhido).
 */
export function resumoHst(args: {
  campanha: { numero: number; inicio: string | null } | null;
  membrosNomes: (string | null)[];
  medicoes: MedicaoHomeHST[];
  hoje: string;
}): NumerosHst {
  const nomes = new Set(
    args.membrosNomes.map((n) => (n || "").trim()).filter(Boolean)
  );
  const medidos = new Set(
    args.medicoes
      .filter((m) => diaTensao(m.data_medicao) === args.hoje)
      .map((m) => (m.colaborador_nome || "").trim())
      .filter((n) => n && nomes.has(n))
  );
  return {
    campanhaNumero: args.campanha ? args.campanha.numero : null,
    diasCampanha: args.campanha ? diasDeCampanha(args.campanha.inicio, args.hoje) : 0,
    membros: nomes.size,
    medidosHoje: medidos.size
  };
}

/**
 * Texto do cartão do HST: "Campanha 02 · dia 12" (ou "Sem campanha
 * aberta"). Mesmo rótulo de 2 dígitos do módulo.
 */
export function rotuloCampanhaHome(campanhaNumero: number | null, dias: number): string {
  if (campanhaNumero == null) return "Sem campanha aberta";
  const diasTxt = dias > 0 ? ` · dia ${dias}` : "";
  return `Campanha ${String(Math.max(1, campanhaNumero)).padStart(2, "0")}${diasTxt}`;
}
