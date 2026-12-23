"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="standalone">
      <h1>Houve um problema ao abrir esta página.</h1>
      <p>
        O que você já salvou continua guardado. Confira sua internet e tente de
        novo.
      </p>
      <button className="primary" onClick={reset}>
        Tentar novamente
      </button>
    </main>
  );
}
