"use client";

/**
 * Viaturas do Departamento Técnico - o cadastro das viaturas ligeiras.
 *
 * CRUD com a matrícula como identidade (UNIQUE na base, aviso aqui):
 * registar, editar, desactivar/activar. Desactivar nunca apaga o
 * histórico do diário - a viatura sai dos selects e do painel, o modo
 * auditoria traz as linhas de volta pelo Diário de Bordo.
 */

import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Cabeca, Etiqueta, enviar, pedir } from "@/components/oficina/ui-bits";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { fmtData, matriculaDuplicada, problemaViatura, type Viatura } from "@/lib/dt";

type FormViatura = { id?: number; marca_modelo: string; matricula: string; condutor_habitual: string };

const FORM_VAZIO: FormViatura = { marca_modelo: "", matricula: "", condutor_habitual: "" };

const CAMPO_CLASSE = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

export function ViaturasClient({ podeMexer, podeApagar }: { podeMexer: boolean; podeApagar: boolean }) {
  const [viaturas, setViaturas] = useState<Viatura[] | null>(null);
  const [busca, setBusca] = useState("");
  const [modal, setModal] = useState<FormViatura | null>(null);
  const [falha, setFalha] = useState("");

  /* Carregamento do cadastro (regra react-hooks: setState só no then). */
  useEffect(() => {
    let vivo = true;
    pedir<{ ok: boolean; viaturas: Viatura[] }>("/api/dt/viaturas")
      .then((d) => {
        if (!vivo) return;
        setViaturas(d.viaturas || []);
        setFalha("");
      })
      .catch((e) => {
        if (vivo) setFalha((e as Error).message);
      });
    return () => {
      vivo = false;
    };
  }, []);

  /* Recarregar depois de gravar/activar (evento: setState à vontade). */
  async function carregar() {
    try {
      const d = await pedir<{ ok: boolean; viaturas: Viatura[] }>("/api/dt/viaturas");
      setViaturas(d.viaturas || []);
      setFalha("");
    } catch (e) {
      setFalha((e as Error).message);
    }
  }

  const filtradas = (viaturas || []).filter((v) => {
    const t = busca.trim().toLowerCase();
    if (!t) return true;
    return (
      v.marca_modelo.toLowerCase().includes(t) ||
      v.matricula.toLowerCase().includes(t) ||
      (v.condutor_habitual || "").toLowerCase().includes(t)
    );
  });

  async function gravar() {
    if (!modal) return;
    const problemas = problemaViatura(modal);
    if (problemas.length) {
      toast.error(problemas.join(" "));
      return;
    }
    if (matriculaDuplicada(viaturas || [], modal.matricula, modal.id)) {
      toast.error(`A matrícula ${modal.matricula} já está registada noutra viatura.`);
      return;
    }
    try {
      await enviar(
        "/api/dt/viaturas",
        { action: modal.id ? "editar" : "criar", ...modal },
        modal.id ? "Viatura gravada." : "Viatura registada."
      );
      setModal(null);
      await carregar();
    } catch {
      /* o toast do enviar já mostrou o erro da API */
    }
  }

  async function alternar(v: Viatura) {
    if (!podeApagar) return;
    if (!window.confirm(v.active ? `Desactivar a viatura ${v.matricula}?` : `Reactivar a viatura ${v.matricula}?`)) {
      return;
    }
    try {
      await enviar(
        "/api/dt/viaturas",
        { action: v.active ? "desactivar" : "activar", id: v.id },
        v.active ? "Viatura desactivada (o histórico fica)." : "Viatura reactivada."
      );
      await carregar();
    } catch {
      /* toast do enviar */
    }
  }

  return (
    <div className="space-y-4">
      <Cabeca
        titulo="Viaturas do DT"
        subtitulo="O cadastro das viaturas ligeiras - matrícula, condutor habitual e estado"
      >
        {podeMexer && (
          <button
            type="button"
            onClick={() => setModal({ ...FORM_VAZIO })}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90"
            data-btn-nova-viatura
          >
            <Plus className="size-4" aria-hidden /> Nova viatura
          </button>
        )}
      </Cabeca>

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Pesquisar matrícula, marca ou condutor…"
          className={cn(CAMPO_CLASSE, "pl-8")}
          aria-label="Pesquisar viatura"
        />
      </div>

      {falha && (
        <p className="rounded-lg bg-erro-bg p-3 text-sm text-erro" role="alert">
          {falha}
        </p>
      )}
      {!viaturas && !falha && <p className="text-sm text-muted-foreground">A abrir o cadastro…</p>}

      {viaturas && (
        <div className="card-sombra overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-tabela-cadastro>
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Marca / Modelo</th>
                  <th className="px-4 py-2 font-medium">Matrícula</th>
                  <th className="px-4 py-2 font-medium">Condutor habitual</th>
                  <th className="px-4 py-2 font-medium">Estado</th>
                  <th className="px-4 py-2 font-medium">Registada</th>
                  {podeMexer && <th className="px-4 py-2 font-medium">Acções</th>}
                </tr>
              </thead>
              <tbody>
                {filtradas.map((v) => (
                  <tr key={v.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-2 font-semibold">{v.marca_modelo}</td>
                    <td className="px-4 py-2 tabular-nums">{v.matricula}</td>
                    <td className="px-4 py-2">{v.condutor_habitual || "-"}</td>
                    <td className="px-4 py-2">
                      {v.active ? (
                        <Etiqueta cor="bg-sucesso-bg text-sucesso">activa</Etiqueta>
                      ) : (
                        <Etiqueta cor="bg-muted text-muted-foreground">inactiva</Etiqueta>
                      )}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">{fmtData(v.criado_em?.slice(0, 10)) || "-"}</td>
                    {podeMexer && (
                      <td className="px-4 py-2">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setModal({
                                id: v.id,
                                marca_modelo: v.marca_modelo,
                                matricula: v.matricula,
                                condutor_habitual: v.condutor_habitual || ""
                              })
                            }
                            className="rounded-md border border-input px-2 py-1 text-xs font-medium hover:bg-muted"
                          >
                            Editar
                          </button>
                          {podeApagar && (
                            <button
                              type="button"
                              onClick={() => alternar(v)}
                              className="rounded-md border border-input px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted"
                            >
                              {v.active ? "Desactivar" : "Activar"}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {filtradas.length === 0 && (
                  <tr>
                    <td colSpan={podeMexer ? 6 : 5} className="px-4 py-8 text-center text-muted-foreground" data-cadastro-vazio>
                      {busca ? "Nenhuma viatura encontrada." : "Sem viaturas registadas - começa pela primeira."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        aberto={modal !== null}
        fechar={() => setModal(null)}
        titulo={modal?.id ? "Editar viatura" : "Nova viatura"}
        subtitulo="A matrícula é a identidade da viatura no diário"
        largura="max-w-lg"
      >
        {modal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              gravar();
            }}
            className="space-y-3"
            data-modal-viatura
          >
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Marca / Modelo *</span>
              <input
                className={CAMPO_CLASSE}
                value={modal.marca_modelo}
                onChange={(e) => setModal({ ...modal, marca_modelo: e.target.value })}
                placeholder="Toyota Hilux"
                required
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Matrícula *</span>
              <input
                className={CAMPO_CLASSE}
                value={modal.matricula}
                onChange={(e) => setModal({ ...modal, matricula: e.target.value })}
                placeholder="AO-33-LSD"
                required
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Condutor habitual</span>
              <input
                className={CAMPO_CLASSE}
                value={modal.condutor_habitual}
                onChange={(e) => setModal({ ...modal, condutor_habitual: e.target.value })}
                placeholder="Quem normalmente conduz"
              />
            </label>
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex h-9 items-center rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90"
              >
                {modal.id ? "Gravar" : "Registar"}
              </button>
              <button
                type="button"
                onClick={() => setModal(null)}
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
