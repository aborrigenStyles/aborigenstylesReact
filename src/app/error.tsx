"use client";

export default function ErrorPage() {
  return (
    <div className="narrow empty">
      <h1 className="page-title">No se ha podido cargar la página</h1>
      <button type="button" className="button" onClick={() => window.location.reload()}>Volver a intentarlo</button>
    </div>
  );
}
