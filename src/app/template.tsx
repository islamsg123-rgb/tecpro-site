/** Ao trocar de página, o conteúdo novo aparece suavemente no lugar da tela de carregamento. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="entrar-suave">{children}</div>;
}
