/**
 * monitoria-painel.ts - Os números do Painel de Transparência da
 * Monitoria CdM (fase 4).
 *
 * Funções PURAS (sem base de dados, sem React): recebem as ordens e o
 * histórico imutável e devolvem os 4 grupos de números que a direção
 * escolheu (TEMPOS, PARADAS, MÁQUINAS e MENSAL), mais o quadro "quem
 * tem a bola" e as frases de destaque. Servem o painel interno
 * (/monitoria/painel) e o link público da CdM (/painel-cdm), que usam
 * o MESMO cálculo: as duas direções discutem sobre os mesmos números.
 *
 * A matéria-prima dos TEMPOS é o histórico: cada linha é a ENTRADA
 * num estado e a saída é a linha seguinte da mesma ordem (ou o
 * agora, quando é o estado actual). É o histórico imutável que
 * cronometra quem demora, nunca uma coluna editável.
 */

import {
  ESTADOS,
  contarPorEstado,
  normalizaMaquina,
  type EstadoOrdem,
  type Ordem,
  type TransicaoEstado
} from "@/lib/monitoria";

/* ============ Tipos ============ */

/** As colunas da ordem que o cálculo usa (o link público leia só
    isto - nunca chegam descrições nem ids ao painel público). */
export type OrdemPainel = Pick<
  Ordem,
  "n_maquina" | "equipamento" | "data_abertura" | "data_fecho" | "estado"
>;

/** 1 linha da tabela por máquina (topo pelos dias parados). */
export type LinhaMaquina = {
  maquina: string;
  equipamento: string | null;
  ordens: number;
  abertas: number;
  diasParados: number;
  ultimaEntrada: string | null;
  /** O estado da ordem aberta desta máquina (null se não tem nenhuma). */
  estadoAtual: EstadoOrdem | null;
};

export type ResumoPainel = {
  /** Ordens por estado (o quadro dos 6). */
  contagens: Record<EstadoOrdem, number>;
  /** De quem é a bola nas ordens abertas: Danmo vs CdM. */
  bolaAgora: { danmo: number; cdm: number };
  tempos: {
    /** Abertura -> fecho, média das obras fechadas. */
    cicloMedioDias: number | null;
    /** aguarda_obra: o cronómetro da CdM a atribuir o nº de obra. */
    esperaObraDias: number | null;
    /** devolvida_fechar: o cronómetro da CdM a fechar a obra. */
    fechoDias: number | null;
    /** recebida + com_obra + operando: a nossa parte do trabalho. */
    nossaDias: number | null;
    ordensFechadas: number;
  };
  paradas: {
    /** Ordens abertas agora = máquinas paradas connosco. */
    agora: number;
    diasParadosAgora: number;
    maiorParada: { maquina: string; dias: number } | null;
  };
  /** Top 10 máquinas por dias parados. */
  maquinas: LinhaMaquina[];
  /** Os 12 meses do ano: ordens abertas e fechadas. */
  meses: { mes: number; abertas: number; fechadas: number }[];
};

/* ============ Ajudas ============ */

const DIA = 86400000;

/** Média com 1 casa decimal (vazio devolve null: nunca inventa 0). */
function media(nums: number[]): number | null {
  if (!nums.length) return null;
  const soma = nums.reduce((s, n) => s + n, 0);
  return Math.round((soma / nums.length) * 10) / 10;
}

/** 123.4 -> "123,4" (o vírgula do papel, como no resto do portal). */
export function fmtDias(v: number | null): string {
  if (v === null) return "-";
  return `${String(v).replace(".", ",")} dias`;
}

/** Só a parte da data de um ISO (lixo devolve ""). */
function dataISO(iso: string | null | undefined): string {
  return String(iso || "").slice(0, 10);
}

/** Dias (1 casa) entre duas datas AAAA-MM-DD; lixo devolve 0. */
function diasEntre(d1: string, d2: string): number {
  const a = new Date(`${d1.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${d2.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.round(((b - a) / DIA) * 10) / 10);
}

/**
 * Todas as durações de cada estado, tiradas do histórico imutável.
 * A máquina pode voltar muitas vezes ao com_obra: cada passagem é
 * uma duração própria e todas contam.
 */
export function duracoesPorEstado(
  historico: Pick<TransicaoEstado, "ordem_id" | "estado" | "criado_em">[],
  agora: Date = new Date()
): Record<EstadoOrdem, number[]> {
  const dur: Record<EstadoOrdem, number[]> = {
    recebida: [],
    aguarda_obra: [],
    com_obra: [],
    operando: [],
    devolvida_fechar: [],
    fechada: []
  };
  const porOrdem = new Map<
    number,
    Pick<TransicaoEstado, "ordem_id" | "estado" | "criado_em">[]
  >();
  for (const h of historico) {
    const lista = porOrdem.get(h.ordem_id) || [];
    lista.push(h);
    porOrdem.set(h.ordem_id, lista);
  }
  for (const linhas of porOrdem.values()) {
    const ordenadas = [...linhas].sort((a, b) =>
      String(a.criado_em).localeCompare(String(b.criado_em))
    );
    for (let i = 0; i < ordenadas.length; i++) {
      const linha = ordenadas[i];
      const fim =
        i + 1 < ordenadas.length ? String(ordenadas[i + 1].criado_em) : agora.toISOString();
      const inicio = new Date(String(linha.criado_em)).getTime();
      const fimMs = new Date(fim).getTime();
      if (Number.isNaN(inicio) || Number.isNaN(fimMs) || fimMs < inicio) continue;
      const dias = Math.round(((fimMs - inicio) / DIA) * 10) / 10;
      const alvo = dur[linha.estado as EstadoOrdem] ? (linha.estado as EstadoOrdem) : "fechada";
      dur[alvo].push(dias);
    }
  }
  return dur;
}

/* ============ A agregação completa ============ */

/**
 * O resumo inteiro a partir das ordens + do histórico, para o ANO
 * indicado (o gráfico mensal). Tudo se calcula aqui, no servidor, com
 * as mesmas funções puras nos dois painéis (interno e público).
 */
export function agregarPainel(
  ordens: OrdemPainel[],
  historico: Pick<TransicaoEstado, "ordem_id" | "estado" | "criado_em">[],
  ano: number,
  agora: Date = new Date()
): ResumoPainel {
  const dur = duracoesPorEstado(historico, agora);
  const abertas = ordens.filter((o) => o.estado !== "fechada");
  const hojeISO = agora.toISOString().slice(0, 10);

  /* Quem tem a bola agora (fechada não tem bola: já acabou). */
  const bolaAgora = { danmo: 0, cdm: 0 };
  for (const o of abertas) {
    const e = ESTADOS.find((x) => x.id === o.estado);
    if (e?.lado === "danmo") bolaAgora.danmo += 1;
    if (e?.lado === "cdm") bolaAgora.cdm += 1;
  }

  /* TEMPOS: fechadas cronometram o ciclo; o histórico cronometra o
     resto (CdM a dar obra, CdM a fechar, a nossa parte). */
  const ciclos = ordens
    .filter((o) => o.estado === "fechada" && o.data_fecho)
    .map((o) => diasEntre(dataISO(o.data_abertura), dataISO(o.data_fecho)));
  const tempos = {
    cicloMedioDias: media(ciclos),
    esperaObraDias: media(dur.aguarda_obra),
    fechoDias: media(dur.devolvida_fechar),
    nossaDias: media([...dur.recebida, ...dur.com_obra, ...dur.operando]),
    ordensFechadas: ordens.filter((o) => o.estado === "fechada").length
  };

  /* PARADAS: máquina parada = ordem aberta; dias desde a entrada. */
  const linhasParadas = abertas.map((o) => ({
    maquina: normalizaMaquina(String(o.n_maquina)),
    dias: diasEntre(dataISO(o.data_abertura), hojeISO)
  }));
  const maior = linhasParadas.length
    ? linhasParadas.reduce((m, p) => (p.dias > m.dias ? p : m))
    : null;
  const paradas = {
    agora: abertas.length,
    diasParadosAgora:
      Math.round(linhasParadas.reduce((s, p) => s + p.dias, 0) * 10) / 10,
    maiorParada: maior && maior.maquina ? { maquina: maior.maquina, dias: maior.dias } : null
  };

  /* MÁQUINAS: todas as entradas da frota, topo pelos dias parados. */
  const mapa = new Map<string, LinhaMaquina>();
  for (const o of ordens) {
    const chave = normalizaMaquina(String(o.n_maquina));
    if (!chave) continue;
    const linha =
      mapa.get(chave) ||
      ({
        maquina: chave,
        equipamento: o.equipamento || null,
        ordens: 0,
        abertas: 0,
        diasParados: 0,
        ultimaEntrada: null,
        estadoAtual: null
      } as LinhaMaquina);
    linha.ordens += 1;
    if (o.estado !== "fechada") {
      linha.abertas += 1;
      linha.estadoAtual = o.estado;
    }
    const fimParada =
      o.estado === "fechada" && o.data_fecho ? dataISO(o.data_fecho) : hojeISO;
    linha.diasParados =
      Math.round(
        (linha.diasParados + diasEntre(dataISO(o.data_abertura), fimParada)) * 10
      ) / 10;
    if (!linha.ultimaEntrada || dataISO(o.data_abertura) > linha.ultimaEntrada) {
      linha.ultimaEntrada = dataISO(o.data_abertura);
    }
    if (!linha.equipamento && o.equipamento) linha.equipamento = o.equipamento;
    mapa.set(chave, linha);
  }
  const maquinas = [...mapa.values()]
    .sort((a, b) => b.diasParados - a.diasParados || b.abertas - a.abertas)
    .slice(0, 10);

  /* MENSAL: os 12 meses do ano, abertas e fechadas. */
  const meses = Array.from({ length: 12 }, (_, i) => ({
    mes: i + 1,
    abertas: 0,
    fechadas: 0
  }));
  for (const o of ordens) {
    const abertura = dataISO(o.data_abertura);
    if (abertura.slice(0, 4) === String(ano)) {
      const mesA = Number(abertura.slice(5, 7));
      if (mesA >= 1 && mesA <= 12) meses[mesA - 1].abertas += 1;
    }
    const fecho = dataISO(o.data_fecho);
    if (fecho.slice(0, 4) === String(ano)) {
      const mesF = Number(fecho.slice(5, 7));
      if (mesF >= 1 && mesF <= 12) meses[mesF - 1].fechadas += 1;
    }
  }

  return {
    contagens: contarPorEstado(ordens),
    bolaAgora,
    tempos,
    paradas,
    maquinas,
    meses
  };
}

/* ============ As frases de destaque ("O que os dados dizem") ============ */

/**
 * As frases para a direção, só com o que tem dados (sem dado, sem
 * frase: nunca se inventa número para encher o painel).
 */
export function frasesPainel(r: ResumoPainel): string[] {
  const fr: string[] = [];
  if (r.tempos.cicloMedioDias !== null && r.tempos.ordensFechadas > 0) {
    fr.push(
      `O ciclo completo (do papel à obra fechada) levou ${fmtDias(
        r.tempos.cicloMedioDias
      )} em média nas ${r.tempos.ordensFechadas} obras já fechadas.`
    );
  }
  if (r.tempos.esperaObraDias !== null) {
    fr.push(
      `A CdM levou ${fmtDias(
        r.tempos.esperaObraDias
      )} em média a atribuir o nº de obra depois do MCSQ entregue.`
    );
  }
  if (r.tempos.fechoDias !== null) {
    fr.push(
      `Depois de a obra ser devolvida, a CdM fechou em ${fmtDias(
        r.tempos.fechoDias
      )} em média.`
    );
  }
  if (r.tempos.nossaDias !== null) {
    fr.push(
      `A nossa parte do trabalho (receber, executar e devolver) anda em ${fmtDias(
        r.tempos.nossaDias
      )} por passagem.`
    );
  }
  if (r.paradas.agora > 0) {
    const extra = r.paradas.maiorParada
      ? `, a mais antiga é a ${r.paradas.maiorParada.maquina} (parada há ${fmtDias(
          r.paradas.maiorParada.dias
        )})`
      : "";
    fr.push(`${r.paradas.agora} máquina(s) estão paradas connosco agora${extra}.`);
  }
  fr.push(
    `Quem tem a bola agora: ${r.bolaAgora.danmo} ordem(ns) do lado da Danmo e ${r.bolaAgora.cdm} do lado da CdM.`
  );
  return fr;
}
