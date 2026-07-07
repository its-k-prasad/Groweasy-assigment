import { CRM_FIELDS, CRM_STATUSES, DATA_SOURCES } from "./models.js";

const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/gi;
const PHONE_RE = /(?:\+?\d[\d\s().-]{7,}\d)/g;

const SYSTEM_PROMPT = `
You are an expert CRM data extraction engine for GrowEasy.
Convert messy CSV records into GrowEasy CRM JSON.

Return strict JSON only:
{
  "records": [CRM records],
  "skipped": [{"source_row_index": number, "reason": string}]
}

Rules:
- Extract these fields only: created_at, name, email, country_code, mobile_without_country_code, company, city, state, country, lead_owner, crm_status, crm_note, data_source, possession_time, description.
- Include source_row_index from input in every record.
- crm_status must be one of GOOD_LEAD_FOLLOW_UP, DID_NOT_CONNECT, BAD_LEAD, SALE_DONE. If unclear, use GOOD_LEAD_FOLLOW_UP.
- data_source must be one of leads_on_demand, meridian_tower, eden_park, varah_swamy, sarjapur_plots. If not confident, blank.
- created_at must be parseable by JavaScript new Date(created_at). Blank is allowed.
- If multiple emails exist, first goes in email and the remaining go into crm_note.
- If multiple phones exist, first goes in mobile_without_country_code and the remaining go into crm_note.
- If a row has neither email nor mobile number, skip it.
- Avoid raw newline characters inside values. Use spaces or escaped \\n.
`;

function clean(value) {
  return String(value || "").replace(/\r|\n/g, " ").trim();
}

function allText(row) {
  return Object.entries(row)
    .filter(([key]) => !key.startsWith("_"))
    .map(([, value]) => clean(value))
    .join(" ");
}

function firstByKeys(row, keywords) {
  for (const [key, value] of Object.entries(row)) {
    const lowered = key.toLowerCase().replaceAll("_", " ");
    if (keywords.some((keyword) => lowered.includes(keyword))) {
      const cleaned = clean(value);
      if (cleaned) return cleaned;
    }
  }
  return "";
}

function extractEmails(text) {
  const emails = [];
  const seen = new Set();
  for (const match of text.matchAll(EMAIL_RE)) {
    const email = match[0].toLowerCase();
    if (!seen.has(email)) {
      seen.add(email);
      emails.push(email);
    }
  }
  return emails;
}

function extractPhones(text) {
  const phones = [];
  const seen = new Set();
  for (const match of text.matchAll(PHONE_RE)) {
    let compact = match[0].replace(/\D/g, "");
    if (compact.length < 8) continue;
    if (compact.startsWith("91") && compact.length > 10) compact = compact.slice(2);
    compact = compact.length >= 10 ? compact.slice(-10) : compact;
    if (!seen.has(compact)) {
      seen.add(compact);
      phones.push(compact);
    }
  }
  return phones;
}

function normalizeStatus(value) {
  const text = value.toLowerCase();
  if (["sale", "closed", "won", "deal done", "converted"].some((token) => text.includes(token))) return "SALE_DONE";
  if (["bad", "not interested", "junk", "invalid"].some((token) => text.includes(token))) return "BAD_LEAD";
  if (["did not", "no answer", "not connect", "busy"].some((token) => text.includes(token))) return "DID_NOT_CONNECT";
  return "GOOD_LEAD_FOLLOW_UP";
}

function normalizeSource(value) {
  const text = value.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  for (const source of DATA_SOURCES) {
    if (text.includes(source) || text.replaceAll("_", "").includes(source.replaceAll("_", ""))) return source;
  }
  return "";
}

function normalizeDate(value) {
  const cleaned = clean(value);
  if (!cleaned) return "";
  const date = new Date(cleaned);
  return Number.isNaN(date.getTime()) ? cleaned : date.toISOString();
}

function rawWithoutMeta(row) {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !key.startsWith("_")));
}

export function fallbackExtract(rows) {
  const records = [];
  const skipped = [];

  for (const row of rows) {
    const text = allText(row);
    const emails = extractEmails(text);
    const phones = extractPhones(text);
    const sourceRowIndex = Number(row._source_row_index || 0);

    if (!emails.length && !phones.length) {
      skipped.push({
        source_row_index: sourceRowIndex,
        reason: "No email or mobile number found",
        raw: rawWithoutMeta(row),
      });
      continue;
    }

    const noteParts = [];
    if (emails.length > 1) noteParts.push(`Additional emails: ${emails.slice(1).join(", ")}`);
    if (phones.length > 1) noteParts.push(`Additional mobiles: ${phones.slice(1).join(", ")}`);

    const remarks = firstByKeys(row, ["remark", "note", "comment", "feedback"]);
    if (remarks) noteParts.push(remarks);

    records.push({
      source_row_index: sourceRowIndex,
      created_at: normalizeDate(firstByKeys(row, ["created", "date", "time", "submitted"])),
      name: firstByKeys(row, ["name", "full name", "customer", "client", "lead"]),
      email: emails[0] || "",
      country_code: firstByKeys(row, ["country code", "dial code"]) || (phones.length ? "+91" : ""),
      mobile_without_country_code: phones[0] || "",
      company: firstByKeys(row, ["company", "organization", "business"]),
      city: firstByKeys(row, ["city", "location"]),
      state: firstByKeys(row, ["state", "province"]),
      country: firstByKeys(row, ["country"]),
      lead_owner: firstByKeys(row, ["owner", "assigned", "agent", "salesperson"]),
      crm_status: normalizeStatus(`${firstByKeys(row, ["status", "stage", "quality"])} ${remarks}`),
      crm_note: noteParts.join(" | "),
      data_source: normalizeSource(firstByKeys(row, ["source", "campaign", "project"])),
      possession_time: firstByKeys(row, ["possession"]),
      description: firstByKeys(row, ["description", "requirement", "message"]),
    });
  }

  return { records, skipped };
}

function parseJsonPayload(text) {
  let content = clean(text);
  if (content.startsWith("```")) {
    content = content.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  }
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");
  if (start >= 0 && end >= start) content = content.slice(start, end + 1);
  return JSON.parse(content);
}

function validateAiPayload(payload, rows) {
  const rowMap = new Map(rows.map((row) => [Number(row._source_row_index || 0), row]));
  const records = [];
  const skipped = [];

  for (const item of payload.records || []) {
    const sourceRowIndex = Number(item.source_row_index || 0);
    const data = Object.fromEntries(CRM_FIELDS.map((field) => [field, clean(item[field])]));
    const sourceText = `${allText(rowMap.get(sourceRowIndex) || {})} ${Object.values(data).join(" ")}`;
    const emails = extractEmails(sourceText);
    const phones = extractPhones(sourceText);

    data.email ||= emails[0] || "";
    data.mobile_without_country_code ||= phones[0] || "";
    data.crm_status = CRM_STATUSES.has(data.crm_status) ? data.crm_status : "GOOD_LEAD_FOLLOW_UP";
    data.data_source = DATA_SOURCES.has(data.data_source) ? data.data_source : "";

    if (!data.email && !data.mobile_without_country_code) {
      skipped.push({
        source_row_index: sourceRowIndex,
        reason: "No email or mobile number found after AI extraction",
        raw: rawWithoutMeta(rowMap.get(sourceRowIndex) || {}),
      });
      continue;
    }

    records.push({ source_row_index: sourceRowIndex, ...data });
  }

  for (const item of payload.skipped || []) {
    const sourceRowIndex = Number(item.source_row_index || 0);
    skipped.push({
      source_row_index: sourceRowIndex,
      reason: clean(item.reason) || "Skipped by AI",
      raw: rawWithoutMeta(rowMap.get(sourceRowIndex) || {}),
    });
  }

  return { records, skipped };
}

async function extractWithOpenAi(config, rows) {
  if (!config.openaiApiKey) throw new Error("OPENAI_API_KEY is not configured");
  console.info(`[AI] Calling OpenAI model=${config.openaiModel} rows=${rows.length}`);

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.openaiApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.openaiModel,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify(rows) },
      ],
      temperature: 0.1,
    }),
  });

  if (!response.ok) throw new Error(`OpenAI failed: ${response.status} ${await response.text()}`);
  const payload = await response.json();
  const result = validateAiPayload(parseJsonPayload(payload.choices[0].message.content), rows);
  console.info(`[AI] OpenAI success records=${result.records.length} skipped=${result.skipped.length}`);
  return result;
}

async function extractWithGemini(config, rows) {
  if (!config.geminiApiKey) throw new Error("GEMINI_API_KEY is not configured");
  console.info(`[AI] Calling Gemini model=${config.geminiModel} rows=${rows.length}`);

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent?key=${config.geminiApiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: `${SYSTEM_PROMPT}\n\nCSV rows:\n${JSON.stringify(rows)}` }],
          },
        ],
        generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
      }),
    },
  );

  if (!response.ok) throw new Error(`Gemini failed: ${response.status} ${await response.text()}`);
  const payload = await response.json();
  const content = payload.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
  const result = validateAiPayload(parseJsonPayload(content), rows);
  console.info(`[AI] Gemini success records=${result.records.length} skipped=${result.skipped.length}`);
  return result;
}

export async function extractRecords(config, rows) {
  console.info(`[AI] Selected provider=${config.aiProvider} batch_rows=${rows.length}`);
  if (config.aiProvider === "openai") return extractWithOpenAi(config, rows);
  if (config.aiProvider === "gemini") return extractWithGemini(config, rows);
  console.info(`[AI] Using fallback extractor records_input=${rows.length}`);
  return fallbackExtract(rows);
}
