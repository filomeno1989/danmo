"use client";

/**
 * O cliente do painel público da CdM (fase 4).
 *
 * Lê o token do URL e vai à API pública (sem cookie, sem sessão). Se
 * o token for válido, mostra o MESMO desenho dos números do painel
 * interno: quadro dos 6 estados, tempos, paradas, gráfico mensal,
 * frases de destaque e a lista das máquinas paradas. Refresca-se a
 * cada 60 segundos e tem o botão Actualizar para o momento em que a
 * gerência quer ver "agora".
 */

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Etiqueta } from "@/components/oficina/ui-bits";
import { ESTADOS, fmtData, fmtDataHora } from "@/lib/monitoria";
import { fmtDias, frasesPainel, type ResumoPainel } from "@/lib/monitoria-painel";

type RespostaPublica = {
  ok: boolean;
  erro?: string;
  ano?: number;
  gerado_em?: string;
  resumo?: ResumoPainel;
};

function Kpi({ titulo, valor, nota }: { titulo: string; valor: string; nota?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs font-medium text-muted-foreground">{titulo}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-muted-foreground">{nota}</p>}
    </div>
  );
}

export function PainelPublicoClient({ token }: { token: string }) {
  const [dados, setDados] = useState<RespostaPublica | null>(null);
  const [falha, setFalha] = useState("");
  /* Sem token não há carregamento: o cartaz nasce pronto. */
  const [carregando, setCarregando] = useState(Boolean(token));

  const carregar = useCallback(() => {
    fetch(`/api/monitoria/publico?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: RespostaPublica) => {
        setCarregando(false);
        if (d?.ok) {
          setDados(d);
          setFalha("");
        } else {
          setFalha(d?.erro || "Este link já não está activo. Pede um link novo à Danmo.");
        }
      })
      .catch(() => {
        setCarregando(false);
        setFalha("Sem ligação ao painel. Verifica a internet e tenta de novo.");
      });
  }, [token]);

  /* A 1a leitura + o refresco automático de 60 s (setState só no
     then: a regra react-hooks da casa; o intervalo morre com a
     página). */
  useEffect(() => {
    if (!token) return;
    let vivo = true;
    carregar();
    const t = setInterval(() => {
      if (vivo) carregar();
    }, 60000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [token, carregar]);

  /* Sem token: instruções (não é erro, é o primeiro dia). */
  if (!token) {
    return (
      <Cartaz
        titulo="Falta o código do link"
        texto="Este é o painel de transparência das obras de serviço entre a Danmo e a Cornelder. Abre o endereço completo que a Danmo te enviou (termina em ?token=...). Se não o tens, pede à Danmo."
      />
    );
  }

  const resumo = dados?.resumo;
  const frases = resumo ? frasesPainel(resumo) : [];
  const maxMes = Math.max(1, ...(resumo?.meses || []).map((m) => Math.max(m.abertas, m.fechadas)));
  const abertasMaquinas = (resumo?.maquinas || []).filter((m) => m.abertas > 0);

  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl space-y-4 px-4 py-6">
      {/* ===== Cabeçalho público ===== */}
      <header className="space-y-1" data-cabeca-publica>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Danmo Service System · Cornelder de Moçambique
            </p>
            <h1 className="text-xl font-bold tracking-tight sm:text-[1.45rem]">
              Transparência das obras de serviço
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Leitura em tempo real, só de consulta: cada estado da obra tem um dono e cada dia
              fica contado.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {dados?.gerado_em && (
              <span className="text-xs text-muted-foreground" data-atualizado-em>
                lido a {fmtDataHora(dados.gerado_em)}
              </span>
            )}
            <button
              type="button"
              onClick={carregar}
              className="inline-flex h-9 items-center gap-1 rounded-md border border-input px-2.5 text-sm hover:bg-muted"
              aria-label="Actualizar"
              data-btn-actualizar
            >
              <RefreshCw className="size-4" aria-hidden />
              Actualizar
            </button>
          </div>
        </div>
      </header>

      {carregando && !falha && <p className="text-sm text-muted-foreground">A abrir o painel…</p>}

      {falha && !resumo && (
        <Cartaz
          titulo="Este link já não está activo"
          texto={falha}
          comAviso
        />
      )}

      {resumo && (
        <>
          {/* ===== O quadro dos 6 estados ===== */}
          <section className="rounded-xl border border-border bg-card p-4" data-bola-publica>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Onde estão as obras agora</h2>
              <div className="flex gap-2 text-xs">
                <Etiqueta cor="bg-sucesso-bg text-sucesso">
                  Bola da Danmo: {resumo.bolaAgora.danmo}
                </Etiqueta>
                <Etiqueta cor="bg-ambar-claro text-ambar-texto">
                  Bola da CdM: {resumo.bolaAgora.cdm}
                </Etiqueta>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {ESTADOS.map((e) => (
                <div
                  key={e.id}
                  className="rounded-lg border border-border p-2.5 text-center"
                  data-estado-publico={e.id}
                >
                  <Etiqueta cor={e.cor}>{e.curto}</Etiqueta>
                  <p className="mt-1.5 text-2xl font-bold tabular-nums">
                    {resumo.contagens[e.id]}
                  </p>
                  <p className="mt-0.5 text-[0.65rem] leading-tight text-muted-foreground">
                    {e.lado === "danmo"
                      ? "bola da Danmo"
                      : e.lado === "cdm"
                        ? "bola da CdM"
                        : "fim do ciclo"}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* ===== TEMPOS ===== */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-kpis-publicos>
            <Kpi
              titulo="Ciclo completo (média)"
              valor={fmtDias(resumo.tempos.cicloMedioDias)}
              nota={`${resumo.tempos.ordensFechadas} obras já fechadas`}
            />
            <Kpi
              titulo="A atribuir nº de obra (CdM)"
              valor={fmtDias(resumo.tempos.esperaObraDias)}
              nota="do MCSQ entregue ao nº atribuído"
            />
            <Kpi
              titulo="A fechar a obra (CdM)"
              valor={fmtDias(resumo.tempos.fechoDias)}
              nota="da devolução ao fecho"
            />
            <Kpi
              titulo="Trabalho da Danmo (média)"
              valor={fmtDias(resumo.tempos.nossaDias)}
              nota="receber, executar e devolver"
            />
          </section>

          {/* ===== PARADAS ===== */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Kpi titulo="Máquinas paradas agora" valor={String(resumo.paradas.agora)} nota="ordens ainda abertas" />
            <Kpi titulo="Dias parados somados" valor={fmtDias(resumo.paradas.diasParadosAgora)} nota="todas as ordens abertas" />
            <Kpi
              titulo="Parada mais antiga"
              valor={
                resumo.paradas.maiorParada
                  ? `${resumo.paradas.maiorParada.maquina} · ${fmtDias(resumo.paradas.maiorParada.dias)}`
                  : "-"
              }
            />
          </section>

          {/* ===== MENSAL ===== */}
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-sm font-semibold">Ordens por mês em {dados?.ano}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Barra verde: abertas no mês · barra escura: fechadas
            </p>
            {resumo.meses.every((m) => m.abertas === 0 && m.fechadas === 0) ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Ainda sem ordens registadas em {dados?.ano}.
              </p>
            ) : (
              <div className="mt-4 flex h-40 items-end gap-1.5">
                {resumo.meses.map((m) => (
                  <div
                    key={m.mes}
                    className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                    title={`${m.mes}/${dados?.ano}: ${m.abertas} abertas · ${m.fechadas} fechadas`}
                  >
                    <div className="flex h-full w-full items-end justify-center gap-0.5">
                      <div
                        className="w-1/2 rounded-t-sm bg-sucesso/80"
                        style={{ height: `${Math.max(2, (m.abertas / maxMes) * 100)}%` }}
                      />
                      <div
                        className="w-1/2 rounded-t-sm bg-muted-foreground/50"
                        style={{ height: `${Math.max(2, (m.fechadas / maxMes) * 100)}%` }}
                      />
                    </div>
                    <span className="text-[0.62rem] font-medium text-muted-foreground">
                      {String(m.mes).padStart(2, "0")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ===== MÁQUINAS PARADAS ===== */}
          <section className="rounded-xl border border-border bg-card">
            <h2 className="border-b px-4 py-3 text-sm font-semibold">Máquinas paradas connosco</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-tabela-publica>
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Máquina</th>
                    <th className="px-4 py-2 font-medium">Equipamento</th>
                    <th className="px-4 py-2 font-medium">Estado</th>
                    <th className="px-4 py-2 text-right font-medium">Dias parados</th>
                    <th className="px-4 py-2 text-right font-medium">Entrou a</th>
                  </tr>
                </thead>
                <tbody>
                  {abertasMaquinas.map((m) => {
                    const estado = ESTADOS.find((e) => e.id === m.estadoAtual);
                    return (
                      <tr key={m.maquina} className="border-b last:border-0">
                        <td className="px-4 py-2 font-semibold">{m.maquina}</td>
                        <td className="px-4 py-2 text-muted-foreground">{m.equipamento || "-"}</td>
                        <td className="px-4 py-2">
                          {estado ? <Etiqueta cor={estado.cor}>{estado.label}</Etiqueta> : "-"}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums font-semibold">
                          {fmtDias(m.diasParados)}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">
                          {fmtData(m.ultimaEntrada)}
                        </td>
                      </tr>
                    );
                  })}
                  {abertasMaquinas.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                        Nenhuma máquina parada neste momento.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* ===== O QUE OS DADOS DIZEM ===== */}
          {frases.length > 0 && (
            <section className="space-y-1.5 rounded-xl border border-border bg-card p-4">
              <h2 className="text-sm font-semibold">O que os dados dizem</h2>
              {frases.map((f, i) => (
                <p key={i} className="text-sm text-muted-foreground">
                  {f}
                </p>
              ))}
            </section>
          )}

          <footer className="pb-6 text-center text-xs text-muted-foreground">
            Painel só de leitura, partilhado pela Danmo · actualiza-se a cada minuto · para os
            detalhes de cada obra, fala com o responsável da Danmo.
          </footer>
        </>
      )}
    </div>
  );
}

function Cartaz({
  titulo,
  texto,
  comAviso
}: {
  titulo: string;
  texto: string;
  comAviso?: boolean;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center">
        {comAviso && (
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-ambar-claro text-ambar-texto">
            <AlertTriangle className="size-7" aria-hidden />
          </span>
        )}
        <h1 className={comAviso ? "mt-4 text-lg font-bold tracking-tight" : "text-lg font-bold tracking-tight"}>
          {titulo}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{texto}</p>
      </div>
    </div>
  );
}
