import cors from "cors";
import express from "express";
import multer from "multer";
import { extractRecords, fallbackExtract } from "./aiExtractor.js";
import { config } from "./config.js";
import { parseCsv } from "./csvParser.js";
import { initDb, saveImport } from "./db.js";

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

app.use(
  cors({
    origin: config.corsOrigins,
    credentials: true,
  }),
);
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: config.appName });
});

app.post("/api/imports", upload.single("file"), async (req, res, next) => {
  try {
    const file = req.file;
    console.info(`[API] Import requested filename=${file?.originalname || "missing"}`);

    if (!file) {
      return res.status(400).json({ detail: "Please upload a CSV file" });
    }
    if (!file.originalname.toLowerCase().endsWith(".csv")) {
      return res.status(400).json({ detail: "Please upload a valid .csv file" });
    }
    if (!file.buffer.length) {
      return res.status(400).json({ detail: "Uploaded CSV is empty" });
    }

    const rows = parseCsv(file.buffer);
    if (!rows.length) {
      return res.status(400).json({ detail: "CSV has no data rows" });
    }

    console.info(`[API] CSV parsed filename=${file.originalname} rows=${rows.length}`);
    const allRecords = [];
    const allSkipped = [];

    for (let start = 0; start < rows.length; start += config.batchSize) {
      const batch = rows.slice(start, start + config.batchSize);
      const batchNumber = Math.floor(start / config.batchSize) + 1;
      console.info(`[API] Processing batch=${batchNumber} rows=${batch.length}`);

      try {
        const { records, skipped } = await extractRecords(config, batch);
        allRecords.push(...records);
        allSkipped.push(...skipped);
      } catch (error) {
        console.error(`[AI] Provider failed for batch=${batchNumber}. Using fallback.`, error);
        const { records, skipped } = fallbackExtract(batch);
        console.info(`[AI] Fallback success batch=${batchNumber} records=${records.length} skipped=${skipped.length}`);
        allRecords.push(...records);
        allSkipped.push(...skipped);
      }
    }

    const importId = await saveImport(config.databasePath, {
      filename: file.originalname,
      totalRows: rows.length,
      records: allRecords,
      skipped: allSkipped,
    });

    console.info(
      `[API] Import saved import_id=${importId} total_rows=${rows.length} imported=${allRecords.length} skipped=${allSkipped.length}`,
    );

    return res.json({
      import_id: importId,
      filename: file.originalname,
      total_rows: rows.length,
      total_imported: allRecords.length,
      total_skipped: allSkipped.length,
      records: allRecords,
      skipped: allSkipped,
    });
  } catch (error) {
    return next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error("[API] Unhandled error", error);
  res.status(500).json({ detail: error.message || "Internal server error" });
});

await initDb(config.databasePath);
console.info(
  `[API] Startup complete provider=${config.aiProvider} batch_size=${config.batchSize} db=${config.databasePath}`,
);

app.listen(config.port, () => {
  console.info(`[API] Express server running on http://localhost:${config.port}`);
});
