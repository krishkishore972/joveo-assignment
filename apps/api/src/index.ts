import { app } from "./app.js";
import { readServerConfig } from "./config.js";

const { port } = readServerConfig();

app.listen(port, () => {
  console.log(`API running at http://localhost:${port}`);
});
