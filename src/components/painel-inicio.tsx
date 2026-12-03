/**
 * PainelInicio - Conteúdo do "Início" (herói + Trabalho de hoje + avisos
 * + sobre).
 *
 * Componente de servidor: quem o chama fornece nome, cargo/nível, as
 * permissões da pessoa (matriz por utilizador, Fase 7 R1) e os números
 * vivos dos módulos (numeros-server.ts, falha macio). Módulo sem "ver"
 * aparece DESFOCADO com etiqueta "Sem acesso" (o pedido do Filomeno: no
 * celular/tablet vê-se o home com as páginas desfocadas) - o servidor
 * das páginas/APIs decide sempre.
 *
 * O progresso de migração SAIU (decisão do Filomeno): no lugar dos
 * cartões de fase com pills "No ar" entrou o "Trabalho de hoje", com os
 * números reais de cada módulo: obras na oficina, materiais em alerta,
 * ferramentas na rua, campanha de tensão do HST e o dia a dia da Admin.
 */

import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { HeroiSaudacao } from "@/components/heroi-saudacao";
import {
  AlertTriangle,
  Cake,
  CalendarClock,
  CircleSlash,
  Cog,
  Package,
  Briefcase,
  Wrench,
  Layers,
  ArrowRight,
  type LucideIcon
} from "lucide-react";
import {
  EMPRESA_LABEL,
  formatoData,
  iniciais,
  textoAlertaDoc,
  type AlertaDoc,
  type Aniversariante
} from "@/lib/rh";
import { rotuloCampanhaHome, type NumerosHome } from "@/lib/numeros-home";

/** Avisos do Quadro de Pessoal que o home mostra a quem tem acesso. */
export type AvisosHome = {
  aniversariantes: Aniversariante[];
  mesNome: string;
  alertas: AlertaDoc[];
};

const CORES_AVATAR_HOME = [
  "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200",
  "bg-amber-500/20 text-amber-800 dark:text-amber-200",
  "bg-sky-600/15 text-sky-800 dark:text-sky-200",
  "bg-red-600/12 text-red-800 dark:text-red-200",
  "bg-neutral-900/10 text-neutral-800 dark:bg-white/10 dark:text-neutral-100"
];

function corAvatarHome(nome: string): string {
  let h = 0;
  for (const letra of nome || "x") h = (h * 31 + letra.charCodeAt(0)) % 997;
  return CORES_AVATAR_HOME[h % CORES_AVATAR_HOME.length];
}

const COR_SITUACAO_HOME: Record<AlertaDoc["situacao"], string> = {
  vencido: "bg-red-600/12 text-red-700 dark:text-red-300",
  urgente: "bg-amber-500/20 text-amber-700 dark:text-amber-300",
  proximo: "bg-amber-500/10 text-amber-700 dark:text-amber-200/90"
};

/** Plural rápido para as etiquetas dos números. */
function plural(n: number, um: string, muitos: string): string {
  return n === 1 ? um : muitos;
}

/* ============ Chips dos números vivos ============ */

/** Um número grande com a etiqueta (o "conta do dia" do cartão). */
function ChipNumero({ n, texto }: { n: number; texto: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-black/10 px-3 py-1.5 dark:bg-white/15">
      <span className="text-lg leading-none font-bold tabular-nums">{n}</span>
      <span className="text-[0.72rem] leading-none font-semibold">{texto}</span>
    </span>
  );
}

/** Chip só de texto (a campanha do HST e os estados sem número). */
function ChipTexto({ texto }: { texto: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-black/10 px-3 py-1.5 text-[0.72rem] leading-none font-bold dark:bg-white/15">
      {texto}
    </span>
  );
}

type CartaoFaseProps = {
  classeFundo: string;
  icone: LucideIcon;
  tile: string;
  marcaAgua: LucideIcon;
  titulo: string;
  corTitulo: string;
  texto: string;
  corTexto: string;
  pill: React.ReactNode;
  seta: string;
  href: string;
  externo?: boolean;
  rotulo: string;
};

function CartaoFase({
  classeFundo,
  icone: Icone,
  tile,
  marcaAgua: Marca,
  titulo,
  corTitulo,
  texto,
  corTexto,
  pill,
  seta,
  href,
  externo,
  rotulo
}: CartaoFaseProps) {
  const corpo = (
    <>
      <Marca
        aria-hidden
        className="absolute -right-7 -bottom-9 size-36 text-current opacity-[0.06] dark:opacity-[0.09]"
      />
      <div className="relative z-10 flex h-full flex-col p-5">
        <span
          className={
            "flex size-11 items-center justify-center rounded-xl shadow-sm " + tile
          }
        >
          <Icone className="size-5.5" aria-hidden />
        </span>
        <h3 className={"mt-4 text-[1.05rem] font-bold " + corTitulo}>{titulo}</h3>
        <p className={"mt-1.5 text-[0.84rem] leading-relaxed " + corTexto}>{texto}</p>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-5">
          {pill ? (
            <div className="flex flex-wrap items-center gap-2">{pill}</div>
          ) : (
            <span />
          )}
          <span
            className={
              "flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors " +
              seta
            }
            aria-hidden
          >
            <ArrowRight className="size-4.5" />
          </span>
        </div>
      </div>
    </>
  );

  const classes = `cartao-fase card-sombra entrada-suave ${classeFundo} block h-full`;

  if (externo || href.startsWith("#")) {
    return (
      <a href={href} aria-label={rotulo} className={classes}>
        {corpo}
      </a>
    );
  }
  return (
    <Link href={href} aria-label={rotulo} className={classes}>
      {corpo}
    </Link>
  );
}

/**
 * Sem permissão: o cartão fica desbotado e desfocado, impossível de
 * clicar, com a etiqueta "Sem acesso" por cima (visual só - o servidor
 * é quem recusa a sério).
 */
function SemPermissao({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative h-full">
      <div aria-hidden className="pointer-events-none h-full select-none blur-[4px] saturate-[0.55]">
        {children}
      </div>
      <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-border bg-card/95 px-3 py-1 text-[0.72rem] font-bold text-muted-foreground shadow-sm">
        <CircleSlash className="size-3.5" aria-hidden />
        Sem acesso
      </span>
    </div>
  );
}

export function PainelInicio({
  nome,
  quem,
  podeOficina,
  podeStock,
  podeFaturacao,
  podeQuadro,
  podeAquisicao,
  podeFerias,
  podeHst,
  podeFerramentaria,
  fundos,
  avisos,
  numeros
}: {
  nome: string;
  quem: string;
  podeOficina: boolean;
  podeStock: boolean;
  podeFaturacao: boolean;
  podeQuadro: boolean;
  podeAquisicao: boolean;
  podeFerias: boolean;
  podeHst: boolean;
  podeFerramentaria: boolean;
  eAdmin: boolean;
  fundos?: Parameters<typeof HeroiSaudacao>[0]["fundosIniciais"];
  avisos?: AvisosHome | null;
  numeros?: NumerosHome | null;
}) {
  const of = numeros?.oficina;
  const st = numeros?.stock;
  const fe = numeros?.ferramentaria;
  const hs = numeros?.hst;
  const ad = numeros?.admin;

  // O cartão da Administração abre o primeiro módulo que a pessoa vê.
  const hrefAdmin = podeFaturacao
    ? "/faturacao"
    : podeQuadro
      ? "/rh/quadro"
      : podeAquisicao
        ? "/aquisicao"
        : "/ferias/plano";
  const rotuloAdmin = podeFaturacao
    ? "Abrir a Faturação da Administração"
    : podeQuadro
      ? "Abrir o Quadro de Pessoal"
      : podeAquisicao
        ? "Abrir os Pedidos de Aquisição"
        : "Abrir o Plano de Férias";

  return (
    <div className="space-y-5">
      {/* 1. Herói: saudação + foto da empresa (as fotos que carregas em
          Personalizar portal aparecem aqui também, em crossfade suave) */}
      <HeroiSaudacao nome={nome} quem={quem} fundosIniciais={fundos} />

      {/* 2. Trabalho de hoje: os números reais de cada módulo, um cartão
          por área (os sem permissão ficam desfocados, como o Filomeno
          pediu; um módulo sem resposta fica sem números e nunca parte
          o Início) */}
      <section aria-label="Trabalho de hoje" className="space-y-3" data-trabalho-hoje>
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold tracking-tight">Trabalho de hoje</h2>
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <SemPermissaoAplicada permitido={podeOficina}>
            <CartaoFase
              classeFundo="fase-ambar text-amber-950 dark:text-white"
              icone={Cog}
              tile="bg-ambar text-[#101b2d] dark:bg-white/15 dark:text-white"
              marcaAgua={Cog}
              titulo="Oficina & Manutenção"
              corTitulo="text-amber-950 dark:text-white"
              texto={
                of && of.avariadas > 0
                  ? `${of.avariadas} ${plural(of.avariadas, "máquina avariada", "máquinas avariadas")} à espera de atenção. Ordens de Serviço, Checklist, Equipamentos, Faturação CdM e Relatórios, com exportações Excel e PDF ao padrão da marca.`
                  : "Ordens de Serviço, Checklist, Equipamentos, Faturação CdM e Relatórios, com exportações Excel e PDF ao padrão da marca."
              }
              corTexto="text-amber-900/80 dark:text-white/75"
              pill={
                of ? (
                  <ChipNumero
                    n={of.abertas}
                    texto={plural(of.abertas, "obra na oficina", "obras na oficina")}
                  />
                ) : null
              }
              seta="border-amber-700/40 text-amber-950 hover:bg-amber-900/10 dark:border-white/35 dark:text-white dark:hover:bg-white/15"
              href="/oficina"
              rotulo="Abrir a Oficina e Manutenção"
            />
          </SemPermissaoAplicada>

          <SemPermissaoAplicada permitido={podeStock}>
            <CartaoFase
              classeFundo="fase-vermelha text-red-950 dark:text-white"
              icone={Package}
              tile="bg-red-600 text-white dark:bg-white/15 dark:text-white"
              marcaAgua={Package}
              titulo="Gestão de Stock"
              corTitulo="text-red-950 dark:text-white"
              texto={
                st && st.esgotados > 0
                  ? `${st.esgotados} ${plural(st.esgotados, "material esgotado", "esgotados")} de ${st.activos} activos. Materiais, Entradas, Saídas, Painel, Relatórios e Configurações, com o stock nunca negativo.`
                  : "Materiais, Entradas, Saídas, Painel, Relatórios e Configurações, com stock calculado no servidor e o stock nunca negativo."
              }
              corTexto="text-red-900/75 dark:text-white/75"
              pill={
                st ? (
                  <ChipNumero
                    n={st.alerta}
                    texto={plural(st.alerta, "material em alerta", "materiais em alerta")}
                  />
                ) : null
              }
              seta="border-red-700/30 text-red-900 hover:bg-red-900/10 dark:border-white/35 dark:text-white dark:hover:bg-white/15"
              href="/stock"
              rotulo="Abrir a Gestão de Stock"
            />
          </SemPermissaoAplicada>

          <SemPermissaoAplicada permitido={podeFerramentaria}>
            <CartaoFase
              classeFundo="fase-cinza text-slate-950 dark:text-white"
              icone={Wrench}
              tile="bg-slate-700 text-white dark:bg-white/15 dark:text-white"
              marcaAgua={Wrench}
              titulo="Ferramentaria"
              corTitulo="text-slate-900 dark:text-white"
              texto={
                fe && fe.atrasadas > 0
                  ? `${fe.atrasadas} ${plural(fe.atrasadas, "com o prazo passado", "com o prazo passado")}. Inventário, Empréstimos com devolução controlada, Danos, Ferramenteiros, Relatórios e Configurações.`
                  : "Inventário, Empréstimos com devolução controlada, Danos, Ferramenteiros, Relatórios e Configurações, com disponibilidade e devoluções decididas no servidor."
              }
              corTexto="text-slate-900/75 dark:text-white/75"
              pill={
                fe ? <ChipNumero n={fe.naRua} texto="na rua" /> : null
              }
              seta="border-slate-700/30 text-slate-900 hover:bg-slate-900/10 dark:border-white/35 dark:text-white dark:hover:bg-white/15"
              href="/ferramentaria"
              rotulo="Abrir a Ferramentaria"
            />
          </SemPermissaoAplicada>

          <SemPermissaoAplicada permitido={podeFaturacao || podeQuadro || podeAquisicao || podeFerias}>
            <CartaoFase
              classeFundo="fase-ambar text-amber-950 dark:text-white"
              icone={Briefcase}
              tile="bg-amber-600 text-white dark:bg-white/15 dark:text-white"
              marcaAgua={Briefcase}
              titulo="Admin. Oficinal"
              corTitulo="text-amber-950 dark:text-white"
              texto="Faturação com Cotações e Faturas, o Quadro de Pessoal com as duas listas (Porto e TCM), os Pedidos de Aquisição e o Plano de Férias."
              corTexto="text-amber-900/75 dark:text-white/75"
              pill={
                <>
                  {ad && ad.feriasHoje != null ? (
                    <ChipNumero n={ad.feriasHoje} texto="de férias hoje" />
                  ) : null}
                  {ad && ad.aquisicaoMes != null ? (
                    <ChipNumero
                      n={ad.aquisicaoMes}
                      texto={plural(ad.aquisicaoMes, "pedido este mês", "pedidos este mês")}
                    />
                  ) : null}
                </>
              }
              seta="border-amber-700/30 text-amber-900 hover:bg-amber-900/10 dark:border-white/35 dark:text-white dark:hover:bg-white/15"
              href={hrefAdmin}
              rotulo={rotuloAdmin}
            />
          </SemPermissaoAplicada>

          <SemPermissaoAplicada permitido={podeHst}>
            <CartaoFase
              classeFundo="fase-azul text-blue-950 dark:text-white"
              icone={AlertTriangle}
              tile="bg-blue-600 text-white dark:bg-white/15 dark:text-white"
              marcaAgua={AlertTriangle}
              titulo="Portal HST"
              corTitulo="text-blue-950 dark:text-white"
              texto="Painel, Acidentes, Áreas de Risco, EPIs, Tensão Arterial, Relatórios e Configuração, com o controle de tensão e a medicação de cada pessoa."
              corTexto="text-blue-900/75 dark:text-white/75"
              pill={
                hs ? (
                  <>
                    <ChipTexto
                      texto={rotuloCampanhaHome(hs.campanhaNumero, hs.diasCampanha)}
                    />
                    {hs.campanhaNumero != null && hs.membros > 0 ? (
                      <ChipNumero
                        n={hs.medidosHoje}
                        texto={`de ${hs.membros} medidos hoje`}
                      />
                    ) : null}
                  </>
                ) : null
              }
              seta="border-blue-700/30 text-blue-900 hover:bg-blue-900/10 dark:border-white/35 dark:text-white dark:hover:bg-white/15"
              href="/hst"
              rotulo="Abrir o Portal HST"
            />
          </SemPermissaoAplicada>
        </div>
      </section>

      {/* 2b. Avisos vivos do Quadro de Pessoal: aniversariantes do mes
          e documentos a vencer (so para quem tem acesso ao Quadro) */}
      {avisos && (avisos.aniversariantes.length > 0 || avisos.alertas.length > 0) && (
        <section aria-label="Avisos do Quadro de Pessoal" className="grid gap-4 lg:grid-cols-2">
          {avisos.aniversariantes.length > 0 && (
            <div className="card-sombra p-5" data-avisos-aniversarios>
              <div className="flex items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-ambar-claro text-ambar-texto">
                  <Cake className="size-5.5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-[1.05rem] font-bold leading-tight">
                    Aniversariantes de {avisos.mesNome}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {avisos.aniversariantes.length}{" "}
                    {avisos.aniversariantes.length === 1 ? "pessoa faz anos" : "pessoas fazem anos"} este mês
                  </p>
                </div>
              </div>
              <ul className="mt-4 max-h-80 space-y-0.5 overflow-y-auto">
                {avisos.aniversariantes.map((an) => (
                  <li key={an.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-accent/40">
                    <span
                      className={
                        "flex size-8 shrink-0 items-center justify-center rounded-full text-[0.7rem] font-bold " +
                        corAvatarHome(an.nome)
                      }
                    >
                      {iniciais(an.nome)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold leading-tight">{an.nome}</p>
                      <p className="text-[0.68rem] text-muted-foreground">
                        {an.empresa ? EMPRESA_LABEL[an.empresa] : "Sem classificar"} · faz {an.idadeFaz} anos
                      </p>
                    </div>
                    {an.hoje ? (
                      <span className="inline-flex items-center whitespace-nowrap rounded-full bg-red-600/12 px-2.5 py-0.5 text-[0.7rem] font-bold text-red-700 dark:text-red-300">
                        Hoje!
                      </span>
                    ) : (
                      <span className="whitespace-nowrap text-xs font-semibold tabular-nums text-muted-foreground">
                        Dia {an.dia}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <div className="mt-4 border-t pt-3">
                <Link
                  href="/rh/aniversarios"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-primario hover:underline"
                >
                  Abrir Aniversários & Cartazes
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
            </div>
          )}

          {avisos.alertas.length > 0 && (
            <div className="card-sombra p-5" data-avisos-documentos>
              <div className="flex items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-erro-bg text-erro">
                  <CalendarClock className="size-5.5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-[1.05rem] font-bold leading-tight">Documentos a vencer</h3>
                  <p className="text-xs text-muted-foreground">
                    B.I. e carta de condução nos próximos 60 dias
                  </p>
                </div>
              </div>
              <ul className="mt-4 max-h-80 space-y-0.5 overflow-y-auto">
                {avisos.alertas.map((a) => (
                  <li
                    key={`${a.colaborador_id}-${a.documento}`}
                    className="flex flex-wrap items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-accent/40"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold leading-tight">{a.nome}</p>
                      <p className="text-[0.68rem] text-muted-foreground">
                        {formatoData(a.validade)} ·{" "}
                        {a.empresa ? EMPRESA_LABEL[a.empresa] : "Sem classificar"}
                      </p>
                    </div>
                    <span className="inline-flex items-center whitespace-nowrap rounded-full bg-neutral-900/8 px-2 py-0.5 text-[0.68rem] font-semibold text-neutral-700 dark:bg-white/10 dark:text-neutral-200">
                      {a.documento}
                    </span>
                    <span
                      className={
                        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.7rem] font-bold " +
                        COR_SITUACAO_HOME[a.situacao]
                      }
                    >
                      {textoAlertaDoc(a)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 border-t pt-3">
                <Link
                  href="/rh/quadro"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-primario hover:underline"
                >
                  Abrir o Quadro de Pessoal
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 3. Sobre este painel */}
      <Card id="sobre" className="card-sombra overflow-hidden py-0">
        <div className="grid md:grid-cols-[1.3fr,1fr]">
          <CardContent className="py-6 sm:py-7">
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sucesso-bg text-sucesso">
                <Layers className="size-5.5" aria-hidden />
              </span>
              <h2 className="text-lg font-bold tracking-tight">Sobre este painel</h2>
            </div>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-muted-foreground">
              <p>
                O Início mostra o que precisa de atenção hoje: as obras na
                oficina, os materiais em alerta, as ferramentas na rua, o
                controle de tensão do HST e os avisos do Quadro de Pessoal.
                Cada cartão respeita as tuas permissões e abre o módulo a um
                clique; se um número não aparecer, é porque o módulo não
                respondeu, e o resto do Início continua.
              </p>
              <p>
                As permissões são por utilizador, página a página (Ver /
                Mexer / Apagar): o menu mostra toda a estrutura do portal e
                fica bloqueado (círculo com a barra) onde a administração
                ainda não te deu acesso. Tudo o que for teu de trabalhar
                aparece destravado, e o servidor recusa à mesma o que não é
                teu.
              </p>
            </div>
          </CardContent>
          <div
            aria-hidden
            className="painel-sobre relative hidden flex-col items-center justify-center gap-3 p-8 text-center md:flex"
          >
            <p className="script-danmo text-[1.7rem] leading-snug">
              Tecnologia que impulsiona
              <br />
              o nosso trabalho.
            </p>
            <span className="h-1 w-10 rounded-full bg-sucesso" />
          </div>
        </div>
      </Card>
    </div>
  );
}

/** Aplica o desfocado quando a pessoa não pode ver o módulo. */
function SemPermissaoAplicada({
  permitido,
  children
}: {
  permitido: boolean;
  children: React.ReactNode;
}) {
  if (permitido) return <>{children}</>;
  return <SemPermissao>{children}</SemPermissao>;
}
