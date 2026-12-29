/**
 * epocas-festivas.ts - Ambientes festivos do portal (Épocas Festivas).
 *
 * O que é: a administração define ÉPOCAS FESTIVAS (Natal e Fim de Ano,
 * feriados de Moçambique, datas da empresa...) na página Definições >
 * Épocas Festivas. Cada época tem nome, mensagem, TEMA visual, datas
 * de início e fim no formato MES-DIA ("12-25") - por isso servem todos
 * os anos sem editar nada - e o interruptor Activa. Enquanto uma época
 * estiver activa e dentro das datas, o portal inteiro veste o ambiente
 * festivo: faixa de boas-vindas no topo de todas as páginas + decoração
 * suave com partículas do tema. Desligar na página e o portal volta ao
 * normal - sem tocar em código.
 *
 * As épocas vivem na tabela config_sistema (a mesma das fotos do
 * login), sob chaves "epoca_festiva_*", geridas por funções RPC
 * seguras (SQL da Fase 13). Este ficheiro traz:
 * - os tipos e os TEMAS visuais (usados pela faixa e pela página);
 * - a LÓGICA PURA (vigor, formato das datas, viragem do ano) provada
 *   em tests/logica_epocas_festivas.test.ts;
 * - a leitura no SERVIDOR (layout lê as épocas em vigor antes de
 *   enviar a página; sem chaves/SQL ainda não colado: lista vazia,
 *   o portal segue normal).
 */

import { modoEstrutura, rpc } from "@/lib/supabase";

export type TemaEpoca = "natal" | "ano_novo" | "feriado" | "beira" | "festa";

export type EpocaFestiva = {
  id: string;
  nome: string;
  mensagem: string;
  tema: TemaEpoca;
  /** Mes-dia do início, "MM-DD" sempre na hora de África/Maputo. */
  inicio: string;
  /** Mes-dia do fim; menor que o início = época que vira o ano. */
  fim: string;
  ativa: boolean;
  /** Mostrar mesmo fora das datas: para provar o ambiente na hora. */
  forcar: boolean;
};

/** Visuais dos temas: emoji, fundo da faixa e partículas da decoração. */
export const TEMAS_EPOCA: Record<
  TemaEpoca,
  { label: string; emoji: string; fundo: string; particulas: string[] }
> = {
  natal: {
    label: "Natal",
    emoji: "🎄",
    fundo:
      "linear-gradient(90deg, #166534 0%, #1d7a43 45%, #991b1b 100%)",
    particulas: ["❄️", "🎄", "✨", "🔔", "⭐", "🎁", "☃️", "🎅", "🕯️"]
  },
  ano_novo: {
    label: "Ano Novo",
    emoji: "🎉",
    fundo:
      "linear-gradient(90deg, #4c1d95 0%, #7c3aed 50%, #b45309 100%)",
    particulas: ["🎉", "🎆", "✨", "🥂", "🎊", "⭐", "🎇", "🍾"]
  },
  feriado: {
    label: "Feriado nacional",
    emoji: "🇲🇿",
    fundo:
      "linear-gradient(90deg, #166534 0%, #1e293b 40%, #ca8a04 75%, #b91c1c 100%)",
    particulas: ["🇲🇿", "✨", "🎊", "⭐", "🎈", "🥁", "🎖️"]
  },
  beira: {
    label: "Cidade da Beira",
    emoji: "🌊",
    fundo:
      "linear-gradient(90deg, #0c4a6e 0%, #0369a1 55%, #0e7490 100%)",
    particulas: ["🌊", "⛵", "🐚", "✨", "🐟", "☀️", "🌅"]
  },
  festa: {
    label: "Festa",
    emoji: "🎈",
    fundo:
      "linear-gradient(90deg, #9d174d 0%, #be185d 50%, #7c3aed 100%)",
    particulas: ["🎈", "🎉", "✨", "🎊", "🎂", "⭐", "🎁"]
  }
};

export const TEMA_PADRAO: TemaEpoca = "festa";

export const TEMAS_VALIDOS: TemaEpoca[] = [
  "natal",
  "ano_novo",
  "feriado",
  "beira",
  "festa"
];

/** Formato MES-DIA aceite ("01-25", "12-15"; mes 1-12, dia 1-31). */
export function mesDiaValido(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{2}-\d{2}$/.test(v)) return false;
  const mes = Number(v.slice(0, 2));
  const dia = Number(v.slice(3, 5));
  return mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31;
}

/**
 * Mes-dia de AGORA no fuso do portal (África/Maputo, UTC+2). É este
 * valor que decide se a época está em vigor - nunca a hora do aparelho
 * de quem abre.
 */
export function mmDiaMaputo(agora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Maputo",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(agora);
  const p = (tipo: string) =>
    partes.find((x) => x.type === tipo)?.value || "01";
  return `${p("month")}-${p("day")}`;
}

/**
 * A época está em vigor?
 * - Desligada: nunca.
 * - Forçada: sempre (o admin quer provar o ambiente fora das datas).
 * - Activa: dentro do intervalo MES-DIA de hoje. Se início > fim
 *   (ex.: 12-15 -> 01-02), a época VIRA O ANO, como o Natal e Fim de
 *   Ano. Os extremos contam (dia de início e dia de fim incluídos).
 */
export function epocaEmVigor(ep: EpocaFestiva, mmDia: string): boolean {
  if (!ep.ativa) return false;
  if (ep.forcar) return true;
  if (!mesDiaValido(ep.inicio) || !mesDiaValido(ep.fim)) return false;
  if (ep.inicio <= ep.fim) return mmDia >= ep.inicio && mmDia <= ep.fim;
  return mmDia >= ep.inicio || mmDia <= ep.fim;
}

/** Epocas em vigor num dia (mes-dia) dado. */
export function epocasEmVigor(
  lista: EpocaFestiva[],
  mmDia: string
): EpocaFestiva[] {
  return (Array.isArray(lista) ? lista : []).filter((e) =>
    epocaEmVigor(e, mmDia)
  );
}

/**
 * Normaliza uma linha vinda da base (JSON guardado em config_sistema).
 * Devolve null quando não dá para usar (sem id ou sem nome).
 */
export function normalizarEpoca(linha: unknown): EpocaFestiva | null {
  if (!linha || typeof linha !== "object") return null;
  const l = linha as Record<string, unknown>;
  const id = typeof l.id === "string" ? l.id.trim() : "";
  const nome = typeof l.nome === "string" ? l.nome.trim() : "";
  if (!id || !nome) return null;
  const tema =
    typeof l.tema === "string" && TEMAS_VALIDOS.includes(l.tema as TemaEpoca)
      ? (l.tema as TemaEpoca)
      : TEMA_PADRAO;
  return {
    id,
    nome: nome.slice(0, 80),
    mensagem:
      typeof l.mensagem === "string" ? l.mensagem.trim().slice(0, 160) : "",
    tema,
    inicio: mesDiaValido(l.inicio) ? (l.inicio as string) : "12-25",
    fim: mesDiaValido(l.fim) ? (l.fim as string) : "12-25",
    ativa: l.ativa === true || l.ativa === "true",
    forcar: l.forcar === true || l.forcar === "true"
  };
}

/** Mensagem a mostrar na faixa (sempre há uma). */
export function mensagemDaEpoca(ep: EpocaFestiva): string {
  return ep.mensagem && ep.mensagem.trim() ? ep.mensagem.trim() : ep.nome;
}

/**
 * Feriados de Moçambique: os predefinidos da página (botão
 * "Predefinidos" preenche o formulário num clique). As datas de cada
 * um estão no SQL da Fase 13 - aqui repetidas para o formulário.
 */
export const FERIADOS_MOCAMBICANOS: Omit<
  EpocaFestiva,
  "ativa" | "forcar"
>[] = [
  {
    id: "ano_novo",
    nome: "Ano Novo",
    mensagem: "Feliz Ano Novo! 🎉✨",
    tema: "ano_novo",
    inicio: "01-01",
    fim: "01-01"
  },
  {
    id: "herois_mocambicanos",
    nome: "Heróis Moçambicanos",
    mensagem: "Dia dos Heróis Moçambicanos - homenagem a Eduardo Mondlane. 🇲🇿✨",
    tema: "feriado",
    inicio: "02-03",
    fim: "02-03"
  },
  {
    id: "mulher_mocambicana",
    nome: "Mulher Moçambicana",
    mensagem: "Dia da Mulher Moçambicana - memória de Josina Machel. 💐🇲🇿",
    tema: "feriado",
    inicio: "04-07",
    fim: "04-07"
  },
  {
    id: "trabalhadores",
    nome: "Dia do Trabalhador",
    mensagem: "Feliz Dia do Trabalhador! 👷✨",
    tema: "feriado",
    inicio: "05-01",
    fim: "05-01"
  },
  {
    id: "independencia",
    nome: "Independência Nacional",
    mensagem: "Feliz Dia da Independência Nacional! Proclamação de 1975. 🇲🇿✨",
    tema: "feriado",
    inicio: "06-25",
    fim: "06-25"
  },
  {
    id: "cidade_beira",
    nome: "Dia da Cidade da Beira",
    mensagem: "Feliz Dia da Cidade da Beira! Elevada a cidade em 1907. 🌊🏙️",
    tema: "beira",
    inicio: "08-20",
    fim: "08-20"
  },
  {
    id: "vitoria",
    nome: "Dia da Vitória",
    mensagem: "Dia da Vitória - Acordos de Lusaka. 🇲🇿✨",
    tema: "feriado",
    inicio: "09-07",
    fim: "09-07"
  },
  {
    id: "forcas_armadas",
    nome: "Dia das Forças Armadas",
    mensagem: "Dia das Forças Armadas de Libertação (1964). 🇲🇿✨",
    tema: "feriado",
    inicio: "09-25",
    fim: "09-25"
  },
  {
    id: "paz_reconciliacao",
    nome: "Paz e Reconciliação",
    mensagem: "Dia da Paz e Reconciliação - acordo de 1992. 🕊️🇲🇿",
    tema: "feriado",
    inicio: "10-04",
    fim: "10-04"
  },
  {
    id: "natal",
    nome: "Natal (Dia da Família)",
    mensagem: "Feliz Natal! Dia da Família. 🎄✨",
    tema: "natal",
    inicio: "12-25",
    fim: "12-25"
  }
];

/**
 * Modo estrutura (dev sem chaves): a lista completa, com "Natal e Fim
 * de Ano" ACTIVA e FORÇADA - assim a faixa e a decoração aparecem em
 * qualquer dia do ano, para provar o ambiente nos testes visuais.
 */
export const EPOCAS_ESTRUTURA: EpocaFestiva[] = [
  ...FERIADOS_MOCAMBICANOS.map((f) => ({
    ...f,
    ativa: false,
    forcar: false
  })),
  {
    id: "natal_fim_ano",
    nome: "Natal e Fim de Ano",
    mensagem: "Boas Festas e um Próspero Ano 2027! 🎄✨",
    tema: "natal",
    inicio: "12-15",
    fim: "01-02",
    ativa: true,
    forcar: true
  }
];

/**
 * Leitura no SERVIDOR: todas as épocas gravadas. Sem chaves (modo
 * estrutura) devolve as de demonstração; sem SQL colado LANÇA O ERRO
 * (a página de gestão mostra o aviso "cola o SQL da Fase 13").
 */
export async function lerEpocasFestivas(): Promise<EpocaFestiva[]> {
  if (modoEstrutura()) return EPOCAS_ESTRUTURA;
  const lista = await rpc<unknown[]>("epocas_festivas_lista");
  const linhas = Array.isArray(lista) ? lista : [];
  return linhas
    .map(normalizarEpoca)
    .filter((e): e is EpocaFestiva => e !== null);
}

/**
 * Leitura no SERVIDOR para o LAYOUT: só as épocas em vigor AGORA
 * (fuso de Maputo). Qualquer erro devolve lista VAZIA - a ausência da
 * faixa festiva nunca pode partir o portal.
 */
export async function lerEpocasEmVigor(): Promise<EpocaFestiva[]> {
  try {
    const lista = await lerEpocasFestivas();
    return epocasEmVigor(lista, mmDiaMaputo());
  } catch {
    return [];
  }
}
