"use client";

/**
 * Painel do Departamento Técnico - o diário de bordo a conversar.
 *
 * Os números chegam agregados da API (o servidor calcula com os mesmos
 * helpers da lib) e aqui viram: KPIs do ano, o gráfico dos 12 meses,
 * as frases de destaque para a direcção e a tabela por viatura.
 * Viagens sem odómetro válido não incham os km: se houver, um aviso
 * pede ao DT a correcção.
 */

import { useEffect, useState } from "react";
import { Gauge, RefreshCw, Route, Fuel, CarFront, AlertTriangle } from "lucide-react";
import { Cabeca, Etiqueta, pedir } from "@/components/oficina/ui-bits";
import { cn } from "@/lib/utils";
import {
  MESES_PT,
  fmtMTn,
  fmtKm,
  frasesDestaques,
  fraseMesMaisPesado,
  type LinhaViatura
} from "@/lib/dt";

type MesLinha = { mes: number; viagens: number; km: number; litros: number; custo: number; abastecimentos: number };

type DadosPainel = {
  ok: boolean;
  ano: number;
  porMes: MesLinha[];
  porViatura: LinhaViatura[];
  totais: { viagens: number; km: number; litros: number; custo: number; abastecimentos: number };
  custoLitro: number | null;
  odometroInvalido: number;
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

export function PainelClient() {
  const [ano, setAno] = useState(new Date().getFullYear());
  const [dados, setDados] = useState<DadosPainel | null>(null);
  const [falha, setFalha] = useState("");

  /* O botão de recarregar (evento: pode setState à vontade). */
  async function carregar() {
    try {
      const d = await pedir<DadosPainel>(`/api/dt/painel?ano=${ano}`);
      setDados(d);
      setFalha("");
    } catch (e) {
      setFalha((e as Error).message);
    }
  }

  /* Carregamento do ano (regra react-hooks: setState só no then). */
  useEffect(() => {
    let vivo = true;
    pedir<DadosPainel>(`/api/dt/painel?ano=${ano}`)
      .then((d) => {
        if (!vivo) return;
        setDados(d);
        setFalha("");
      })
      .catch((e) => {
        if (vivo) setFalha((e as Error).message);
      });
    return () => {
      vivo = false;
    };
  }, [ano]);

  const porMes = dados?.porMes || [];
  const maxKm = Math.max(1, ...porMes.map((m) => m.km));
  const frases = dados
    ? [
        ...frasesDestaques(dados.totais, null, dados.porViatura, null, dados.custoLitro),
        fraseMesMaisPesado(dados.porMes)
      ].filter(Boolean)
    : [];

  return (
    <div className="space-y-4">
      <Cabeca
        titulo="Departamento Técnico"
        subtitulo="Viaturas e diários de bordo - o papel que se arquivava sem nunca ser lido, agora a falar"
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
          onClick={carregar}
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

      {!dados && !falha && <p className="text-sm text-muted-foreground">A abrir o diário…</p>}

      {dados && (
        <>
          {dados.odometroInvalido > 0 && (
            <p
              className="flex items-center gap-2 rounded-lg bg-aviso-bg p-3 text-sm text-aviso"
              data-odometro-aviso
            >
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
              {dados.odometroInvalido} viagem(ns) com odómetro para trás no {ano}: os km delas não
              entram nos totais. Corrigir no Diário de Bordo.
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-kpis>
            <Kpi
              titulo="Km do ano"
              valor={fmtKm(dados.totais.km)}
              nota={`${dados.totais.viagens} viagens`}
              icone={<Route className="size-3.5" aria-hidden />}
            />
            <Kpi
              titulo="Combustível"
              valor={`${fmtKm(dados.totais.litros)} l`}
              nota={`${dados.totais.abastecimentos} abastecimentos`}
              icone={<Fuel className="size-3.5" aria-hidden />}
            />
            <Kpi
              titulo="Custo de combustível"
              valor={fmtMTn(dados.totais.custo)}
              nota={
                dados.custoLitro !== null
                  ? `${String(dados.custoLitro).replace(".", ",")} MTn por litro em média`
                  : "sem abastecimentos com valor"
              }
              icone={<Gauge className="size-3.5" aria-hidden />}
            />
            <Kpi
              titulo="Viaturas com movimento"
              valor={String(dados.porViatura.filter((v) => v.km > 0).length)}
              nota={`${dados.porViatura.length} na gestão do DT`}
              icone={<CarFront className="size-3.5" aria-hidden />}
            />
          </div>

          <div className="card-sombra p-4">
            <h2 className="text-sm font-semibold">Km por mês em {ano}</h2>
            {porMes.every((m) => m.km === 0) ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Ainda sem viagens registadas em {ano}.
              </p>
            ) : (
              <div className="mt-4 flex h-40 items-end gap-1.5" data-grafico-meses>
                {porMes.map((m) => (
                  <div
                    key={m.mes}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                    title={`${MESES_PT[m.mes - 1]}: ${fmtKm(m.km)} km · ${m.viagens} viagens · ${fmtMTn(m.custo)}`}
                  >
                    <span className="text-[0.6rem] font-semibold tabular-nums text-muted-foreground opacity-0 group-hover:opacity-100">
                      {fmtKm(m.km)}
                    </span>
                    <div
                      className={cn("w-full rounded-t-sm bg-primario/80 group-hover:bg-primario")}
                      style={{ height: `${Math.max(2, (m.km / maxKm) * 100)}%` }}
                      data-mes-barra={m.mes}
                    />
                    <span className="text-[0.62rem] font-medium text-muted-foreground">
                      {MESES_PT[m.mes - 1].slice(0, 3)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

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

          <div className="card-sombra overflow-hidden">
            <h2 className="border-b px-4 py-3 text-sm font-semibold">Viaturas no ano</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-tabela-viaturas>
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="px-4 py-2 font-medium">Viatura</th>
                    <th className="px-4 py-2 font-medium">Matrícula</th>
                    <th className="px-4 py-2 text-right font-medium">Viagens</th>
                    <th className="px-4 py-2 text-right font-medium">Km</th>
                    <th className="px-4 py-2 text-right font-medium">Litros</th>
                    <th className="px-4 py-2 text-right font-medium">Custo</th>
                    <th className="px-4 py-2 text-right font-medium">MTn/km</th>
                  </tr>
                </thead>
                <tbody>
                  {dados.porViatura.map((v) => (
                    <tr key={v.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-2">
                        <span className="font-semibold">{v.nome}</span>
                        {!v.active && (
                          <Etiqueta cor="bg-muted text-muted-foreground">
                            <span className="ml-1">inactiva</span>
                          </Etiqueta>
                        )}
                      </td>
                      <td className="px-4 py-2 tabular-nums">{v.matricula}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{v.viagens}</td>
                      <td className="px-4 py-2 text-right tabular-nums font-semibold">{fmtKm(v.km)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{v.litros ? fmtKm(v.litros) : "-"}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{v.custo ? fmtMTn(v.custo) : "-"}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">
                        {v.km > 0 && v.custo > 0
                          ? `${String(Math.round((v.custo / v.km) * 100) / 100).replace(".", ",")}`
                          : "-"}
                      </td>
                    </tr>
                  ))}
                  {dados.porViatura.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">
                        Sem viaturas registadas - começa nas Viaturas do DT.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
