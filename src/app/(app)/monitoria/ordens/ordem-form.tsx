"use client";

/**
 * O formulário do MCSQ: a criação COMPLETA e a edição do cabeçalho.
 *
 * Na criação é o preenchimento inteiro do MCSQ de uma vez, fiel ao
 * papel da Cornelder: a máquina PUXA-SE com o MESMO filtro da oficina
 * (SelecionarEquipamento - nº e equipamento chegam sozinhos), os
 * tempos aceitam HORAS E MINUTOS, o diário de pessoal conhece os
 * nomes (os aprendidos nos MCSQ anteriores + os colaboradores da
 * base - escolher um nome preenche a caracha e a empresa sozinho,
 * como no MCSQ), a descrição da ordem é UMA só (nasce como a linha 1
 * do MCSQ, com a rubrica do criador) e entram o diário de materiais e
 * as avarias. No fim, as DUAS ABERTURAS combinadas: gravar e abrir a
 * OS LA NA OFICINA para ir preenchê-la na ficha, ou gravar e deixar a
 * OS aberta e continuar aqui - nunca mais se cria a mesma obra duas
 * vezes. Na edição só mexe no cabeçalho (as linhas editam-se no MCSQ).
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/modal";
import { enviar } from "@/components/oficina/ui-bits";
import { SelecionarEquipamento } from "@/components/oficina/selecionar-equipamento";
import { toast } from "sonner";
import {
  MAX_MATERIAIS_MCSQ,
  MAX_PESSOAL_MCSQ,
  maquinaDuplicada,
  normalizaMaquina,
  problemaAvariaLinha,
  problemaMaterialLinha,
  problemaOrdem,
  problemaPessoalLinha,
  type Ordem,
  type TipoOs,
  type Turno
} from "@/lib/monitoria";
import {
  ESTADOS_FISICO,
  SECTORES,
  type ColaboradorLinha,
  type Equipamento
} from "@/lib/oficina";
import { dataHojeISO } from "@/lib/rh";

export const CAMPO_CLASSE = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
export const CAMPO_AREA_CLASSE = "min-h-16 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm";

/** Os tempos vivem em horas decimais na base (1.5 = 1h30) mas o
    preenchimento aceita minutos, como se pede. */
function partesTempo(v: string): { h: string; m: string } {
  const x = Number(v || 0) || 0;
  const h = Math.floor(x);
  const m = Math.round((x - h) * 60);
  return { h: h ? String(h) : "", m: m ? String(m) : "" };
}

function juntaTempo(h: string, m: string): string {
  const hh = Number(h || 0) || 0;
  const mm = Number(m || 0) || 0;
  if (!hh && !mm) return "";
  return String(Math.round(((hh * 60 + mm) / 60) * 100) / 100);
}

export type FormOrdem = {
  id?: number;
  /** A máquina escolhida no filtro da frota (o id do equipment). */
  equipId: string;
  n_maquina: string;
  equipamento: string;
  tipo_os: TipoOs;
  turno: Turno;
  data_abertura: string;
  descricao: string;
  tempo_diag_horas: string;
  tempo_reparo_horas: string;
  n_obra_cdm: string;
  observacoes: string;
  pessoal: { nome: string; caracha: string; empresa: string }[];
  materiais: { data: string; codigo: string; descricao: string; quantidade: string }[];
  avarias: { motivo: string; causa: string; solucao: string; consequencia: string }[];
  /* a OS la na oficina */
  os_sector: string;
  os_status_fisico: string;
};

export function formDe(o: Ordem, equipamentos: Equipamento[]): FormOrdem {
  const equip = equipamentos.find(
    (e) => normalizaMaquina(e.code) === normalizaMaquina(o.n_maquina)
  );
  return {
    id: o.id,
    equipId: equip ? String(equip.id) : "",
    n_maquina: o.n_maquina,
    equipamento: o.equipamento || "",
    tipo_os: o.tipo_os,
    turno: o.turno,
    data_abertura: o.data_abertura.slice(0, 10),
    descricao: o.descricao || "",
    tempo_diag_horas: o.tempo_diag_horas == null ? "" : String(o.tempo_diag_horas),
    tempo_reparo_horas: o.tempo_reparo_horas == null ? "" : String(o.tempo_reparo_horas),
    n_obra_cdm: o.n_obra_cdm || "",
    observacoes: o.observacoes || "",
    pessoal: [],
    materiais: [],
    avarias: [],
    os_sector: "",
    os_status_fisico: ""
  };
}

export const formVazio = (): FormOrdem => ({
  equipId: "",
  n_maquina: "",
  equipamento: "",
  tipo_os: "corretiva",
  turno: "07/17",
  data_abertura: dataHojeISO(),
  descricao: "",
  tempo_diag_horas: "",
  tempo_reparo_horas: "",
  n_obra_cdm: "",
  observacoes: "",
  pessoal: [],
  materiais: [],
  avarias: [],
  os_sector: "",
  os_status_fisico: ""
});

type Props = {
  modal: FormOrdem | null;
  setModal: (f: FormOrdem) => void;
  fechar: () => void;
  ordens: Ordem[] | null;
  equipamentos: Equipamento[];
  /** Os colaboradores activos da base (nome + nº de caracha). */
  colaboradores?: ColaboradorLinha[];
  /** O que o sistema já aprendeu do pessoal nos MCSQ anteriores. */
  sugestoesPessoal?: { nome: string; caracha: string; empresa: string }[];
  /** Chamado depois de gravar (a lista refresca do lado de cima). */
  gravado: () => Promise<void>;
};

/** Máximo de avarias na criação (no papel o bloco é aberto). */
export const MAX_AVIARIAS_NOVAS = 12;

export function OrdemFormModal({
  modal,
  setModal,
  fechar,
  ordens,
  equipamentos,
  colaboradores = [],
  sugestoesPessoal = [],
  gravado
}: Props) {
  const [aGravar, setAGravar] = useState(false);
  const router = useRouter();
  if (!modal) return null;
  const eEdicao = Boolean(modal.id);

  function escolherMaquina(id: string) {
    if (!modal) return;
    const equip = equipamentos.find((e) => String(e.id) === id);
    setModal({
      ...modal,
      equipId: id,
      n_maquina: equip?.code || "",
      equipamento: equip?.fleet_type || equip?.name || equip?.model || ""
    });
  }

  /* Validação das linhas do MCSQ, uma a uma, com o nº da linha. */
  function problemasDasLinhas(): string[] {
    if (!modal) return [];
    for (let i = 0; i < modal.pessoal.length; i++) {
      const p = problemaPessoalLinha({ nome: modal.pessoal[i].nome });
      if (p.length) return [`Linha ${i + 1} do diário de pessoal: ${p.join(" ")}`];
    }
    for (let i = 0; i < modal.materiais.length; i++) {
      const m = modal.materiais[i];
      const p = problemaMaterialLinha({
        descricao: m.descricao,
        data: m.data,
        quantidade: m.quantidade
      });
      if (p.length) return [`Linha ${i + 1} do diário de materiais: ${p.join(" ")}`];
    }
    for (let i = 0; i < modal.avarias.length; i++) {
      const p = problemaAvariaLinha({ motivo: modal.avarias[i].motivo });
      if (p.length) return [`Avaria ${i + 1}: ${p.join(" ")}`];
    }
    return [];
  }

  /* As duas aberturas: cria a ordem + MCSQ completo e a OS na oficina. */
  async function gravarTudo(modo: "preencher" | "aberta") {
    if (!modal || aGravar) return;
    if (!modal.equipId) {
      toast.error("Escolhe a máquina da lista (o mesmo filtro da oficina).");
      return;
    }
    const problemasCab = problemaOrdem(modal);
    if (problemasCab.length) {
      toast.error(problemasCab.join(" "));
      return;
    }
    if (maquinaDuplicada(ordens || [], modal.n_maquina, modal.id)) {
      toast.error(`A máquina ${modal.n_maquina} já tem uma ordem aberta connosco.`);
      return;
    }
    const problemasLinhas = problemasDasLinhas();
    if (problemasLinhas.length) {
      toast.error(problemasLinhas.join(" "));
      return;
    }
    if (!modal.os_sector) {
      toast.error("Escolhe o sector da OS na oficina.");
      return;
    }
    if (!modal.os_status_fisico) {
      toast.error("Escolhe o estado físico da máquina na oficina.");
      return;
    }
    if (!modal.descricao.trim()) {
      toast.error("Escreve a descrição da ordem: é ela que abre a OS na oficina.");
      return;
    }
    setAGravar(true);
    try {
      const r = await enviar<{ ok: boolean; os_id?: number | null; aviso?: string | null }>(
        "/api/monitoria/ordens",
        {
          action: "criar",
          n_maquina: modal.n_maquina,
          equipamento: modal.equipamento,
          equipment_id: Number(modal.equipId),
          tipo_os: modal.tipo_os,
          turno: modal.turno,
          data_abertura: modal.data_abertura,
          descricao: modal.descricao,
          tempo_diag_horas: modal.tempo_diag_horas,
          tempo_reparo_horas: modal.tempo_reparo_horas,
          n_obra_cdm: modal.n_obra_cdm,
          observacoes: modal.observacoes,
          pessoal: modal.pessoal,
          materiais: modal.materiais,
          avarias: modal.avarias,
          oficina: modo,
          os_sector: modal.os_sector,
          os_status_fisico: modal.os_status_fisico
        },
        modo === "preencher"
          ? "Ordem e MCSQ gravados - OS aberta na oficina."
          : "Ordem, MCSQ e OS aberta na oficina."
      );
      if (r?.aviso) toast.warning(r.aviso);
      fechar();
      if (modo === "preencher" && r?.os_id) {
        router.push(`/oficina/ordens/${r.os_id}`);
        return;
      }
      await gravado();
    } catch {
      /* o toast do enviar já mostrou o erro da API */
    } finally {
      setAGravar(false);
    }
  }

  /* Edição: só o cabeçalho (as linhas editam-se na página do MCSQ). */
  async function gravarCabecalho() {
    if (!modal || aGravar) return;
    if (!modal.equipId) {
      toast.error("Escolhe a máquina da lista (o mesmo filtro da oficina).");
      return;
    }
    const problemas = problemaOrdem(modal);
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    if (maquinaDuplicada(ordens || [], modal.n_maquina, modal.id)) {
      toast.error(`A máquina ${modal.n_maquina} já tem uma ordem aberta connosco.`);
      return;
    }
    setAGravar(true);
    try {
      await enviar(
        "/api/monitoria/ordens",
        {
          action: "editar",
          id: modal.id,
          n_maquina: modal.n_maquina,
          equipamento: modal.equipamento,
          tipo_os: modal.tipo_os,
          turno: modal.turno,
          data_abertura: modal.data_abertura,
          descricao: modal.descricao,
          tempo_diag_horas: modal.tempo_diag_horas,
          tempo_reparo_horas: modal.tempo_reparo_horas,
          n_obra_cdm: modal.n_obra_cdm,
          observacoes: modal.observacoes
        },
        "Ordem gravada."
      );
      fechar();
      await gravado();
    } catch {
      /* o toast do enviar já mostrou o erro da API */
    } finally {
      setAGravar(false);
    }
  }

  const escolhida = equipamentos.find((e) => String(e.id) === modal.equipId) || null;

  /* Os nomes que o campo do pessoal conhece: o que o sistema aprendeu
     nos MCSQ anteriores + os colaboradores activos da base. Escolher
     um nome preenche a caracha (e a empresa) sozinho, como no MCSQ. */
  const nomesConhecidos: { nome: string; caracha: string; empresa: string }[] = [];
  const vistosNome = new Set<string>();
  for (const p of sugestoesPessoal) {
    const chave = normalizaMaquina(p.nome);
    if (!chave || vistosNome.has(chave)) continue;
    vistosNome.add(chave);
    nomesConhecidos.push({ nome: p.nome, caracha: p.caracha, empresa: p.empresa || "Danmo" });
  }
  for (const c of colaboradores) {
    const chave = normalizaMaquina(c.name || "");
    if (!chave || vistosNome.has(chave)) continue;
    vistosNome.add(chave);
    nomesConhecidos.push({ nome: c.name || "", caracha: c.code || "", empresa: "Danmo" });
  }

  function escolherNomePessoal(i: number, nome: string) {
    if (!modal) return;
    const conhecido = nomesConhecidos.find((p) => p.nome === nome);
    const linhas = [...modal.pessoal];
    linhas[i] = {
      ...linhas[i],
      nome,
      caracha: conhecido?.caracha || linhas[i].caracha,
      empresa: conhecido?.empresa || linhas[i].empresa
    };
    setModal({ ...modal, pessoal: linhas });
  }

  return (
    <Modal
      aberto={modal !== null}
      fechar={fechar}
      titulo={eEdicao ? "Editar ordem" : "Novo MCSQ - receção da máquina"}
      subtitulo={
        eEdicao
          ? "O cabeçalho do MCSQ: máquina, tipo de OS, turno e datas"
          : "O preenchimento completo, fiel ao papel da Cornelder - e as duas aberturas no fim"
      }
      largura={eEdicao ? "max-w-lg" : "max-w-3xl"}
    >
      <div className="space-y-5" data-modal-ordem>
        {/* A máquina: o MESMO filtro da oficina, e o nº + equipamento
            puxam-se sozinhos */}
        <section className="space-y-2">
          <p className="text-sm font-bold uppercase tracking-wide text-muted-foreground">A máquina</p>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Máquina *</span>
            <SelecionarEquipamento
              id="m-equip"
              equipamentos={equipamentos}
              value={modal.equipId}
              onChange={escolherMaquina}
              placeholder="- Escolher máquina da frota -"
            />
          </label>
          {escolhida && (
            <p className="text-xs text-muted-foreground" data-maquina-escolhida>
              Máquina <b>{escolhida.code}</b>
              {escolhida.fleet_type ? ` - ${escolhida.fleet_type}` : ""} puxada da frota, como na
              oficina.
            </p>
          )}
        </section>

        {/* O cabeçalho do MCSQ (as caixas do topo do papel) */}
        <section className="space-y-3">
          <p className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
            Cabeçalho do MCSQ
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Tipo de ordem *</span>
              <select
                className={CAMPO_CLASSE}
                value={modal.tipo_os}
                onChange={(e) => setModal({ ...modal, tipo_os: e.target.value as TipoOs })}
              >
                <option value="corretiva">Manutenção corretiva</option>
                <option value="preventiva">Manutenção preventiva</option>
              </select>
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Turno *</span>
              <select
                className={CAMPO_CLASSE}
                value={modal.turno}
                onChange={(e) => setModal({ ...modal, turno: e.target.value as Turno })}
              >
                <option value="07/19">07/19 - Manhã</option>
                <option value="19/07">19/07 - Noite</option>
                <option value="07/17">07/17 - Normal</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Data de abertura *</span>
              <input
                type="date"
                className={CAMPO_CLASSE}
                value={modal.data_abertura}
                onChange={(e) => setModal({ ...modal, data_abertura: e.target.value })}
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Nº de obra da CdM</span>
              <input
                className={CAMPO_CLASSE}
                value={modal.n_obra_cdm}
                onChange={(e) => setModal({ ...modal, n_obra_cdm: e.target.value })}
                placeholder="Se já veio à entrada"
              />
            </label>
          </div>
          {modal.tipo_os === "corretiva" && (
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Tempo estimado de diagnóstico *</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  max="23"
                  className={CAMPO_CLASSE}
                  value={partesTempo(modal.tempo_diag_horas).h}
                  onChange={(e) =>
                    setModal({
                      ...modal,
                      tempo_diag_horas: juntaTempo(e.target.value, partesTempo(modal.tempo_diag_horas).m)
                    })
                  }
                  placeholder="Horas"
                  aria-label="Horas de diagnóstico"
                />
                <input
                  type="number"
                  min="0"
                  max="59"
                  className={CAMPO_CLASSE}
                  value={partesTempo(modal.tempo_diag_horas).m}
                  onChange={(e) =>
                    setModal({
                      ...modal,
                      tempo_diag_horas: juntaTempo(partesTempo(modal.tempo_diag_horas).h, e.target.value)
                    })
                  }
                  placeholder="Minutos"
                  aria-label="Minutos de diagnóstico"
                />
              </div>
            </label>
          )}
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Tempo estimado de reparo</span>
            <div className="flex gap-2">
              <input
                type="number"
                min="0"
                max="23"
                className={CAMPO_CLASSE}
                value={partesTempo(modal.tempo_reparo_horas).h}
                onChange={(e) =>
                  setModal({
                    ...modal,
                    tempo_reparo_horas: juntaTempo(e.target.value, partesTempo(modal.tempo_reparo_horas).m)
                  })
                }
                placeholder="Horas"
                aria-label="Horas de reparo"
              />
              <input
                type="number"
                min="0"
                max="59"
                className={CAMPO_CLASSE}
                value={partesTempo(modal.tempo_reparo_horas).m}
                onChange={(e) =>
                  setModal({
                    ...modal,
                    tempo_reparo_horas: juntaTempo(partesTempo(modal.tempo_reparo_horas).h, e.target.value)
                  })
                }
                placeholder="Minutos"
                aria-label="Minutos de reparo"
              />
            </div>
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Descrição da ordem de serviço *</span>
            <textarea
              className={CAMPO_AREA_CLASSE}
              value={modal.descricao}
              onChange={(e) => setModal({ ...modal, descricao: e.target.value })}
              placeholder="Avaria encontrada / diagnóstico ou motivo de entrada"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Observações</span>
            <textarea
              className={CAMPO_AREA_CLASSE}
              value={modal.observacoes}
              onChange={(e) => setModal({ ...modal, observacoes: e.target.value })}
            />
          </label>
        </section>

        {!eEdicao && (
          <>
            {/* Diário de pessoal (1-5): os nomes que o sistema conhece
                preenchem a caracha e a empresa sozinhos */}
            <section className="space-y-2" data-novo-pessoal>
              <p className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
                Diário de pessoal
              </p>
              {modal.pessoal.map((p, i) => (
                <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[2fr_1fr_1fr_auto]">
                  <input
                    className={CAMPO_CLASSE}
                    list="sugestoes-pessoal-nova"
                    value={p.nome}
                    onChange={(e) => escolherNomePessoal(i, e.target.value)}
                    placeholder="Nome"
                    aria-label={`Nome do colaborador ${i + 1}`}
                  />
                  <input
                    className={CAMPO_CLASSE}
                    value={p.caracha}
                    onChange={(e) => {
                      const linhas = [...modal.pessoal];
                      linhas[i] = { ...p, caracha: e.target.value };
                      setModal({ ...modal, pessoal: linhas });
                    }}
                    placeholder="Caracha"
                    aria-label={`Caracha ${i + 1}`}
                  />
                  <input
                    className={CAMPO_CLASSE}
                    value={p.empresa}
                    onChange={(e) => {
                      const linhas = [...modal.pessoal];
                      linhas[i] = { ...p, empresa: e.target.value };
                      setModal({ ...modal, pessoal: linhas });
                    }}
                    placeholder="Empresa"
                    aria-label={`Empresa ${i + 1}`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setModal({ ...modal, pessoal: modal.pessoal.filter((_, j) => j !== i) })
                    }
                    aria-label={`Remover colaborador ${i + 1}`}
                    className="rounded-md border border-input px-2 text-xs text-muted-foreground hover:bg-muted"
                  >
                    ×
                  </button>
                </div>
              ))}
              {modal.pessoal.length < MAX_PESSOAL_MCSQ && (
                <button
                  type="button"
                  onClick={() =>
                    setModal({ ...modal, pessoal: [...modal.pessoal, { nome: "", caracha: "", empresa: "Danmo" }] })
                  }
                  className="inline-flex h-8 items-center rounded-md border border-primario/40 bg-primario/5 px-3 text-xs font-semibold text-primario hover:bg-primario/10"
                >
                  + Adicionar colaborador
                </button>
              )}
              <p className="text-xs text-muted-foreground">
                Máximo de {MAX_PESSOAL_MCSQ} linhas do papel; escolher um nome conhecido preenche
                a caracha e a empresa sozinho.
              </p>
              <datalist id="sugestoes-pessoal-nova">
                {nomesConhecidos.map((p) => (
                  <option key={p.nome} value={p.nome} />
                ))}
              </datalist>
            </section>

            {/* Diário de materiais (1-8) */}
            <section className="space-y-2" data-novo-materiais>
              <p className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
                Diário de materiais
              </p>
              {modal.materiais.map((m, i) => (
                <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_auto_2fr_auto_auto]">
                  <input
                    type="date"
                    className={CAMPO_CLASSE}
                    value={m.data}
                    onChange={(e) => {
                      const linhas = [...modal.materiais];
                      linhas[i] = { ...m, data: e.target.value };
                      setModal({ ...modal, materiais: linhas });
                    }}
                    aria-label={`Data do material ${i + 1}`}
                  />
                  <input
                    className={CAMPO_CLASSE}
                    value={m.codigo}
                    onChange={(e) => {
                      const linhas = [...modal.materiais];
                      linhas[i] = { ...m, codigo: e.target.value };
                      setModal({ ...modal, materiais: linhas });
                    }}
                    placeholder="Cód."
                    aria-label={`Código do material ${i + 1}`}
                  />
                  <input
                    className={CAMPO_CLASSE}
                    value={m.descricao}
                    onChange={(e) => {
                      const linhas = [...modal.materiais];
                      linhas[i] = { ...m, descricao: e.target.value };
                      setModal({ ...modal, materiais: linhas });
                    }}
                    placeholder="Descrição do material"
                    aria-label={`Descrição do material ${i + 1}`}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    className={CAMPO_CLASSE}
                    value={m.quantidade}
                    onChange={(e) => {
                      const linhas = [...modal.materiais];
                      linhas[i] = { ...m, quantidade: e.target.value };
                      setModal({ ...modal, materiais: linhas });
                    }}
                    placeholder="Qty"
                    aria-label={`Quantidade ${i + 1}`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setModal({ ...modal, materiais: modal.materiais.filter((_, j) => j !== i) })
                    }
                    aria-label={`Remover material ${i + 1}`}
                    className="rounded-md border border-input px-2 text-xs text-muted-foreground hover:bg-muted"
                  >
                    ×
                  </button>
                </div>
              ))}
              {modal.materiais.length < MAX_MATERIAIS_MCSQ && (
                <button
                  type="button"
                  onClick={() =>
                    setModal({
                      ...modal,
                      materiais: [
                        ...modal.materiais,
                        { data: dataHojeISO(), codigo: "", descricao: "", quantidade: "" }
                      ]
                    })
                  }
                  className="inline-flex h-8 items-center rounded-md border border-primario/40 bg-primario/5 px-3 text-xs font-semibold text-primario hover:bg-primario/10"
                >
                  + Adicionar material
                </button>
              )}
              <p className="text-xs text-muted-foreground">
                Máximo de {MAX_MATERIAIS_MCSQ} linhas do papel; a rubrica fica com o teu nome.
              </p>
            </section>

            {/* Tabela das avarias */}
            <section className="space-y-2" data-novo-avarias>
              <p className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
                Tabela de MCSQ das avarias
              </p>
              {modal.avarias.map((a, i) => (
                <div key={i} className="space-y-2 rounded-lg border border-dashed border-input p-3" data-linha-nova-avaria={i + 1}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-muted-foreground">Avaria {i + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setModal({ ...modal, avarias: modal.avarias.filter((_, j) => j !== i) })
                      }
                      aria-label={`Remover avaria ${i + 1}`}
                      className="rounded-md border border-input px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted"
                    >
                      ×
                    </button>
                  </div>
                  <textarea
                    className={CAMPO_AREA_CLASSE}
                    value={a.motivo}
                    onChange={(e) => {
                      const linhas = [...modal.avarias];
                      linhas[i] = { ...a, motivo: e.target.value };
                      setModal({ ...modal, avarias: linhas });
                    }}
                    placeholder="Motivo (o que avariou) *"
                    aria-label={`Motivo da avaria ${i + 1}`}
                  />
                  <textarea
                    className={CAMPO_AREA_CLASSE}
                    value={a.causa}
                    onChange={(e) => {
                      const linhas = [...modal.avarias];
                      linhas[i] = { ...a, causa: e.target.value };
                      setModal({ ...modal, avarias: linhas });
                    }}
                    placeholder="Causa (o que causou)"
                    aria-label={`Causa da avaria ${i + 1}`}
                  />
                  <textarea
                    className={CAMPO_AREA_CLASSE}
                    value={a.solucao}
                    onChange={(e) => {
                      const linhas = [...modal.avarias];
                      linhas[i] = { ...a, solucao: e.target.value };
                      setModal({ ...modal, avarias: linhas });
                    }}
                    placeholder="Solução (o que vai atacar)"
                    aria-label={`Solução da avaria ${i + 1}`}
                  />
                  <textarea
                    className={CAMPO_AREA_CLASSE}
                    value={a.consequencia}
                    onChange={(e) => {
                      const linhas = [...modal.avarias];
                      linhas[i] = { ...a, consequencia: e.target.value };
                      setModal({ ...modal, avarias: linhas });
                    }}
                    placeholder="Consequência (fica em branco quase sempre)"
                    aria-label={`Consequência da avaria ${i + 1}`}
                  />
                </div>
              ))}
              {modal.avarias.length < MAX_AVIARIAS_NOVAS && (
                <button
                  type="button"
                  onClick={() =>
                    setModal({
                      ...modal,
                      avarias: [...modal.avarias, { motivo: "", causa: "", solucao: "", consequencia: "" }]
                    })
                  }
                  className="inline-flex h-8 items-center rounded-md border border-primario/40 bg-primario/5 px-3 text-xs font-semibold text-primario hover:bg-primario/10"
                >
                  + Adicionar avaria
                </button>
              )}
              <p className="text-xs text-muted-foreground">
                Se não houver avaria à entrada, fica vazia e preenche-se depois no MCSQ.
              </p>
            </section>

            {/* As duas aberturas no fim */}
            <section className="space-y-3 rounded-lg border border-primario/30 bg-primario/5 p-3" data-novo-oficina>
              <p className="text-sm font-bold uppercase tracking-wide text-primario">
                E la na oficina?
              </p>
              <p className="text-xs text-muted-foreground">
                Este preenchimento abre as duas frentes de uma vez: a ordem aqui no Monitoria
                e a OS LA NA OFICINA com a mesma máquina e a mesma avaria - já não precisas de
                lá criar outra.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Sector da OS *</span>
                  <select
                    className={CAMPO_CLASSE}
                    value={modal.os_sector}
                    onChange={(e) => setModal({ ...modal, os_sector: e.target.value })}
                    data-select-os-sector
                  >
                    <option value="">- Selecionar -</option>
                    {SECTORES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Estado físico da máquina *</span>
                  <select
                    className={CAMPO_CLASSE}
                    value={modal.os_status_fisico}
                    onChange={(e) => setModal({ ...modal, os_status_fisico: e.target.value })}
                    data-select-os-fisico
                  >
                    <option value="">- Selecionar -</option>
                    {ESTADOS_FISICO.filter((s) => s !== "Concluído").map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => gravarTudo("preencher")}
                  disabled={aGravar}
                  data-btn-oficina-preencher
                  className="inline-flex h-9 items-center rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  Gravar e abrir a ordem para preencher
                </button>
                <button
                  type="button"
                  onClick={() => gravarTudo("aberta")}
                  disabled={aGravar}
                  data-btn-oficina-aberta
                  className="inline-flex h-9 items-center rounded-md border border-primario/40 bg-background px-3 text-sm font-semibold text-primario hover:bg-primario/10 disabled:opacity-50"
                >
                  Gravar e deixar a ordem aberta na oficina
                </button>
                <button
                  type="button"
                  onClick={fechar}
                  className="inline-flex h-9 items-center rounded-md border border-input px-3 text-sm hover:bg-muted"
                >
                  Cancelar
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                "Abrir para preencher" segue logo para a ficha da OS na oficina; "deixar aberta"
                fica lá aberta e o trabalho continua aqui no MCSQ.
              </p>
            </section>
          </>
        )}

        {eEdicao && (
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={gravarCabecalho}
              disabled={aGravar}
              data-btn-gravar-cab
              className="inline-flex h-9 items-center rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              Gravar
            </button>
            <button
              type="button"
              onClick={fechar}
              className="inline-flex h-9 items-center rounded-md border border-input px-3 text-sm hover:bg-muted"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
