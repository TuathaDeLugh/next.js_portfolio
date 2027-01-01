/** How far along the forest is, on one quiet line. Nobody has to wait for it: the page can already be read and used. */
export function Loader({ share, state }: { share: number; state: 'loading' | 'ready' | 'failed' }) {
  if (state === 'ready') return null;
  if (state === 'failed')
    return (
      <p className="loader" data-state="failed" role="status">
        The forest can’t run here, so this is a picture of it.
      </p>
    );
  const percent = Math.round(Math.min(1, Math.max(0, share)) * 100);
  return (
    <div className="loader" data-state="loading" role="progressbar" aria-label="Growing the forest" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      Growing the forest, <span>{percent}%</span>
      <i style={{ scale: `${percent / 100} 1` }} />
    </div>
  );
}
