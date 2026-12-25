import WavingFlag from "@/components/flags/WavingFlag";

interface MessageSentProps {
  email: string;
  onWriteAnother: () => void;
}

export default function MessageSent({
  email,
  onWriteAnother,
}: MessageSentProps) {
  return (
    <div className="wrap grid items-center gap-12 py-20 lg:grid-cols-2 lg:gap-0 lg:py-32">
      <div className="flex max-w-60 sm:max-w-sm lg:max-w-md">
        {/* The flagpole */}
        <span className="w-1.5 shrink-0 bg-ink" />
        <WavingFlag
          letter="C"
          wind="gust"
          className="mb-16 mt-3 aspect-[4/3] w-full lg:mb-40"
        />
      </div>
      <div className="lg:pl-12">
        <h2 tabIndex={-1} className="hull text-title outline-none">
          Message sent
        </h2>
        <p className="mt-5 max-w-text text-lead">
          The flag is C, which means “Yes”: your message has reached me.
        </p>
        <p className="mt-4 max-w-text text-soft">
          I will reply to{" "}
          <span className="break-words font-medium text-ink">{email}</span>. If
          that address has a mistake in it, send another message with the right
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
    </div>
  );
}
