interface MessageSentProps {
  email: string;
  onWriteAnother: () => void;
}

export default function MessageSent({
  email,
  onWriteAnother,
}: MessageSentProps) {
  return (
    <div>
      <svg
        viewBox="0 0 56 56"
        aria-hidden
        className="mb-6 size-14 fill-none stroke-action"
      >
        <circle cx="28" cy="28" r="26.5" strokeWidth="3" />
        <path
          d="M17 29l8 8 15-17"
          strokeWidth="4"
          pathLength="1"
          className="tick"
        />
      </svg>
      <h2 tabIndex={-1} className="heading text-title outline-none">
        Message sent
      </h2>
      <p className="mt-4 max-w-text text-lead">
        I will reply to <span className="break-words font-medium">{email}</span>
        .
      </p>
      <p className="mt-3 max-w-text text-soft">
        If that address has a mistake in it, send another message with the right
        one.
      </p>
      <button
        type="button"
        onClick={onWriteAnother}
        className="btn btn-secondary mt-8"
      >
        Send another message
      </button>
    </div>
  );
}
