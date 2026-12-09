/**
 * /imprimir/dt-diario?viatura_id=N&ano=AAAA&mes=M
 *
 * A folha fiel do papel "DIARIO DE BORDO - VIATURA LIGEIRA" do DT,
 * já com as viagens do mês escritas: cabeçalho da empresa, barra
 * verde do título, identificação da viatura, instruções do papel,
 * a tabela com as colunas exactas e as linhas vazias para arquivar
 * igual ao original. Wrapper de SERVIDOR (sessão + permissão),
 * igual aos outros papéis.
 */

import { redirect } from "next/navigation";
import { obterSessao, pode } from "@/lib/auth";
import { DiarioImprimir } from "./diario-imprimir";

export const metadata = { title: "DT - Folha do Diário de Bordo" };

export default async function PaginaImprimirDiario({
  searchParams
}: {
  searchParams: Promise<{ viatura_id?: string; ano?: string; mes?: string }>;
}) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login?motivo=sem_sessao");
  if (!pode(sessao, "dt.diario", "ver") && !pode(sessao, "dt", "ver")) redirect("/");

  const { viatura_id, ano, mes } = await searchParams;
  const idLimpo = Number(viatura_id);
  const anoLimpo = /^\d{4}$/.test(ano || "") ? Number(ano) : 0;
  const mesLimpo = Number(mes) >= 1 && Number(mes) <= 12 ? Number(mes) : 0;
  return (
    <DiarioImprimir
      viaturaId={Number.isInteger(idLimpo) && idLimpo > 0 ? idLimpo : 0}
      ano={anoLimpo}
      mes={mesLimpo}
    />
  );
}
