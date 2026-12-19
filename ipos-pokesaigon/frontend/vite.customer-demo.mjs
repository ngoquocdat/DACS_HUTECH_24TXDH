import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
const local = path => fileURLToPath(new URL(path, import.meta.url));
export default defineConfig(({ command, isPreview }) => {
  if (command !== "serve" || isPreview) throw Error("Local customer demo only");
  return {
    envDir: local("./customer-demo"),
    server: {
      host: "localhost", port: 5174, strictPort: true, open: "/login/customer",
      fs: { allow: [local("./"), local("../backend/src/constants"), local("../backend/src/validators")] }
    },
    resolve: { alias: [
      { find: "../components/Nav", replacement: local("./customer-demo/Nav.jsx") },
      { find: "../auth/cognito", replacement: local("./customer-demo/session.js") },
      { find: "../services/orderApi", replacement: local("./customer-demo/orders.js") }
    ] },
    plugins: [react(), {
      name: "local-customer-entry",
      transformIndexHtml: { order: "pre", handler(html) {
        return html.replace("/src/main.tsx", "/customer-demo/main.jsx");
      }}
    }]
  };
});
