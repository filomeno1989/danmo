"use client";

/**
 * O formulário MCSQ de receção, fiel ao papel da Cornelder
 * ("Service Annual Spreader"): cabeçalho da ordem, a descrição em
 * linhas numeradas com Rúbrica (1-5), o Diário de Pessoal (1-5),
 * o Diário de Materiais (Data, Cod., Descrição, Qty, Rúbrica - 1-8)
 * e a Tabela das Avarias (Motivo, Causa, Solução, Consequência).
 *
 * Tudo se escreve à mão: o sistema só APRENDE (datalists com o que
 * já se escreveu noutras ordens) e puxa a RÚBRICA do utilizador com
 * sessão - a única excepção combinada. Ordem fechada pela CdM =
 * MCSQ selado: só leitura. A folha fiel imprime-se em
 * /imprimir/monitoria-mcsq?ordem_id=N.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Printer } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Cabeca, Etiqueta, enviar, pedir } from "@/components/oficina/ui-bits";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { dataHojeISO } from "@/lib/rh";
import type { Equipamento } from "@/lib/oficina";
import {
  COR_DIAS,
  COR_MCSQ,
  ESTADOS,
  LABEL_MCSQ,
  MAX_DESC_MCSQ,
  MAX_MATERIAIS_MCSQ,
  MAX_PESSOAL_MCSQ,
  corDias,
  diasNoEstado,
  etiquetaEstado,
  fmtData,
  fmtDataHora,
  problemaAprovacaoMcsq,
  problemaAvariaLinha,
  problemaDescricaoLinha,
  problemaMaterialLinha,
  problemaPessoalLinha,
  textoDias,
  type AprovacaoMcsq,
  type AvariaMcsq,
  type DescricaoMcsq,
  type MaterialMcsq,
  type Mcsq,
  type Ordem,
  type PessoalMcsq,
  type SugestoesMcsq,
  type TransicaoEstado
} from "@/lib/monitoria";
import { CAMPO_CLASSE, CAMPO_AREA_CLASSE, OrdemFormModal, formDe, type FormOrdem } from "../ordem-form";

type DadosMcsq = {
  ok: boolean;
  ordem: Ordem;
  mcsq: Mcsq | null;
  descricoes: DescricaoMcsq[];
  pessoal: PessoalMcsq[];
  materiais: MaterialMcsq[];
  avarias: AvariaMcsq[];
  historico: TransicaoEstado[];
  aprovacoes: AprovacaoMcsq[];
  sugestoes: SugestoesMcsq;
  equipamentos?: Equipamento[];
};

type ModalPessoal = { linha: PessoalMcsq; nome: string; caracha: string; empresa: string };
type ModalMaterial = {
  linha: MaterialMcsq;
  data: string;
  codigo: string;
  descricao: string;
  quantidade: string;
};
type ModalAvaria = {
  linha: AvariaMcsq;
  motivo: string;
  causa: string;
  solucao: string;
  consequencia: string;
};

const COR_DECISAO: Record<AprovacaoMcsq["decisao"], string> = {
  entregue: "bg-ambar-claro text-ambar-texto",
  aprovada: "bg-sucesso-bg text-sucesso",
  rejeitada: "bg-erro-bg text-erro"
};

const LABEL_DECISAO: Record<AprovacaoMcsq["decisao"], string> = {
  entregue: "entregue à CdM",
  aprovada: "APROVADO pela CdM",
  rejeitada: "REJEITADO pela CdM"
};

export function McsqClient({
  ordemId,
  podeMexer,
  podeAprovar
}: {
  ordemId: number;
  podeMexer: boolean;
  podeAprovar: boolean;
}) {
  const [dados, setDados] = useState<DadosMcsq | null>(null);
  const [falha, setFalha] = useState("");
  const [equip, setEquip] = useState<Equipamento[]>([]);

  /* A decisão da CdM (fase 3): a nota acompanha aprovar/rejeitar. */
  const [notaDecisao, setNotaDecisao] = useState("");
  const [aDecidir, setADecidir] = useState(false);

  /* Editor inline das linhas de descrição (adicionar ou editar). */
  const [textoDesc, setTextoDesc] = useState("");
  const [editDescId, setEditDescId] = useState<number | null>(null);

  /* Linhas novas (adds inline, como se preenche no papel). */
  const [novoPessoal, setNovoPessoal] = useState({ nome: "", caracha: "", empresa: "" });
  const [novoMaterial, setNovoMaterial] = useState({
    data: dataHojeISO(),
    codigo: "",
    descricao: "",
    quantidade: ""
  });
  const [novaAvaria, setNovaAvaria] = useState({ motivo: "", causa: "", solucao: "", consequencia: "" });

  /* Modais de edição de linha + o cabeçalho (formulário partilhado). */
  const [modalPessoal, setModalPessoal] = useState<ModalPessoal | null>(null);
  const [modalMaterial, setModalMaterial] = useState<ModalMaterial | null>(null);
  const [modalAvaria, setModalAvaria] = useState<ModalAvaria | null>(null);
  const [modalCab, setModalCab] = useState<FormOrdem | null>(null);

  useEffect(() => {
    let vivo = true;
    pedir<DadosMcsq>(`/api/monitoria/mcsq?ordem_id=${ordemId}`)
      .then((d) => {
        if (!vivo) return;
        setDados(d);
        setEquip(d.equipamentos || []);
        setFalha("");
      })
      .catch((e) => {
        if (vivo) setFalha((e as Error).message);
      });
    return () => {
      vivo = false;
    };
  }, [ordemId]);

  async function carregar() {
    try {
      const d = await pedir<DadosMcsq>(`/api/monitoria/mcsq?ordem_id=${ordemId}`);
      setDados(d);
      setEquip(d.equipamentos || []);
      setFalha("");
    } catch (e) {
      setFalha((e as Error).message);
    }
  }

  const ordem = dados?.ordem || null;
  const selado = ordem?.estado === "fechada";
  const mexer = podeMexer && !selado;
  const sugestoes = dados?.sugestoes;

  /* Fase 3 - a decisão da CdM sobre o MCSQ e a re-entrega da Danmo. */
  async function decidir(decisao: "aprovada" | "rejeitada") {
    if (!dados || aDecidir) return;
    const problemas = problemaAprovacaoMcsq(dados.mcsq?.estado || null, decisao, notaDecisao);
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    setADecidir(true);
    try {
      await gravar(
        { action: decisao, ordem_id: ordemId, nota: notaDecisao },
        decisao === "aprovada" ? "MCSQ aprovado - decisão registada." : "MCSQ rejeitado - decisão registada."
      );
      setNotaDecisao("");
    } finally {
      setADecidir(false);
    }
  }

  async function entregarDeNovo() {
    if (!dados || aDecidir) return;
    setADecidir(true);
    try {
      await gravar(
        { action: "entregar", ordem_id: ordemId },
        "MCSQ entregue de novo à CdM: à espera da decisão."
      );
    } finally {
      setADecidir(false);
    }
  }

  async function gravar(corpo: Record<string, unknown>, msg: string): Promise<boolean> {
    try {
      await enviar("/api/monitoria/mcsq", corpo, msg);
      await carregar();
      return true;
    } catch {
      /* o toast do enviar já mostrou o erro da API */
      return false;
    }
  }

  /* ---------- descrição (1-5) ---------- */

  async function adicionarDesc() {
    const problemas = problemaDescricaoLinha({ descricao: textoDesc });
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    if ((dados?.descricoes.length || 0) >= MAX_DESC_MCSQ) {
      toast.error(`O papel tem ${MAX_DESC_MCSQ} linhas de descrição: apaga uma para escrever outra.`);
      return;
    }
    if (
      await gravar(
        { action: "desc_add", ordem_id: ordemId, descricao: textoDesc },
        "Linha de descrição escrita (rubrica tua)."
      )
    ) {
      setTextoDesc("");
    }
  }

  async function gravarEditDesc() {
    if (editDescId == null) return;
    const problemas = problemaDescricaoLinha({ descricao: textoDesc });
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    if (await gravar({ action: "desc_edit", id: editDescId, descricao: textoDesc }, "Linha gravada.")) {
      setEditDescId(null);
      setTextoDesc("");
    }
  }

  async function apagarDesc(l: DescricaoMcsq) {
    if (!window.confirm("Apagar esta linha da descrição?")) return;
    await gravar({ action: "desc_del", id: l.id }, "Linha apagada.");
  }

  /* ---------- pessoal (1-5) ---------- */

  async function adicionarPessoal() {
    const problemas = problemaPessoalLinha({ nome: novoPessoal.nome });
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    if ((dados?.pessoal.length || 0) >= MAX_PESSOAL_MCSQ) {
      toast.error(`O papel tem ${MAX_PESSOAL_MCSQ} linhas de pessoal: apaga uma para escrever outra.`);
      return;
    }
    if (
      await gravar({ action: "pessoal_add", ordem_id: ordemId, ...novoPessoal }, "Colaborador escrito no diário.")
    ) {
      setNovoPessoal({ nome: "", caracha: "", empresa: "" });
    }
  }

  async function gravarPessoal() {
    if (!modalPessoal) return;
    const problemas = problemaPessoalLinha({ nome: modalPessoal.nome });
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    if (
      await gravar(
        {
          action: "pessoal_edit",
          id: modalPessoal.linha.id,
          nome: modalPessoal.nome,
          caracha: modalPessoal.caracha,
          empresa: modalPessoal.empresa
        },
        "Colaborador gravado."
      )
    ) {
      setModalPessoal(null);
    }
  }

  async function apagarPessoal(l: PessoalMcsq) {
    if (!window.confirm(`Apagar ${l.nome} do diário de pessoal?`)) return;
    await gravar({ action: "pessoal_del", id: l.id }, "Colaborador apagado.");
  }

  /* ---------- materiais (1-8) ---------- */

  async function adicionarMaterial() {
    const problemas = problemaMaterialLinha({
      descricao: novoMaterial.descricao,
      data: novoMaterial.data,
      quantidade: novoMaterial.quantidade
    });
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    if ((dados?.materiais.length || 0) >= MAX_MATERIAIS_MCSQ) {
      toast.error(`O papel tem ${MAX_MATERIAIS_MCSQ} linhas de materiais: apaga uma para escrever outra.`);
      return;
    }
    if (
      await gravar(
        { action: "material_add", ordem_id: ordemId, ...novoMaterial },
        "Material escrito no diário (rubrica tua)."
      )
    ) {
      setNovoMaterial({ data: dataHojeISO(), codigo: "", descricao: "", quantidade: "" });
    }
  }

  async function gravarMaterial() {
    if (!modalMaterial) return;
    const problemas = problemaMaterialLinha({
      descricao: modalMaterial.descricao,
      data: modalMaterial.data,
      quantidade: modalMaterial.quantidade
    });
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    if (
      await gravar(
        {
          action: "material_edit",
          id: modalMaterial.linha.id,
          data: modalMaterial.data,
          codigo: modalMaterial.codigo,
          descricao: modalMaterial.descricao,
          quantidade: modalMaterial.quantidade
        },
        "Material gravado."
      )
    ) {
      setModalMaterial(null);
    }
  }

  async function apagarMaterial(l: MaterialMcsq) {
    if (!window.confirm(`Apagar o material "${l.descricao}"?`)) return;
    await gravar({ action: "material_del", id: l.id }, "Material apagado.");
  }

  /* ---------- avarias ---------- */

  async function adicionarAvaria() {
    const problemas = problemaAvariaLinha({ motivo: novaAvaria.motivo });
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    if (
      await gravar({ action: "avaria_add", ordem_id: ordemId, ...novaAvaria }, "Avaria escrita na tabela.")
    ) {
      setNovaAvaria({ motivo: "", causa: "", solucao: "", consequencia: "" });
    }
  }

  async function gravarAvaria() {
    if (!modalAvaria) return;
    const problemas = problemaAvariaLinha({ motivo: modalAvaria.motivo });
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    if (
      await gravar(
        {
          action: "avaria_edit",
          id: modalAvaria.linha.id,
          motivo: modalAvaria.motivo,
          causa: modalAvaria.causa,
          solucao: modalAvaria.solucao,
          consequencia: modalAvaria.consequencia
        },
        "Avaria gravada."
      )
    ) {
      setModalAvaria(null);
    }
  }

  async function apagarAvaria(l: AvariaMcsq) {
    if (!window.confirm("Apagar esta avaria da tabela?")) return;
    await gravar({ action: "avaria_del", id: l.id }, "Avaria apagada.");
  }

  return (
    <div className="space-y-5">
      <Cabeca titulo={ordem ? `MCSQ - ${ordem.n_maquina}` : "MCSQ"} subtitulo="O formulário de receção, fiel ao papel da Cornelder">
        <Link
          href="/monitoria/ordens"
          className="inline-flex h-9 items-center rounded-md border border-input px-3 text-sm hover:bg-muted"
        >
          Voltar às Ordens
        </Link>
        <a
          href={`/imprimir/monitoria-mcsq?ordem_id=${ordemId}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-primario/40 bg-primario/5 px-3 text-sm font-semibold text-primario hover:bg-primario/10"
          data-btn-imprimir
        >
          <Printer className="size-4" aria-hidden /> Imprimir folha fiel
        </a>
        {mexer && ordem && (
          <button
            type="button"
            onClick={() => setModalCab(formDe(ordem, equip))}
            className="inline-flex h-9 items-center rounded-md border border-input px-3 text-sm font-medium hover:bg-muted"
          >
            Editar cabeçalho
          </button>
        )}
      </Cabeca>

      {falha && (
        <p className="rounded-lg bg-erro-bg p-3 text-sm text-erro" role="alert">
          {falha}
        </p>
      )}
      {!dados && !falha && <p className="text-sm text-muted-foreground">A abrir o MCSQ…</p>}

      {dados && ordem && (
        <>
          {/* Estado da obra + selo */}
          <div className="flex flex-wrap items-center gap-2" data-mcsq-estado>
            <Etiqueta cor={ESTADOS.find((e) => e.id === ordem.estado)?.cor || "bg-muted text-muted-foreground"}>
              {etiquetaEstado(ordem.estado)}
            </Etiqueta>
            <Etiqueta cor={COR_DIAS[corDias(diasNoEstado(ordem.estado_desde))]}>
              {textoDias(diasNoEstado(ordem.estado_desde))} no estado
            </Etiqueta>
            {ordem.estado !== "fechada" && dados.mcsq && (
              <Etiqueta cor={COR_MCSQ[dados.mcsq.estado]}>{LABEL_MCSQ[dados.mcsq.estado]}</Etiqueta>
            )}
            {selado && (
              <span className="text-xs text-muted-foreground">
                Ordem fechada pela CdM: o MCSQ ficou selado (só leitura).
              </span>
            )}
          </div>

          {/* Cabeçalho (as caixas do topo do papel) */}
          <section className="card-sombra p-4" data-mcsq-cabecalho>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">
              Cabeçalho da ordem
            </h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Equipamento</dt>
                <dd className="font-semibold">
                  {ordem.n_maquina}
                  {ordem.equipamento ? ` - ${ordem.equipamento}` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Tipo de ordem</dt>
                <dd>
                  <Etiqueta cor={ordem.tipo_os === "corretiva" ? "bg-erro-bg text-erro" : "bg-sucesso-bg text-sucesso"}>
                    {ordem.tipo_os === "corretiva" ? "corretiva" : "preventiva"}
                  </Etiqueta>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Turno</dt>
                <dd>{ordem.turno}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Data de abertura</dt>
                <dd>{fmtData(ordem.data_abertura)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Data de fecho</dt>
                <dd>{fmtData(ordem.data_fecho) || "-"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Nº de obra da CdM</dt>
                <dd className="font-semibold">{ordem.n_obra_cdm || "-"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">OS lá na oficina</dt>
                <dd>
                  {ordem.os_oficina_id ? (
                    <a
                      href={`/oficina/ordens/${ordem.os_oficina_id}`}
                      className="font-semibold text-primario underline"
                    >
                      OS #{ordem.os_oficina_id}
                    </a>
                  ) : (
                    "-"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Tempo estimado de diagnóstico</dt>
                <dd>
                  {ordem.tempo_diag_horas == null || ordem.tempo_diag_horas === ""
                    ? "-"
                    : `${ordem.tempo_diag_horas} h`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Tempo estimado de reparo</dt>
                <dd>
                  {ordem.tempo_reparo_horas == null || ordem.tempo_reparo_horas === ""
                    ? "-"
                    : `${ordem.tempo_reparo_horas} h`}
                </dd>
              </div>
              <div className="col-span-2 sm:col-span-3">
                <dt className="text-xs text-muted-foreground">Descrição da ordem (resumo)</dt>
                <dd>{ordem.descricao || "-"}</dd>
              </div>
              {ordem.observacoes && (
                <div className="col-span-2 sm:col-span-4">
                  <dt className="text-xs text-muted-foreground">Observações</dt>
                  <dd>{ordem.observacoes}</dd>
                </div>
              )}
            </dl>
          </section>

          {/* 1. Descrição da Ordem de Serviço (linhas 1-5, cada uma com rúbrica) */}
          <section className="card-sombra p-4" data-mcsq-descricao>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
                Descrição da ordem de serviço
              </h2>
              <span className="text-xs text-muted-foreground">
                {dados.descricoes.length} de {MAX_DESC_MCSQ} linhas do papel
              </span>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="w-16 px-2 py-1.5 font-medium">Seq.</th>
                  <th className="px-2 py-1.5 font-medium">Descrição</th>
                  <th className="w-32 px-2 py-1.5 font-medium">Rúbrica</th>
                  {mexer && <th className="w-24 px-2 py-1.5 font-medium">Acções</th>}
                </tr>
              </thead>
              <tbody>
                {dados.descricoes.map((l, i) => (
                  <tr key={l.id} className="border-b last:border-0" data-linha-desc={l.id}>
                    <td className="px-2 py-1.5 tabular-nums text-muted-foreground">{i + 1}</td>
                    <td className="px-2 py-1.5">{l.descricao}</td>
                    <td className="px-2 py-1.5 text-xs text-muted-foreground">{l.rubrica || "-"}</td>
                    {mexer && (
                      <td className="px-2 py-1.5">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditDescId(l.id);
                              setTextoDesc(l.descricao);
                            }}
                            className="rounded-md border border-input px-1.5 py-0.5 text-xs hover:bg-muted"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => apagarDesc(l)}
                            className="rounded-md border border-input px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted"
                          >
                            Apagar
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {dados.descricoes.length === 0 && (
                  <tr>
                    <td colSpan={mexer ? 4 : 3} className="px-2 py-3 text-center text-xs text-muted-foreground">
                      Sem linhas ainda - escreve a primeira abaixo.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {mexer && (
              <div className="mt-3 space-y-2">
                <textarea
                  className={CAMPO_AREA_CLASSE}
                  value={textoDesc}
                  onChange={(e) => setTextoDesc(e.target.value)}
                  placeholder={
                    editDescId == null
                      ? "Nova linha da descrição (a rubrica fica com o teu nome)…"
                      : "A gravar por cima da linha seleccionada…"
                  }
                  data-input-desc
                />
                <div className="flex gap-2">
                  {editDescId == null ? (
                    <button
                      type="button"
                      onClick={adicionarDesc}
                      className="inline-flex h-8 items-center rounded-md bg-primario px-3 text-xs font-semibold text-white hover:opacity-90"
                    >
                      Adicionar linha
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={gravarEditDesc}
                        className="inline-flex h-8 items-center rounded-md bg-primario px-3 text-xs font-semibold text-white hover:opacity-90"
                      >
                        Gravar linha
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditDescId(null);
                          setTextoDesc("");
                        }}
                        className="inline-flex h-8 items-center rounded-md border border-input px-3 text-xs hover:bg-muted"
                      >
                        Cancelar
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* 2. Diário de Pessoal (1-5) */}
          <section className="card-sombra p-4" data-mcsq-pessoal>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
                Diário de pessoal
              </h2>
              <span className="text-xs text-muted-foreground">
                {dados.pessoal.length} de {MAX_PESSOAL_MCSQ} linhas do papel
              </span>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="w-16 px-2 py-1.5 font-medium">Seq.</th>
                  <th className="px-2 py-1.5 font-medium">Nome</th>
                  <th className="w-28 px-2 py-1.5 font-medium">Caracha</th>
                  <th className="w-32 px-2 py-1.5 font-medium">Empresa</th>
                  {mexer && <th className="w-24 px-2 py-1.5 font-medium">Acções</th>}
                </tr>
              </thead>
              <tbody>
                {dados.pessoal.map((l, i) => (
                  <tr key={l.id} className="border-b last:border-0" data-linha-pessoal={l.id}>
                    <td className="px-2 py-1.5 tabular-nums text-muted-foreground">{i + 1}</td>
                    <td className="px-2 py-1.5 font-medium">{l.nome}</td>
                    <td className="px-2 py-1.5">{l.caracha || "-"}</td>
                    <td className="px-2 py-1.5">{l.empresa || "-"}</td>
                    {mexer && (
                      <td className="px-2 py-1.5">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setModalPessoal({
                                linha: l,
                                nome: l.nome,
                                caracha: l.caracha || "",
                                empresa: l.empresa || ""
                              })
                            }
                            className="rounded-md border border-input px-1.5 py-0.5 text-xs hover:bg-muted"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => apagarPessoal(l)}
                            className="rounded-md border border-input px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted"
                          >
                            Apagar
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {dados.pessoal.length === 0 && (
                  <tr>
                    <td colSpan={mexer ? 5 : 4} className="px-2 py-3 text-center text-xs text-muted-foreground">
                      Sem pessoal registado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {mexer && (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]">
                <input
                  className={CAMPO_CLASSE}
                  list="sugestoes-pessoal"
                  value={novoPessoal.nome}
                  onChange={(e) => {
                    const nome = e.target.value;
                    const conhecido = (sugestoes?.pessoal || []).find((p) => p.nome === nome);
                    setNovoPessoal({
                      nome,
                      caracha: conhecido?.caracha || novoPessoal.caracha,
                      empresa: conhecido?.empresa || novoPessoal.empresa
                    });
                  }}
                  placeholder="Nome"
                  aria-label="Nome do colaborador"
                />
                <datalist id="sugestoes-pessoal">
                  {(sugestoes?.pessoal || []).map((p) => (
                    <option key={p.nome} value={p.nome} />
                  ))}
                </datalist>
                <input
                  className={CAMPO_CLASSE}
                  value={novoPessoal.caracha}
                  onChange={(e) => setNovoPessoal({ ...novoPessoal, caracha: e.target.value })}
                  placeholder="Caracha"
                  aria-label="Caracha"
                />
                <input
                  className={CAMPO_CLASSE}
                  value={novoPessoal.empresa}
                  onChange={(e) => setNovoPessoal({ ...novoPessoal, empresa: e.target.value })}
                  placeholder="Empresa"
                  aria-label="Empresa"
                />
                <button
                  type="button"
                  onClick={adicionarPessoal}
                  className="inline-flex h-9 items-center rounded-md bg-primario px-3 text-xs font-semibold text-white hover:opacity-90"
                >
                  Adicionar
                </button>
              </div>
            )}
          </section>

          {/* 3. Diário de Materiais (1-8: Data, Cod., Descrição, Qty, Rúbrica) */}
          <section className="card-sombra p-4" data-mcsq-materiais>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
                Diário de materiais
              </h2>
              <span className="text-xs text-muted-foreground">
                {dados.materiais.length} de {MAX_MATERIAIS_MCSQ} linhas do papel
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="w-14 px-2 py-1.5 font-medium">Seq.</th>
                    <th className="w-24 px-2 py-1.5 font-medium">Data</th>
                    <th className="w-28 px-2 py-1.5 font-medium">Cod.</th>
                    <th className="px-2 py-1.5 font-medium">Descrição</th>
                    <th className="w-16 px-2 py-1.5 font-medium">Qty</th>
                    <th className="w-28 px-2 py-1.5 font-medium">Rúbrica</th>
                    {mexer && <th className="w-24 px-2 py-1.5 font-medium">Acções</th>}
                  </tr>
                </thead>
                <tbody>
                  {dados.materiais.map((l, i) => (
                    <tr key={l.id} className="border-b last:border-0" data-linha-material={l.id}>
                      <td className="px-2 py-1.5 tabular-nums text-muted-foreground">{i + 1}</td>
                      <td className="px-2 py-1.5 tabular-nums">{fmtData(l.data) || "-"}</td>
                      <td className="px-2 py-1.5">{l.codigo || "-"}</td>
                      <td className="px-2 py-1.5">{l.descricao}</td>
                      <td className="px-2 py-1.5 tabular-nums">{l.quantidade ?? "-"}</td>
                      <td className="px-2 py-1.5 text-xs text-muted-foreground">{l.rubrica || "-"}</td>
                      {mexer && (
                        <td className="px-2 py-1.5">
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setModalMaterial({
                                  linha: l,
                                  data: l.data || "",
                                  codigo: l.codigo || "",
                                  descricao: l.descricao,
                                  quantidade: l.quantidade == null ? "" : String(l.quantidade)
                                })
                              }
                              className="rounded-md border border-input px-1.5 py-0.5 text-xs hover:bg-muted"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => apagarMaterial(l)}
                              className="rounded-md border border-input px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted"
                            >
                              Apagar
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                  {dados.materiais.length === 0 && (
                    <tr>
                      <td colSpan={mexer ? 7 : 6} className="px-2 py-3 text-center text-xs text-muted-foreground">
                        Sem materiais registados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {mexer && (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[auto_auto_2fr_auto_auto]">
                <input
                  type="date"
                  className={CAMPO_CLASSE}
                  value={novoMaterial.data}
                  onChange={(e) => setNovoMaterial({ ...novoMaterial, data: e.target.value })}
                  aria-label="Data do material"
                />
                <input
                  className={CAMPO_CLASSE}
                  list="sugestoes-codigo"
                  value={novoMaterial.codigo}
                  onChange={(e) => setNovoMaterial({ ...novoMaterial, codigo: e.target.value })}
                  placeholder="Cód."
                  aria-label="Código do material"
                />
                <datalist id="sugestoes-codigo">
                  {(sugestoes?.materiaisCodigo || []).map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
                <input
                  className={CAMPO_CLASSE}
                  list="sugestoes-material"
                  value={novoMaterial.descricao}
                  onChange={(e) => setNovoMaterial({ ...novoMaterial, descricao: e.target.value })}
                  placeholder="Descrição do material"
                  aria-label="Descrição do material"
                />
                <datalist id="sugestoes-material">
                  {(sugestoes?.materiaisDescricao || []).map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  className={CAMPO_CLASSE}
                  value={novoMaterial.quantidade}
                  onChange={(e) => setNovoMaterial({ ...novoMaterial, quantidade: e.target.value })}
                  placeholder="Qty"
                  aria-label="Quantidade"
                />
                <button
                  type="button"
                  onClick={adicionarMaterial}
                  className="inline-flex h-9 items-center rounded-md bg-primario px-3 text-xs font-semibold text-white hover:opacity-90"
                >
                  Adicionar
                </button>
              </div>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Tudo se escreve à mão - o sistema só sugere o que já se escreveu noutras ordens.
              A rubrica é a tua, posta sozinha.
            </p>
          </section>

          {/* 4. Tabela de MCSQ das Avarias */}
          <section className="card-sombra p-4" data-mcsq-avarias>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">
              Tabela de MCSQ das avarias
            </h2>
            <div className="space-y-3">
              {dados.avarias.map((l) => (
                <div key={l.id} className="rounded-lg border border-input p-3" data-avaria-card={l.id}>
                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Motivo</p>
                      <p className="mt-0.5">{l.motivo}</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Causa</p>
                      <p className="mt-0.5">{l.causa || "-"}</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Solução</p>
                      <p className="mt-0.5">{l.solucao || "-"}</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Consequência</p>
                      <p className="mt-0.5">{l.consequencia || "-"}</p>
                    </div>
                  </div>
                  {mexer && (
                    <div className="mt-2 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setModalAvaria({
                            linha: l,
                            motivo: l.motivo,
                            causa: l.causa || "",
                            solucao: l.solucao || "",
                            consequencia: l.consequencia || ""
                          })
                        }
                        className="rounded-md border border-input px-2 py-0.5 text-xs hover:bg-muted"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => apagarAvaria(l)}
                        className="rounded-md border border-input px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted"
                      >
                        Apagar
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {dados.avarias.length === 0 && (
                <p className="text-center text-xs text-muted-foreground">
                  Sem avarias registadas (a consequência, quase sempre, fica em branco).
                </p>
              )}
            </div>
            {mexer && (
              <div className="mt-3 space-y-2 rounded-lg border border-dashed border-input p-3">
                <textarea
                  className={CAMPO_AREA_CLASSE}
                  value={novaAvaria.motivo}
                  onChange={(e) => setNovaAvaria({ ...novaAvaria, motivo: e.target.value })}
                  placeholder="Motivo (o que avariou) *"
                  aria-label="Motivo da avaria"
                />
                <textarea
                  className={CAMPO_AREA_CLASSE}
                  value={novaAvaria.causa}
                  onChange={(e) => setNovaAvaria({ ...novaAvaria, causa: e.target.value })}
                  placeholder="Causa (o que causou)"
                  aria-label="Causa da avaria"
                />
                <textarea
                  className={CAMPO_AREA_CLASSE}
                  value={novaAvaria.solucao}
                  onChange={(e) => setNovaAvaria({ ...novaAvaria, solucao: e.target.value })}
                  placeholder="Solução (o que vai atacar)"
                  aria-label="Solução da avaria"
                />
                <textarea
                  className={CAMPO_AREA_CLASSE}
                  value={novaAvaria.consequencia}
                  onChange={(e) => setNovaAvaria({ ...novaAvaria, consequencia: e.target.value })}
                  placeholder="Consequência (fica em branco quase sempre)"
                  aria-label="Consequência da avaria"
                />
                <button
                  type="button"
                  onClick={adicionarAvaria}
                  className="inline-flex h-8 items-center rounded-md bg-primario px-3 text-xs font-semibold text-white hover:opacity-90"
                >
                  Adicionar avaria
                </button>
              </div>
            )}
          </section>

          {/* 5. Assinaturas (as 4 linhas do papel) */}
          <section className="card-sombra p-4" data-mcsq-assinaturas>
            <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-muted-foreground">
              Assinaturas
            </h2>
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              {["Responsável da Actividade", "Técnico de Mant. CDM", "Superintendente de Mant. CDM", "Chefe de Manut. CDM"].map(
                (quem) => (
                  <div key={quem}>
                    <p className="text-xs font-semibold">{quem}</p>
                    <div className="mt-6 border-b border-foreground/40" />
                  </div>
                )
              )}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              As assinaturas recolhem-se na folha impressa; a aprovação com login fica na secção
              das decisões da CdM.
            </p>
          </section>

          {/* 6. As decisões da CdM (fase 3): a timeline imutável e a barra de decisão */}
          <section className="card-sombra p-4" data-mcsq-aprovacoes>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">
              As decisões da CdM
            </h2>
            {podeAprovar && dados.mcsq?.estado === "entregue" && (
              <div className="mb-4 space-y-2 rounded-lg border border-primario/30 bg-primario/5 p-3">
                <p className="text-sm font-semibold">O MCSQ está à espera da decisão da CdM</p>
                <textarea
                  className={CAMPO_AREA_CLASSE}
                  value={notaDecisao}
                  onChange={(e) => setNotaDecisao(e.target.value)}
                  placeholder="Nota da decisão (obrigatória só na rejeição): o que a Danmo tem de corrigir…"
                  aria-label="Nota da decisão"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => decidir("aprovada")}
                    disabled={aDecidir}
                    data-btn-aprovar
                    className="inline-flex h-9 items-center rounded-md bg-sucesso px-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    Aprovar MCSQ
                  </button>
                  <button
                    type="button"
                    onClick={() => decidir("rejeitada")}
                    disabled={aDecidir || !notaDecisao.trim()}
                    data-btn-rejeitar
                    title="A rejeição exige a nota: diz o que a Danmo tem de corrigir."
                    className="inline-flex h-9 items-center rounded-md bg-erro px-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    Rejeitar MCSQ
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  A decisão fica registada com o teu nome e a data; aprovado, a obra já pode
                  começar assim que a CdM der o nº de obra.
                </p>
              </div>
            )}
            {podeMexer && dados.mcsq?.estado === "rejeitada" && ordem?.estado === "aguarda_obra" && (
              <div className="mb-4 space-y-2 rounded-lg border border-erro/40 bg-erro-bg p-3">
                <p className="text-sm font-semibold text-erro">O MCSQ foi rejeitado pela CdM</p>
                <p className="text-xs text-muted-foreground">
                  Corrige o que está na nota da rejeição e volta a entregar.
                </p>
                <button
                  type="button"
                  onClick={entregarDeNovo}
                  disabled={aDecidir}
                  data-btn-reentregar
                  className="inline-flex h-9 items-center rounded-md border border-erro/40 bg-background px-3 text-sm font-semibold text-erro hover:bg-erro-bg disabled:opacity-50"
                >
                  Voltar a entregar à CdM
                </button>
              </div>
            )}
            <ol className="space-y-2.5">
              {(dados.aprovacoes || []).map((a) => (
                <li key={a.id} className="flex gap-3 text-sm">
                  <span className="w-28 shrink-0 text-xs text-muted-foreground tabular-nums">
                    {fmtDataHora(a.criado_em)}
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5">
                      <Etiqueta cor={COR_DECISAO[a.decisao]}>{LABEL_DECISAO[a.decisao]}</Etiqueta>
                      <span className="text-xs text-muted-foreground">
                        por {a.autor}
                        {a.cargo ? ` · ${a.cargo}` : ""}
                      </span>
                    </p>
                    {a.nota && (
                      <p className="mt-0.5 text-xs text-muted-foreground">Nota: {a.nota}</p>
                    )}
                  </div>
                </li>
              ))}
              {(dados.aprovacoes || []).length === 0 && (
                <li className="text-xs text-muted-foreground">
                  Sem decisões ainda: o MCSQ ainda não foi entregue à CdM.
                </li>
              )}
            </ol>
          </section>

          {/* 6. Histórico imutável */}
          <section className="card-sombra p-4" data-mcsq-historico>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">
              Histórico da ordem (imutável)
            </h2>
            <ol className="space-y-2.5">
              {dados.historico.map((h) => (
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
              {dados.historico.length === 0 && (
                <li className="text-xs text-muted-foreground">Sem histórico registado.</li>
              )}
            </ol>
          </section>
        </>
      )}

      {/* Editar cabeçalho (o mesmo formulário da lista) */}
      <OrdemFormModal
        modal={modalCab}
        setModal={setModalCab}
        fechar={() => setModalCab(null)}
        ordens={null}
        equipamentos={equip}
        sugestoesPessoal={dados?.sugestoes.pessoal || []}
        gravado={carregar}
      />

      {/* Editar linha de pessoal */}
      <Modal
        aberto={modalPessoal !== null}
        fechar={() => setModalPessoal(null)}
        titulo="Editar colaborador"
        largura="max-w-md"
      >
        {modalPessoal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              gravarPessoal();
            }}
            className="space-y-3"
            data-modal-pessoal
          >
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Nome *</span>
              <input
                className={CAMPO_CLASSE}
                value={modalPessoal.nome}
                onChange={(e) => setModalPessoal({ ...modalPessoal, nome: e.target.value })}
                required
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Caracha</span>
              <input
                className={CAMPO_CLASSE}
                value={modalPessoal.caracha}
                onChange={(e) => setModalPessoal({ ...modalPessoal, caracha: e.target.value })}
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Empresa</span>
              <input
                className={CAMPO_CLASSE}
                value={modalPessoal.empresa}
                onChange={(e) => setModalPessoal({ ...modalPessoal, empresa: e.target.value })}
              />
            </label>
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex h-9 items-center rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90"
              >
                Gravar
              </button>
              <button
                type="button"
                onClick={() => setModalPessoal(null)}
                className="inline-flex h-9 items-center rounded-md border border-input px-3 text-sm hover:bg-muted"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Editar linha de materiais */}
      <Modal
        aberto={modalMaterial !== null}
        fechar={() => setModalMaterial(null)}
        titulo="Editar material"
        largura="max-w-md"
      >
        {modalMaterial && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              gravarMaterial();
            }}
            className="space-y-3"
            data-modal-material
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Data</span>
                <input
                  type="date"
                  className={CAMPO_CLASSE}
                  value={modalMaterial.data}
                  onChange={(e) => setModalMaterial({ ...modalMaterial, data: e.target.value })}
                />
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Código</span>
                <input
                  className={CAMPO_CLASSE}
                  value={modalMaterial.codigo}
                  onChange={(e) => setModalMaterial({ ...modalMaterial, codigo: e.target.value })}
                />
              </label>
            </div>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Descrição *</span>
              <input
                className={CAMPO_CLASSE}
                value={modalMaterial.descricao}
                onChange={(e) => setModalMaterial({ ...modalMaterial, descricao: e.target.value })}
                required
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Quantidade</span>
              <input
                type="number"
                min="0"
                step="0.5"
                className={CAMPO_CLASSE}
                value={modalMaterial.quantidade}
                onChange={(e) => setModalMaterial({ ...modalMaterial, quantidade: e.target.value })}
              />
            </label>
            <p className="text-xs text-muted-foreground">A rubrica volta a ficar com o teu nome.</p>
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex h-9 items-center rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90"
              >
                Gravar
              </button>
              <button
                type="button"
                onClick={() => setModalMaterial(null)}
                className="inline-flex h-9 items-center rounded-md border border-input px-3 text-sm hover:bg-muted"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Editar avaria */}
      <Modal
        aberto={modalAvaria !== null}
        fechar={() => setModalAvaria(null)}
        titulo="Editar avaria"
        largura="max-w-lg"
      >
        {modalAvaria && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              gravarAvaria();
            }}
            className="space-y-3"
            data-modal-avaria
          >
            <textarea
              className={CAMPO_AREA_CLASSE}
              value={modalAvaria.motivo}
              onChange={(e) => setModalAvaria({ ...modalAvaria, motivo: e.target.value })}
              placeholder="Motivo *"
              aria-label="Motivo da avaria"
            />
            <textarea
              className={CAMPO_AREA_CLASSE}
              value={modalAvaria.causa}
              onChange={(e) => setModalAvaria({ ...modalAvaria, causa: e.target.value })}
              placeholder="Causa"
              aria-label="Causa da avaria"
            />
            <textarea
              className={CAMPO_AREA_CLASSE}
              value={modalAvaria.solucao}
              onChange={(e) => setModalAvaria({ ...modalAvaria, solucao: e.target.value })}
              placeholder="Solução"
              aria-label="Solução da avaria"
            />
            <textarea
              className={CAMPO_AREA_CLASSE}
              value={modalAvaria.consequencia}
              onChange={(e) => setModalAvaria({ ...modalAvaria, consequencia: e.target.value })}
              placeholder="Consequência"
              aria-label="Consequência da avaria"
            />
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex h-9 items-center rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90"
              >
                Gravar
              </button>
              <button
                type="button"
                onClick={() => setModalAvaria(null)}
                className="inline-flex h-9 items-center rounded-md border border-input px-3 text-sm hover:bg-muted"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
