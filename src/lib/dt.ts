/**
 * dt.ts - Tipos, constantes e helpers do Departamento Técnico.
 *
 * Ficheiro partilhado entre SERVIDOR e NAVEGADOR (não importa nada do
 * servidor). A lógica é a mesma do papel "DIARIO DE BORDO - VIATURA
 * LIGEIRA" do DT: uma folha por viatura, 1 linha por viagem, com os km
 * do odómetro e o abastecimento (litros + valor em MTn). O que o papel
 * nunca deu - totais, comparações e o painel da direcção - nasce aqui.
 */

import { semAcentos, paraCSV } from "@/lib/uso-comum";
import { dataHojeISO } from "@/lib/rh";
import { fmtMTn } from "@/lib/ferramentaria";
import { MESES_PT } from "@/lib/disponibilidade";

/* ============ Tipos vindos da base de dados ============ */

export type Viatura = {
  id: number;
  marca_modelo: string;
  matricula: string;
  condutor_habitual?: string | null;
  active: boolean;
  criado_em?: string;
  atualizado_em?: string;
};

export type ViagemDiario = {
  id: number;
  viatura_id: number;
  data: string;
  hora_saida?: string | null;
  km_saida?: number | string | null;
  objetivo?: string | null;
  local_saida?: string | null;
  hora_chegada?: string | null;
  local_chegada?: string | null;
  km_chegada?: number | string | null;
  litros?: number | string | null;
  valor_abastecimento?: number | string | null;
  condutor?: string | null;
  criado_por?: string | null;
  criado_em?: string;
};

/** Viatura com a matrícula/marca resolvida (o join do PostgREST). */
export type ViagemComViatura = ViagemDiario & {
  viatura?: Pick<Viatura, "marca_modelo" | "matricula" | "condutor_habitual"> | null;
};

export type StatsMes = {
  viagens: number;
  km: number;
  litros: number;
  custo: number;
  abastecimentos: number;
};

export type LinhaViatura = {
  id: number;
  nome: string;
  matricula: string;
  active: boolean;
  viagens: number;
  km: number;
  litros: number;
  custo: number;
};

/* ============ Constantes ============ */

export { MESES_PT, fmtMTn };

export const SEM_LIMITE_KM = 2000; // juizo de sanidade: 1 viagem > 2000 km pede atenção

/* ============ Helpers de valores ============ */

/** Número a partir de number | string | null (o PostgREST numérico), sem lixo. */
export function num(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Km do odómetro em inteiro com espaços ("31 522"). */
export function fmtKm(n: number | null | undefined): string {
  const v = Math.round(Number(n) || 0);
  return v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** ISO "2026-10-03" -> "03/10/2026"; null/vazio -> "". */
export function fmtData(iso: string | null | undefined): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(String(iso))) return "";
  const [a, m, d] = String(iso).slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

/** Km percorridos da viagem; null quando falta odómetro ou andou para trás. */
export function kmPercorrido(v: Pick<ViagemDiario, "km_saida" | "km_chegada">): number | null {
  const saida = num(v.km_saida);
  const chegada = num(v.km_chegada);
  if (saida === null || chegada === null) return null;
  if (chegada < saida) return null;
  return chegada - saida;
}

/** O odómetro andou para trás (erro de escrita a denunciar, não a esconder). */
export function odometroRetrocede(v: Pick<ViagemDiario, "km_saida" | "km_chegada">): boolean {
  const saida = num(v.km_saida);
  const chegada = num(v.km_chegada);
  return saida !== null && chegada !== null && chegada < saida;
}

/** Viagem aberta: saiu mas ainda sem chegada (o dia não fechou). */
export function emCurso(v: Pick<ViagemDiario, "hora_saida" | "km_saida" | "hora_chegada" | "km_chegada">): boolean {
  const saiu = Boolean(v.hora_saida || num(v.km_saida) !== null);
  const chegou = Boolean(v.hora_chegada || num(v.km_chegada) !== null);
  return saiu && !chegou;
}

/** Abastecimento registado nesta viagem. */
export function abasteceu(v: Pick<ViagemDiario, "litros" | "valor_abastecimento">): boolean {
  return (num(v.litros) ?? 0) > 0 || (num(v.valor_abastecimento) ?? 0) > 0;
}

/* ============ Validações (partilhadas ecrã + API) ============ */

const HORA_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;

/** Problemas de uma viagem; vazio = pode gravar. `data` e `viatura_id` são obrigatórios. */
export function problemaViagem(v: {
  data?: string | null;
  viatura_id?: number | string | null;
  hora_saida?: string | null;
  hora_chegada?: string | null;
  km_saida?: number | string | null;
  km_chegada?: number | string | null;
  litros?: number | string | null;
  valor_abastecimento?: number | string | null;
}): string[] {
  const p: string[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v.data || ""))) p.push("Data inválida.");
  if (!v.viatura_id) p.push("Escolhe a viatura.");
  for (const hora of [v.hora_saida, v.hora_chegada]) {
    const h = String(hora || "").trim();
    if (h && !HORA_RE.test(h)) p.push(`Hora "${h}" não é HH:MM.`);
  }
  for (const [rotulo, valor] of [
    ["Km de saída", v.km_saida],
    ["Km de chegada", v.km_chegada],
    ["Litros", v.litros],
    ["Valor do abastecimento", v.valor_abastecimento]
  ] as const) {
    if (String(valor ?? "").trim() === "") continue;
    const n = num(valor);
    if (n === null || n < 0) p.push(`${rotulo} tem de ser um número a partir de 0.`);
  }
  if (odometroRetrocede(v)) p.push("O odómetro andou para trás (km de chegada < km de saída).");
  return p;
}

/** Problemas de uma viatura nova/editada; vazio = pode gravar. */
export function problemaViatura(v: { marca_modelo?: string | null; matricula?: string | null }): string[] {
  const p: string[] = [];
  if (!String(v.marca_modelo || "").trim()) p.push("Marca/Modelo é obrigatório.");
  const m = String(v.matricula || "").trim();
  if (!m) p.push("Matrícula é obrigatória.");
  else if (m.length < 3) p.push("Matrícula curta demais (mínimo 3 caracteres).");
  return p;
}

/** Chave de comparação de matrículas: só letras e números (AO-33-LSD e AO 33 LSD são a mesma viatura). */
export function chaveMatricula(m: string | null | undefined): string {
  return semAcentos(String(m || "")).toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Matrícula já existe noutra viatura? (o banco tem UNIQUE, o aviso é nosso) */
export function matriculaDuplicada(
  viaturas: Pick<Viatura, "id" | "matricula">[],
  matricula: string,
  exceptoId?: number
): boolean {
  const chave = chaveMatricula(matricula);
  return viaturas.some((v) => v.id !== exceptoId && chaveMatricula(v.matricula) === chave);
}

/* ============ Períodos ============ */

/** De/ate ISO do mês (para os filtros data=gte/lte da API). */
export function periodoDoMes(ano: number, mes: number): { de: string; ate: string } {
  const m = String(mes).padStart(2, "0");
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return { de: `${ano}-${m}-01`, ate: `${ano}-${m}-${String(ultimoDia).padStart(2, "0")}` };
}

export function mesValido(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null;
}

export function anoValido(v: unknown, porOmissao = Number(dataHojeISO().slice(0, 4))): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 2000 && n <= 2100 ? n : porOmissao;
}

/** Viagens dentro do mês (ano, mes 1-12), ordenadas pela data e hora. */
export function viagensDoMes(viagens: ViagemComViatura[], ano: number, mes: number): ViagemComViatura[] {
  const prefixo = `${ano}-${String(mes).padStart(2, "0")}`;
  return viagens
    .filter((v) => String(v.data || "").slice(0, 7) === prefixo)
    .sort(
      (a, b) =>
        String(a.data).localeCompare(String(b.data)) ||
        String(a.hora_saida || "").localeCompare(String(b.hora_saida || "")) ||
        a.id - b.id
    );
}

/* ============ Estatísticas (o que o papel nunca deu) ============ */

/** Totais do período: km reais (viagens com odómetro válido), litros e custo. */
export function statsMes(viagens: ViagemComViatura[]): StatsMes {
  let km = 0;
  let litros = 0;
  let custo = 0;
  let abastecimentos = 0;
  for (const v of viagens) {
    const k = kmPercorrido(v);
    if (k !== null) km += k;
    const l = num(v.litros);
    const val = num(v.valor_abastecimento);
    if (l !== null && l > 0) {
      litros += l;
      abastecimentos += 1;
    }
    if (val !== null && val > 0) custo += val;
  }
  return { viagens: viagens.length, km, litros, custo, abastecimentos };
}

/** Custo médio por litro do período (só nas viagens com litros E valor). */
export function custoLitroMedio(viagens: ViagemComViatura[]): number | null {
  let litros = 0;
  let custo = 0;
  for (const v of viagens) {
    const l = num(v.litros);
    const val = num(v.valor_abastecimento);
    if (l !== null && l > 0 && val !== null && val > 0) {
      litros += l;
      custo += val;
    }
  }
  return litros > 0 ? Math.round((custo / litros) * 100) / 100 : null;
}

/** Série dos 12 meses do ano, para o gráfico do painel. */
export function serieMensal(
  viagens: ViagemComViatura[],
  ano: number
): { mes: number; viagens: number; km: number; litros: number; custo: number; abastecimentos: number }[] {
  const serie = Array.from({ length: 12 }, (_, i) => ({
    mes: i + 1,
    viagens: 0,
    km: 0,
    litros: 0,
    custo: 0,
    abastecimentos: 0
  }));
  for (const v of viagens) {
    const mes = Number(String(v.data || "").slice(5, 7));
    if (!mes || mes < 1 || mes > 12 || Number(String(v.data).slice(0, 4)) !== ano) continue;
    const s = serie[mes - 1];
    s.viagens += 1;
    const k = kmPercorrido(v);
    if (k !== null) s.km += k;
    const l = num(v.litros);
    if (l !== null && l > 0) {
      s.litros += l;
      s.abastecimentos += 1;
    }
    const val = num(v.valor_abastecimento);
    if (val !== null && val > 0) s.custo += val;
  }
  return serie;
}

/**
 * Linhas do painel por viatura: todas as viaturas com dados no período,
 * mais as activas sem dados (a direcção vê a frota toda); inactivas sem
 * dados ficam fora (modo auditoria entra pelo diário).
 */
export function statsPorViatura(viagens: ViagemComViatura[], viaturas: Viatura[]): LinhaViatura[] {
  const comDados = new Map<number, LinhaViatura>();
  for (const v of viagens) {
    const linha = comDados.get(v.viatura_id) || {
      id: v.viatura_id,
      nome: v.viatura?.marca_modelo || "(viatura removida)",
      matricula: v.viatura?.matricula || "-",
      active: true,
      viagens: 0,
      km: 0,
      litros: 0,
      custo: 0
    };
    linha.viagens += 1;
    const k = kmPercorrido(v);
    if (k !== null) linha.km += k;
    const l = num(v.litros);
    if (l !== null && l > 0) linha.litros += l;
    const val = num(v.valor_abastecimento);
    if (val !== null && val > 0) linha.custo += val;
    comDados.set(v.viatura_id, linha);
  }
  const linhas: LinhaViatura[] = [...comDados.values()];
  for (const vt of viaturas) {
    if (vt.active && !comDados.has(vt.id)) {
      linhas.push({
        id: vt.id,
        nome: vt.marca_modelo,
        matricula: vt.matricula,
        active: true,
        viagens: 0,
        km: 0,
        litros: 0,
        custo: 0
      });
    } else if (!vt.active && comDados.has(vt.id)) {
      const linha = comDados.get(vt.id)!;
      linha.active = false;
    }
  }
  return linhas.sort((a, b) => b.km - a.km || b.viagens - a.viagens || a.matricula.localeCompare(b.matricula));
}

/* ============ Os dados a conversar (destaques em frase) ============ */

/** Frase do mês mais rodado do ano ("Outubro foi o mês mais rodado: 8 450 km."). */
export function fraseMesMaisPesado(
  porMes: { mes: number; km: number }[]
): string | null {
  const comKm = porMes.filter((m) => m.km > 0);
  if (!comKm.length) return null;
  const top = comKm.reduce((a, b) => (b.km > a.km ? b : a));
  return `${MESES_PT[top.mes - 1]} foi o mês mais rodado: ${fmtKm(top.km)} km.`;
}

/**
 * Frases curtas para o painel da direcção: o que há de novo neste
 * período, dito em português claro. Máximo 3; vazio quando não há dados.
 */
export function frasesDestaques(
  atual: StatsMes,
  anterior: StatsMes | null,
  porViatura: LinhaViatura[],
  nomeMesAnterior: string | null,
  custoLitro: number | null = null
): string[] {
  const frases: string[] = [];
  const comKm = porViatura.filter((l) => l.km > 0);
  if (comKm.length && atual.km > 0) {
    const top = comKm[0];
    const pct = Math.round((top.km / atual.km) * 100);
    if (pct >= 50 && comKm.length > 1) {
      frases.push(`${top.nome} (${top.matricula}) concentrou ${pct}% dos km do período.`);
    } else if (comKm.length === 1) {
      frases.push(`Todo o movimento do período foi da ${top.nome} (${top.matricula}).`);
    }
  }
  if (anterior && anterior.km > 0 && atual.km > 0 && nomeMesAnterior) {
    const diff = Math.round(((atual.km - anterior.km) / anterior.km) * 100);
    if (diff !== 0) {
      frases.push(
        `Km ${diff > 0 ? "subiram" : "desceram"} ${Math.abs(diff)}% face a ${nomeMesAnterior}.`
      );
    }
  }
  if (custoLitro !== null && atual.custo > 0) {
    frases.push(`Combustível a ${String(custoLitro).replace(".", ",")} MTn por litro em média.`);
  }
  return frases.slice(0, 3);
}

/* ============ Impressão fiel e CSV ============ */

/** Viagens prontas para a folha fiel: data/hora ascendentes. */
export function linhasFiel(viagens: ViagemComViatura[]): ViagemComViatura[] {
  return [...viagens].sort(
    (a, b) =>
      String(a.data).localeCompare(String(b.data)) ||
      String(a.hora_saida || "").localeCompare(String(b.hora_saida || "")) ||
      a.id - b.id
  );
}

const CAB_CSV = [
  "Data",
  "Hora saída",
  "Km saída",
  "Objetivo",
  "Local saída",
  "Hora chegada",
  "Local chegada",
  "Km chegada",
  "Km percorrido",
  "Condutor",
  "Litros",
  "Valor (MTn)"
];

/** Export do diário (o mesmo CSV em qualquer período). */
export function csvDiario(viagens: ViagemComViatura[]): string {
  const linhas = linhasFiel(viagens).map((v) => [
    String(v.data || ""),
    v.hora_saida || "",
    num(v.km_saida)?.toString() ?? "",
    v.objetivo || "",
    v.local_saida || "",
    v.hora_chegada || "",
    v.local_chegada || "",
    num(v.km_chegada)?.toString() ?? "",
    kmPercorrido(v)?.toString() ?? "",
    v.condutor || "",
    num(v.litros)?.toString() ?? "",
    num(v.valor_abastecimento)?.toString() ?? ""
  ]);
  return paraCSV(CAB_CSV, linhas);
}
