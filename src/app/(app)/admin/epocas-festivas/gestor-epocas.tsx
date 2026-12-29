"use client";

/**
 * GestorEpocas - gestão das Épocas Festivas do portal (client).
 *
 * Fluxo pensado para se usar duas vezes por ano, sem treino:
 * 1. Escrever a CHAVE DE ADMINISTRAÇÃO no campo do topo;
 * 2. LIGAR a época que interessa (o interruptor "Activa" do cartão) -
 *    o portal veste o ambiente de imediato; ou criar uma época nova
 *    (botão "Nova época") ou reusar um feriado predefinido
 *    (botão "Predefinidos", com os 10 feriados de Moçambique);
 * 3. Desligar quando a época já não interessa (ex.: o Natal e Fim de
 *    Ano depois de entrarmos em 2027) - o portal volta ao normal.
 *
 * As datas guardam-se como MES-DIA (ex.: 12-25 = 25 de Dezembro),
 * por isso uma época serve todos os anos sem editar nada. Épocas cujo
 * início é DEPOIS do fim (ex.: 15/12 → 2/1) viram o ano: cobrem o
 * Natal, o passamento de ano e o início de Janeiro.
 *
 * Tudo validado de novo no servidor (sessão de admin + chave + datas).
 */

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  Info,
  KeyRound,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {
  epocaEmVigor,
  FERIADOS_MOCAMBICANOS,
  mmDiaMaputo,
  TEMAS_EPOCA,
  TEMAS_VALIDOS,
  type EpocaFestiva,
  type TemaEpoca
} from "@/lib/epocas-festivas";

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro"
];

type Rascunho = {
  id: string;
  nome: string;
  mensagem: string;
  tema: TemaEpoca;
  diaInicio: number;
  mesInicio: number;
  diaFim: number;
  mesFim: number;
  ativa: boolean;
  forcar: boolean;
};

const CLASSE_SELECT =
  "h-9 rounded-md border border-input bg-background px-2 text-sm";

function mmDiaDe(dia: number, mes: number): string {
  return `${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** "12-15" -> "15 de Dezembro" (para as pessoas, sem códigos). */
function descDe(mmDia: string): string {
  const mes = Number(mmDia.slice(0, 2));
  const dia = Number(mmDia.slice(3, 5));
  return `${dia} de ${MESES[mes - 1] || "?"}`;
}

function rascunhoDeEpoca(e: EpocaFestiva): Rascunho {
  return {
    id: e.id,
    nome: e.nome,
    mensagem: e.mensagem,
    tema: e.tema,
    diaInicio: Number(e.inicio.slice(3, 5)) || 1,
    mesInicio: Number(e.inicio.slice(0, 2)) || 1,
    diaFim: Number(e.fim.slice(3, 5)) || 1,
    mesFim: Number(e.fim.slice(0, 2)) || 1,
    ativa: e.ativa,
    forcar: e.forcar
  };
}

function rascunhoVazio(): Rascunho {
  return {
    id: "",
    nome: "",
    mensagem: "",
    tema: "festa",
    diaInicio: 1,
    mesInicio: 1,
    diaFim: 1,
    mesFim: 1,
    ativa: false,
    forcar: false
  };
}

export function GestorEpocas() {
  const [lista, setLista] = useState<EpocaFestiva[] | null>(null);
  const [sqlFalta, setSqlFalta] = useState(false);
  const [chave, setChave] = useState("");
  const [aCarregar, setACarregar] = useState(false);
  const [aGravar, setAGravar] = useState("");
  const [mmDiaHoje, setMmDiaHoje] = useState<string>("");
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [apagarId, setApagarId] = useState("");

  const carregar = useCallback(async () => {
    setACarregar(true);
    try {
      const r = await fetch("/api/portal/epocas-festivas", { cache: "no-store" });
      const j = await r.json();
      if (j.ok) {
        setLista(j.epocas || []);
        setSqlFalta(j.sql_falta === true);
      } else {
        setLista([]);
        setSqlFalta(j.sql_falta === true);
        if (j.erro) toast.error(j.erro);
      }
    } catch {
      setLista([]);
      toast.error("Não foi possível carregar as épocas. Verifica a rede.");
    } finally {
      setACarregar(false);
    }
  }, []);

  // A lista carrega sozinha; o "hoje" só nasce no navegador (a pílula
  // de estado não pode diferir entre o servidor e o navegador).
  useEffect(() => {
    carregar();
    setMmDiaHoje(mmDiaMaputo());
  }, [carregar]);

  const emVigorAgora = useCallback(
    (e: EpocaFestiva) =>
      mmDiaHoje ? epocaEmVigor(e, mmDiaHoje) : e.ativa,
    [mmDiaHoje]
  );

  const ordenada = useCallback(
    (base: EpocaFestiva[]) =>
      [...base].sort((a, b) => {
        const va = emVigorAgora(a) ? 1 : 0;
        const vb = emVigorAgora(b) ? 1 : 0;
        if (va !== vb) return vb - va;
        if (a.ativa !== b.ativa) return a.ativa ? -1 : 1;
        return a.nome.localeCompare(b.nome, "pt");
      }),
    [emVigorAgora]
  );

  function validarRascunho(r: Rascunho): string | null {
    if (!r.nome.trim()) return "Escreve o nome da época.";
    return null;
  }

  async function gravarRascunho() {
    if (!rascunho) return;
    const erro = validarRascunho(rascunho);
    if (erro) {
      toast.error(erro);
      return;
    }
    if (!chave) {
      toast.error("Falta a chave de administração. Olha para o topo desta página.");
      return;
    }
    setAGravar("form");
    try {
      const r = await fetch("/api/portal/epocas-festivas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "guardar",
          id: rascunho.id,
          nome: rascunho.nome.trim(),
          mensagem: rascunho.mensagem.trim(),
          tema: rascunho.tema,
          inicio: mmDiaDe(rascunho.diaInicio, rascunho.mesInicio),
          fim: mmDiaDe(rascunho.diaFim, rascunho.mesFim),
          ativa: rascunho.ativa,
          forcar: rascunho.forcar,
          chave
        })
      });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.erro || "Não foi possível gravar a época.");
        return;
      }
      toast.success(
        "Época gravada. O ambiente actualiza quando abrires a próxima página do portal."
      );
      setRascunho(null);
      await carregar();
    } catch {
      toast.error("Não foi possível gravar a época. Verifica a rede.");
    } finally {
      setAGravar("");
    }
  }

  /** Ligar/desligar (ou forçar) um cartão de época directamente. */
  async function gravarCampo(e: EpocaFestiva, mudancas: Partial<EpocaFestiva>) {
    if (!chave) {
      toast.info("Escreve a chave de administração no topo desta página.");
      return;
    }
    setAGravar(e.id);
    try {
      const nova = { ...e, ...mudancas };
      const r = await fetch("/api/portal/epocas-festivas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "guardar",
          id: nova.id,
          nome: nova.nome,
          mensagem: nova.mensagem,
          tema: nova.tema,
          inicio: nova.inicio,
          fim: nova.fim,
          ativa: nova.ativa,
          forcar: nova.forcar,
          chave
        })
      });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.erro || "Não foi possível gravar.");
        return;
      }
      toast.success("Gravado. O ambiente actualiza na próxima página.");
      await carregar();
    } catch {
      toast.error("Não foi possível gravar. Verifica a rede.");
    } finally {
      setAGravar("");
    }
  }

  async function apagar(e: EpocaFestiva) {
    if (apagarId !== e.id) {
      setApagarId(e.id);
      return;
    }
    if (!chave) {
      toast.error("Falta a chave de administração. Olha para o topo desta página.");
      setApagarId("");
      return;
    }
    setAGravar(e.id);
    try {
      const r = await fetch("/api/portal/epocas-festivas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "apagar", id: e.id, chave })
      });
      const j = await r.json();
      if (!j.ok) {
        toast.error(j.erro || "Não foi possível apagar.");
        return;
      }
      toast.success("Época apagada.");
      setApagarId("");
      await carregar();
    } catch {
      toast.error("Não foi possível apagar. Verifica a rede.");
    } finally {
      setAGravar("");
    }
  }

  const listaVisivel = lista ? ordenada(lista) : [];

  return (
    <div className="space-y-5" data-test="gestor-epocas">
      {/* Chave de administração (igual às outras acções sensíveis) */}
      <Card>
        <CardContent className="space-y-1.5">
          <Label htmlFor="chave-epocas" className="flex items-center gap-2 text-sm">
            <KeyRound className="size-4 text-primario" aria-hidden />
            Chave de administração
          </Label>
          <PasswordInput
            id="chave-epocas"
            value={chave}
            onChange={setChave}
            placeholder="Escreve a chave para poderes ligar, gravar ou apagar"
            autoComplete="current-password"
          />
          <p className="text-xs text-muted-foreground">
            A mesma chave de gestão usada nas acções sensíveis do portal. Grava-se
            aqui: interruptores do cartão, o formulário e o botão de apagar.
          </p>
        </CardContent>
      </Card>

      {/* Aviso: SQL da Fase 13 ainda não colado */}
      {sqlFalta && (
        <Card className="border-aviso bg-aviso-bg">
          <CardContent className="flex gap-2.5 text-sm">
            <Info className="mt-0.5 size-4 shrink-0 text-aviso" aria-hidden />
            <p>
              O SQL da <strong>Fase 13 (Épocas Festivas)</strong> ainda não foi
              colado na base de dados. Vai ao Supabase &gt; SQL Editor, cola o
              ficheiro <code>sql/fase13-epocas-festivas.sql</code> e clica em RUN;
              depois recarrega esta página. Enquanto isso, nada se grava e o
              portal fica sem ambiente festivo.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Acções: nova época + predefinidos (feriados de Moçambique) */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          data-test="botao-nova-epoca"
          onClick={() => setRascunho(rascunhoVazio())}
        >
          <Plus aria-hidden />
          Nova época
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline" data-test="botao-predefinidos">
              <CalendarDays aria-hidden />
              Predefinidos (feriados de Moçambique)
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-72">
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              Clica para preencher o formulário
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {FERIADOS_MOCAMBICANOS.map((f) => {
              const t = TEMAS_EPOCA[f.tema];
              const existe = (lista || []).some((e) => e.id === f.id);
              return (
                <DropdownMenuItem
                  key={f.id}
                  data-test={`predefinido-${f.id}`}
                  onClick={() =>
                    setRascunho({
                      ...rascunhoVazio(),
                      id: f.id,
                      nome: f.nome,
                      mensagem: f.mensagem,
                      tema: f.tema,
                      diaInicio: Number(f.inicio.slice(3, 5)),
                      mesInicio: Number(f.inicio.slice(0, 2)),
                      diaFim: Number(f.fim.slice(3, 5)),
                      mesFim: Number(f.fim.slice(0, 2))
                    })
                  }
                >
                  <span aria-hidden>{t.emoji}</span>
                  {f.nome}{" "}
                  <span className="text-muted-foreground">
                    ({descDe(f.inicio)})
                  </span>
                  {existe && (
                    <span className="ml-auto text-[0.68rem] text-muted-foreground">
                      já existe
                    </span>
                  )}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
        {aCarregar && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
            A carregar…
          </span>
        )}
      </div>

      {/* Formulário (nova / editar / predefinido) */}
      {rascunho && (
        <Card data-test="form-epoca">
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">
                {rascunho.id ? `Editar época: ${rascunho.nome || rascunho.id}` : "Nova época festiva"}
              </h2>
              <Button size="sm" variant="ghost" onClick={() => setRascunho(null)}>
                Cancelar
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="epoca-nome">Nome da época *</Label>
                <Input
                  id="epoca-nome"
                  data-test="campo-nome-epoca"
                  value={rascunho.nome}
                  onChange={(e) => setRascunho({ ...rascunho, nome: e.target.value })}
                  placeholder="Ex.: Natal e Fim de Ano"
                  maxLength={80}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="epoca-tema">Tema visual</Label>
                <select
                  id="epoca-tema"
                  data-test="campo-tema-epoca"
                  className={CLASSE_SELECT + " w-full"}
                  value={rascunho.tema}
                  onChange={(e) =>
                    setRascunho({ ...rascunho, tema: e.target.value as TemaEpoca })
                  }
                >
                  {TEMAS_VALIDOS.map((t) => (
                    <option key={t} value={t}>
                      {TEMAS_EPOCA[t].emoji} {TEMAS_EPOCA[t].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="epoca-mensagem">Mensagem da faixa (opcional)</Label>
              <Input
                id="epoca-mensagem"
                data-test="campo-mensagem-epoca"
                value={rascunho.mensagem}
                onChange={(e) =>
                  setRascunho({ ...rascunho, mensagem: e.target.value })
                }
                placeholder="Ex.: Boas Festas e um Próspero Ano 2027!"
                maxLength={160}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Início da época</Label>
                <div className="flex gap-2">
                  <select
                    aria-label="Dia do início"
                    data-test="campo-dia-inicio"
                    className={CLASSE_SELECT}
                    value={rascunho.diaInicio}
                    onChange={(e) =>
                      setRascunho({ ...rascunho, diaInicio: Number(e.target.value) })
                    }
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Mês do início"
                    data-test="campo-mes-inicio"
                    className={CLASSE_SELECT + " flex-1"}
                    value={rascunho.mesInicio}
                    onChange={(e) =>
                      setRascunho({ ...rascunho, mesInicio: Number(e.target.value) })
                    }
                  >
                    {MESES.map((m, i) => (
                      <option key={m} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Fim da época</Label>
                <div className="flex gap-2">
                  <select
                    aria-label="Dia do fim"
                    data-test="campo-dia-fim"
                    className={CLASSE_SELECT}
                    value={rascunho.diaFim}
                    onChange={(e) =>
                      setRascunho({ ...rascunho, diaFim: Number(e.target.value) })
                    }
                  >
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Mês do fim"
                    data-test="campo-mes-fim"
                    className={CLASSE_SELECT + " flex-1"}
                    value={rascunho.mesFim}
                    onChange={(e) =>
                      setRascunho({ ...rascunho, mesFim: Number(e.target.value) })
                    }
                  >
                    {MESES.map((m, i) => (
                      <option key={m} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Datas mês-dia: servem todos os anos. Se o fim for antes do início
              (ex.: 15 de Dezembro → 2 de Janeiro), a época vira o ano.
            </p>

            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  data-test="campo-ativa"
                  checked={rascunho.ativa}
                  onChange={(e) =>
                    setRascunho({ ...rascunho, ativa: e.target.checked })
                  }
                  className="size-4 accent-primario"
                />
                Activa (o ambiente entra nas datas)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  data-test="campo-forcar"
                  checked={rascunho.forcar}
                  onChange={(e) =>
                    setRascunho({ ...rascunho, forcar: e.target.checked })
                  }
                  className="size-4 accent-primario"
                />
                Mostrar mesmo fora das datas (forçar, para provar o ambiente)
              </label>
            </div>

            <div className="flex justify-end">
              <Button
                data-test="botao-gravar-epoca"
                onClick={gravarRascunho}
                disabled={aGravar === "form"}
              >
                {aGravar === "form" ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                ) : null}
                Gravar época
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Lista de épocas */}
      {lista && listaVisivel.length === 0 && !sqlFalta && (
        <Card>
          <CardContent className="text-sm text-muted-foreground">
            Ainda não há épocas festivas gravadas. Usa &quot;Nova época&quot; ou
            escolhe um dos predefinidos (feriados de Moçambique) para começar.
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        {listaVisivel.map((e) => {
          const t = TEMAS_EPOCA[e.tema];
          const emVigor = emVigorAgora(e);
          const viraAno = e.inicio > e.fim;
          return (
            <Card key={e.id} data-test={`epoca-card-${e.id}`}>
              <CardContent className="flex flex-wrap items-start gap-3">
                <span
                  aria-hidden
                  className="flex size-10 shrink-0 items-center justify-center rounded-lg text-xl"
                  style={{ background: t.fundo }}
                >
                  {t.emoji}
                </span>

                <div className="min-w-[220px] flex-1 space-y-0.5">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                    {e.nome}
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[0.68rem] font-medium text-secondary-foreground">
                      {t.emoji} {t.label}
                    </span>
                  </p>
                  {e.mensagem && (
                    <p className="text-sm text-muted-foreground">{e.mensagem}</p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {descDe(e.inicio)} → {descDe(e.fim)}
                    {viraAno && " (vira o ano)"}
                  </p>
                </div>

                <div className="flex flex-col items-start gap-1.5">
                  <span
                    data-test={`pill-${e.id}`}
                    className={
                      "rounded-full px-2.5 py-1 text-[0.7rem] font-semibold " +
                      (emVigor
                        ? "bg-sucesso text-sobre-sucesso"
                        : e.ativa
                          ? "bg-info-bg text-info"
                          : "bg-secondary text-secondary-foreground")
                    }
                  >
                    {emVigor
                      ? e.forcar
                        ? "Em vigor (forçada)"
                        : "Em vigor agora"
                      : e.ativa
                        ? "Activa · fora das datas"
                        : "Desligada"}
                  </span>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      data-test={`ativa-${e.id}`}
                      checked={e.ativa}
                      disabled={aGravar === e.id}
                      onChange={(ev) =>
                        gravarCampo(e, { ativa: ev.target.checked })
                      }
                      className="size-3.5 accent-primario"
                    />
                    Activa
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      data-test={`forcar-${e.id}`}
                      checked={e.forcar}
                      disabled={aGravar === e.id}
                      onChange={(ev) =>
                        gravarCampo(e, { forcar: ev.target.checked })
                      }
                      className="size-3.5 accent-primario"
                    />
                    Forçar
                  </label>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    data-test={`editar-${e.id}`}
                    onClick={() => setRascunho(rascunhoDeEpoca(e))}
                  >
                    <Pencil aria-hidden />
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant={apagarId === e.id ? "destructive" : "outline"}
                    data-test={`apagar-${e.id}`}
                    disabled={aGravar === e.id}
                    onClick={() => apagar(e)}
                  >
                    <Trash2 aria-hidden />
                    {apagarId === e.id ? "Confirmar" : "Apagar"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
