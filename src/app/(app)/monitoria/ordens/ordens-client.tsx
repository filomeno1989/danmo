"use client";

/**
 * Monitoria CdM - Ordens de serviço.
 *
 * A lista viva das ordens: chips por estado com a contagem, a tabela
 * ordenada pelo que espera há mais tempo e os botões de transição
 * exactos para cada estado. A cor diz quem tem a bola: verde nossa,
 * âmbar da CdM - a mesma leitura que a direcção e a CdM vão partilhar.
 * O histórico de cada ordem é imutável: nunca se edita nem se apaga.
 */

import { useEffect, useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Cabeca, Etiqueta, enviar, pedir } from "@/components/oficina/ui-bits";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { semAcentos } from "@/lib/uso-comum";
import type { ColaboradorLinha, Equipamento } from "@/lib/oficina";
import { OrdemFormModal, CAMPO_CLASSE, CAMPO_AREA_CLASSE, formDe, formVazio, type FormOrdem } from "./ordem-form";
import {
  COR_DIAS,
  ESTADOS,
  TRANSICOES,
  contarPorEstado,
  corDias,
  diasNoEstado,
  etiquetaEstado,
  fmtData,
  fmtDataHora,
  labelTransicao,
  problemaTransicao,
  textoDias,
  type EstadoOrdem,
  type EstadoMcsq,
  type Mcsq,
  type Ordem,
  type TransicaoEstado
} from "@/lib/monitoria";

type Contagens = Record<EstadoOrdem, number>;

type Detalhe = { ordem: Ordem; historico: TransicaoEstado[]; mcsq: Mcsq | null };

const COR_MCSQ: Record<EstadoMcsq, string> = {
  rascunho: "bg-muted text-muted-foreground",
  entregue: "bg-ambar-claro text-ambar-texto",
  aprovada: "bg-sucesso-bg text-sucesso",
  rejeitada: "bg-erro-bg text-erro"
};

const LABEL_MCSQ: Record<EstadoMcsq, string> = {
  rascunho: "MCSQ em rascunho",
  entregue: "MCSQ entregue à CdM",
  aprovada: "MCSQ aprovada",
  rejeitada: "MCSQ rejeitada"
};

export function OrdensClient({ podeMexer, podeApagar }: { podeMexer: boolean; podeApagar: boolean }) {
  const [ordens, setOrdens] = useState<Ordem[] | null>(null);
  const [equip, setEquip] = useState<Equipamento[]>([]);
  const [colaboradores, setColaboradores] = useState<ColaboradorLinha[]>([]);
  const [sugestoesPessoal, setSugestoesPessoal] = useState<
    { nome: string; caracha: string; empresa: string }[]
  >([]);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<EstadoOrdem | "abertas" | "todas">("abertas");
  const [modalForm, setModalForm] = useState<FormOrdem | null>(null);
  const [modalTransitar, setModalTransitar] = useState<{ ordem: Ordem; para: EstadoOrdem } | null>(null);
  const [obraTransitar, setObraTransitar] = useState("");
  const [notaTransitar, setNotaTransitar] = useState("");
  const [detalhe, setDetalhe] = useState<Detalhe | null>(null);
  const [aAbrirDetalhe, setAAbrirDetalhe] = useState(false);
  const [falha, setFalha] = useState("");

  /* Carregamento da lista (regra react-hooks: setState só no then). */
  useEffect(() => {
    let vivo = true;
    pedir<{
      ok: boolean;
      ordens: Ordem[];
      equipamentos?: Equipamento[];
      colaboradores?: ColaboradorLinha[];
      sugestoes?: { pessoal?: { nome: string; caracha: string; empresa: string }[] };
    }>("/api/monitoria/ordens")
      .then((d) => {
        if (!vivo) return;
        setOrdens(d.ordens || []);
        setEquip(d.equipamentos || []);
        setColaboradores(d.colaboradores || []);
        setSugestoesPessoal(d.sugestoes?.pessoal || []);
        setFalha("");
      })
      .catch((e) => {
        if (vivo) setFalha((e as Error).message);
      });
    return () => {
      vivo = false;
    };
  }, []);

  /* Recarregar depois de gravar/transitar (evento: setState à vontade). */
  async function carregar() {
    try {
      const d = await pedir<{
        ok: boolean;
        ordens: Ordem[];
        equipamentos?: Equipamento[];
        colaboradores?: ColaboradorLinha[];
        sugestoes?: { pessoal?: { nome: string; caracha: string; empresa: string }[] };
      }>("/api/monitoria/ordens");
      setOrdens(d.ordens || []);
      setEquip(d.equipamentos || []);
      setColaboradores(d.colaboradores || []);
      setSugestoesPessoal(d.sugestoes?.pessoal || []);
      setFalha("");
    } catch (e) {
      setFalha((e as Error).message);
    }
  }

  /* O detalhe vai buscar o histórico completo e o MCSQ à API. */
  async function abrirDetalhe(o: Ordem) {
    setDetalhe({ ordem: o, historico: [], mcsq: null });
    setAAbrirDetalhe(true);
    try {
      const d = await pedir<Detalhe & { ok: boolean }>(`/api/monitoria/ordens?id=${o.id}`);
      setDetalhe({ ordem: d.ordem, historico: d.historico || [], mcsq: d.mcsq || null });
    } catch (e) {
      toast.error((e as Error).message);
      setDetalhe(null);
    } finally {
      setAAbrirDetalhe(false);
    }
  }

  const contagens = useMemo<Contagens>(() => contarPorEstado(ordens || []), [ordens]);
  const abertas = useMemo(
    () => (ordens || []).filter((o) => o.estado !== "fechada").length,
    [ordens]
  );

  const visiveis = useMemo(() => {
    const lista = (ordens || []).filter((o) => {
      if (filtro === "abertas") return o.estado !== "fechada";
      if (filtro === "todas") return true;
      return o.estado === filtro;
    });
    const t = semAcentos(busca.trim());
    const comBusca = t
      ? lista.filter((o) =>
          semAcentos(
            `${o.n_maquina} ${o.equipamento || ""} ${o.n_obra_cdm || ""} ${o.descricao || ""}`
          ).includes(t)
        )
      : lista;
    /* O que espera no estado há mais tempo fica no topo; nas fechadas,
       as últimas a fechar ficam no topo. */
    return [...comBusca].sort((a, b) =>
      filtro === "fechada"
        ? (b.estado_desde || "").localeCompare(a.estado_desde || "")
        : (a.estado_desde || "").localeCompare(b.estado_desde || "")
    );
  }, [ordens, filtro, busca]);

  async function transitar() {
    if (!modalTransitar) return;
    const { ordem: o, para } = modalTransitar;
    const problemas = problemaTransicao(para, para === "com_obra" ? obraTransitar : o.n_obra_cdm);
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    try {
      await enviar(
        "/api/monitoria/ordens",
        {
          action: "transitar",
          id: o.id,
          para,
          nota: notaTransitar,
          n_obra_cdm: para === "com_obra" ? obraTransitar : undefined
        },
        "Estado actualizado."
      );
      setModalTransitar(null);
      setNotaTransitar("");
      setObraTransitar("");
      await carregar();
      /* Se o detalhe desta ordem está aberto, refresca o histórico. */
      if (detalhe?.ordem.id === o.id) await abrirDetalhe(o);
    } catch {
      /* toast do enviar */
    }
  }

  async function apagar(o: Ordem) {
    if (!podeApagar) return;
    if (
      !window.confirm(
        `Apagar a ordem da máquina ${o.n_maquina} e TODO o histórico dela? Esta acção não volta atrás.`
      )
    ) {
      return;
    }
    try {
      await enviar("/api/monitoria/ordens", { action: "apagar", id: o.id }, "Ordem apagada.");
      if (detalhe?.ordem.id === o.id) setDetalhe(null);
      await carregar();
    } catch {
      /* toast do enviar */
    }
  }

  return (
    <div className="space-y-4">
      <Cabeca
        titulo="Monitoria CdM - Ordens"
        subtitulo="O ciclo da obra cronometrado: verde a bola é nossa, âmbar é da CdM"
      >
        {podeMexer && (
          <button
            type="button"
            onClick={() => setModalForm(formVazio())}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90"
            data-btn-nova-ordem
          >
            <Plus className="size-4" aria-hidden /> Nova ordem
          </button>
        )}
      </Cabeca>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFiltro("abertas")}
          data-chip-filtro="abertas"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-shadow",
            "bg-muted text-muted-foreground",
            filtro === "abertas"
              ? "ring-2 ring-primario ring-offset-1 ring-offset-background"
              : "opacity-80 hover:opacity-100"
          )}
        >
          Abertas
          <span className="rounded-full bg-background px-1.5 text-[0.68rem] tabular-nums">{abertas}</span>
        </button>
        {ESTADOS.map((e) => (
          <button
            key={e.id}
            type="button"
            onClick={() => setFiltro(e.id)}
            title={e.descricao}
            data-chip-estado={e.id}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-shadow",
              e.cor,
              filtro === e.id
                ? "ring-2 ring-primario ring-offset-1 ring-offset-background"
                : "opacity-80 hover:opacity-100"
            )}
          >
            {e.curto}
            <span className="rounded-full bg-background px-1.5 text-[0.68rem] tabular-nums">
              {contagens[e.id] || 0}
            </span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setFiltro("todas")}
          data-chip-filtro="todas"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-shadow",
            "bg-muted text-muted-foreground",
            filtro === "todas"
              ? "ring-2 ring-primario ring-offset-1 ring-offset-background"
              : "opacity-80 hover:opacity-100"
          )}
        >
          Todas
          <span className="rounded-full bg-background px-1.5 text-[0.68rem] tabular-nums">
            {(ordens || []).length}
          </span>
        </button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Pesquisar máquina, obra ou descrição…"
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
            <table className="w-full text-sm" data-tabela-ordens>
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Máquina</th>
                  <th className="px-4 py-2 font-medium">Tipo OS</th>
                  <th className="px-4 py-2 font-medium">Turno</th>
                  <th className="px-4 py-2 font-medium">Abertura</th>
                  <th className="px-4 py-2 font-medium">Nº obra CdM</th>
                  <th className="px-4 py-2 font-medium">Estado</th>
                  <th className="px-4 py-2 font-medium">No estado há</th>
                  <th className="px-4 py-2 font-medium">Acções</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((o) => {
                  const dias = diasNoEstado(o.estado_desde);
                  return (
                    <tr key={o.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-2">
                        <p className="font-semibold">{o.n_maquina}</p>
                        {o.equipamento && (
                          <p className="text-xs text-muted-foreground">{o.equipamento}</p>
                        )}
                      </td>
                      <td className="px-4 py-2">
                        <Etiqueta cor={o.tipo_os === "corretiva" ? "bg-erro-bg text-erro" : "bg-sucesso-bg text-sucesso"}>
                          {o.tipo_os === "corretiva" ? "corretiva" : "preventiva"}
                        </Etiqueta>
                      </td>
                      <td className="px-4 py-2 tabular-nums">{o.turno}</td>
                      <td className="px-4 py-2 text-muted-foreground">{fmtData(o.data_abertura)}</td>
                      <td className="px-4 py-2 tabular-nums">{o.n_obra_cdm || <span className="text-muted-foreground">-</span>}</td>
                      <td className="px-4 py-2">
                        <Etiqueta cor={ESTADOS.find((e) => e.id === o.estado)?.cor || "bg-muted text-muted-foreground"}>
                          {ESTADOS.find((e) => e.id === o.estado)?.curto || o.estado}
                        </Etiqueta>
                      </td>
                      <td className="px-4 py-2">
                        <Etiqueta cor={COR_DIAS[corDias(dias)]}>{textoDias(dias)}</Etiqueta>
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => abrirDetalhe(o)}
                            className="rounded-md border border-input px-2 py-1 text-xs font-medium hover:bg-muted"
                          >
                            Detalhes
                          </button>
                          <a
                            href={`/monitoria/ordens/${o.id}`}
                            className="rounded-md border border-primario/40 bg-primario/5 px-2 py-1 text-xs font-medium text-primario hover:bg-primario/10"
                            title="O formulário MCSQ desta ordem"
                          >
                            MCSQ
                          </a>
                          {podeMexer &&
                            (TRANSICOES[o.estado] || []).map((para) => (
                              <button
                                key={para}
                                type="button"
                                onClick={() => {
                                  setObraTransitar("");
                                  setNotaTransitar("");
                                  setModalTransitar({ ordem: o, para });
                                }}
                                className="rounded-md border border-primario/40 bg-primario/5 px-2 py-1 text-xs font-medium text-primario hover:bg-primario/10"
                                title={`Muda para: ${etiquetaEstado(para)}`}
                              >
                                {labelTransicao(o.estado, para)}
                              </button>
                            ))}
                          {o.os_oficina_id && (
                            <a
                              href={`/oficina/ordens/${o.os_oficina_id}`}
                              className="rounded-md border border-input bg-muted/60 px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted"
                              title="A OS desta ordem lá na oficina"
                            >
                              OS #{o.os_oficina_id}
                            </a>
                          )}
                          {podeMexer && o.estado !== "fechada" && (
                            <button
                              type="button"
                              onClick={() => setModalForm(formDe(o, equip))}
                              className="rounded-md border border-input px-2 py-1 text-xs font-medium hover:bg-muted"
                            >
                              Editar
                            </button>
                          )}
                          {podeApagar && (
                            <button
                              type="button"
                              onClick={() => apagar(o)}
                              className="rounded-md border border-input px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted"
                            >
                              Apagar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {visiveis.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground" data-ordens-vazio>
                      {busca
                        ? "Nenhuma ordem encontrada."
                        : "Sem ordens neste filtro - a primeira entra por Nova ordem."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Nova ordem / editar cabeçalho (formulário partilhado com o MCSQ) */}
      <OrdemFormModal
        modal={modalForm}
        setModal={setModalForm}
        fechar={() => setModalForm(null)}
        ordens={ordens}
        equipamentos={equip}
        colaboradores={colaboradores}
        sugestoesPessoal={sugestoesPessoal}
        gravado={carregar}
      />

      {/* Transição de estado */}
      <Modal
        aberto={modalTransitar !== null}
        fechar={() => setModalTransitar(null)}
        titulo={modalTransitar ? labelTransitar(modalTransitar) : ""}
        subtitulo={
          modalTransitar
            ? `${etiquetaEstado(modalTransitar.ordem.estado)} -> ${etiquetaEstado(modalTransitar.para)}`
            : ""
        }
        largura="max-w-md"
      >
        {modalTransitar && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              transitar();
            }}
            className="space-y-3"
            data-modal-transitar
          >
            <p className="text-sm text-muted-foreground">
              {ESTADOS.find((e) => e.id === modalTransitar.para)?.descricao}
            </p>
            {modalTransitar.para === "com_obra" && !modalTransitar.ordem.n_obra_cdm && (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Nº de obra da CdM *</span>
                <input
                  className={CAMPO_CLASSE}
                  value={obraTransitar}
                  onChange={(e) => setObraTransitar(e.target.value)}
                  placeholder="Ex.: OB-2026-1234"
                  required
                />
              </label>
            )}
            {modalTransitar.para === "devolvida_fechar" && !modalTransitar.ordem.data_fecho && (
              <p className="text-xs text-muted-foreground">
                A data de fecho fica com a data de hoje (a nossa parte da obra fecha aqui).
              </p>
            )}
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Nota (fica no histórico)</span>
              <textarea
                className={CAMPO_AREA_CLASSE}
                value={notaTransitar}
                onChange={(e) => setNotaTransitar(e.target.value)}
                placeholder="Ex.: MCSQ entregue ao técnico da CdM às 10h"
              />
            </label>
            <p className="text-xs text-muted-foreground">
              A transição fica gravada com o teu nome, o lado responsável e a data/hora -
              não se edita nem se apaga.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex h-9 items-center rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setModalTransitar(null)}
                className="inline-flex h-9 items-center rounded-md border border-input px-3 text-sm hover:bg-muted"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Detalhe + histórico imutável */}
      <Modal
        aberto={detalhe !== null}
        fechar={() => setDetalhe(null)}
        titulo={detalhe ? `Ordem ${detalhe.ordem.n_maquina}` : ""}
        subtitulo={detalhe ? etiquetaEstado(detalhe.ordem.estado) : ""}
        largura="max-w-2xl"
      >
        {detalhe && (
          <div className="space-y-4" data-modal-detalhe>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Equipamento</dt>
                <dd>{detalhe.ordem.equipamento || "-"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Turno</dt>
                <dd>{detalhe.ordem.turno}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Abertura</dt>
                <dd>{fmtData(detalhe.ordem.data_abertura)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Fecho</dt>
                <dd>{fmtData(detalhe.ordem.data_fecho) || "-"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Nº de obra da CdM</dt>
                <dd>{detalhe.ordem.n_obra_cdm || "-"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">OS lá na oficina</dt>
                <dd>
                  {detalhe.ordem.os_oficina_id ? (
                    <a
                      href={`/oficina/ordens/${detalhe.ordem.os_oficina_id}`}
                      className="text-primario underline"
                    >
                      OS #{detalhe.ordem.os_oficina_id}
                    </a>
                  ) : (
                    "-"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Diagnóstico estimado</dt>
                <dd>
                  {detalhe.ordem.tempo_diag_horas == null || detalhe.ordem.tempo_diag_horas === ""
                    ? "-"
                    : `${detalhe.ordem.tempo_diag_horas} h`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Reparo estimado</dt>
                <dd>
                  {detalhe.ordem.tempo_reparo_horas == null || detalhe.ordem.tempo_reparo_horas === ""
                    ? "-"
                    : `${detalhe.ordem.tempo_reparo_horas} h`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Registada por</dt>
                <dd>{detalhe.ordem.criado_por || "-"}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Descrição da ordem</dt>
                <dd>{detalhe.ordem.descricao || "-"}</dd>
              </div>
              {detalhe.ordem.observacoes && (
                <div className="col-span-2">
                  <dt className="text-xs text-muted-foreground">Observações</dt>
                  <dd>{detalhe.ordem.observacoes}</dd>
                </div>
              )}
            </dl>

            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">MCSQ de receção:</span>
              {detalhe.mcsq ? (
                <Etiqueta cor={COR_MCSQ[detalhe.mcsq.estado]}>{LABEL_MCSQ[detalhe.mcsq.estado]}</Etiqueta>
              ) : (
                <span className="text-xs text-muted-foreground">sem formulário</span>
              )}
            </div>

            <div>
              <p className="text-sm font-semibold">Histórico (imutável)</p>
              <ol className="mt-2 space-y-2.5">
                {detalhe.historico.map((h) => (
                  <li key={h.id} className="flex gap-3 text-sm">
                    <span className="w-28 shrink-0 text-xs text-muted-foreground tabular-nums">
                      {fmtDataHora(h.criado_em)}
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5">
                        <Etiqueta cor={ESTADOS.find((e) => e.id === h.estado)?.cor || "bg-muted text-muted-foreground"}>
                          {etiquetaEstado(h.estado)}
                        </Etiqueta>
                        <span
                          className={cn(
                            "text-xs font-medium",
                            h.lado === "cdm" ? "text-ambar-texto" : "text-sucesso"
                          )}
                        >
                          {h.lado === "cdm" ? "acção da CdM" : "acção nossa"}
                        </span>
                      </p>
                      {h.nota && <p className="mt-0.5 text-xs text-muted-foreground">{h.nota}</p>}
                      <p className="mt-0.5 text-xs text-muted-foreground">por {h.autor}</p>
                    </div>
                  </li>
                ))}
                {detalhe.historico.length === 0 && (
                  <li className="text-xs text-muted-foreground">
                    {aAbrirDetalhe ? "A abrir o histórico…" : "Sem histórico registado."}
                  </li>
                )}
              </ol>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/** Título do modal de transição: o nome da acção. */
function labelTransitar(t: { ordem: Ordem; para: EstadoOrdem }): string {
  return labelTransicao(t.ordem.estado, t.para);
}
