"use client";

/**
 * Painel (Transparência) da Monitoria CdM - fase 4.
 *
 * Os números chegam agregados da API (o servidor calcula com as
 * funções puras da lib) e aqui viram: os KPIs de TEMPOS, o quadro
 * "quem tem a bola", as PARADAS, o gráfico MENSAL (igual ao do
 * Departamento Técnico), as frases "O que os dados dizem" e a tabela
 * por MÁQUINA. E a caixa do LINK PÚBLICO: gerar, copiar e desactivar
 * o endereço que a gerência da CdM abre sem login.
 */

import { useEffect, useState } from "react";
import {
  Copy,
  ExternalLink,
  Hourglass,
  Link2,
  RefreshCw,
  Timer,
  ToggleLeft,
  Wrench,
  CalendarClock
} from "lucide-react";
import { toast } from "sonner";
import { Cabeca, Etiqueta, enviar, pedir } from "@/components/oficina/ui-bits";
import { ESTADOS, fmtData } from "@/lib/monitoria";
import { fmtDias, frasesPainel, type ResumoPainel } from "@/lib/monitoria-painel";

type LinkInfo = {
  ativo: boolean;
  token: string | null;
  criado_em: string | null;
  criado_por: string | null;
};

type DadosPainel = {
  ok: boolean;
  ano: number;
  resumo: ResumoPainel;
  link: LinkInfo;
};

function Kpi({
  titulo,
  valor,
  nota,
  icone
}: {
  titulo: string;
  valor: string;
  nota?: string;
  icone?: React.ReactNode;
}) {
  return (
    <div className="card-sombra p-4">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {icone}
        {titulo}
      </p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-muted-foreground">{nota}</p>}
    </div>
  );
}

export function PainelMonitoriaClient() {
  const [ano, setAno] = useState(new Date().getFullYear());
  const [dados, setDados] = useState<DadosPainel | null>(null);
  const [falha, setFalha] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [link, setLink] = useState<LinkInfo | null>(null);

  /* Carregamento (regra react-hooks: setState só no then). */
  useEffect(() => {
    let vivo = true;
    pedir<DadosPainel>(`/api/monitoria/painel?ano=${ano}`)
      .then((d) => {
        if (!vivo) return;
        setDados(d);
        setLink(d.link);
        setFalha("");
      })
      .catch((e) => {
        if (vivo) setFalha((e as Error).message);
      });
    return () => {
      vivo = false;
    };
  }, [ano]);

  function recarregar() {
    pedir<DadosPainel>(`/api/monitoria/painel?ano=${ano}`)
      .then((d) => {
        setDados(d);
        setLink(d.link);
        setFalha("");
        toast.success("Painel actualizado.");
      })
      .catch((e) => setFalha((e as Error).message));
  }

  async function accaoLink(action: "criar" | "desactivar") {
    const msg = action === "criar"
      ? "Link novo criado: o antigo deixou de abrir."
      : "Link desactivado: a CdM já não abre este endereço.";
    const d = await enviar<{ ok: boolean; link: LinkInfo }>(
      "/api/monitoria/link",
      { action },
      msg
    );
    setLink(d.link);
    setCopiado(false);
  }

  async function copiarLink() {
    if (!link?.token) return;
    const url = `${window.location.origin}/painel-cdm?token=${link.token}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      /* Sem permissão de clipboard: fallback antigo. */
      const area = document.createElement("textarea");
      area.value = url;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
    }
    setCopiado(true);
    toast.success("Link copiado: cola no e-mail ou no WhatsApp da CdM.");
  }

  const resumo = dados?.resumo;
  const frases = resumo ? frasesPainel(resumo) : [];
  const urlLink = link?.token ? `${typeof window !== "undefined" ? window.location.origin : ""}/painel-cdm?token=${link.token}` : "";
  const maxMes = Math.max(1, ...(resumo?.meses || []).map((m) => Math.max(m.abertas, m.fechadas)));

  return (
    <div className="space-y-4">
      <Cabeca
        titulo="Monitoria CdM - Painel (Transparência)"
        subtitulo="Os mesmos números para as duas direções: quem demora fica visível, sem discussão"
      >
        <select
          aria-label="Ano"
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          value={ano}
          onChange={(e) => setAno(Number(e.target.value))}
        >
          {Array.from({ length: 7 }, (_, i) => new Date().getFullYear() - 5 + i).map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={recarregar}
          className="inline-flex h-9 items-center gap-1 rounded-md border border-input px-2.5 text-sm hover:bg-muted"
          aria-label="Recarregar"
        >
          <RefreshCw className="size-4" aria-hidden />
        </button>
      </Cabeca>

      {falha && (
        <p className="rounded-lg bg-erro-bg p-3 text-sm text-erro" role="alert">
          {falha}
        </p>
      )}
      {!dados && !falha && <p className="text-sm text-muted-foreground">A abrir o painel…</p>}

      {resumo && (
        <>
          {/* ===== TEMPOS ===== */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-kpis-tempos>
            <Kpi
              titulo="Ciclo completo (média)"
              valor={fmtDias(resumo.tempos.cicloMedioDias)}
              nota={`${resumo.tempos.ordensFechadas} obras já fechadas`}
              icone={<Timer className="size-3.5" aria-hidden />}
            />
            <Kpi
              titulo="À espera do nº de obra (CdM)"
              valor={fmtDias(resumo.tempos.esperaObraDias)}
              nota="do MCSQ entregue ao nº atribuído"
              icone={<Hourglass className="size-3.5" aria-hidden />}
            />
            <Kpi
              titulo="A fechar a obra (CdM)"
              valor={fmtDias(resumo.tempos.fechoDias)}
              nota="da devolução ao fecho"
              icone={<CalendarClock className="size-3.5" aria-hidden />}
            />
            <Kpi
              titulo="O nosso trabalho (média)"
              valor={fmtDias(resumo.tempos.nossaDias)}
              nota="receber, executar e devolver"
              icone={<Wrench className="size-3.5" aria-hidden />}
            />
          </div>

          {/* ===== QUEM TEM A BOLA ===== */}
          <div className="card-sombra p-4" data-bola>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Quem tem a bola agora</h2>
              <div className="flex gap-2 text-xs">
                <Etiqueta cor="bg-sucesso-bg text-sucesso">
                  Danmo: {resumo.bolaAgora.danmo} ordem(ns)
                </Etiqueta>
                <Etiqueta cor="bg-ambar-claro text-ambar-texto">
                  CdM: {resumo.bolaAgora.cdm} ordem(ns)
                </Etiqueta>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {ESTADOS.map((e) => (
                <div
                  key={e.id}
                  className="rounded-lg border border-border p-2.5 text-center"
                  data-bola-estado={e.id}
                >
                  <Etiqueta cor={e.cor}>{e.curto}</Etiqueta>
                  <p className="mt-1.5 text-2xl font-bold tabular-nums">
                    {resumo.contagens[e.id]}
                  </p>
                  <p className="mt-0.5 text-[0.65rem] leading-tight text-muted-foreground">
                    {e.lado === "danmo" ? "bola nossa" : e.lado === "cdm" ? "bola da CdM" : "fim do ciclo"}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* ===== PARADAS ===== */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-kpis-paradas>
            <Kpi
              titulo="Máquinas paradas agora"
              valor={String(resumo.paradas.agora)}
              nota="ordens ainda abertas"
              icone={<Wrench className="size-3.5" aria-hidden />}
            />
            <Kpi
              titulo="Dias parados somados"
              valor={fmtDias(resumo.paradas.diasParadosAgora)}
              nota="todas as ordens abertas, desde a entrada"
            />
            <Kpi
              titulo="Parada mais antiga"
              valor={
                resumo.paradas.maiorParada
                  ? `${resumo.paradas.maiorParada.maquina} · ${fmtDias(resumo.paradas.maiorParada.dias)}`
                  : "-"
              }
              nota="a máquina que mais tempo espera"
            />
          </div>

          {/* ===== MENSAL ===== */}
          <div className="card-sombra p-4">
            <h2 className="text-sm font-semibold">Ordens por mês em {dados?.ano}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Barra verde: abertas no mês · barra escura: fechadas pela CdM
            </p>
            {resumo.meses.every((m) => m.abertas === 0 && m.fechadas === 0) ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Ainda sem ordens registadas em {dados?.ano}.
              </p>
            ) : (
              <div className="mt-4 flex h-40 items-end gap-1.5" data-grafico-meses>
                {resumo.meses.map((m) => (
                  <div
                    key={m.mes}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                    title={`${m.mes}/${dados?.ano}: ${m.abertas} abertas · ${m.fechadas} fechadas`}
                  >
                    <div className="flex h-full w-full items-end justify-center gap-0.5">
                      <div
                        className="w-1/2 rounded-t-sm bg-sucesso/80"
                        style={{ height: `${Math.max(2, (m.abertas / maxMes) * 100)}%` }}
                        data-mes-abertas={m.mes}
                      />
                      <div
                        className="w-1/2 rounded-t-sm bg-muted-foreground/50"
                        style={{ height: `${Math.max(2, (m.fechadas / maxMes) * 100)}%` }}
                        data-mes-fechadas={m.mes}
                      />
                    </div>
                    <span className="text-[0.62rem] font-medium text-muted-foreground">
                      {String(m.mes).padStart(2, "0")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ===== O QUE OS DADOS DIZEM ===== */}
          {frases.length > 0 && (
            <div className="card-sombra space-y-1.5 p-4" data-destaques>
              <h2 className="text-sm font-semibold">O que os dados dizem</h2>
              {frases.map((f, i) => (
                <p key={i} className="text-sm text-muted-foreground">
                  {f}
                </p>
              ))}
            </div>
          )}

          {/* ===== MÁQUINAS ===== */}
          <div className="card-sombra overflow-hidden">
            <h2 className="border-b px-4 py-3 text-sm font-semibold">
              Máquinas por dias parados (top 10)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-tabela-maquinas>
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Máquina</th>
                    <th className="px-4 py-2 font-medium">Equipamento</th>
                    <th className="px-4 py-2 font-medium">Estado actual</th>
                    <th className="px-4 py-2 text-right font-medium">Ordens</th>
                    <th className="px-4 py-2 text-right font-medium">Abertas</th>
                    <th className="px-4 py-2 text-right font-medium">Dias parados</th>
                    <th className="px-4 py-2 text-right font-medium">Última entrada</th>
                  </tr>
                </thead>
                <tbody>
                  {resumo.maquinas.map((m) => {
                    const estado = m.estadoAtual
                      ? ESTADOS.find((e) => e.id === m.estadoAtual)
                      : null;
                    return (
                      <tr key={m.maquina} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="px-4 py-2 font-semibold">{m.maquina}</td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {m.equipamento || "-"}
                        </td>
                        <td className="px-4 py-2">
                          {estado ? (
                            <Etiqueta cor={estado.cor}>
                              {estado.curto} · {estado.lado === "cdm" ? "CdM" : "Danmo"}
                            </Etiqueta>
                          ) : (
                            <span className="text-xs text-muted-foreground">sem ordem aberta</span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">{m.ordens}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{m.abertas}</td>
                        <td className="px-4 py-2 text-right tabular-nums font-semibold">
                          {fmtDias(m.diasParados)}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">
                          {fmtData(m.ultimaEntrada)}
                        </td>
                      </tr>
                    );
                  })}
                  {resumo.maquinas.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">
                        Sem ordens ainda: começa na página Ordens do Monitoria CdM.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ===== LINK PÚBLICO PARA A CDM ===== */}
          <div className="card-sombra p-4" data-link-caixa>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                <Link2 className="size-4" aria-hidden />
                Link para a gerência da CdM (só de leitura)
              </h2>
              {link && (
                <Etiqueta cor={link.ativo ? "bg-sucesso-bg text-sucesso" : "bg-muted text-muted-foreground"}>
                  {link.ativo ? "Link activo" : "Sem link activo"}
                </Etiqueta>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Quem tem este endereço abre /painel-cdm sem login e vê o quadro dos 6 estados, os
              tempos, as paradas e o gráfico - e nada mais: sem decisões, sem editar, sem entrar
              nas ordens.
            </p>

            {link?.ativo && link.token ? (
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <code
                    className="max-w-full flex-1 truncate rounded-md border border-border bg-muted/40 px-2 py-1.5 text-xs"
                    data-link-url
                  >
                    {urlLink}
                  </code>
                  <button
                    type="button"
                    onClick={copiarLink}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-primario/40 px-2.5 text-xs font-semibold text-primario hover:bg-primario/10"
                    data-btn-copiar
                  >
                    <Copy className="size-3.5" aria-hidden />
                    {copiado ? "Copiado!" : "Copiar"}
                  </button>
                  <a
                    href={urlLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-input px-2.5 text-xs hover:bg-muted"
                    data-link-abrir
                  >
                    <ExternalLink className="size-3.5" aria-hidden />
                    Abrir
                  </a>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => accaoLink("criar")}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-input px-2.5 text-xs hover:bg-muted"
                    data-btn-novo-link
                  >
                    <RefreshCw className="size-3.5" aria-hidden />
                    Gerar novo link (mata o antigo)
                  </button>
                  <button
                    type="button"
                    onClick={() => accaoLink("desactivar")}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-erro/40 px-2.5 text-xs font-semibold text-erro hover:bg-erro/10"
                    data-btn-desactivar
                  >
                    <ToggleLeft className="size-3.5" aria-hidden />
                    Desactivar
                  </button>
                  {link.criado_por && (
                    <span className="text-xs text-muted-foreground">
                      criado por {link.criado_por}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => accaoLink("criar")}
                  className="inline-flex h-8 items-center gap-1 rounded-md bg-primario px-3 text-xs font-semibold text-white hover:opacity-90"
                  data-btn-criar-link
                >
                  <Link2 className="size-3.5" aria-hidden />
                  Criar o link da CdM
                </button>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Cada link novo mata o anterior: se um endereço circular demais, gera-se outro e
                  o velho morre na hora.
                </p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
