// src/ts/core/repo-misc.ts
// Settings, recovery and background-image repositories — the v2.0 ports of
// settings-service.ts, recovery-service.ts and image-service.ts on sql.js.
//
// Ported rules:
//   - settings: single JSON blob under the "settings" key, schema-validated at
//     the write boundary (v1.x: Zod on the server);
//   - recovery: newest-wins single row, validated snapshot payload;
//   - images: quota (200 images / 50MB), magic-byte MIME detection (client
//     MIME is NEVER trusted), dimension + pixel caps, randomized internal
//     filenames — v2.0 stores the bytes base64 inside the private database
//     (browsers have no disk folder outside public assets);
//   - purge: deletes history, snapshots, images, custom themes and settings,
//     keeps built-ins, never touches the consent record.

import type { IxmiqoraDb } from "./db";
import {
  settingsSchema,
  detectImageMime,
  sanitizeFilename,
  MAX_IMAGE_COUNT,
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_SIZE_BYTES,
  MAX_TOTAL_STORAGE_BYTES,
  type Settings,
} from "./validation";

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export const SETTINGS_KEY = "settings";

export interface SettingsRepo {
  /** Stored, schema-validated settings — or null when never saved. */
  get(): Settings | null;
  save(next: Settings): Settings;
  reset(): void;
}

export function createSettingsRepo(db: IxmiqoraDb): SettingsRepo {
  return {
    get() {
      const row = db.get("SELECT value FROM user_preferences WHERE key = ?", [SETTINGS_KEY]);
      if (!row) return null;
      try {
        const parsed = settingsSchema.safeParse(JSON.parse(String(row.value)));
        return parsed.success ? parsed.data : null;
      } catch {
        return null;
      }
    },
    save(next) {
      // Validate at the write boundary — same schema as the v1.x PUT /api/settings.
      const valid = settingsSchema.parse(next);
      db.run(
        `INSERT INTO user_preferences (id, key, value, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        [db.newId(), SETTINGS_KEY, JSON.stringify(valid), db.nowIso()],
      );
      return valid;
    },
    reset() {
      db.run("DELETE FROM user_preferences WHERE key = ?", [SETTINGS_KEY]);
    },
  };
}

// ---------------------------------------------------------------------------
// Recovery snapshots
// ---------------------------------------------------------------------------

export interface RecoveryPayload {
  expression: string;
  result: string;
  mode: string;
  angleUnit: string;
  memory: Record<string, string>;
  version: number;
  updatedAt: string;
}

export function isValidSnapshot(v: unknown): v is RecoveryPayload {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.expression === "string" &&
    typeof o.result === "string" &&
    typeof o.mode === "string" &&
    typeof o.angleUnit === "string" &&
    typeof o.memory === "object" &&
    o.memory !== null &&
    typeof o.updatedAt === "string" &&
    typeof o.version === "number"
  );
}

export interface RecoveryRepo {
  getLatest(): RecoveryPayload | null;
  save(payload: RecoveryPayload): void;
  clear(): void;
}

export function createRecoveryRepo(db: IxmiqoraDb): RecoveryRepo {
  return {
    getLatest() {
      const row = db.get(
        "SELECT snapshot FROM recovery_snapshots ORDER BY created_at DESC LIMIT 1",
      );
      if (!row) return null;
      try {
        const parsed = JSON.parse(String(row.snapshot));
        return isValidSnapshot(parsed) ? parsed : null;
      } catch {
        return null;
      }
    },
    save(payload) {
      // newest-wins: replace the table with a single row (v1.x semantics —
      // one live snapshot, no history of snapshots).
      if (!isValidSnapshot(payload)) return;
      db.transaction(() => {
        db.run("DELETE FROM recovery_snapshots");
        db.run(
          `INSERT INTO recovery_snapshots (id, snapshot, version, source, created_at)
           VALUES (?, ?, 1, 'auto', ?)`,
          [db.newId(), JSON.stringify(payload), db.nowIso()],
        );
      });
    },
    clear() {
      db.run("DELETE FROM recovery_snapshots");
    },
  };
}

// ---------------------------------------------------------------------------
// Background images
// ---------------------------------------------------------------------------

export interface ImageRow {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  width: number | null;
  height: number | null;
  createdAt: string;
}

export interface StoredImage extends ImageRow {
  /** data: URL ready for <img src> / CSS background. */
  dataUrl: string;
}

function rowToImage(row: Record<string, unknown>): ImageRow {
  return {
    id: String(row.id),
    filename: String(row.filename),
    originalName: String(row.original_name),
    mimeType: String(row.mime_type),
    fileSize: Number(row.file_size),
    width: row.width === null ? null : Number(row.width),
    height: row.height === null ? null : Number(row.height),
    createdAt: String(row.created_at),
  };
}

export interface ImageStats {
  count: number;
  totalBytes: number;
}

export interface ImageRepo {
  list(limit?: number): ImageRow[];
  get(id: string): StoredImage | null;
  /** Validate + store an upload. Throws Error with a user-facing message. */
  upload(
    bytes: Uint8Array,
    originalName: string,
    width: number | null,
    height: number | null,
  ): ImageRow;
  remove(id: string): boolean;
  stats(): ImageStats;
}

function mimeToExtension(mime: string): string {
  switch (mime) {
    case "image/png":
      return ".png";
    case "image/jpeg":
    case "image/jpg":
      return ".jpg";
    case "image/webp":
      return ".webp";
    case "image/gif":
      return ".gif";
    default:
      return ".bin";
  }
}

/** base64 of arbitrary bytes (UTF-safe chunked encoding). */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function createImageRepo(db: IxmiqoraDb): ImageRepo {
  const stats = (): ImageStats => {
    const row = db.get(
      "SELECT COUNT(*) AS n, COALESCE(SUM(file_size), 0) AS total FROM uploaded_images",
    );
    return { count: Number(row?.n ?? 0), totalBytes: Number(row?.total ?? 0) };
  };

  return {
    list(limit = 50) {
      return db
        .all("SELECT * FROM uploaded_images ORDER BY created_at DESC LIMIT ?", [limit])
        .map(rowToImage);
    },

    get(id) {
      const row = db.get("SELECT * FROM uploaded_images WHERE id = ?", [id]);
      if (!row) return null;
      const base = rowToImage(row);
      const payload = String(row.payload_b64);
      return {
        ...base,
        dataUrl: `data:${base.mimeType};base64,${payload}`,
      };
    },

    upload(bytes, originalName, width, height) {
      // 0. Quota check (API-17).
      const s = stats();
      if (s.count >= MAX_IMAGE_COUNT) {
        throw new Error(
          `Upload quota reached (${s.count}/${MAX_IMAGE_COUNT} images). Delete some images first.`,
        );
      }
      if (s.totalBytes + bytes.byteLength > MAX_TOTAL_STORAGE_BYTES) {
        throw new Error(
          `Storage quota reached (${(s.totalBytes / 1024 / 1024).toFixed(1)} MB used). Delete some images first.`,
        );
      }
      // 1. File-size check
      if (bytes.byteLength > MAX_IMAGE_SIZE_BYTES) {
        throw new Error(`File exceeds maximum allowed size (${MAX_IMAGE_SIZE_BYTES} bytes)`);
      }
      // 2. Magic-byte validation (NEVER trust the client MIME type)
      const detectedMime = detectImageMime(new Uint8Array(bytes.slice(0, 32)));
      if (!detectedMime) {
        throw new Error("File is not a valid image (magic byte check failed)");
      }
      // 3. Dimension caps (decoded by the caller via createImageBitmap).
      if (width !== null && height !== null) {
        if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
          throw new Error(
            `Image dimensions exceed maximum (${MAX_IMAGE_DIMENSION}x${MAX_IMAGE_DIMENSION})`,
          );
        }
        if (width * height > MAX_IMAGE_PIXELS) {
          throw new Error("Image has too many pixels");
        }
      }
      // 4. Randomized internal name (never trust the user-supplied name).
      const sanitizedOriginal = sanitizeFilename(originalName);
      const ext = mimeToExtension(detectedMime);
      const randomHex = db.newId().replace(/-/g, "").slice(0, 32);
      const internalFilename = `${randomHex}${ext}`;
      const id = db.newId();
      db.run(
        `INSERT INTO uploaded_images (id, filename, original_name, mime_type, file_size, width, height, payload_b64, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          internalFilename,
          sanitizedOriginal,
          detectedMime,
          bytes.byteLength,
          width,
          height,
          bytesToBase64(bytes),
          db.nowIso(),
        ],
      );
      return rowToImage(db.get("SELECT * FROM uploaded_images WHERE id = ?", [id])!);
    },

    remove(id) {
      // v2.0: the payload lives in the same row — deleting the row removes
      // the bytes atomically (no orphaned-file case exists).
      const existing = db.get("SELECT id FROM uploaded_images WHERE id = ?", [id]);
      if (!existing) return false;
      db.run("DELETE FROM uploaded_images WHERE id = ?", [id]);
      return true;
    },

    stats,
  };
}

// ---------------------------------------------------------------------------
// Privacy purge (port of /api/privacy/purge)
// ---------------------------------------------------------------------------

export interface PurgeCounts {
  history: number;
  recovery: number;
  images: number;
  customThemes: number;
}

export function purgeAllData(db: IxmiqoraDb): PurgeCounts {
  const counts: PurgeCounts = {
    history: Number(db.get("SELECT COUNT(*) AS n FROM calculation_history")?.n ?? 0),
    recovery: Number(db.get("SELECT COUNT(*) AS n FROM recovery_snapshots")?.n ?? 0),
    images: Number(db.get("SELECT COUNT(*) AS n FROM uploaded_images")?.n ?? 0),
    customThemes: Number(
      db.get("SELECT COUNT(*) AS n FROM themes WHERE is_built_in = 0")?.n ?? 0,
    ),
  };
  db.transaction(() => {
    db.run("DELETE FROM calculation_history");
    db.run("DELETE FROM recovery_snapshots");
    db.run("DELETE FROM uploaded_images");
    db.run("DELETE FROM themes WHERE is_built_in = 0");
    db.run("DELETE FROM user_preferences");
  });
  return counts;
}
