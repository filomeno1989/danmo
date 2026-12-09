/**
 * Departamento Técnico - Viaturas (a gestão das viaturas ligeiras).
 *
 * Servidor: sessão + permissão "ver" na página dt.viaturas.
 */

import { redirect } from "next/navigation";
import { obterSessao, pode } from "@/lib/auth";
import { SemAcesso } from "@/components/sem-acesso";
import { ViaturasClient } from "./viaturas-client";

export const metadata = { title: "DT - Viaturas | Portal Danmo" };

export default async function PaginaViaturas() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login?motivo=sem_sessao");
  if (!pode(sessao, "dt.viaturas", "ver")) return <SemAcesso pagina="dt.viaturas" />;

  return (
    <ViaturasClient
      podeMexer={pode(sessao, "dt.viaturas", "mexer")}
      podeApagar={pode(sessao, "dt.viaturas", "apagar")}
    />
  );
}
