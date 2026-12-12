"use strict";

/**
 * 진료 일정 저장 API (Vercel Serverless Function)
 *
 * GET  /api/schedule  -> 저장된 날짜별 일정(overrides)을 반환
 * PUT  /api/schedule  -> 관리자 토큰이 있으면 일정을 저장
 *
 * 저장소: Vercel KV(Upstash Redis REST) 또는 Upstash Redis REST
 * 필요한 환경 변수:
 *   KV_REST_API_URL / KV_REST_API_TOKEN
 *   또는 UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
 *   ADMIN_TOKEN (필수, 관리자 저장용 비밀 토큰)
 */

const crypto = require("crypto");

const STORAGE_KEY = "yonsei-kim-dental-schedule-overrides-v1";
const STATUSES = new Set(["normal", "morning", "afternoon", "closed"]);
const MAX_OVERRIDES = 500;
const MAX_BODY_LENGTH = 100000;

function getKvConfig() {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";

  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token: token };
}

async function redisCommand(command) {
  const config = getKvConfig();
  if (!config) {
    const error = new Error("storage_not_configured");
    error.code = "storage_not_configured";
    throw error;
  }

  const response = await fetch(config.url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + config.token,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(command)
  });

  if (!response.ok) {
    const error = new Error("storage_request_failed");
    error.code = "storage_request_failed";
    throw error;
  }

  const data = await response.json();
  if (data && data.error) {
    const error = new Error("storage_request_failed");
    error.code = "storage_request_failed";
    throw error;
  }

  return data ? data.result : null;
}

function send(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(payload));
}

async function readRequestBody(req) {
  if (req.body !== undefined && req.body !== null) return req.body;

  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > MAX_BODY_LENGTH) {
        reject(new Error("body_too_large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(raw));
    req.on("error", reject);
  });
}

function parseJsonBody(raw) {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  if (typeof raw !== "string") return null;
  if (raw.length > MAX_BODY_LENGTH) return null;
  try {
    return JSON.parse(raw);
  } catch (error) {
    return null;
  }
}

function normalizeOverrides(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;

  const keys = Object.keys(input);
  if (keys.length > MAX_OVERRIDES) return null;

  const normalized = {};
  for (const key of keys) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
    if (!STATUSES.has(input[key])) return null;
    normalized[key] = input[key];
  }
  return normalized;
}

function getProvidedToken(req) {
  const headers = req.headers || {};
  const direct = headers["x-admin-token"];
  if (typeof direct === "string" && direct) return direct;

  const authorization = headers.authorization || headers.Authorization;
  if (typeof authorization === "string" && /^Bearer\s+/i.test(authorization)) {
    return authorization.replace(/^Bearer\s+/i, "").trim();
  }
  return "";
}

function tokenMatches(provided) {
  const expected = process.env.ADMIN_TOKEN || "";
  if (!expected || typeof provided !== "string" || !provided) return false;
  if (provided.length !== expected.length) return false;

  try {
    return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
  } catch (error) {
    return false;
  }
}

function readStoredOverrides(value) {
  if (!value) return { overrides: {}, updatedAt: null };

  let parsed = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch (error) {
      return { overrides: {}, updatedAt: null };
    }
  }

  if (!parsed || typeof parsed !== "object") return { overrides: {}, updatedAt: null };

  // 이전 버전에서 overrides만 저장한 경우도 읽을 수 있게 처리
  const rawOverrides = parsed.overrides && typeof parsed.overrides === "object"
    ? parsed.overrides
    : parsed;
  const overrides = normalizeOverrides(rawOverrides);

  return {
    overrides: overrides || {},
    updatedAt: parsed.updatedAt || null
  };
}

module.exports = async function handler(req, res) {
  const method = (req.method || "GET").toUpperCase();

  if (method === "OPTIONS") {
    res.statusCode = 204;
    res.setHeader("Allow", "GET, PUT, POST, OPTIONS");
    res.end();
    return;
  }

  if (method === "GET") {
    try {
      const value = await redisCommand(["GET", STORAGE_KEY]);
      const stored = readStoredOverrides(value);
      send(res, 200, stored);
    } catch (error) {
      if (error.code === "storage_not_configured") {
        send(res, 503, {
          error: "storage_not_configured",
          message: "KV 저장소가 설정되지 않았습니다. KV_REST_API_URL과 KV_REST_API_TOKEN을 확인해 주세요."
        });
        return;
      }
      send(res, 502, { error: "storage_request_failed" });
    }
    return;
  }

  if (method === "PUT" || method === "POST") {
    if (!process.env.ADMIN_TOKEN) {
      send(res, 503, {
        error: "admin_token_not_configured",
        message: "ADMIN_TOKEN 환경 변수가 설정되지 않았습니다."
      });
      return;
    }

    if (!tokenMatches(getProvidedToken(req))) {
      send(res, 401, { error: "unauthorized" });
      return;
    }

    let rawBody;
    try {
      rawBody = await readRequestBody(req);
    } catch (error) {
      send(res, 413, { error: "body_too_large" });
      return;
    }

    const body = parseJsonBody(rawBody);
    if (!body) {
      send(res, 400, { error: "invalid_json" });
      return;
    }

    const overrides = normalizeOverrides(body.overrides);
    if (!overrides) {
      send(res, 400, { error: "invalid_overrides" });
      return;
    }

    const updatedAt = new Date().toISOString();
    const payload = { overrides, updatedAt };
    const serialized = JSON.stringify(payload);

    if (serialized.length > MAX_BODY_LENGTH) {
      send(res, 413, { error: "body_too_large" });
      return;
    }

    try {
      await redisCommand(["SET", STORAGE_KEY, serialized]);
      send(res, 200, payload);
    } catch (error) {
      if (error.code === "storage_not_configured") {
        send(res, 503, { error: "storage_not_configured" });
        return;
      }
      send(res, 502, { error: "storage_request_failed" });
    }
    return;
  }

  res.setHeader("Allow", "GET, PUT, POST, OPTIONS");
  send(res, 405, { error: "method_not_allowed" });
};
