/**
 * permissoes.ts - Mapa de módulos e PÁGINAS do portal (espelha o hub).
 *
 * Cada entrada tem:
 * - id: igual ao usado na matriz de permissões da base de dados;
 * - label: nome visível no menu;
 * - icone: nome do ícone (lucide) usado na sidebar;
 * - fase: fase da migração em que o módulo chega (0 = já disponível);
 * - sub: páginas dentro do módulo, cada uma com o SEU id de página
 *   ("modulo.pagina") para a matriz POR UTILIZADOR da Fase 7 R1;
 * - dev: cartaz "Em desenvolvimento" (como no hub actual).
 *
 * A partir da Fase 7 R1 a matriz é POR UTILIZADOR x PÁGINA x (ver/mexer/
 * apagar), atribuída à mão pelo Filomeno na página Permissões. O menu
 * nunca esconde: quem não tem permissão vê o item bloqueado (círculo com
 * a barra), como nas fases por migrar. O servidor decide sempre.
 */

export type ModuloSub = {
  label: string;
  href: string;
  /** Id da página na matriz de permissões (ex.: "stock.entradas"). */
  pagina?: string;
  novaAba?: boolean;
};

export type ModuloGrupo = {
  label: string;
  itens: ModuloSub[];
};

export type Modulo = {
  id: string;
  label: string;
  icone: string;
  fase: number;
  dev?: boolean;
  sub?: ModuloSub[];
  grupos?: ModuloGrupo[];
};

export const MODULOS: Modulo[] = [
  {
    id: "inicio",
    label: "Início",
    icone: "Home",
    fase: 0
  },
  {
    id: "oficina",
    label: "Oficina & Manutenção",
    icone: "Settings2",
    fase: 0,
    sub: [
      { label: "Visão Geral", href: "/oficina", pagina: "oficina" },
      { label: "Ordens de Serviço", href: "/oficina/ordens", pagina: "oficina.ordens" },
      { label: "Checklist", href: "/oficina/checklist", pagina: "oficina.checklist" },
      { label: "Equipamentos", href: "/oficina/equipamentos", pagina: "oficina.equipamentos" },
      { label: "Faturação CdM", href: "/oficina/faturacao", pagina: "oficina.faturacao" },
      { label: "Relatórios", href: "/oficina/relatorios", pagina: "oficina.relatorios" },
      { label: "Configurações", href: "/oficina/config", pagina: "oficina.config" }
    ]
  },
  {
    id: "disponibilidade",
    label: "Disponibilidade Equip.",
    icone: "Truck",
    fase: 0,
    sub: [
      { label: "Painel", href: "/disponibilidade", pagina: "disponibilidade" },
      { label: "Grelha Diária", href: "/disponibilidade/grelha", pagina: "disponibilidade.grelha" },
      { label: "Horómetro", href: "/disponibilidade/horometro", pagina: "disponibilidade.horometro" },
      { label: "Resumo Semanal", href: "/disponibilidade/semana", pagina: "disponibilidade.semana" },
      { label: "Configurações", href: "/disponibilidade/config", pagina: "disponibilidade.config" }
    ]
  },
  {
    id: "admin",
    label: "Admin. Oficinal",
    icone: "Briefcase",
    // Fase 6 começou a entrar no ar: a FATURAÇÃO (Cotações e Faturas) é
    // o primeiro módulo real deste grupo. Os restantes grupos seguem
    // "Em migração" (bloqueados para todos menos a administração).
    fase: 0,
    grupos: [
      {
        label: "Recursos Humanos",
        itens: [
          { label: "Quadro de Pessoal", href: "/rh/quadro", pagina: "rh.quadro" },
          { label: "Aniversários & Cartazes", href: "/rh/aniversarios", pagina: "rh.aniversarios" },
          { label: "Documentos", href: "/rh/documentos", pagina: "rh.documentos" }
        ]
      },
      {
        label: "Avaliação de Desempenho",
        itens: [
          { label: "Painel (Campanhas)", href: "/em-migracao?mod=avaliacao" },
          { label: "Responsáveis por Área", href: "/em-migracao?mod=avaliacao" },
          { label: "Directores", href: "/em-migracao?mod=avaliacao" }
        ]
      },
      {
        label: "Pedidos de Aquisição",
        itens: [
          { label: "Painel", href: "/aquisicao", pagina: "aquisicao" },
          { label: "Novo Pedido", href: "/aquisicao/novo", pagina: "aquisicao.novo" },
          { label: "Histórico", href: "/aquisicao/historico", pagina: "aquisicao.historico" },
          { label: "Configurações", href: "/aquisicao/configuracoes", pagina: "aquisicao.configuracoes" }
        ]
      },
      {
        label: "Plano de Férias",
        itens: [
          { label: "Plano Anual", href: "/ferias/plano", pagina: "ferias.plano" },
          { label: "Folha do Mês (RH)", href: "/ferias/mes", pagina: "ferias.mes" },
          { label: "Alterações", href: "/ferias/alteracoes", pagina: "ferias.alteracoes" },
          { label: "Configurações", href: "/ferias/configuracoes", pagina: "ferias.configuracoes" }
        ]
      },
      {
        label: "Faturação (Cotações e Faturas)",
        itens: [
          { label: "Painel", href: "/faturacao", pagina: "faturacao" },
          { label: "Novo Documento", href: "/faturacao/editor", pagina: "faturacao.editor" },
          { label: "Clientes", href: "/faturacao/clientes", pagina: "faturacao.clientes" },
          { label: "Técnicos", href: "/faturacao/tecnicos", pagina: "faturacao.tecnicos" },
          { label: "Tarifas", href: "/faturacao/tarifas", pagina: "faturacao.tarifas" },
          { label: "Relatórios", href: "/faturacao/relatorios", pagina: "faturacao.relatorios" }
        ]
      }
    ]
  },
  {
    id: "stock",
    label: "Gestão de Stock",
    icone: "Package",
    fase: 0,
    sub: [
      { label: "Painel", href: "/stock", pagina: "stock" },
      { label: "Entradas", href: "/stock/entradas", pagina: "stock.entradas" },
      { label: "Saídas", href: "/stock/saidas", pagina: "stock.saidas" },
      { label: "Materiais", href: "/stock/materiais", pagina: "stock.materiais" },
      { label: "Relatórios", href: "/stock/relatorios", pagina: "stock.relatorios" },
      { label: "Configurações", href: "/stock/config", pagina: "stock.config" }
    ]
  },
  {
    id: "hst",
    label: "Portal HST",
    icone: "AlertTriangle",
    // No ar (migração do hub): 8 páginas reais do departamento de
    // Higiene e Segurança do Trabalho.
    fase: 0,
    sub: [
      { label: "Painel", href: "/hst", pagina: "hst" },
      { label: "Acidentes", href: "/hst/acidentes", pagina: "hst.acidentes" },
      { label: "Áreas de Risco", href: "/hst/areas", pagina: "hst.areas" },
      { label: "EPIs", href: "/hst/epis", pagina: "hst.epis" },
      { label: "Tensão Arterial", href: "/hst/tensao", pagina: "hst.tensao" },
      { label: "Relatórios", href: "/hst/relatorios", pagina: "hst.relatorios" },
      { label: "Configuração", href: "/hst/configuracoes", pagina: "hst.configuracoes" }
    ]
  },
  {
    id: "ferramentaria",
    label: "Ferramentaria",
    icone: "Wrench",
    // No ar (migração do hub): 8 páginas reais da ferramentaria.
    fase: 0,
    sub: [
      { label: "Painel", href: "/ferramentaria", pagina: "ferramentaria" },
      { label: "Inventário", href: "/ferramentaria/inventario", pagina: "ferramentaria.inventario" },
      { label: "Empréstimos", href: "/ferramentaria/emprestimos", pagina: "ferramentaria.emprestimos" },
      { label: "Devoluções", href: "/ferramentaria/devolucoes", pagina: "ferramentaria.devolucoes" },
      { label: "Danos", href: "/ferramentaria/danos", pagina: "ferramentaria.danos" },
      { label: "Ferramenteiros", href: "/ferramentaria/ferramenteiros", pagina: "ferramentaria.ferramenteiros" },
      { label: "Relatórios", href: "/ferramentaria/relatorios", pagina: "ferramentaria.relatorios" },
      { label: "Configurações", href: "/ferramentaria/configuracoes", pagina: "ferramentaria.configuracoes" }
    ]
  },
  {
    id: "dt",
    label: "Departamento Técnico",
    icone: "HardHat",
    // No ar: o Diário de Bordo de Viaturas (o papel DAN_DTEC do DT passou
    // a sistema, com painel para a direcção e impressão fiel da folha).
    fase: 0,
    sub: [
      { label: "Painel", href: "/dt", pagina: "dt" },
      { label: "Diário de Bordo", href: "/dt/diario", pagina: "dt.diario" },
      { label: "Viaturas", href: "/dt/viaturas", pagina: "dt.viaturas" }
    ]
  },
  {
    id: "monitoria",
    label: "Monitoria CdM",
    icone: "ScanEye",
    // No ar (fase 1): o registo das ordens de serviço da CdM com o
    // histórico cronometrado por estado - quem tem a bola e desde
    // quando. Fase 2 trouxe o MCSQ fiel ao papel; a fase 3 as
    // aprovações da CdM e o cadastre do pessoal da Cornelder (que
    // serve o MCSQ e o login); a fase 4 o Painel de Transparência com
    // os KPIs das duas direções e o link público, só de leitura, que
    // a gerência da CdM abre sem login.
    fase: 0,
    sub: [
      { label: "Painel (Transparência)", href: "/monitoria/painel", pagina: "monitoria.painel" },
      { label: "Ordens", href: "/monitoria/ordens", pagina: "monitoria.ordens" },
      { label: "Aprovações CdM", href: "/monitoria/cdm", pagina: "monitoria.cdm" },
      { label: "Pessoal CdM", href: "/monitoria/pessoal-cdm", pagina: "monitoria.pessoal" }
    ]
  },
  {
    id: "permissoes",
    label: "Permissões",
    icone: "KeyRound",
    // No ar (R1): a página em si é só para a administração; os outros
    // vê-la-ão bloqueada no menu, como o resto da estrutura.
    fase: 0
  }
];

/** Módulos com sub/grupos: para validar se um link pertence ao módulo. */
export function moduloPorId(id: string): Modulo | undefined {
  return MODULOS.find((m) => m.id === id);
}

/**
 * As PÁGINAS atribuíveis na matriz (Fase 7 R1): as páginas reais dos
 * módulos já no ar (de "sub" e dos GRUPOS, como a Faturação dentro de
 * Admin. Oficinal). Início e o perfil próprio ("Os meus dados") são
 * garantidos a todos e não entram na matriz; a página Permissões é só
 * da administração. As páginas "Em migração" (fase > 0) ficam bloqueadas
 * para todos menos o admin, como sempre. Páginas novas entram SEM linha
 * na matriz: ninguém as vê até o Filomeno destravar à mão.
 */
export const PAGINAS: { pagina: string; label: string; modulo: string; href: string }[] = [
  ...MODULOS.filter((m) => m.fase === 0 && m.sub?.length).flatMap((m) =>
    (m.sub || [])
      .filter((s) => s.pagina)
      .map((s) => ({ pagina: s.pagina as string, label: s.label, modulo: m.id, href: s.href }))
  ),
  ...MODULOS.filter((m) => m.fase === 0 && m.grupos?.length).flatMap((m) =>
    (m.grupos || []).flatMap((g) =>
      g.itens
        .filter((i) => i.pagina)
        .map((i) => ({
          pagina: i.pagina as string,
          label: i.label,
          modulo: m.id,
          href: i.href
        }))
    )
  )
];

/** Label bonito de uma página na matriz (ex.: "Entradas (Gestão de Stock)"). */
export function labelPagina(pagina: string): string {
  if (pagina === "permissoes") return "Permissões & Contas";
  if (pagina === "perfil") return "Os meus dados";
  const p = PAGINAS.find((x) => x.pagina === pagina);
  if (!p) return pagina;
  // Faturação: "Painel" sozinho não diz nada na matriz; prefixa o módulo.
  // Recursos Humanos: os 3 itens partilham o mesmo módulo na matriz.
  // Pedidos de Aquisição: mesma razão da Faturação (4 páginas "Painel",
  // "Novo Pedido"... ficam ambíguas sem o módulo).
  // Plano de Férias: idem (Plano Anual, Folha do Mês...).
  // Portal HST: idem (Painel, Acidentes, Áreas de Risco...).
  // Ferramentaria: idem (Painel, Inventário, Empréstimos...).
  const prefixo = pagina.startsWith("faturacao")
    ? "Faturação - "
    : pagina.startsWith("rh.")
      ? "RH - "
      : pagina.startsWith("aquisicao")
        ? "Aquisição - "
        : pagina.startsWith("ferias")
          ? "Férias - "
          : pagina.startsWith("hst")
            ? "HST - "
            : pagina.startsWith("ferramentaria")
              ? "Ferramentaria - "
              : "";
  const mod = moduloPorId(p.modulo);
  return `${prefixo}${p.label} (${mod?.label || p.modulo})`;
}
