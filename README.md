# GrowEasy AI CSV Importer

An AI-powered CSV importer that accepts messy lead CSV files, previews them in the browser, and converts them into GrowEasy CRM records after confirmation.

## Features

- Attractive responsive Next.js dashboard UI
- Drag and drop CSV upload
- Client-side CSV preview before AI processing
- Sticky-header responsive tables with horizontal and vertical scrolling
- Node.js + Express backend
- SQLite import history with imported and skipped records
- Batch AI extraction with OpenAI or Gemini support
- Local fallback extractor when no AI key is configured
- Skips invalid rows that do not contain email or mobile number
- Docker setup included

## Tech Stack

- Frontend: Next.js, React, TypeScript, PapaParse
- Backend: Node.js, Express, SQLite
- AI: OpenAI, Gemini, or fallback heuristic mapper

## Project Structure

```txt
backend/
  src/
    aiExtractor.js
    config.js
    csvParser.js
    db.js
    models.js
    server.js
  package.json
frontend/
  src/app/
  src/lib/
  src/types/
```

## Local Setup

### 1. Backend

```bash
cd backend
copy .env.example .env
npm install
npm run dev
```

Backend runs at `http://localhost:8000`.

### 2. Frontend

```bash
cd frontend
npm install
copy .env.example .env.local
npm run dev
```

Frontend runs at `http://localhost:3000`.

## AI Configuration

For local demo without paid API keys:

```env
AI_PROVIDER=fallback
```

For OpenAI:

```env
AI_PROVIDER=openai
OPENAI_API_KEY=your_key_here
OPENAI_MODEL=gpt-4o-mini
```

For Gemini:

```env
AI_PROVIDER=gemini
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-1.5-flash
```

## API

### `POST /api/imports`

Accepts a CSV file as multipart form data.

Response:

```json
{
  "import_id": 1,
  "filename": "leads.csv",
  "total_rows": 100,
  "total_imported": 92,
  "total_skipped": 8,
  "records": [],
  "skipped": []
}
```

## CRM Fields

The backend extracts these fields:

```txt
created_at, name, email, country_code, mobile_without_country_code,
company, city, state, country, lead_owner, crm_status, crm_note,
data_source, possession_time, description
```

Allowed CRM status values:

```txt
GOOD_LEAD_FOLLOW_UP
DID_NOT_CONNECT
BAD_LEAD
SALE_DONE
```

Allowed data source values:

```txt
leads_on_demand
meridian_tower
eden_park
varah_swamy
sarjapur_plots
```

## Docker

```bash
copy backend\.env.example backend\.env
docker compose up --build
```

## Deployment Notes

- Frontend can be deployed to Vercel.
- Backend can be deployed to Render, Railway, or Fly.io.
- SQLite needs persistent disk on the backend host.
- Set `NEXT_PUBLIC_API_URL` on the frontend deployment to the hosted backend URL.

## Submission Checklist

- Hosted application URL
- Public GitHub repository URL
- README with setup instructions
- Position applied for: Software Developer Intern or Software Developer Full-Time
