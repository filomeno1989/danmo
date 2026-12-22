"use client";

/**
 * editor-tabelas.tsx - Peças do editor: campos, toggles e as três
 * listas de itens (Mão-de-Obra, Material, Misto) com os atalhos de
 * tarifa, select de materiais e a marca "Do cliente" (material não
 * faturado, sai no Anexo de Material).
 *
 * DESDE 12/2026: as linhas deixaram de ser uma tabela larga com scroll
 * horizontal (era preciso arrastar a barra lá em baixo para chegar ao
 * preço e ao botão de apagar). Cada linha é agora um CARTÃO compacto
 * que embrulha dentro da coluna do editor: nº + tipo + total + apagar
 * em cima, descrição/técnico a largura inteira, e os campos pequenos
 * (Qtd, Tempo, Unidade, Val. Unit.) numa grelha que faz 2 ou 4 colunas
 * conforme o espaço. Nada de arrastar para o lado, em nenhum ecrã.
 */

import { Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { fmtNum, type TarifaFat, type TecnicoFat } from "@/lib/faturacao";
import type { Linha, MaterialLinha } from "./editor-tipos";

export type DadosTabelas = {
  tecnicos: TecnicoFat[];
  tarifas: TarifaFat[];
  materiais: MaterialLinha[];
};

/* ============ Campo com rótulo ============ */

export function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[0.72rem] font-semibold uppercase tracking-wide text-muted-foreground">
        {rotulo}
      </p>
      {children}
    </div>
  );
}

/* ============ Toggle de opções ============ */

export function Toggle({
  valor,
  opcoes,
  onChange
}: {
  valor: string;
  opcoes: { v: string; t: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="inline-flex overflow-hidden rounded-lg border border-border">
      {opcoes.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          className={cn(
            "px-3 py-1.5 text-sm transition-colors",
            valor === o.v
              ? "bg-ambar-texto text-white dark:bg-amber-500 dark:text-black"
              : "bg-background text-muted-foreground hover:bg-muted"
          )}
        >
          {o.t}
        </button>
      ))}
    </div>
  );
}

/* ============ Select de unidade (com "Outro...") ============ */

function SelectUnidade({
  valor,
  onChange,
  onOutro
}: {
  valor: string;
  onChange: (v: string) => void;
  onOutro: (sel: HTMLSelectElement) => void;
}) {
  const conhecida = (UNIDADES_LISTA as readonly string[]).includes(valor);
  return (
    <select
      value={conhecida ? valor : "__outro__"}
      onChange={(e) => {
        if (e.target.value === "__outro__") onOutro(e.target);
        else onChange(e.target.value);
      }}
      className="h-8 w-full rounded-md border border-input bg-background px-1.5 text-xs"
    >
      {UNIDADES_LISTA.map((u) => (
        <option key={u} value={u}>{u}</option>
      ))}
      <option value="__outro__">Outro...</option>
    </select>
  );
}

const UNIDADES_LISTA = [
  "horas", "hora", "dias", "Und", "Litro", "Kg",
  "Metro", "Par", "Caixa", "Rolo", "Tonelada", "m²", "ml"
];

/* ============ Peças do cartão de linha ============ */

/** Campo pequeno com rótulo em cima (Qtd, Tempo, Unidade, Val. Unit.). */
function MiniCampo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 truncate text-[0.62rem] font-semibold uppercase tracking-wide text-muted-foreground">
        {rotulo}
      </p>
      {children}
    </div>
  );
}

/** Nº da linha, num círculo discreto. */
function NumeroLinha({ n }: { n: number }) {
  return (
    <span
      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[0.7rem] font-bold text-muted-foreground"
      title={`Linha ${n}`}
    >
      {n}
    </span>
  );
}

/** Total da linha (ou "não faturado" no material do cliente). */
function TotalLinha({ moeda, valor, doCliente }: { moeda: string; valor: number; doCliente?: boolean }) {
  if (doCliente) {
    return (
      <span className="shrink-0 text-[0.7rem] font-semibold italic text-amber-600 dark:text-amber-400">
        não faturado
      </span>
    );
  }
  return (
    <span
      className="shrink-0 font-mono text-sm font-bold tabular-nums text-ambar-texto dark:text-amber-400"
      title={`Total da linha (${moeda})`}
    >
      {fmtNum(valor)}
    </span>
  );
}

function BotaoApagar({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Remover linha"
      className="shrink-0 rounded p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
    >
      <Trash2 className="size-4" aria-hidden />
    </button>
  );
}

/** Cascos comuns: cartão da linha, com o nº no canto superior esquerdo. */
function Cartao({
  n,
  doCliente,
  children
}: {
  n: number;
  doCliente?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative rounded-lg border p-2.5 pl-11",
        doCliente
          ? "border-amber-500/40 bg-amber-500/5"
          : "border-border bg-background/40"
      )}
    >
      <span className="absolute left-2.5 top-2.5">
        <NumeroLinha n={n} />
      </span>
      {children}
    </div>
  );
}

/* ============ Lista Mão-de-Obra ============ */

export function TabelaMao({
  itens,
  dados,
  moeda,
  onEditar,
  onApagar,
  onTecnico,
  onTarifa,
  onUnidadeOutro
}: {
  itens: Linha[];
  dados: DadosTabelas;
  moeda: string;
  onEditar: (id: string, campo: keyof Linha, valor: string | number) => void;
  onApagar: (id: string) => void;
  onTecnico: (id: string, tecnicoId: string) => void;
  onTarifa: (id: string, valor: number) => void;
  onUnidadeOutro: (id: string, sel: HTMLSelectElement) => void;
}) {
  return (
    <div className="space-y-2">
      {itens.map((l, idx) => {
        const total = (Number(l.qtd) || 0) * (Number(l.tempo) || 0) * (Number(l.valor_unit) || 0);
        return (
          <Cartao key={l._id} n={idx + 1}>
            {/* Cabeça: técnico + total + apagar */}
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <select
                  value={l.tecnico_id}
                  onChange={(e) => onTecnico(l._id, e.target.value)}
                  className="h-8 w-full rounded-md border border-input bg-background px-1.5 text-xs"
                >
                  <option value="">- Técnico -</option>
                  {dados.tecnicos.filter((t) => t.ativo !== false).map((t) => (
                    <option key={t.id} value={t.id}>{t.nome}</option>
                  ))}
                </select>
              </div>
              <TotalLinha moeda={moeda} valor={total} />
              <BotaoApagar onClick={() => onApagar(l._id)} />
            </div>

            {/* Campos pequenos */}
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <MiniCampo rotulo="Qtd">
                <Input
                  type="number"
                  className="h-8 w-full px-1.5 text-xs"
                  value={l.qtd}
                  min="1"
                  onChange={(e) => onEditar(l._id, "qtd", e.target.value)}
                />
              </MiniCampo>
              <MiniCampo rotulo="Tempo">
                <Input
                  type="number"
                  className="h-8 w-full px-1.5 text-xs"
                  value={l.tempo}
                  min="0.5"
                  step="0.5"
                  onChange={(e) => onEditar(l._id, "tempo", e.target.value)}
                />
              </MiniCampo>
              <MiniCampo rotulo="Unidade">
                <SelectUnidade
                  valor={l.unidade}
                  onChange={(v) => onEditar(l._id, "unidade", v)}
                  onOutro={(sel) => onUnidadeOutro(l._id, sel)}
                />
              </MiniCampo>
              <MiniCampo rotulo={`Val. Unit. (${moeda})`}>
                <Input
                  type="number"
                  className="h-8 w-full px-1.5 text-xs"
                  value={l.valor_unit}
                  step="0.01"
                  onChange={(e) => onEditar(l._id, "valor_unit", e.target.value)}
                />
              </MiniCampo>
            </div>

            {/* Atalhos de tarifa */}
            {dados.tarifas.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {dados.tarifas.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    title={t.descricao}
                    onClick={() => onTarifa(l._id, Number(t.valor_mzn) || 0)}
                    className="rounded border border-ambar-texto/30 bg-ambar-claro px-1.5 py-0.5 text-[0.65rem] font-semibold text-ambar-texto hover:bg-ambar-texto hover:text-white dark:text-amber-400 dark:hover:text-black"
                  >
                    {fmtNum(Number(t.valor_mzn) || 0)}
                  </button>
                ))}
              </div>
            )}
          </Cartao>
        );
      })}
    </div>
  );
}

/* ============ Lista Material ============ */

export function TabelaMaterial({
  itens,
  dados,
  moeda,
  onEditar,
  onApagar,
  onMaterial,
  onAlternarCliente,
  onUnidadeOutro
}: {
  itens: Linha[];
  dados: DadosTabelas;
  moeda: string;
  onEditar: (id: string, campo: keyof Linha, valor: string | number) => void;
  onApagar: (id: string) => void;
  onMaterial: (id: string, materialId: string) => void;
  onAlternarCliente: (id: string) => void;
  onUnidadeOutro: (id: string, sel: HTMLSelectElement) => void;
}) {
  return (
    <div className="space-y-2">
      {itens.map((l, idx) => {
        const doCliente = l.item_tipo === "material_cliente";
        const total = (Number(l.qtd) || 0) * (Number(l.valor_unit) || 0);
        return (
          <Cartao key={l._id} n={idx + 1} doCliente={doCliente}>
            {/* Cabeça: total + apagar */}
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-xs font-semibold text-muted-foreground">
                {l.descricao || "Material sem descrição"}
              </span>
              <TotalLinha moeda={moeda} valor={total} doCliente={doCliente} />
              <BotaoApagar onClick={() => onApagar(l._id)} />
            </div>

            {/* Descrição: catálogo do Stock + escrita livre */}
            <div className="mt-2 space-y-1.5">
              <select
                value=""
                onChange={(e) => onMaterial(l._id, e.target.value)}
                className="h-8 w-full rounded-md border border-input bg-background px-1.5 text-xs"
              >
                <option value="">- Selecionar material do stock -</option>
                {dados.materiais.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.referencia ? `${m.referencia} - ` : ""}{m.nome}
                  </option>
                ))}
              </select>
              <Input
                className="h-8 w-full px-1.5 text-xs"
                value={l.descricao}
                placeholder="Ou escrever manualmente"
                onChange={(e) => onEditar(l._id, "descricao", e.target.value)}
              />
            </div>

            {/* Campos pequenos */}
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <MiniCampo rotulo="Qtd">
                <Input
                  type="number"
                  className="h-8 w-full px-1.5 text-xs"
                  value={l.qtd}
                  min="1"
                  onChange={(e) => onEditar(l._id, "qtd", e.target.value)}
                />
              </MiniCampo>
              <MiniCampo rotulo="Unidade">
                <SelectUnidade
                  valor={l.unidade}
                  onChange={(v) => onEditar(l._id, "unidade", v)}
                  onOutro={(sel) => onUnidadeOutro(l._id, sel)}
                />
              </MiniCampo>
              <MiniCampo rotulo={`Val. Unit. (${moeda})`}>
                <Input
                  type="number"
                  className="h-8 w-full px-1.5 text-xs"
                  value={doCliente ? 0 : l.valor_unit}
                  step="0.01"
                  disabled={doCliente}
                  onChange={(e) => onEditar(l._id, "valor_unit", e.target.value)}
                />
              </MiniCampo>
            </div>

            {/* Marca "Do cliente" */}
            <div className="mt-1">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[0.7rem] font-semibold">
                <input
                  type="checkbox"
                  checked={doCliente}
                  onChange={() => onAlternarCliente(l._id)}
                  className="size-3.5 accent-amber-600"
                />
                <span className={doCliente ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}>
                  Do cliente (valor zero, sai no Anexo de Material)
                </span>
              </label>
            </div>
          </Cartao>
        );
      })}
    </div>
  );
}

/* ============ Lista Misto ============ */

export function TabelaMisto({
  itens,
  dados,
  moeda,
  onEditar,
  onApagar,
  onTecnico,
  onMaterial,
  onTipo,
  onTarifa,
  onAlternarCliente,
  onUnidadeOutro
}: {
  itens: Linha[];
  dados: DadosTabelas;
  moeda: string;
  onEditar: (id: string, campo: keyof Linha, valor: string | number) => void;
  onApagar: (id: string) => void;
  onTecnico: (id: string, tecnicoId: string) => void;
  onMaterial: (id: string, materialId: string) => void;
  onTipo: (id: string, tipo: Linha["item_tipo"]) => void;
  onTarifa: (id: string, valor: number) => void;
  onAlternarCliente: (id: string) => void;
  onUnidadeOutro: (id: string, sel: HTMLSelectElement) => void;
}) {
  return (
    <div className="space-y-2">
      {itens.map((l, idx) => {
        const eMao = l.item_tipo === "mao";
        const doCliente = l.item_tipo === "material_cliente";
        const total = eMao
          ? (Number(l.qtd) || 0) * (Number(l.tempo) || 0) * (Number(l.valor_unit) || 0)
          : (Number(l.qtd) || 0) * (Number(l.valor_unit) || 0);
        return (
          <Cartao key={l._id} n={idx + 1} doCliente={doCliente}>
            {/* Cabeça: tipo + técnico/descrição + total + apagar */}
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1 space-y-1.5">
                <select
                  value={eMao ? "mao" : "material"}
                  onChange={(e) => onTipo(l._id, e.target.value === "mao" ? "mao" : "material")}
                  className="h-8 w-full rounded-md border border-input bg-background px-1.5 text-xs"
                >
                  <option value="mao">Mão-de-Obra</option>
                  <option value="material">Material</option>
                </select>
                {eMao ? (
                  <select
                    value={l.tecnico_id}
                    onChange={(e) => onTecnico(l._id, e.target.value)}
                    className="h-8 w-full rounded-md border border-input bg-background px-1.5 text-xs"
                  >
                    <option value="">- Técnico -</option>
                    {dados.tecnicos.filter((t) => t.ativo !== false).map((t) => (
                      <option key={t.id} value={t.id}>{t.nome}</option>
                    ))}
                  </select>
                ) : (
                  <>
                    <select
                      value=""
                      onChange={(e) => onMaterial(l._id, e.target.value)}
                      className="h-8 w-full rounded-md border border-input bg-background px-1.5 text-xs"
                    >
                      <option value="">- Selecionar material do stock -</option>
                      {dados.materiais.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.referencia ? `${m.referencia} - ` : ""}{m.nome}
                        </option>
                      ))}
                    </select>
                    <Input
                      className="h-8 w-full px-1.5 text-xs"
                      value={l.descricao}
                      placeholder="Ou escrever manualmente"
                      onChange={(e) => onEditar(l._id, "descricao", e.target.value)}
                    />
                  </>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <TotalLinha moeda={moeda} valor={total} doCliente={doCliente} />
                <BotaoApagar onClick={() => onApagar(l._id)} />
              </div>
            </div>

            {/* Campos pequenos */}
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <MiniCampo rotulo="Qtd">
                <Input
                  type="number"
                  className="h-8 w-full px-1.5 text-xs"
                  value={l.qtd}
                  min="1"
                  onChange={(e) => onEditar(l._id, "qtd", e.target.value)}
                />
              </MiniCampo>
              {eMao && (
                <MiniCampo rotulo="Tempo">
                  <Input
                    type="number"
                    className="h-8 w-full px-1.5 text-xs"
                    value={l.tempo}
                    step="0.5"
                    onChange={(e) => onEditar(l._id, "tempo", e.target.value)}
                  />
                </MiniCampo>
              )}
              <MiniCampo rotulo="Unidade">
                <SelectUnidade
                  valor={l.unidade}
                  onChange={(v) => onEditar(l._id, "unidade", v)}
                  onOutro={(sel) => onUnidadeOutro(l._id, sel)}
                />
              </MiniCampo>
              <MiniCampo rotulo={`Val. Unit. (${moeda})`}>
                <Input
                  type="number"
                  className="h-8 w-full px-1.5 text-xs"
                  value={doCliente ? 0 : l.valor_unit}
                  step="0.01"
                  disabled={doCliente}
                  onChange={(e) => onEditar(l._id, "valor_unit", e.target.value)}
                />
              </MiniCampo>
            </div>

            {/* Rodapé: tarifas (mão-de-obra) ou marca "Do cliente" (material) */}
            {eMao ? (
              dados.tarifas.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {dados.tarifas.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      title={t.descricao}
                      onClick={() => onTarifa(l._id, Number(t.valor_mzn) || 0)}
                      className="rounded border border-ambar-texto/30 bg-ambar-claro px-1.5 py-0.5 text-[0.65rem] font-semibold text-ambar-texto hover:bg-ambar-texto hover:text-white dark:text-amber-400 dark:hover:text-black"
                    >
                      {fmtNum(Number(t.valor_mzn) || 0)}
                    </button>
                  ))}
                </div>
              )
            ) : (
              <div className="mt-1">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[0.7rem] font-semibold">
                  <input
                    type="checkbox"
                    checked={doCliente}
                    onChange={() => onAlternarCliente(l._id)}
                    className="size-3.5 accent-amber-600"
                  />
                  <span className={doCliente ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}>
                    Do cliente (valor zero, sai no Anexo de Material)
                  </span>
                </label>
              </div>
            )}
          </Cartao>
        );
      })}
    </div>
  );
}
