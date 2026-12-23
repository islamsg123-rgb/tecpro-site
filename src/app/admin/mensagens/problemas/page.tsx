import { redirect } from "next/navigation";

/** Os problemas relatados voltaram para a lista única de Suporte; o endereço continua valendo para links salvos. */
export default function Problemas() {
  redirect("/admin/mensagens");
}
