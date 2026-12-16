"use client";

/**
 * A folha fiel do MCSQ da Cornelder: mesmo desenho do papel
 * (logo, caixa do nº de ordem, barras azuis, colunas bilíngues,
 * linhas numeradas 1-5, 1-5 e 1-8, tabela das avarias e as 4
 * assinaturas), com os dados do MCSQ já escritos. A4 retrato,
 * imprimível com o botão (só aparece no ecrã) ou Ctrl+P.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pedir } from "@/components/oficina/ui-bits";
import {
  MAX_DESC_MCSQ,
  MAX_MATERIAIS_MCSQ,
  MAX_PESSOAL_MCSQ,
  fmtData,
  type AvariaMcsq,
  type DescricaoMcsq,
  type MaterialMcsq,
  type Mcsq,
  type Ordem,
  type PessoalMcsq,
  type TransicaoEstado
} from "@/lib/monitoria";

const AZUL = "#2e75b6";
const AZUL_BARRA = "#8eaadb";

type DadosMcsq = {
  ok: boolean;
  ordem: Ordem;
  mcsq: Mcsq | null;
  descricoes: DescricaoMcsq[];
  pessoal: PessoalMcsq[];
  materiais: MaterialMcsq[];
  avarias: AvariaMcsq[];
  historico: TransicaoEstado[];
};

function CabecaTabela({
  colunas
}: {
  colunas: { nome: string; largura: string }[];
}) {
  return (
    <thead>
      <tr>
        {colunas.map((c) => (
          <th
            key={c.nome}
            className={`border border-black px-1 py-1 text-center text-[9px] font-bold text-white ${c.largura}`}
            style={{ backgroundColor: AZUL }}
          >
            {c.nome}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function Vazias({ quantas, colunas }: { quantas: number; colunas: number }) {
  return (
    <>
      {Array.from({ length: quantas }, (_, i) => (
        <tr key={`vazia-${i}`}>
          {Array.from({ length: colunas }, (_, j) => (
            <td key={j} className="border border-black px-1 py-[7px]" />
          ))}
        </tr>
      ))}
    </>
  );
}

export function McsqImprimir({ ordemId }: { ordemId: number }) {
  const [dados, setDados] = useState<DadosMcsq | null>(null);
  const [falha, setFalha] = useState("");

  useEffect(() => {
    if (!ordemId) return;
    pedir<DadosMcsq>(`/api/monitoria/mcsq?ordem_id=${ordemId}`)
      .then(setDados)
      .catch((e) => setFalha((e as Error).message));
  }, [ordemId]);

  if (!ordemId) {
    return (
      <div className="min-h-screen bg-white p-6 text-black">
        <p>Ordem em falta na ligação (usa /imprimir/monitoria-mcsq?ordem_id=N).</p>
        <Link href="/monitoria/ordens" className="text-[#2e75b6] underline">
          Voltar às Ordens
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-black">
      <style>{`
        @page { size: A4 portrait; margin: 10mm; }
        @media print { body { background: white; } .ecra-apenas { display: none !important; } }
      `}</style>

      <div className="ecra-apenas mb-4 flex items-center justify-between">
        <Button size="sm" variant="outline" asChild>
          <a href={`/monitoria/ordens/${ordemId}`}>Voltar ao MCSQ</a>
        </Button>
        <Button size="sm" onClick={() => window.print()} aria-label="Imprimir folha">
          <Printer className="size-4" aria-hidden /> Imprimir / Guardar PDF
        </Button>
      </div>

      {falha && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
          {falha}
        </p>
      )}
      {!dados && !falha && <p className="p-3 text-sm">A abrir a folha…</p>}

      {dados && (
        <div className="mx-auto w-full max-w-[760px] bg-white" data-folha-fiel>
          {/* Topo: logo + caixa do nº de ordem */}
          <div className="flex items-start justify-between px-1 pt-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logos/cornelder-logo.png" alt="Cornelder de Moçambique, S.A." className="h-14" />
            <div className="flex min-w-32 items-center gap-2 border-2 border-black px-3 py-2">
              <span className="text-[11px] font-bold leading-tight">ORDEM DE SERVIÇO Nº.:</span>
              <span className="inline-block min-w-16 border-b border-black pb-0.5 text-center text-[11px]">
                {dados.ordem.n_obra_cdm || ""}
              </span>
            </div>
          </div>

          <div className="mt-2 h-2.5 w-full" style={{ backgroundColor: AZUL_BARRA }} />

          {/* Cabeçalho: as 5 caixas do papel */}
          <table className="mt-1 w-full border-collapse">
            <CabecaTabela
              colunas={[
                { nome: "Equipamento/ Equipment", largura: "w-[22%]" },
                { nome: "Tipo de Ordem de Serviço/ Work Order Type", largura: "w-[30%]" },
                { nome: "Data de Abertura/ Open Date", largura: "w-[16%]" },
                { nome: "Data de Fecho/Close Date", largura: "w-[16%]" },
                { nome: "Turno/Shift", largura: "w-[16%]" }
              ]}
            />
            <tbody>
              <tr>
                <td className="border border-black px-1 py-1 text-[10px]">
                  {dados.ordem.n_maquina}
                  {dados.ordem.equipamento ? ` - ${dados.ordem.equipamento}` : ""}
                </td>
                <td className="border border-black px-1 py-1 text-center text-[10px]">
                  {dados.ordem.tipo_os === "corretiva" ? "corretiva" : "preventiva"}
                </td>
                <td className="border border-black px-1 py-1 text-center text-[10px]">
                  {fmtData(dados.ordem.data_abertura)}
                </td>
                <td className="border border-black px-1 py-1 text-center text-[10px]">
                  {fmtData(dados.ordem.data_fecho)}
                </td>
                <td className="border border-black px-1 py-1 text-center text-[10px]">
                  {dados.ordem.turno}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Descrição da Ordem de Serviço (linhas 1-5, com rúbrica) */}
          <table className="mt-3 w-full border-collapse">
            <CabecaTabela
              colunas={[
                { nome: "Sequência", largura: "w-[10%]" },
                { nome: "Descrição da Ordem de Serviço/Work Order Description", largura: "w-[72%]" },
                { nome: "Rúbrica/Rubric", largura: "w-[18%]" }
              ]}
            />
            <tbody>
              {dados.descricoes.map((l, i) => (
                <tr key={l.id}>
                  <td className="border border-black px-1 py-1 text-center text-[10px]">{i + 1}</td>
                  <td className="border border-black px-1 py-1 text-[10px]">{l.descricao}</td>
                  <td className="border border-black px-1 py-1 text-center text-[10px]">{l.rubrica || ""}</td>
                </tr>
              ))}
              <Vazias quantas={Math.max(0, MAX_DESC_MCSQ - dados.descricoes.length)} colunas={3} />
            </tbody>
          </table>

          {/* Tempos estimados (as duas caixas do papel) */}
          <div className="mt-3 grid grid-cols-2 gap-3">
            {[
              ["Tempo Estimado de Diagnóstico:", dados.ordem.tempo_diag_horas],
              ["Tempo Estimado de Reparo:", dados.ordem.tempo_reparo_horas]
            ].map(([label, valor]) => (
              <div key={String(label)} className="flex border border-black">
                <div
                  className="flex-1 px-2 py-1.5 text-[10px] font-bold text-white"
                  style={{ backgroundColor: AZUL }}
                >
                  {String(label)}
                </div>
                <div className="flex w-14 items-center justify-center border-l border-black text-[10px]">
                  {valor == null || valor === "" ? "" : `${valor} h`}
                </div>
              </div>
            ))}
          </div>

          {/* Diário de Pessoal (linhas 1-5) */}
          <p className="mt-3 text-center text-[11px] font-bold">Diário de Pessoal/Personal Diary</p>
          <table className="mt-1 w-full border-collapse">
            <CabecaTabela
              colunas={[
                { nome: "Sequência", largura: "w-[10%]" },
                { nome: "Nome/ Name", largura: "w-[52%]" },
                { nome: "Caracha", largura: "w-[16%]" },
                { nome: "Empresa/Company", largura: "w-[22%]" }
              ]}
            />
            <tbody>
              {dados.pessoal.map((l, i) => (
                <tr key={l.id}>
                  <td className="border border-black px-1 py-1 text-center text-[10px]">{i + 1}</td>
                  <td className="border border-black px-1 py-1 text-[10px]">{l.nome}</td>
                  <td className="border border-black px-1 py-1 text-center text-[10px]">{l.caracha || ""}</td>
                  <td className="border border-black px-1 py-1 text-[10px]">{l.empresa || ""}</td>
                </tr>
              ))}
              <Vazias quantas={Math.max(0, MAX_PESSOAL_MCSQ - dados.pessoal.length)} colunas={4} />
            </tbody>
          </table>

          {/* Diário de Materiais (linhas 1-8) */}
          <p className="mt-3 text-center text-[11px] font-bold">Diário de Materiais/Daily Materials</p>
          <table className="mt-1 w-full border-collapse">
            <CabecaTabela
              colunas={[
                { nome: "Sequência", largura: "w-[8%]" },
                { nome: "Data/Date", largura: "w-[12%]" },
                { nome: "Cod./ Code", largura: "w-[14%]" },
                { nome: "Descrição/Description", largura: "w-[40%]" },
                { nome: "Qty", largura: "w-[8%]" },
                { nome: "Rúbrica/Rubric", largura: "w-[18%]" }
              ]}
            />
            <tbody>
              {dados.materiais.map((l, i) => (
                <tr key={l.id}>
                  <td className="border border-black px-1 py-1 text-center text-[10px]">{i + 1}</td>
                  <td className="border border-black px-1 py-1 text-center text-[10px]">{fmtData(l.data)}</td>
                  <td className="border border-black px-1 py-1 text-[10px]">{l.codigo || ""}</td>
                  <td className="border border-black px-1 py-1 text-[10px]">{l.descricao}</td>
                  <td className="border border-black px-1 py-1 text-center text-[10px]">
                    {l.quantidade ?? ""}
                  </td>
                  <td className="border border-black px-1 py-1 text-center text-[10px]">{l.rubrica || ""}</td>
                </tr>
              ))}
              <Vazias quantas={Math.max(0, MAX_MATERIAIS_MCSQ - dados.materiais.length)} colunas={6} />
            </tbody>
          </table>

          {/* Tabela de MCSQ das Avarias (o bloco grande do papel) */}
          <p className="mt-3 text-center text-[11px] font-bold">
            TABELA DE MCSQ DAS AVARIAS / MCSQ TABLE OF FAULTS
          </p>
          <table className="mt-1 w-full border-collapse">
            <CabecaTabela
              colunas={[
                { nome: "MOTIVO/REASON", largura: "w-[28%]" },
                { nome: "CAUSA/CAUSE", largura: "w-[24%]" },
                { nome: "SOLUÇÃO/REMEDY", largura: "w-[24%]" },
                { nome: "CONSEQUÊNCIA/CONSEQUENCE", largura: "w-[24%]" }
              ]}
            />
            <tbody>
              {dados.avarias.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-pre-line border border-black px-1 py-6 align-top text-[10px]">{l.motivo}</td>
                  <td className="whitespace-pre-line border border-black px-1 py-6 align-top text-[10px]">{l.causa || ""}</td>
                  <td className="whitespace-pre-line border border-black px-1 py-6 align-top text-[10px]">{l.solucao || ""}</td>
                  <td className="whitespace-pre-line border border-black px-1 py-6 align-top text-[10px]">{l.consequencia || ""}</td>
                </tr>
              ))}
              {dados.avarias.length === 0 && (
                <tr>
                  <td className="h-44 border border-black" colSpan={4} />
                </tr>
              )}
            </tbody>
          </table>

          {/* As 4 assinaturas do papel */}
          <div className="mt-8 grid grid-cols-4 gap-6 px-2">
            {[
              "Responsável da Actividade",
              "Técnico de Mant. CDM",
              "Superintendente de Mant. CDM",
              "Chefe de Manut. CDM"
            ].map((quem) => (
              <div key={quem} className="text-center">
                <p className="text-[10px] font-bold">{quem}</p>
                <div className="mt-10 border-b border-black" />
              </div>
            ))}
          </div>

          <p className="mt-4 text-center text-[8px] text-gray-500">
            Cornelder de Moçambique, S.A. - formulário MCSQ preenchido no Portal Danmo (Monitoria
            CdM) - ordem interna #{dados.ordem.id} - impresso a {fmtData(new Date().toISOString().slice(0, 10))}
          </p>
        </div>
      )}
    </div>
  );
}
