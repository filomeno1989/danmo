"use client";

/**
 * A folha fiel: mesmo desenho do papel (barra verde, colunas, linhas
 * vazias), com as viagens do mês já escritas. A4 paisagem, imprimível
 * com o botão (só aparece no ecrã) ou Ctrl+P - e sem nada da
 * aplicação por cima, como os outros papéis.
 */

import { useEffect, useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pedir } from "@/components/oficina/ui-bits";
import { MESES_PT, fmtData, fmtKm, linhasFiel, type ViagemComViatura, type Viatura } from "@/lib/dt";

const MIN_LINHAS = 18; // o papel tem ~18 linhas; a folha nunca sai mais curta

const VERDE = "#7bb843";

type DadosDiario = { ok: boolean; viaturas: Viatura[]; viagens: ViagemComViatura[] };

function Celula({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={`border border-black px-1 py-[2px] text-[10px] ${className || ""}`}>{children}</td>;
}

export function DiarioImprimir({ viaturaId, ano, mes }: { viaturaId: number; ano: number; mes: number }) {
  const [dados, setDados] = useState<DadosDiario | null>(null);
  const [falha, setFalha] = useState("");

  useEffect(() => {
    if (!viaturaId || !ano || !mes) return;
    pedir<DadosDiario>(`/api/dt/diario?ano=${ano}&mes=${mes}&viatura_id=${viaturaId}`)
      .then(setDados)
      .catch((e) => setFalha((e as Error).message));
  }, [viaturaId, ano, mes]);

  const viatura = useMemo(
    () => dados?.viaturas.find((v) => v.id === viaturaId) || null,
    [dados, viaturaId]
  );
  const viagens = useMemo(() => (dados ? linhasFiel(dados.viagens) : []), [dados]);

  const condutores = useMemo(
    () => [...new Set(viagens.map((v) => String(v.condutor || "").trim()).filter(Boolean))],
    [viagens]
  );
  const nomeCondutores = condutores.length
    ? condutores.join(", ")
    : viatura?.condutor_habitual || "";

  const vazias = Math.max(0, MIN_LINHAS - viagens.length);

  return (
    <div className="min-h-screen bg-white text-black">
      <style>{`
        @page { size: A4 landscape; margin: 10mm; }
        @media print { body { background: white; } .ecra-apenas { display: none !important; } }
      `}</style>

      <div className="ecra-apenas mb-4 flex items-center justify-between">
        <Button size="sm" variant="outline" asChild>
          <a href="/dt/diario">Voltar ao Diário</a>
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
        <div className="mx-auto w-full max-w-[1200px] bg-white" data-folha-fiel>
          <div className="flex justify-center py-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logos/DANMO.png" alt="DANMO Service System, Lda" className="h-12" />
          </div>

          <div
            className="mt-1 border border-black py-1 text-center text-[13px] font-bold text-white"
            style={{ backgroundColor: VERDE }}
          >
            DIARIO DE BORDO - VIATURA LIGEIRA
          </div>

          <div className="grid grid-cols-2 gap-x-6 px-1 py-2 text-[11px]">
            <div>
              <p className="font-bold">Identificação da Viatura</p>
              <ul className="ml-3 list-disc">
                <li>
                  <b>Marca/Modelo:</b> {viatura?.marca_modelo || "-"}
                </li>
                <li>
                  <b>Matrícula:</b> {viatura?.matricula || "-"}
                </li>
                <li>
                  <b>Condutor Habitual:</b> {viatura?.condutor_habitual || "-"}
                </li>
              </ul>
            </div>
            <div>
              <p className="font-bold">Intruções de preenchimento</p>
              <ul className="ml-3 list-disc">
                <li>
                  <b>Data:</b> Dia da utilização da viatura
                </li>
                <li>
                  <b>Hora de saída/chegada:</b> Horário efectivo do ínicio e fim do percurso
                </li>
                <li>
                  <b>Origem/Destino:</b> Local de inicio e fim de percurso
                </li>
                <li>
                  <b>Km inicial/final:</b> Valores exactos do odómetro no inicio e fim do trajecto
                </li>
                <li>
                  <b>Valor abastecimento:</b> Inserção de litros abastecidos e o valor em Mtn
                </li>
              </ul>
            </div>
          </div>

          <p className="border border-black bg-white px-1 py-[2px] text-[12px] font-bold">
            NOME DO CONDUTOR: {nomeCondutores}
          </p>

          <table className="w-full border-collapse">
            <thead>
              <tr>
                {[
                  ["Data Saída", "w-[7%]"],
                  ["HORA DE SAIDA", "w-[8%]"],
                  ["KM DE SAIDA", "w-[7%]"],
                  ["OBJETIVO DE SAIDA", "w-[28%]"],
                  ["LOCAL DE SAIDA", "w-[9%]"],
                  ["HR DE CHEGADA", "w-[8%]"],
                  ["LOCAL DE CHEGADA", "w-[9%]"],
                  ["KM DE CHEGADA", "w-[7%]"],
                  ["Km Final", "w-[6%]"],
                  ["Valor Abastecimento (Litros-Valor)", "w-[11%]"]
                ].map(([nome, largura]) => (
                  <th
                    key={nome}
                    className={`border border-black px-1 py-[2px] text-center text-[9px] font-bold text-white ${largura}`}
                    style={{ backgroundColor: VERDE }}
                  >
                    {nome}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {viagens.map((v) => {
                const litros = Number(v.litros);
                const valor = Number(v.valor_abastecimento);
                const abast = Number.isFinite(litros) && litros > 0 ? `${fmtKm(litros)} l` : "";
                const preco = Number.isFinite(valor) && valor > 0 ? `${fmtKm(valor)} MTn` : "";
                return (
                  <tr key={v.id}>
                    <Celula>{fmtData(v.data)}</Celula>
                    <Celula className="text-center">{String(v.hora_saida || "")}</Celula>
                    <Celula className="text-right tabular-nums">
                      {v.km_saida !== null && v.km_saida !== undefined ? fmtKm(Number(v.km_saida)) : ""}
                    </Celula>
                    <Celula>{String(v.objetivo || "")}</Celula>
                    <Celula>{String(v.local_saida || "")}</Celula>
                    <Celula className="text-center">{String(v.hora_chegada || "")}</Celula>
                    <Celula>{String(v.local_chegada || "")}</Celula>
                    <Celula className="text-right tabular-nums">
                      {v.km_chegada !== null && v.km_chegada !== undefined ? fmtKm(Number(v.km_chegada)) : ""}
                    </Celula>
                    <Celula className="text-right tabular-nums">
                      {v.km_chegada !== null && v.km_chegada !== undefined ? fmtKm(Number(v.km_chegada)) : ""}
                    </Celula>
                    <Celula className="text-center">
                      {[abast, preco].filter(Boolean).join(" - ")}
                    </Celula>
                  </tr>
                );
              })}
              {Array.from({ length: vazias }, (_, i) => (
                <tr key={`vazia-${i}`}>
                  {Array.from({ length: 10 }, (_, j) => (
                    <td key={j} className="border border-black py-[6px]" />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          <p className="mt-2 text-center text-[9px] text-gray-500">
            DANMO Service System, Lda - {MESES_PT[mes - 1]} de {ano} - folha impressa do Portal
            Danmo (Departamento Técnico)
          </p>
        </div>
      )}
    </div>
  );
}
