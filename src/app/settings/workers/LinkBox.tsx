/** Shows a worker's new clock link. It is shown once: only a hash of it is kept. */
export function LinkBox({ link, name }: { link: string; name?: string }) {
  return (
    <div role="status" className="ok">
      <p>{name ? `Added ${name}. ` : ""}Text this link to the worker. It is only shown now; make a new one if it is lost.</p>
      <p><code className="secret" data-testid="worker-link">{link}</code></p>
    </div>
  );
}
