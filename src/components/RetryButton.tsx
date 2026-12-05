"use client";

export function RetryButton() {
  return <button className="btn" onClick={() => location.reload()}>Reintentar</button>;
}
