import Link from "next/link";
export default function NotFound() {
  return (
    <main className="standalone">
      <h1>Esta página não existe.</h1>
      <p>O endereço pode ter mudado ou ter sido digitado errado. O que você cadastrou não foi afetado.</p>
      <Link className="button primary" href="/">
        Voltar ao início
      </Link>
    </main>
  );
}
