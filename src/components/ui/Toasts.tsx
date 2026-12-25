"use client";

import { Toaster } from "react-hot-toast";

export default function Toasts() {
  return (
    <Toaster
      position="bottom-center"
      toastOptions={{
        duration: 4000,
        style: {
          background: "#14201B",
          color: "#fff",
          borderRadius: 4,
          padding: "0.75rem 1rem",
          maxWidth: "28rem",
        },
        success: { iconTheme: { primary: "#92D3B7", secondary: "#14201B" } },
        // Failures need time to be read
        error: {
          duration: 12000,
          iconTheme: { primary: "#E0524A", secondary: "#fff" },
        },
      }}
    />
  );
}
