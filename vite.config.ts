import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  define: {
    "import.meta.env.VITE_HOSTED_ON_VERCEL": JSON.stringify(
      process.env.VERCEL === "1",
    ),
  },
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "**/.git/**",
        "**/.local/**",
        "**/server/**",
        "**/tests/**",
      ],
    },
  },
});
