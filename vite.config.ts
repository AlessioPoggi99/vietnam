import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "**/*.{crt,pem,pdf,PDF,md}",
        "**/itinerary*.json",
        "**/.git/**",
      ],
    },
  },
});
