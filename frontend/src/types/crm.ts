export type CRMRecord = {
  source_row_index: number;
  created_at: string;
  name: string;
  email: string;
  country_code: string;
  mobile_without_country_code: string;
  company: string;
  city: string;
  state: string;
  country: string;
  lead_owner: string;
  crm_status: string;
  crm_note: string;
  data_source: string;
  possession_time: string;
  description: string;
};

export type SkippedRecord = {
  source_row_index: number;
  reason: string;
  raw: Record<string, string>;
};

export type ImportResponse = {
  import_id: number;
  filename: string;
  total_rows: number;
  total_imported: number;
  total_skipped: number;
  records: CRMRecord[];
  skipped: SkippedRecord[];
};

export type PreviewRow = Record<string, string>;
