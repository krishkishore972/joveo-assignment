import express from "express";

const app = express();
const port = 4000;

app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "api",
  });
});

app.listen(port, () => {
  console.log(`API running at http://localhost:${port}`);
});