/**
 * monitoria.ts - Tipos, constantes e helpers da Monitoria CdM.
 *
 * Ficheiro partilhado entre SERVIDOR e NAVEGADOR (não importa nada).
 * A ideia central do módulo: cada estado da ordem de serviço da CdM
 * tem UM dono claro (nós ou a CdM) e cada transição fica com data/hora,
 * autor e lado - quem está a demorar fica visível em tempo real, sem
 * discussão. A cor diz quem tem a bola: verde nossa, âmbar da CdM.
 */

/* ============ Tipos ============ */

export type TipoOs = "corretiva" | "preventiva";
export type Turno = "07/19" | "19/07" | "07/17";
export type Lado = "danmo" | "cdm";

/**
 * Os 6 estados do ciclo da obra - a mesma lista que o painel de
 * transparência mostra à direcção e à CdM, pela ordem do ciclo.
 */
export type EstadoOrdem =
  | "recebida"
  | "aguarda_obra"
  | "com_obra"
  | "operando"
  | "devolvida_fechar"
  | "fechada";

export type Ordem = {
  id: number;
  n_maquina: string;
  equipamento?: string | null;
  tipo_os: TipoOs;
  turno: Turno;
  data_abertura: string;
  data_fecho?: string | null;
  descricao?: string | null;
  tempo_diag_horas?: number | string | null;
  tempo_reparo_horas?: number | string | null;
  n_obra_cdm?: string | null;
  data_obra_cdm?: string | null;
  estado: EstadoOrdem;
  /** Desde quando a ordem está no estado actual (o cronómetro). */
  estado_desde: string;
  observacoes?: string | null;
  criado_por?: string | null;
  criado_em?: string;
  atualizado_em?: string;
  /** A OS que nasceu na oficina quando o MCSQ foi preenchido. */
  os_oficina_id?: number | null;
};

/** 1 linha do histórico: uma transição de estado, imutável. */
export type TransicaoEstado = {
  id: number;
  ordem_id: number;
  estado: EstadoOrdem;
  estado_anterior?: EstadoOrdem | null;
  nota?: string | null;
  autor: string;
  lado: Lado;
  criado_em: string;
};

export type EstadoMcsq = "rascunho" | "entregue" | "aprovada" | "rejeitada";

export type Mcsq = {
  id: number;
  ordem_id: number;
  estado: EstadoMcsq;
  rubrica?: string | null;
  assin_responsavel?: string | null;
  assin_tecnico_cdm?: string | null;
  assin_superintendente_cdm?: string | null;
  assin_chefe_cdm?: string | null;
  observacoes?: string | null;
  criado_em?: string;
  atualizado_em?: string;
};

/* ============ As decisões da CdM sobre o MCSQ (fase 3) ============ */

export type DecisaoAprovacao = "entregue" | "aprovada" | "rejeitada";

/** Uma decisão da CdM (ou a re-entrega nossa): a timeline da revisão,
    imutável como o histórico de estados. */
export type AprovacaoMcsq = {
  id: number;
  ordem_id: number;
  mcsq_id: number;
  decisao: DecisaoAprovacao;
  nota?: string | null;
  autor: string;
  /** O cargo da conta que decidiu (ex.: Superintendente de Mant. CDM). */
  cargo?: string | null;
  criado_em: string;
};

/* ============ O pessoal da CdM (o cadastre, fase 3b) ============ */

/** Uma pessoa do pessoal da Cornelder: o cadastre que serve o MCSQ
    (sugestões do diário de pessoal) e o login (a caracha é o código
    de registo; a conta nasce com o nome e o cargo da base). */
export type PessoalCdM = {
  id: number;
  nome: string;
  cargo: string;
  caracha?: string | null;
  area?: string | null;
  contacto?: string | null;
  active?: boolean | null;
  criado_em?: string;
  atualizado_em?: string;
};

/** Os níveis que a casa usa (o datalist sugere; escrever por cima vale). */
export const CARGOS_CDM = [
  "Estagiário",
  "Assistente",
  "Técnico de Manutenção",
  "Coordenador",
  "Superintendente de Manutenção",
  "Chefe de Manutenção",
  "Gestor",
  "Director"
];

/** Validação de uma linha do pessoal da CdM (nome e cargo obrigatórios). */
export function problemaPessoalCdM(p: { nome?: string | null; cargo?: string | null }): string[] {
  const problemas: string[] = [];
  if (!String(p.nome || "").trim()) {
    problemas.push("Escreve o nome completo da pessoa.");
  }
  if (!String(p.cargo || "").trim()) {
    problemas.push("Escreve o cargo (Estagiário, Técnico, Coordenador, Gestor…).");
  }
  return problemas;
}

/* ============ Os 6 estados (a lista do painel) ============ */

/** Cor do chip do estado do MCSQ (listas e visor da CdM). */
export const COR_MCSQ: Record<EstadoMcsq, string> = {
  rascunho: "bg-muted text-muted-foreground",
  entregue: "bg-ambar-claro text-ambar-texto",
  aprovada: "bg-sucesso-bg text-sucesso",
  rejeitada: "bg-erro-bg text-erro"
};

/** Nome curto do estado do MCSQ (chips nas listas). */
export const LABEL_MCSQ: Record<EstadoMcsq, string> = {
  rascunho: "MCSQ em rascunho",
  entregue: "MCSQ entregue à CdM",
  aprovada: "MCSQ aprovado",
  rejeitada: "MCSQ rejeitado"
};

export const ESTADOS: {
  id: EstadoOrdem;
  /** Nome completo (tabela e histórico). */
  label: string;
  /** Nome curto (chips de filtro). */
  curto: string;
  /** Cor da etiqueta: verde = bola nossa, âmbar = bola da CdM. */
  cor: string;
  /** Quem tem a bola neste estado (fechada: ninguém). */
  lado: Lado | null;
  descricao: string;
}[] = [
  {
    id: "recebida",
    label: "Connosco, sem nº de obra",
    curto: "Sem obra",
    cor: "bg-sucesso-bg text-sucesso",
    lado: "danmo",
    descricao: "A máquina entrou: preencher e entregar o MCSQ à CdM."
  },
  {
    id: "aguarda_obra",
    label: "À espera do nº de obra (CdM)",
    curto: "Aguarda obra",
    cor: "bg-ambar-claro text-ambar-texto",
    lado: "cdm",
    descricao: "MCSQ entregue: a CdM tem de atribuir o número de obra."
  },
  {
    id: "com_obra",
    label: "Com nº de obra (em execução)",
    curto: "Com obra",
    cor: "bg-sucesso-bg text-sucesso",
    lado: "danmo",
    descricao: "Número de obra fornecido pela CdM: o trabalho anda."
  },
  {
    id: "operando",
    label: "Em circulação (máquina a operar)",
    curto: "A operar",
    cor: "bg-sucesso-bg text-sucesso",
    lado: "danmo",
    descricao: "A máquina voltou a operar, mas a obra segue aberta."
  },
  {
    id: "devolvida_fechar",
    label: "Devolvida à CdM para fecho",
    curto: "P/ fecho",
    cor: "bg-ambar-claro text-ambar-texto",
    lado: "cdm",
    descricao: "Terminámos e devolvemos: a CdM tem de fechar a obra."
  },
  {
    id: "fechada",
    label: "Fechada pela CdM",
    curto: "Fechada",
    cor: "bg-muted text-muted-foreground",
    lado: null,
    descricao: "A CdM fechou a obra. Fim do ciclo."
  }
];

/** Caminhos válidos entre estados (o resto é rejeitado na API). */
export const TRANSICOES: Record<EstadoOrdem, EstadoOrdem[]> = {
  recebida: ["aguarda_obra", "com_obra"],
  aguarda_obra: ["com_obra"],
  com_obra: ["operando"],
  operando: ["com_obra", "devolvida_fechar"],
  devolvida_fechar: ["com_obra", "fechada"],
  fechada: []
};

/** Nome da transição (botão na tabela e linha no histórico). */
export const LABEL_TRANSICAO: Record<string, string> = {
  "recebida>aguarda_obra": "MCSQ entregue à CdM",
  "recebida>com_obra": "Nº de obra dado à entrada",
  "aguarda_obra>com_obra": "Nº de obra atribuído pela CdM",
  "com_obra>operando": "Máquina devolvida à operação",
  "operando>com_obra": "Máquina voltou à oficina",
  "operando>devolvida_fechar": "Devolvida à CdM para fecho",
  "devolvida_fechar>com_obra": "CdM recusou o fecho",
  "devolvida_fechar>fechada": "Fechada pela CdM"
};

export function podeTransitar(de: EstadoOrdem, para: EstadoOrdem): boolean {
  return (TRANSICOES[de] || []).includes(para);
}

export function labelTransicao(de: EstadoOrdem, para: EstadoOrdem): string {
  return LABEL_TRANSICAO[`${de}>${para}`] || "Mudar de estado";
}

export function etiquetaEstado(estado: EstadoOrdem): string {
  const e = ESTADOS.find((x) => x.id === estado);
  return e ? e.label : estado;
}

export function corEstado(estado: EstadoOrdem): string {
  const e = ESTADOS.find((x) => x.id === estado);
  return e ? e.cor : "bg-muted text-muted-foreground";
}

/**
 * Quem tem a bola num estado (o dono do próximo passo):
 * recebida/com_obra/operando são nossas, aguarda_obra e
 * devolvida_fechar são da CdM, fechada é de ninguém.
 */
export function ladoResponsavel(estado: EstadoOrdem): Lado | null {
  const e = ESTADOS.find((x) => x.id === estado);
  return e ? e.lado : null;
}

/**
 * De quem foi a acção numa transição (o lado que a provocou, mesmo
 * quando somos nós a registar): atribuir ou recusar o nº de obra e
 * fechar (ou recusar fechar) são acções da CdM; o resto é nosso.
 */
export function ladoDaTransicao(de: EstadoOrdem, para: EstadoOrdem): Lado {
  if (de === "aguarda_obra" && para === "com_obra") return "cdm";
  if (de === "recebida" && para === "com_obra") return "cdm";
  if (de === "devolvida_fechar") return "cdm";
  return "danmo";
}

/* ============ Números e validações ============ */

/** Vazio e lixo viram null; números decentes passam (receita da casa). */
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** O nº da máquina normaliza-se a maiúsculas com espaços únicos. */
export function normalizaMaquina(s: string): string {
  return String(s || "").trim().toUpperCase().replace(/\s+/g, " ");
}

/**
 * Duas ordens ABERTAS para a mesma máquina não podem coexistir (a
 * máquina volta à oficina muitas vezes, mas uma entrada de cada vez).
 * Ordens fechadas não contam: o histórico fica.
 */
export function maquinaDuplicada(
  ordens: Pick<Ordem, "id" | "estado" | "n_maquina">[],
  nMaquina: string,
  exceptoId?: number
): boolean {
  const chave = normalizaMaquina(nMaquina);
  return ordens.some(
    (o) => o.estado !== "fechada" && o.id !== exceptoId && normalizaMaquina(o.n_maquina) === chave
  );
}

/** Validações partilhadas ecrã/API do cabeçalho da ordem. */
export function problemaOrdem(o: {
  n_maquina?: string | null;
  tipo_os?: string | null;
  turno?: string | null;
  data_abertura?: string | null;
  data_fecho?: string | null;
  tempo_diag_horas?: number | string | null;
}): string[] {
  const problemas: string[] = [];
  if (!normalizaMaquina(String(o.n_maquina || ""))) {
    problemas.push("Indica o número da máquina.");
  }
  if (!["corretiva", "preventiva"].includes(String(o.tipo_os || ""))) {
    problemas.push("Escolhe o tipo de ordem (corretiva ou preventiva).");
  }
  if (!["07/19", "19/07", "07/17"].includes(String(o.turno || ""))) {
    problemas.push("Escolhe o turno (07/19, 19/07 ou 07/17).");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(o.data_abertura || ""))) {
    problemas.push("Indica a data de abertura.");
  }
  if (o.tipo_os === "corretiva" && num(o.tempo_diag_horas) === null) {
    problemas.push("Em ordem corretiva indica o tempo estimado de diagnóstico.");
  }
  if (o.data_fecho && o.data_abertura && String(o.data_fecho) < String(o.data_abertura)) {
    problemas.push("A data de fecho não pode ser antes da abertura.");
  }
  return problemas;
}

/** Validações dos dados extra que uma transição pode exigir.
    `estadoMcsq` só se passa quando é conhecido (o servidor obriga com
    o valor real; sem valor, a regra não bloqueia aqui no navegador). */
export function problemaTransicao(
  de: EstadoOrdem,
  para: EstadoOrdem,
  nObra?: string | null,
  estadoMcsq?: string | null
): string[] {
  const problemas: string[] = [];
  if (para === "com_obra" && !String(nObra || "").trim()) {
    problemas.push("Indica o número de obra que a CdM atribuiu.");
  }
  /* Fase 3: a obra só começa com o MCSQ APROVADO pela CdM - é o
     documento que autoriza o trabalho. */
  if (de === "aguarda_obra" && para === "com_obra" && estadoMcsq && estadoMcsq !== "aprovada") {
    problemas.push(
      estadoMcsq === "entregue"
        ? "O MCSQ está entregue mas ainda SEM decisão da CdM: a obra só começa com o MCSQ aprovado."
        : `O MCSQ está ${estadoMcsq}: a obra só começa com o MCSQ aprovado pela CdM.`
    );
  }
  return problemas;
}

/** A decisão da CdM sobre o MCSQ entregue (aprovar ou rejeitar). */
export function problemaAprovacaoMcsq(
  estadoMcsq: string | null,
  decisao: "aprovada" | "rejeitada",
  nota?: string | null
): string[] {
  const problemas: string[] = [];
  if (estadoMcsq !== "entregue") {
    problemas.push("Só um MCSQ entregue à CdM pode ser aprovado ou rejeitado.");
  }
  if (decisao === "rejeitada" && !String(nota || "").trim()) {
    problemas.push("Escreve a nota de rejeição: diz o que a Danmo tem de corrigir.");
  }
  return problemas;
}

/** A re-entrega do MCSQ corrigido, depois de uma rejeição da CdM. */
export function problemaReentregaMcsq(estadoMcsq: string | null, estadoOrdem: string): string[] {
  const problemas: string[] = [];
  if (estadoMcsq !== "rejeitada") {
    problemas.push("Só um MCSQ rejeitado pela CdM volta a entregar-se.");
  }
  if (estadoOrdem !== "aguarda_obra") {
    problemas.push("A ordem tem de estar à espera do nº de obra.");
  }
  return problemas;
}

/* ============ O cronómetro do estado ============ */

/** Dias completos que a ordem já passa no estado actual. */
export function diasNoEstado(desdeISO: string, agora: Date = new Date()): number {
  const desde = new Date(desdeISO);
  if (Number.isNaN(desde.getTime())) return 0;
  return Math.floor((agora.getTime() - desde.getTime()) / 86400000);
}

/** 3+ dias parada chama a atenção (âmbar); 7+ é vermelho. */
export function corDias(dias: number): "vermelho" | "ambar" | "cinza" {
  if (dias >= 7) return "vermelho";
  if (dias >= 3) return "ambar";
  return "cinza";
}

export const COR_DIAS: Record<"vermelho" | "ambar" | "cinza", string> = {
  vermelho: "bg-erro-bg text-erro",
  ambar: "bg-ambar-claro text-ambar-texto",
  cinza: "bg-muted text-muted-foreground"
};

export function textoDias(dias: number): string {
  if (dias <= 0) return "hoje";
  if (dias === 1) return "1 dia";
  return `${dias} dias`;
}

/* ============ Contagens (os indicadores do topo) ============ */

export function contarPorEstado(
  ordens: Pick<Ordem, "estado">[]
): Record<EstadoOrdem, number> {
  const base: Record<EstadoOrdem, number> = {
    recebida: 0,
    aguarda_obra: 0,
    com_obra: 0,
    operando: 0,
    devolvida_fechar: 0,
    fechada: 0
  };
  for (const o of ordens) base[o.estado] = (base[o.estado] || 0) + 1;
  return base;
}

/* ============ Datas (as mesmas receitas do portal) ============ */

/** "2026-12-16" vira "16/12/2026". */
export function fmtData(iso: string | null | undefined): string {
  if (!iso) return "";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return d && m && a ? `${d}/${m}/${a}` : "";
}

/** Data e hora locais para o histórico ("16/12/2026 08:35"). */
export function fmtDataHora(iso: string | null | undefined): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const aa = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, "0");
  const mi = String(dt.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${aa} ${hh}:${mi}`;
}

/* ============ Etapas de aprovação do MCSQ (fase 3) ============ */

/** A sequência de aprovação do MCSQ, por ordem, dos dois lados. */
export const ETAPAS_MCSQ: { id: string; label: string; lado: Lado }[] = [
  { id: "mcsq_danmo", label: "Responsável da actividade (Danmo)", lado: "danmo" },
  { id: "mcsq_cdm_tecnico", label: "Técnico da Mant. CdM", lado: "cdm" },
  { id: "mcsq_cdm_superintendente", label: "Superintendente da Mant. CdM", lado: "cdm" },
  { id: "mcsq_cdm_chefe", label: "Chefe da Mant. CdM", lado: "cdm" }
];

/* ==================================================================
 * O MCSQ de receção, fiel ao papel da Cornelder (modelo
 * "Service Annual Spreader"): cabeçalho na ordem, descrição em
 * LINHAS numeradas com Rúbrica (1-5), Diário de Pessoal (1-5),
 * Diário de Materiais (Data, Cod., Descrição, Qty, Rúbrica - 1-8)
 * e a Tabela das Avarias (Motivo, Causa, Solução, Consequência).
 * Tudo se escreve à mão; o sistema só APRENDE (sugestões) e puxa
 * a RÚBRICA do utilizador com sessão - a única excepção combinada.
 * ================================================================== */

/** O papel tem 5 linhas de descrição, 5 de pessoal e 8 de materiais. */
export const MAX_DESC_MCSQ = 5;
export const MAX_PESSOAL_MCSQ = 5;
export const MAX_MATERIAIS_MCSQ = 8;

/** 1 linha da descrição da ordem (Sequência + Descrição + Rúbrica). */
export type DescricaoMcsq = {
  id: number;
  mcsq_id: number;
  linha: number;
  descricao: string;
  rubrica?: string | null;
  criado_em?: string;
};

/** 1 linha do Diário de Pessoal (Nome, Caracha, Empresa). */
export type PessoalMcsq = {
  id: number;
  mcsq_id: number;
  linha: number;
  nome: string;
  caracha?: string | null;
  empresa?: string | null;
  criado_em?: string;
};

/** 1 linha do Diário de Materiais (Data, Cod., Descrição, Qty, Rúbrica). */
export type MaterialMcsq = {
  id: number;
  mcsq_id: number;
  linha: number;
  data?: string | null;
  codigo?: string | null;
  descricao: string;
  quantidade?: number | string | null;
  rubrica?: string | null;
  criado_em?: string;
};

/** 1 avaria da Tabela de MCSQ das Avarias. */
export type AvariaMcsq = {
  id: number;
  mcsq_id: number;
  motivo: string;
  causa?: string | null;
  solucao?: string | null;
  consequencia?: string | null;
  linha: number;
  criado_em?: string;
};

/** O que o sistema já APRENDEU das ordens anteriores (sugestões). */
export type SugestoesMcsq = {
  materiaisDescricao: string[];
  materiaisCodigo: string[];
  pessoal: { nome: string; caracha: string; empresa: string }[];
};

/** Data em formato AAAA-MM-DD (as datas do papel vêm assim). */
export function dataISOValida(s: string | null | undefined): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
}

/** A linha de descrição não pode ficar vazia (o papel é isto). */
export function problemaDescricaoLinha(l: { descricao?: string | null }): string[] {
  return String(l.descricao || "").trim() ? [] : ["Escreve o texto da linha da descrição."];
}

/** No pessoal, só o nome é obrigatório (Caracha e Empresa podem faltar). */
export function problemaPessoalLinha(l: { nome?: string | null }): string[] {
  return String(l.nome || "").trim() ? [] : ["Indica o nome do colaborador."];
}

/** No material, a descrição é obrigatória; a data, se vier, tem de ser válida. */
export function problemaMaterialLinha(l: {
  descricao?: string | null;
  data?: string | null;
  quantidade?: number | string | null;
}): string[] {
  const problemas: string[] = [];
  if (!String(l.descricao || "").trim()) problemas.push("Indica a descrição do material.");
  if (l.data != null && l.data !== "" && !dataISOValida(String(l.data))) {
    problemas.push("A data do material é inválida.");
  }
  if (l.quantidade != null && l.quantidade !== "" && num(l.quantidade) === null) {
    problemas.push("A quantidade do material é inválida.");
  }
  return problemas;
}

/** Na avaria, o motivo é o que não falta (causa/solução ficam à mão). */
export function problemaAvariaLinha(l: { motivo?: string | null }): string[] {
  return String(l.motivo || "").trim() ? [] : ["Indica o motivo da avaria."];
}
