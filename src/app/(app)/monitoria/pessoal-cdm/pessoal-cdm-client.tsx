"use client";

/**
 * Monitoria CdM - Pessoal CdM (o cadastre do pessoal da Cornelder).
 *
 * O Filomeno cadastra aqui o pessoal da CdM com o NÍVEL de cargo
 * (Estagiário, Técnico, Coordenador, Superintendente, Gestor…). Esta
 * base puxa-se onde precisar:
 * - o diário de pessoal do MCSQ sugere os nomes (com a empresa
 *   "Cornelder" e a caracha postas sozinhas ao escolher);
 * - o LOGIN: a caracha é o código de registo no ecrã de entrada - a
 *   conta nasce com o nome e o cargo da base, nível "pendente", e a
 *   administração dá os acessos na página Permissões.
 */

import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";
import { Cabeca, Etiqueta, enviar, pedir } from "@/components/oficina/ui-bits";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { semAcentos } from "@/lib/uso-comum";
import { CARGOS_CDM, problemaPessoalCdM, type PessoalCdM } from "@/lib/monitoria";
import { CAMPO_CLASSE } from "../ordens/ordem-form";

type FormPessoal = {
  nome: string;
  cargo: string;
  caracha: string;
  area: string;
  contacto: string;
};

const VAZIO: FormPessoal = { nome: "", cargo: "", caracha: "", area: "", contacto: "" };

export function PessoalCdMClient({ podeMexer, podeApagar }: { podeMexer: boolean; podeApagar: boolean }) {
  const [pessoal, setPessoal] = useState<PessoalCdM[] | null>(null);
  const [falha, setFalha] = useState("");
  const [busca, setBusca] = useState("");
  const [novo, setNovo] = useState<FormPessoal>(VAZIO);
  const [editando, setEditando] = useState<(PessoalCdM & FormPessoal) | null>(null);
  const [aGravar, setAGravar] = useState(false);

  useEffect(() => {
    let vivo = true;
    pedir<{ ok: boolean; pessoal: PessoalCdM[] }>("/api/monitoria/pessoal-cdm")
      .then((d) => {
        if (!vivo) return;
        setPessoal(d.pessoal || []);
        setFalha("");
      })
      .catch((e) => {
        if (vivo) setFalha((e as Error).message);
      });
    return () => {
      vivo = false;
    };
  }, []);

  async function carregar() {
    try {
      const d = await pedir<{ ok: boolean; pessoal: PessoalCdM[] }>("/api/monitoria/pessoal-cdm");
      setPessoal(d.pessoal || []);
      setFalha("");
    } catch (e) {
      setFalha((e as Error).message);
    }
  }

  async function gravar(corpo: Record<string, unknown>, msg: string) {
    if (aGravar) return;
    setAGravar(true);
    try {
      await enviar("/api/monitoria/pessoal-cdm", corpo, msg);
      await carregar();
      return true;
    } catch {
      return false;
    } finally {
      setAGravar(false);
    }
  }

  function problemaForm(f: FormPessoal): string | null {
    const problemas = problemaPessoalCdM(f);
    return problemas.length ? problemas.join(" ") : null;
  }

  const visiveis = useMemo(() => {
    const lista = pessoal || [];
    const t = semAcentos(busca.trim());
    if (!t) return lista;
    return lista.filter(
      (p) => semAcentos(`${p.nome} ${p.cargo} ${p.caracha || ""} ${p.area || ""}`).includes(t)
    );
  }, [pessoal, busca]);

  const activos = (pessoal || []).filter((p) => p.active !== false).length;

  return (
    <div className="space-y-4">
      <Cabeca
        titulo="Monitoria CdM - Pessoal CdM"
        subtitulo={`${activos} pessoas activas no cadastre da Cornelder`}
      >
        {podeMexer && (
          <span className="text-xs text-muted-foreground">
            A caracha é o código de registo: a pessoa regist-a-se no ecrã de entrada com ela.
          </span>
        )}
      </Cabeca>

      {podeMexer && (
        <form
          className="grid grid-cols-1 gap-2 sm:grid-cols-[2fr_2fr_1fr_1fr_1.5fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            const p = problemaForm(novo);
            if (p) return;
            void gravar(
              { action: "add", ...novo },
              `${novo.nome.trim()} entrou no cadastre do pessoal da CdM.`
            ).then((okk) => {
              if (okk) setNovo(VAZIO);
            });
          }}
          data-form-novo-pessoal
        >
          <input
            className={CAMPO_CLASSE}
            value={novo.nome}
            onChange={(e) => setNovo({ ...novo, nome: e.target.value })}
            placeholder="Nome completo"
            aria-label="Nome completo"
            data-nova-nome
          />
          <input
            className={CAMPO_CLASSE}
            value={novo.cargo}
            list="cargos-cdm"
            onChange={(e) => setNovo({ ...novo, cargo: e.target.value })}
            placeholder="Cargo (nível)"
            aria-label="Cargo"
            data-nova-cargo
          />
          <datalist id="cargos-cdm">
            {CARGOS_CDM.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <input
            className={CAMPO_CLASSE}
            value={novo.caracha}
            onChange={(e) => setNovo({ ...novo, caracha: e.target.value })}
            placeholder="Caracha (código)"
            aria-label="Caracha"
            data-nova-caracha
          />
          <input
            className={CAMPO_CLASSE}
            value={novo.area}
            onChange={(e) => setNovo({ ...novo, area: e.target.value })}
            placeholder="Área"
            aria-label="Área"
            data-nova-area
          />
          <input
            className={CAMPO_CLASSE}
            value={novo.contacto}
            onChange={(e) => setNovo({ ...novo, contacto: e.target.value })}
            placeholder="Contacto"
            aria-label="Contacto"
            data-nova-contacto
          />
          <button
            type="submit"
            disabled={aGravar || problemaForm(novo) !== null}
            data-btn-add-pessoal
            title={problemaForm(novo) || "Adicionar ao cadastre"}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="size-4" aria-hidden /> Cadastrar
          </button>
        </form>
      )}

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Pesquisar nome, cargo ou caracha…"
          className={cn(CAMPO_CLASSE, "pl-8")}
          aria-label="Pesquisar pessoal da CdM"
        />
      </div>

      {falha && (
        <p className="rounded-lg bg-erro-bg p-3 text-sm text-erro" role="alert">
          {falha}
        </p>
      )}
      {!pessoal && !falha && <p className="text-sm text-muted-foreground">A abrir o cadastre…</p>}

      {pessoal && (
        <div className="card-sombra overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-tabela-pessoal>
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Nome</th>
                  <th className="px-4 py-2 font-medium">Cargo</th>
                  <th className="px-4 py-2 font-medium">Caracha</th>
                  <th className="px-4 py-2 font-medium">Área</th>
                  <th className="px-4 py-2 font-medium">Contacto</th>
                  <th className="px-4 py-2 font-medium">Estado</th>
                  {podeMexer && <th className="px-4 py-2 font-medium">Acções</th>}
                </tr>
              </thead>
              <tbody>
                {visiveis.map((p) => (
                  <tr key={p.id} className="border-b last:border-0 hover:bg-muted/30" data-linha-pessoal={p.id}>
                    <td className="px-4 py-2 font-semibold">{p.nome}</td>
                    <td className="px-4 py-2">{p.cargo}</td>
                    <td className="px-4 py-2 tabular-nums">
                      {p.caracha || <span className="text-muted-foreground">-</span>}
                    </td>
                    <td className="px-4 py-2">{p.area || <span className="text-muted-foreground">-</span>}</td>
                    <td className="px-4 py-2">{p.contacto || <span className="text-muted-foreground">-</span>}</td>
                    <td className="px-4 py-2">
                      <Etiqueta cor={p.active === false ? "bg-muted text-muted-foreground" : "bg-sucesso-bg text-sucesso"}>
                        {p.active === false ? "arquivado" : "activo"}
                      </Etiqueta>
                    </td>
                    {podeMexer && (
                      <td className="px-4 py-2">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setEditando({
                                ...p,
                                nome: p.nome,
                                cargo: p.cargo,
                                caracha: p.caracha || "",
                                area: p.area || "",
                                contacto: p.contacto || ""
                              })
                            }
                            data-btn-editar={p.id}
                            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold hover:bg-muted/40"
                          >
                            <Pencil className="size-3" aria-hidden /> Editar
                          </button>
                          {p.active === false ? (
                            <button
                              type="button"
                              onClick={() => void gravar({ action: "activar", id: p.id }, "Pessoa reactivada.")}
                              data-btn-activar={p.id}
                              className="rounded-md border px-2 py-1 text-xs font-semibold hover:bg-muted/40"
                            >
                              Activar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void gravar({ action: "arquivar", id: p.id }, "Pessoa arquivada (sai das sugestões e do registo).")}
                              data-btn-arquivar={p.id}
                              className="rounded-md border px-2 py-1 text-xs font-semibold hover:bg-muted/40"
                            >
                              Arquivar
                            </button>
                          )}
                          {podeApagar && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!window.confirm(`Apagar ${p.nome} do cadastre? Esta acção não volta atrás.`)) return;
                                void gravar({ action: "apagar", id: p.id }, "Pessoa apagada do cadastre.");
                              }}
                              data-btn-apagar={p.id}
                              className="rounded-md border border-erro/40 px-2 py-1 text-xs font-semibold text-erro hover:bg-erro-bg"
                            >
                              Apagar
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {visiveis.length === 0 && (
                  <tr>
                    <td colSpan={podeMexer ? 7 : 6} className="px-4 py-6 text-center text-muted-foreground">
                      {pessoal.length === 0
                        ? "O cadastre está vazio: cadastra acima a primeira pessoa."
                        : "Nada aqui com esta pesquisa."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Esta base puxa-se onde precisar: o diário de pessoal do MCSQ sugere estes nomes (com a
        empresa "Cornelder" e a caracha postas sozinhas) e o LOGIN aceita a caracha como código de
        registo - a conta nasce com o nome e o cargo daqui, nível "pendente", até a administração
        dar os acessos na página Permissões.
      </p>

      <Modal
        aberto={editando !== null}
        fechar={() => setEditando(null)}
        titulo="Editar pessoa do pessoal da CdM"
        largura="max-w-md"
      >
        {editando && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const p = problemaForm(editando);
              if (p) return;
              void gravar({ action: "edit", ...editando }, "Linha corrigida.").then(
                (okk) => {
                  if (okk) setEditando(null);
                }
              );
            }}
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                className={CAMPO_CLASSE}
                value={editando.nome}
                onChange={(e) => setEditando({ ...editando, nome: e.target.value })}
                placeholder="Nome completo"
                aria-label="Nome completo (editar)"
                data-editar-nome
              />
              <input
                className={CAMPO_CLASSE}
                value={editando.cargo}
                list="cargos-cdm"
                onChange={(e) => setEditando({ ...editando, cargo: e.target.value })}
                placeholder="Cargo (nível)"
                aria-label="Cargo (editar)"
                data-editar-cargo
              />
              <input
                className={CAMPO_CLASSE}
                value={editando.caracha}
                onChange={(e) => setEditando({ ...editando, caracha: e.target.value })}
                placeholder="Caracha (código)"
                aria-label="Caracha (editar)"
                data-editar-caracha
              />
              <input
                className={CAMPO_CLASSE}
                value={editando.area}
                onChange={(e) => setEditando({ ...editando, area: e.target.value })}
                placeholder="Área"
                aria-label="Área (editar)"
                data-editar-area
              />
              <input
                className={CAMPO_CLASSE}
                value={editando.contacto}
                onChange={(e) => setEditando({ ...editando, contacto: e.target.value })}
                placeholder="Contacto"
                aria-label="Contacto (editar)"
                data-editar-contacto
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditando(null)}
                className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-semibold hover:bg-muted/40"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={aGravar || problemaForm(editando) !== null}
                data-btn-gravar-editar
                className="inline-flex h-9 items-center rounded-md bg-primario px-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                Gravar
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
