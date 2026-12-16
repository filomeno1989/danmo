"use client";

/**
 * O formulário do cabeçalho da ordem (o mesmo da lista e do MCSQ):
 * máquina, equipamento, tipo de OS, turno, datas, tempos estimados,
 * nº de obra da CdM e notas. Valida à mão (problemaOrdem + máquina
 * duplicada) e grava pela /api/monitoria/ordens (criar ou editar).
 * Uma só fonte: a lista e a folha MCSQ partilham este componente.
 */

import { Modal } from "@/components/ui/modal";
import { enviar } from "@/components/oficina/ui-bits";
import { toast } from "sonner";
import { maquinaDuplicada, problemaOrdem, type Ordem, type TipoOs, type Turno } from "@/lib/monitoria";
import { dataHojeISO } from "@/lib/rh";

export const CAMPO_CLASSE = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
export const CAMPO_AREA_CLASSE = "min-h-16 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm";

export type FormOrdem = {
  id?: number;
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
};

export function formDe(o: Ordem): FormOrdem {
  return {
    id: o.id,
    n_maquina: o.n_maquina,
    equipamento: o.equipamento || "",
    tipo_os: o.tipo_os,
    turno: o.turno,
    data_abertura: o.data_abertura.slice(0, 10),
    descricao: o.descricao || "",
    tempo_diag_horas: o.tempo_diag_horas == null ? "" : String(o.tempo_diag_horas),
    tempo_reparo_horas: o.tempo_reparo_horas == null ? "" : String(o.tempo_reparo_horas),
    n_obra_cdm: o.n_obra_cdm || "",
    observacoes: o.observacoes || ""
  };
}

export const formVazio = (): FormOrdem => ({
  n_maquina: "",
  equipamento: "",
  tipo_os: "corretiva",
  turno: "07/17",
  data_abertura: dataHojeISO(),
  descricao: "",
  tempo_diag_horas: "",
  tempo_reparo_horas: "",
  n_obra_cdm: "",
  observacoes: ""
});

type Props = {
  modal: FormOrdem | null;
  setModal: (f: FormOrdem) => void;
  fechar: () => void;
  ordens: Ordem[] | null;
  /** Chamado depois de gravar (a lista refresca do lado de cima). */
  gravado: () => Promise<void>;
};

export function OrdemFormModal({ modal, setModal, fechar, ordens, gravado }: Props) {
  async function gravarForm() {
    if (!modal) return;
    const problemas = problemaOrdem(modal);
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    if (maquinaDuplicada(ordens || [], modal.n_maquina, modal.id)) {
      toast.error(`A máquina ${modal.n_maquina} já tem uma ordem aberta connosco.`);
      return;
    }
    try {
      await enviar(
        "/api/monitoria/ordens",
        { action: modal.id ? "editar" : "criar", ...modal },
        modal.id ? "Ordem gravada." : "Ordem registada."
      );
      fechar();
      await gravado();
    } catch {
      /* o toast do enviar já mostrou o erro da API */
    }
  }

  return (
    <Modal
      aberto={modal !== null}
      fechar={fechar}
      titulo={modal?.id ? "Editar ordem" : "Nova ordem de serviço"}
      subtitulo="O cabeçalho do MCSQ: máquina, tipo de OS, turno e datas"
      largura="max-w-lg"
    >
      {modal && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            gravarForm();
          }}
          className="space-y-3"
          data-modal-ordem
        >
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Nº da máquina *</span>
              <input
                className={CAMPO_CLASSE}
                value={modal.n_maquina}
                onChange={(e) => setModal({ ...modal, n_maquina: e.target.value })}
                placeholder="Ex.: EQ-001"
                required
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Equipamento</span>
              <input
                className={CAMPO_CLASSE}
                value={modal.equipamento}
                onChange={(e) => setModal({ ...modal, equipamento: e.target.value })}
                placeholder="Marca / modelo"
              />
            </label>
          </div>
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
                required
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
              <span className="font-medium">Tempo estimado de diagnóstico (horas) *</span>
              <input
                type="number"
                min="0"
                step="0.5"
                className={CAMPO_CLASSE}
                value={modal.tempo_diag_horas}
                onChange={(e) => setModal({ ...modal, tempo_diag_horas: e.target.value })}
                placeholder="Ex.: 2"
              />
            </label>
          )}
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Tempo estimado de reparo (horas)</span>
            <input
              type="number"
              min="0"
              step="0.5"
              className={CAMPO_CLASSE}
              value={modal.tempo_reparo_horas}
              onChange={(e) => setModal({ ...modal, tempo_reparo_horas: e.target.value })}
              placeholder="Tempo previsto para a reparação"
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Descrição da ordem de serviço</span>
            <textarea
              className={CAMPO_AREA_CLASSE}
              value={modal.descricao}
              onChange={(e) => setModal({ ...modal, descricao: e.target.value })}
              placeholder="Avaria encontrada / diagnosticada ou motivo de entrada"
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
          {!modal.id && (
            <p className="text-xs text-muted-foreground">
              Sem nº de obra, a ordem nasce connosco à espera do MCSQ; com nº de obra,
              nasce logo em execução. O formulário MCSQ de receção cria-se junto.
            </p>
          )}
          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex h-9 items-center rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90"
            >
              {modal.id ? "Gravar" : "Registar"}
            </button>
            <button
              type="button"
              onClick={fechar}
              className="inline-flex h-9 items-center rounded-md border border-input px-3 text-sm hover:bg-muted"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
