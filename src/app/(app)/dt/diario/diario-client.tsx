"use client";

/**
 * Diário de Bordo de Viaturas - a folha do papel, viva.
 *
 * Escolhe a viatura e o mês: as viagens do papel aparecem na mesma ordem
 * (data, hora de saída) com o km feito calculado e o abastecimento junto.
 * Uma viagem sem chegada fica marcada "Em curso" - o dia não fechou.
 * O odómetro para trás não se grava sem confirmação (erro de escrita do
 * papel acontece; crescer em silêncio não pode). O botão de impressão
 * abre a folha fiel do papel em /imprimir/dt-diario.
 *
 * Enche-se mais depressa que o papel: os locais, objetivos e condutores
 * já escritos este ano viram sugestões (datalist) e a data vem de hoje.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Plus, Printer, TrendingDown, TrendingUp } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Cabeca, Etiqueta, pedir } from "@/components/oficina/ui-bits";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { semAcentos } from "@/lib/uso-comum";
import { dataHojeISO } from "@/lib/rh";
import {
  MESES_PT,
  abasteceu,
  csvDiario,
  emCurso,
  fmtData,
  fmtKm,
  fmtMTn,
  kmPercorrido,
  odometroRetrocede,
  problemaViagem,
  statsMes,
  viagensDoMes,
  type ViagemComViatura,
  type Viatura
} from "@/lib/dt";

type DadosDiario = {
  ok: boolean;
  ano: number;
  mes: number | null;
  viaturas: Viatura[];
  viagens: ViagemComViatura[];
};

type FormViagem = {
  id?: number;
  data: string;
  hora_saida: string;
  km_saida: string;
  objetivo: string;
  local_saida: string;
  hora_chegada: string;
  local_chegada: string;
  km_chegada: string;
  litros: string;
  valor_abastecimento: string;
  condutor: string;
};

const FORM_VAZIO: FormViagem = {
  data: "",
  hora_saida: "",
  km_saida: "",
  objetivo: "",
  local_saida: "",
  hora_chegada: "",
  local_chegada: "",
  km_chegada: "",
  litros: "",
  valor_abastecimento: "",
  condutor: ""
};

const CAMPO_CLASSE =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

function Input({
  etiqueta,
  ...props
}: { etiqueta: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="space-y-1 text-sm">
      <span className="font-medium">{etiqueta}</span>
      <input {...props} className={cn(CAMPO_CLASSE, props.className)} />
    </label>
  );
}

export function DiarioClient({ podeMexer, podeApagar }: { podeMexer: boolean; podeApagar: boolean }) {
  const hoje = dataHojeISO();
  const [ano, setAno] = useState(Number(hoje.slice(0, 4)));
  const [mes, setMes] = useState(Number(hoje.slice(5, 7)));
  /* A viatura escolhida fica gravada: a folha de cada mês abre na
     viatura de quem está a preencher. null = escolha automática
     (a activa que estiver no cadastro). */
  const [sel, setSel] = useState<number | null>(
    () => Number(localStorage.getItem("dt_viatura_sel") || 0) || null
  );
  const [dados, setDados] = useState<DadosDiario | null>(null);
  const [aCarregar, setACarregar] = useState(true);
  const [falha, setFalha] = useState("");
  const [modal, setModal] = useState<FormViagem | null>(null);
  const [aGravar, setAGravar] = useState(false);
  const listaLocais = useRef<HTMLDataListElement>(null);

  const viaturas = dados?.viaturas || [];
  const viatura =
    viaturas.find((v) => v.id === sel) ||
    viaturas.find((v) => v.active) ||
    viaturas[0] ||
    null;
  const viaturaId = viatura?.id ?? null;

  /* Recarregar depois de gravar ou apagar (evento: setState à vontade). */
  const recarregar = useCallback(async () => {
    try {
      const filtro = viaturaId ? `&viatura_id=${viaturaId}` : "";
      const d = await pedir<DadosDiario>(`/api/dt/diario?ano=${ano}${filtro}`);
      setDados(d);
      setFalha("");
    } catch (e) {
      setFalha((e as Error).message);
    }
  }, [ano, viaturaId]);

  /* Carregamento do ano da viatura (regra react-hooks: setState só no then). */
  useEffect(() => {
    let vivo = true;
    const filtro = viaturaId ? `&viatura_id=${viaturaId}` : "";
    pedir<DadosDiario>(`/api/dt/diario?ano=${ano}${filtro}`)
      .then((d) => {
        if (!vivo) return;
        setDados(d);
        setFalha("");
        setACarregar(false);
      })
      .catch((e) => {
        if (!vivo) return;
        setFalha((e as Error).message);
        setACarregar(false);
      });
    return () => {
      vivo = false;
    };
  }, [ano, viaturaId]);

  const viagensAno = useMemo(() => dados?.viagens || [], [dados]);
  const viagensMes = useMemo(() => viagensDoMes(viagensAno, ano, mes), [viagensAno, ano, mes]);
  const stats = useMemo(() => statsMes(viagensMes), [viagensMes]);
  const mesAnterior = useMemo(() => {
    if (mes === 1) return null;
    const lista = viagensDoMes(viagensAno, mes === 1 ? ano - 1 : ano, mes - 1);
    return statsMes(lista);
  }, [viagensAno, ano, mes]);
  const difKm =
    mesAnterior && mesAnterior.km > 0 && stats.km > 0
      ? Math.round(((stats.km - mesAnterior.km) / mesAnterior.km) * 100)
      : null;

  const sugestoesLocais = useMemo(() => {
    const set = new Set<string>();
    for (const v of viagensAno) {
      for (const l of [v.local_saida, v.local_chegada]) {
        const s = String(l || "").trim();
        if (s) set.add(s);
      }
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [viagensAno]);

  const sugestoesObjetivos = useMemo(
    () => [...new Set(viagensAno.map((v) => String(v.objetivo || "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [viagensAno]
  );

  const sugestoesCondutores = useMemo(() => {
    const set = new Set<string>();
    for (const v of viagensAno) {
      const s = String(v.condutor || "").trim();
      if (s) set.add(s);
    }
    if (viatura?.condutor_habitual) set.add(viatura.condutor_habitual);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [viagensAno, viatura]);

  function novaViagem() {
    if (!viatura) return;
    setModal({
      ...FORM_VAZIO,
      data: hoje,
      condutor: viatura.condutor_habitual || ""
    });
  }

  function editarViagem(v: ViagemComViatura) {
    const str = (x: number | string | null | undefined) =>
      x === null || x === undefined || x === "" ? "" : String(x);
    setModal({
      id: v.id,
      data: String(v.data || ""),
      hora_saida: str(v.hora_saida),
      km_saida: str(v.km_saida),
      objetivo: str(v.objetivo),
      local_saida: str(v.local_saida),
      hora_chegada: str(v.hora_chegada),
      local_chegada: str(v.local_chegada),
      km_chegada: str(v.km_chegada),
      litros: str(v.litros),
      valor_abastecimento: str(v.valor_abastecimento),
      condutor: str(v.condutor) || viatura?.condutor_habitual || ""
    });
  }

  async function gravar(aceitaOdometro = false) {
    if (!modal || !viaturaId) return;
    const problemas = problemaViagem({
      data: modal.data,
      viatura_id: viaturaId,
      hora_saida: modal.hora_saida,
      hora_chegada: modal.hora_chegada,
      km_saida: modal.km_saida,
      km_chegada: modal.km_chegada,
      litros: modal.litros,
      valor_abastecimento: modal.valor_abastecimento
    });
    const bloqueantes = problemas.filter((p) => !p.startsWith("O odómetro"));
    if (bloqueantes.length) {
      toast.error(bloqueantes.join(" "));
      return;
    }
    setAGravar(true);
    try {
      const r = await fetch("/api/dt/diario", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: modal.id ? "editar" : "criar",
          id: modal.id,
          viatura_id: viaturaId,
          data: modal.data,
          hora_saida: modal.hora_saida,
          km_saida: modal.km_saida,
          objetivo: modal.objetivo,
          local_saida: modal.local_saida,
          hora_chegada: modal.hora_chegada,
          local_chegada: modal.local_chegada,
          km_chegada: modal.km_chegada,
          litros: modal.litros,
          valor_abastecimento: modal.valor_abastecimento,
          condutor: modal.condutor,
          aceita_odometro: aceitaOdometro
        })
      });
      const d = (await r.json().catch(() => ({}))) as {
        ok?: boolean;
        erro?: string;
        precisaConfirmacao?: boolean;
      };
      if (r.status === 409 && d.precisaConfirmacao && !aceitaOdometro) {
        setAGravar(false);
        if (window.confirm(d.erro || "Gravar com odómetro para trás?")) {
          gravar(true);
        }
        return;
      }
      if (!r.ok || d.ok === false) {
        toast.error(d.erro || "Não foi possível guardar a viagem.");
        return;
      }
      toast.success(modal.id ? "Viagem gravada." : "Viagem registada no diário.");
      setModal(null);
      await recarregar();
    } catch {
      toast.error("Falha de rede ao gravar a viagem.");
    } finally {
      setAGravar(false);
    }
  }

  async function apagar() {
    if (!modal?.id || !podeApagar) return;
    if (!window.confirm(`Apagar a viagem de ${fmtData(modal.data)}?`)) return;
    try {
      const r = await fetch("/api/dt/diario", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "apagar", id: modal.id })
      });
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; erro?: string };
      if (!r.ok || d.ok === false) {
        toast.error(d.erro || "Não foi possível apagar.");
        return;
      }
      toast.success("Viagem apagada.");
      setModal(null);
      await recarregar();
    } catch {
      toast.error("Falha de rede ao apagar.");
    }
  }

  function exportarCSV() {
    const conteudo = csvDiario(viagensMes);
    const blob = new Blob(["\\ufeff", conteudo], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    const nome = semAcentos(viatura?.matricula || "viatura").replace(/\s+/g, "-");
    a.download = `diario-${nome}-${ano}-${String(mes).padStart(2, "0")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast.success("CSV exportado.");
  }

  return (
    <div className="space-y-4">
      <Cabeca
        titulo="Diário de Bordo"
        subtitulo={viatura ? `${viatura.marca_modelo} - ${viatura.matricula}` : "Escolhe a viatura e o mês da folha"}
      >
        <select
          aria-label="Viatura"
          className="h-9 max-w-[16rem] rounded-md border border-input bg-background px-2 text-sm"
          value={viaturaId ?? ""}
          onChange={(e) => {
            const id = Number(e.target.value) || null;
            setSel(id);
            if (id) localStorage.setItem("dt_viatura_sel", String(id));
          }}
        >
          {(dados?.viaturas || []).map((v) => (
            <option key={v.id} value={v.id}>
              {v.marca_modelo} ({v.matricula}){!v.active ? " - inactiva" : ""}
            </option>
          ))}
        </select>
        <select
          aria-label="Mês"
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          value={mes}
          onChange={(e) => setMes(Number(e.target.value))}
        >
          {MESES_PT.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
        <select
          aria-label="Ano"
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          value={ano}
          onChange={(e) => setAno(Number(e.target.value))}
        >
          {Array.from({ length: 7 }, (_, i) => Number(hoje.slice(0, 4)) - 5 + i).map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        {podeMexer && (
          <button
            type="button"
            onClick={novaViagem}
            disabled={!viatura}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            data-btn-nova-viagem
          >
            <Plus className="size-4" aria-hidden /> Nova viagem
          </button>
        )}
        <button
          type="button"
          onClick={exportarCSV}
          disabled={!viagensMes.length}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-input px-2.5 text-sm hover:bg-muted disabled:opacity-50"
          aria-label="Exportar CSV"
          title="Exportar CSV do mês"
        >
          <Download className="size-4" aria-hidden />
        </button>
        <a
          href={`/imprimir/dt-diario?viatura_id=${viaturaId ?? ""}&ano=${ano}&mes=${mes}`}
          target="_blank"
          rel="noreferrer"
          aria-label="Imprimir folha fiel"
          title="Imprimir a folha fiel do papel"
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-md border border-input px-2.5 text-sm hover:bg-muted",
            !viatura && "pointer-events-none opacity-50"
          )}
        >
          <Printer className="size-4" aria-hidden />
        </a>
      </Cabeca>

      {falha && (
        <p className="rounded-lg bg-erro-bg p-3 text-sm text-erro" role="alert">
          {falha}
        </p>
      )}
      {aCarregar && !dados && <p className="text-sm text-muted-foreground">A abrir a folha…</p>}

      {dados && !viatura && (
        <p className="card-sombra p-6 text-center text-sm text-muted-foreground">
          Ainda não há viaturas no Departamento Técnico. Regista a primeira em{" "}
          <a href="/dt/viaturas" className="font-semibold text-primario underline">
            Viaturas
          </a>
          .
        </p>
      )}

      {viatura && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-kpis-mes>
            <div className="card-sombra p-3">
              <p className="text-xs font-medium text-muted-foreground">Km do mês</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums" data-kpi-km>
                {fmtKm(stats.km)}
              </p>
              {difKm !== null && (
                <Etiqueta cor={difKm > 0 ? "bg-sucesso-bg text-sucesso" : "bg-erro-bg text-erro"}>
                  {difKm > 0 ? <TrendingUp className="mr-1 inline size-3" /> : <TrendingDown className="mr-1 inline size-3" />}
                  {difKm > 0 ? "+" : ""}
                  {difKm}% face a {MESES_PT[mes - 2]}
                </Etiqueta>
              )}
            </div>
            <div className="card-sombra p-3">
              <p className="text-xs font-medium text-muted-foreground">Viagens</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{stats.viagens}</p>
            </div>
            <div className="card-sombra p-3">
              <p className="text-xs font-medium text-muted-foreground">Litros</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{fmtKm(stats.litros)}</p>
            </div>
            <div className="card-sombra p-3">
              <p className="text-xs font-medium text-muted-foreground">Custo combustível</p>
              <p className="mt-0.5 text-xl font-bold tabular-nums">{fmtMTn(stats.custo)}</p>
            </div>
          </div>

          <div className="card-sombra overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-diario-tabela>
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-[0.65rem] uppercase tracking-wide text-muted-foreground">
                    <th className="px-2 py-2 font-medium">Data</th>
                    <th className="px-2 py-2 font-medium">Saída</th>
                    <th className="px-2 py-2 text-right font-medium">Km saída</th>
                    <th className="px-2 py-2 font-medium">Objetivo</th>
                    <th className="px-2 py-2 font-medium">Local saída</th>
                    <th className="px-2 py-2 font-medium">Chegada</th>
                    <th className="px-2 py-2 font-medium">Local chegada</th>
                    <th className="px-2 py-2 text-right font-medium">Km chegada</th>
                    <th className="px-2 py-2 text-right font-medium">Km feito</th>
                    <th className="px-2 py-2 font-medium">Condutor</th>
                    <th className="px-2 py-2 text-right font-medium">Abastecimento</th>
                  </tr>
                </thead>
                <tbody>
                  {viagensMes.map((v) => {
                    const km = kmPercorrido(v);
                    const curso = emCurso(v);
                    const retro = odometroRetrocede(v);
                    const l = Number(v.litros);
                    const val = Number(v.valor_abastecimento);
                    return (
                      <tr
                        key={v.id}
                        data-linha-viagem={v.id}
                        onClick={() => podeMexer && editarViagem(v)}
                        className={cn("border-b last:border-0", podeMexer && "cursor-pointer hover:bg-muted/30")}
                      >
                        <td className="whitespace-nowrap px-2 py-1.5 font-semibold">{fmtData(v.data)}</td>
                        <td className="px-2 py-1.5 tabular-nums">{v.hora_saida || "-"}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">
                          {v.km_saida !== null && v.km_saida !== undefined ? fmtKm(Number(v.km_saida)) : "-"}
                        </td>
                        <td className="max-w-[16rem] px-2 py-1.5">
                          <span className="line-clamp-2">{v.objetivo || "-"}</span>
                        </td>
                        <td className="px-2 py-1.5">{v.local_saida || "-"}</td>
                        <td className="px-2 py-1.5 tabular-nums">{v.hora_chegada || "-"}</td>
                        <td className="px-2 py-1.5">{v.local_chegada || "-"}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">
                          {v.km_chegada !== null && v.km_chegada !== undefined ? fmtKm(Number(v.km_chegada)) : "-"}
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          {retro ? (
                            <Etiqueta cor="bg-erro-bg text-erro">odómetro para trás</Etiqueta>
                          ) : curso ? (
                            <Etiqueta cor="bg-ambar-claro text-ambar-texto">em curso</Etiqueta>
                          ) : (
                            <span className="tabular-nums font-semibold">{km !== null ? fmtKm(km) : "-"}</span>
                          )}
                        </td>
                        <td className="px-2 py-1.5">{v.condutor || "-"}</td>
                        <td className="px-2 py-1.5 text-right whitespace-nowrap">
                          {abasteceu(v) ? (
                            <span className="tabular-nums">
                              {Number.isFinite(l) && l > 0 ? `${fmtKm(l)} l` : ""}
                              {Number.isFinite(l) && l > 0 && Number.isFinite(val) && val > 0 ? " · " : ""}
                              {Number.isFinite(val) && val > 0 ? fmtMTn(val) : ""}
                            </span>
                          ) : (
                            "-"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {viagensMes.length === 0 && (
                    <tr>
                      <td colSpan={11} className="px-4 py-8 text-center text-muted-foreground" data-diario-vazio>
                        Folha vazia: {MESES_PT[mes - 1]} de {ano} sem viagens desta viatura.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {podeMexer && (
              <p className="border-t px-3 py-2 text-xs text-muted-foreground">
                Clica numa viagem para corrigir ou apagar. As sugestões de locais e objetivos vêm do
                próprio diário deste ano.
              </p>
            )}
          </div>
        </>
      )}

      <Modal
        aberto={modal !== null}
        fechar={() => setModal(null)}
        titulo={modal?.id ? `Viagem de ${fmtData(modal.data)}` : "Nova viagem"}
        subtitulo={viatura ? `${viatura.marca_modelo} - ${viatura.matricula}` : ""}
        largura="max-w-3xl"
      >
        {modal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              gravar();
            }}
            className="space-y-4"
            data-modal-viagem
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Input etiqueta="Data *" type="date" value={modal.data} onChange={(e) => setModal({ ...modal, data: e.target.value })} required />
              <Input etiqueta="Hora de saída" type="time" value={modal.hora_saida} onChange={(e) => setModal({ ...modal, hora_saida: e.target.value })} />
              <Input etiqueta="Km de saída" type="number" min="0" inputMode="numeric" value={modal.km_saida} onChange={(e) => setModal({ ...modal, km_saida: e.target.value })} placeholder="31522" />
              <Input etiqueta="Km de chegada" type="number" min="0" inputMode="numeric" value={modal.km_chegada} onChange={(e) => setModal({ ...modal, km_chegada: e.target.value })} placeholder="31560" />
            </div>
            <Input
              etiqueta="Objetivo de saída"
              value={modal.objetivo}
              onChange={(e) => setModal({ ...modal, objetivo: e.target.value })}
              list="dt-objetivos"
              placeholder="Trabalho na obra, abastecimento, busca de correio…"
            />
            <datalist id="dt-objetivos">
              {sugestoesObjetivos.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
            <div className="grid grid-cols-2 gap-3">
              <Input etiqueta="Local de saída" value={modal.local_saida} onChange={(e) => setModal({ ...modal, local_saida: e.target.value })} list="dt-locais" placeholder="Porto" />
              <Input etiqueta="Local de chegada" value={modal.local_chegada} onChange={(e) => setModal({ ...modal, local_chegada: e.target.value })} list="dt-locais" placeholder="Chimoio" />
            </div>
            <datalist id="dt-locais" ref={listaLocais}>
              {sugestoesLocais.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Input etiqueta="Hora de chegada" type="time" value={modal.hora_chegada} onChange={(e) => setModal({ ...modal, hora_chegada: e.target.value })} />
              <Input etiqueta="Litros abastecidos" type="number" min="0" step="0.01" inputMode="decimal" value={modal.litros} onChange={(e) => setModal({ ...modal, litros: e.target.value })} placeholder="0" />
              <Input etiqueta="Valor (MTn)" type="number" min="0" step="0.01" inputMode="decimal" value={modal.valor_abastecimento} onChange={(e) => setModal({ ...modal, valor_abastecimento: e.target.value })} placeholder="0" />
              <Input etiqueta="Condutor" value={modal.condutor} onChange={(e) => setModal({ ...modal, condutor: e.target.value })} list="dt-condutores" placeholder="Condutor da viagem" />
            </div>
            <datalist id="dt-condutores">
              {sugestoesCondutores.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <p className="text-xs text-muted-foreground">
              Deixa os campos de chegada vazios enquanto a viatura está na rua: a linha fica
              marcada <span className="font-semibold">em curso</span> até o dia fechar.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={aGravar}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {modal.id ? "Gravar alterações" : "Registar viagem"}
              </button>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="inline-flex h-9 items-center rounded-md border border-input px-3 text-sm hover:bg-muted"
              >
                Cancelar
              </button>
              {modal.id && podeApagar && (
                <button
                  type="button"
                  onClick={apagar}
                  className="ml-auto inline-flex h-9 items-center rounded-md border border-erro/40 px-3 text-sm font-semibold text-erro hover:bg-erro-bg"
                >
                  Apagar viagem
                </button>
              )}
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
