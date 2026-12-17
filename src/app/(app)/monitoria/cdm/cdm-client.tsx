"use client";

/**
 * Monitoria CdM - Aprovações (o visor das contas da CdM).
 *
 * A lista focada no que a CdM precisa: o estado do MCSQ de cada ordem,
 * com o que está à espera de decisão primeiro. Não se cria ordem, não
 * se transita, não se edita nada - a decisão toma-se na página do
 * MCSQ, com a folha à frente, e fica registada com quem decidiu.
 */

import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Cabeca, Etiqueta, pedir } from "@/components/oficina/ui-bits";
import { cn } from "@/lib/utils";
import { semAcentos } from "@/lib/uso-comum";
import {
  COR_DIAS,
  COR_MCSQ,
  ESTADOS,
  LABEL_MCSQ,
  corDias,
  diasNoEstado,
  fmtData,
  textoDias,
  type EstadoMcsq,
  type Ordem
} from "@/lib/monitoria";
import { CAMPO_CLASSE } from "../ordens/ordem-form";

type RespostaLista = {
  ok: boolean;
  ordens: Ordem[];
  mcsqEstados?: { ordem_id: number; estado: EstadoMcsq }[];
};

type FiltroCdM = "espera" | "aprovados" | "rejeitados" | "rascunhos" | "todos";

const CHIPS: { id: FiltroCdM; label: string }[] = [
  { id: "espera", label: "À espera de decisão" },
  { id: "aprovados", label: "Aprovados" },
  { id: "rejeitados", label: "Rejeitados" },
  { id: "rascunhos", label: "Rascunhos (Danmo)" },
  { id: "todos", label: "Todas as ordens" }
];

export function CdmClient() {
  const [ordens, setOrdens] = useState<Ordem[] | null>(null);
  const [estados, setEstados] = useState<Record<number, EstadoMcsq>>({});
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroCdM>("espera");
  const [falha, setFalha] = useState("");

  /* Carregamento da lista (regra react-hooks: setState só no then). */
  useEffect(() => {
    let vivo = true;
    pedir<RespostaLista>("/api/monitoria/ordens")
      .then((d) => {
        if (!vivo) return;
        setOrdens(d.ordens || []);
        const mapa: Record<number, EstadoMcsq> = {};
        for (const m of d.mcsqEstados || []) mapa[m.ordem_id] = m.estado;
        setEstados(mapa);
        setFalha("");
      })
      .catch((e) => {
        if (vivo) setFalha((e as Error).message);
      });
    return () => {
      vivo = false;
    };
  }, []);

  const contagens = useMemo(() => {
    const lista = ordens || [];
    const por = (e: EstadoMcsq) => lista.filter((o) => estados[o.id] === e).length;
    return {
      espera: por("entregue"),
      aprovados: por("aprovada"),
      rejeitados: por("rejeitada"),
      rascunhos: por("rascunho"),
      todos: lista.length
    };
  }, [ordens, estados]);

  const visiveis = useMemo(() => {
    const lista = (ordens || []).filter((o) => {
      if (filtro === "espera") return estados[o.id] === "entregue";
      if (filtro === "aprovados") return estados[o.id] === "aprovada";
      if (filtro === "rejeitados") return estados[o.id] === "rejeitada";
      if (filtro === "rascunhos") return estados[o.id] === "rascunho";
      return true;
    });
    const t = semAcentos(busca.trim());
    const comBusca = t
      ? lista.filter((o) =>
          semAcentos(`${o.n_maquina} ${o.equipamento || ""} ${o.n_obra_cdm || ""}`).includes(t)
        )
      : lista;
    /* À espera no estado há mais tempo fica no topo (a mesma leitura
       da lista das ordens). */
    return [...comBusca].sort((a, b) =>
      (a.estado_desde || "").localeCompare(b.estado_desde || "")
    );
  }, [ordens, estados, filtro, busca]);

  return (
    <div className="space-y-4">
      <Cabeca
        titulo="Monitoria CdM - Aprovações"
        subtitulo="O MCSQ de cada ordem: aprovar ou rejeitar na página do documento"
      />

      <div className="flex flex-wrap items-center gap-1.5">
        {CHIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFiltro(c.id)}
            data-chip-cdm={c.id}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-shadow",
              "bg-muted text-muted-foreground",
              filtro === c.id
                ? "ring-2 ring-primario ring-offset-1 ring-offset-background"
                : "opacity-80 hover:opacity-100"
            )}
          >
            {c.label}
            <span className="rounded-full bg-background px-1.5 text-[0.68rem] tabular-nums">
              {contagens[c.id]}
            </span>
          </button>
        ))}
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Pesquisar máquina ou obra…"
          className={cn(CAMPO_CLASSE, "pl-8")}
          aria-label="Pesquisar ordem"
        />
      </div>

      {falha && (
        <p className="rounded-lg bg-erro-bg p-3 text-sm text-erro" role="alert">
          {falha}
        </p>
      )}
      {!ordens && !falha && <p className="text-sm text-muted-foreground">A abrir as ordens…</p>}

      {ordens && (
        <div className="card-sombra overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-tabela-cdm>
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Máquina</th>
                  <th className="px-4 py-2 font-medium">Nº obra CdM</th>
                  <th className="px-4 py-2 font-medium">Abertura</th>
                  <th className="px-4 py-2 font-medium">Estado da ordem</th>
                  <th className="px-4 py-2 font-medium">No estado há</th>
                  <th className="px-4 py-2 font-medium">MCSQ</th>
                  <th className="px-4 py-2 font-medium">Decidir</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((o) => {
                  const dias = diasNoEstado(o.estado_desde);
                  const estado = estados[o.id] || "rascunho";
                  return (
                    <tr key={o.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-2">
                        <p className="font-semibold">{o.n_maquina}</p>
                        {o.equipamento && (
                          <p className="text-xs text-muted-foreground">{o.equipamento}</p>
                        )}
                      </td>
                      <td className="px-4 py-2 tabular-nums">
                        {o.n_obra_cdm || <span className="text-muted-foreground">-</span>}
                      </td>
                      <td className="px-4 py-2 text-muted-foreground">
                        {fmtData(o.data_abertura)}
                      </td>
                      <td className="px-4 py-2">
                        <Etiqueta
                          cor={
                            ESTADOS.find((e) => e.id === o.estado)?.cor ||
                            "bg-muted text-muted-foreground"
                          }
                        >
                          {ESTADOS.find((e) => e.id === o.estado)?.curto || o.estado}
                        </Etiqueta>
                      </td>
                      <td className="px-4 py-2">
                        <Etiqueta cor={COR_DIAS[corDias(dias)]}>{textoDias(dias)}</Etiqueta>
                      </td>
                      <td className="px-4 py-2">
                        <Etiqueta cor={COR_MCSQ[estado]}>{LABEL_MCSQ[estado]}</Etiqueta>
                      </td>
                      <td className="px-4 py-2">
                        <a
                          href={`/monitoria/ordens/${o.id}`}
                          className="rounded-md border border-primario/40 px-2 py-1 text-xs font-semibold text-primario hover:bg-primario/10"
                          data-link-cdm-mcsq={o.id}
                        >
                          {estado === "entregue" ? "Abrir e decidir" : "Abrir o MCSQ"}
                        </a>
                      </td>
                    </tr>
                  );
                })}
                {visiveis.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">
                      {filtro === "espera"
                        ? "Nada à espera de decisão: está tudo decidido."
                        : "Nada aqui com este filtro."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Este visor é das contas da CdM: mostra o estado e abre o MCSQ - a decisão (aprovar ou
        rejeitar, com nota) toma-se na página do documento e fica registada com o nome de quem
        decidiu.
      </p>
    </div>
  );
}
