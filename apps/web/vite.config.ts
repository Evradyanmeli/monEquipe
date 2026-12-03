import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Même valeur que PORT_SERVEUR_DEFAUT dans @monequipe/commun : la config Vite est
// chargée par Node sans transpilation des paquets du monorepo, on ne peut pas l'importer ici.
const portServeur = Number(process.env.MONEQUIPE_PORT ?? 4310);

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 4311,
    proxy: {
      "/api": `http://127.0.0.1:${portServeur}`,
    },
  },
});
