"use client";

import { Toaster } from "react-hot-toast";

export default function Toasts() {
  return (
    <Toaster
      position="bottom-center"
      toastOptions={{
        duration: 4000,
        style: {
          background: "#0D2149",
          color: "#fff",
          borderRadius: 0,
          padding: "0.75rem 1rem",
          maxWidth: "28rem",
        },
        success: { iconTheme: { primary: "#FFC91F", secondary: "#0D2149" } },
        // Failures need time to be read
        error: {
          duration: 12000,
          iconTheme: { primary: "#CF2233", secondary: "#fff" },
        },
      }}
    />
  );
}
