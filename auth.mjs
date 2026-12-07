import { randomBytes, scryptSync, createHash, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, renameSync, chmodSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  error.public = true;
  throw error;
}

function nowIso() {
  return new Date().toISOString();
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    disabled: Boolean(user.disabled),
    createdAt: user.createdAt
  };
}

export function createAuth(root) {
  const dir = join(root, "secrets");
  const accountsPath = join(dir, "accounts.json");
  const codesPath = join(dir, "employment-codes.json");
  const passwordPath = join(dir, "admin-password.txt");
  mkdirSync(dir, { recursive: true, mode: 0o700 });

  function readJson(file, fallback) {
    if (!existsSync(file)) return fallback;
    return JSON.parse(readFileSync(file, "utf8"));
  }

  function writeJson(file, value) {
    const temp = file + ".tmp";
    writeFileSync(temp, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
    chmodSync(temp, 0o600);
    renameSync(temp, file);
    chmodSync(file, 0o600);
  }

  function accounts() {
    return readJson(accountsPath, { users: [] });
  }

  function codes() {
    return readJson(codesPath, { codes: [] });
  }

  function hashPassword(password, salt) {
    return scryptSync(String(password), salt, 64).toString("hex");
  }

  function dummyVerify() {
    const salt = Buffer.alloc(16, 7);
    hashPassword("not-a-real-password", salt);
  }

  function normalizeCode(value) {
    return String(value || "").toUpperCase().replace(/[^A-Z2-9]/g, "");
  }

  function codeHash(value) {
    return createHash("sha256").update(normalizeCode(value)).digest("hex");
  }

  function validUsername(username) {
    return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(username);
  }

  function checkPassword(password) {
    if (String(password || "").length < 10) fail(400, "Use at least 10 characters for the password.");
  }

  function bootstrap() {
    const store = accounts();
    if (store.users.length) return { created: false };
    let password = "";
    let generated = false;
    if (existsSync(passwordPath)) password = readFileSync(passwordPath, "utf8").trim();
    if (!password) {
      password = Array.from(randomBytes(16), (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
      writeFileSync(passwordPath, password + "\n", { mode: 0o600 });
      chmodSync(passwordPath, 0o600);
      generated = true;
    }
    const salt = randomBytes(16);
    store.users.push({
      id: "u_" + randomBytes(8).toString("hex"),
      username: "admin",
      name: "Administrator",
      role: "admin",
      salt: salt.toString("hex"),
      hash: hashPassword(password, salt),
      disabled: false,
      createdAt: nowIso()
    });
    writeJson(accountsPath, store);
    return { created: true, generated, passwordPath };
  }

  function verifyUser(username, password) {
    const name = String(username || "").trim().toLowerCase();
    const user = accounts().users.find((item) => item.username === name && !item.disabled);
    if (!user) {
      dummyVerify();
      return null;
    }
    const actual = Buffer.from(hashPassword(password, Buffer.from(user.salt, "hex")), "hex");
    const expected = Buffer.from(user.hash, "hex");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    return publicUser(user);
  }

  function createUser({ username, name, password, role }) {
    const cleanName = String(username || "").trim().toLowerCase();
    const display = String(name || "").replace(/\s+/g, " ").trim();
    if (!validUsername(cleanName)) fail(400, "Usernames use 3 to 32 letters, numbers, dots, or hyphens.");
    if (display.length < 2 || display.length > 80) fail(400, "Enter the person’s name.");
    if (role !== "staff" && role !== "admin") fail(400, "Choose a staff account or an administrator account.");
    checkPassword(password);
    const store = accounts();
    if (store.users.some((item) => item.username === cleanName)) fail(409, "That username is already in use.");
    const salt = randomBytes(16);
    const user = {
      id: "u_" + randomBytes(8).toString("hex"),
      username: cleanName,
      name: display,
      role,
      salt: salt.toString("hex"),
      hash: hashPassword(password, salt),
      disabled: false,
      createdAt: nowIso()
    };
    store.users.push(user);
    writeJson(accountsPath, store);
    return publicUser(user);
  }

  function setPassword(id, password) {
    checkPassword(password);
    const store = accounts();
    const user = store.users.find((item) => item.id === id);
    if (!user) fail(404, "That account was not found.");
    const salt = randomBytes(16);
    user.salt = salt.toString("hex");
    user.hash = hashPassword(password, salt);
    writeJson(accountsPath, store);
    return publicUser(user);
  }

  function setDisabled(id, disabled, actorId) {
    const store = accounts();
    const user = store.users.find((item) => item.id === id);
    if (!user) fail(404, "That account was not found.");
    if (disabled && user.id === actorId) fail(400, "Sign in as another administrator before disabling your own account.");
    if (disabled && user.role === "admin") {
      const others = store.users.filter((item) => item.role === "admin" && !item.disabled && item.id !== user.id);
      if (!others.length) fail(400, "Keep at least one administrator account enabled.");
    }
    user.disabled = Boolean(disabled);
    writeJson(accountsPath, store);
    return publicUser(user);
  }

  function listUsers() {
    return accounts().users.map(publicUser).sort((a, b) => a.username.localeCompare(b.username));
  }

  function userById(id) {
    const user = accounts().users.find((item) => item.id === id && !item.disabled);
    return user ? publicUser(user) : null;
  }

  function createEmploymentCode({ label, days, createdBy }) {
    const note = String(label || "").replace(/\s+/g, " ").trim();
    const lifetime = Number(days);
    if (note.length < 2 || note.length > 80) fail(400, "Say who this code is for.");
    if (!Number.isInteger(lifetime) || lifetime < 1 || lifetime > 90) fail(400, "Choose 1 to 90 days.");
    let raw = "";
    for (let i = 0; i < 12; i += 1) raw += CODE_ALPHABET[randomBytes(1)[0] % CODE_ALPHABET.length];
    const display = raw.slice(0, 4) + "-" + raw.slice(4, 8) + "-" + raw.slice(8);
    const store = codes();
    const record = {
      id: "c_" + randomBytes(8).toString("hex"),
      label: note,
      hash: codeHash(raw),
      expiresAt: new Date(Date.now() + lifetime * 24 * 60 * 60 * 1000).toISOString(),
      usedAt: null,
      createdAt: nowIso(),
      createdBy: createdBy || ""
    };
    store.codes.push(record);
    writeJson(codesPath, store);
    return { id: record.id, code: display, label: record.label, expiresAt: record.expiresAt };
  }

  function verifyCode(value) {
    const hash = codeHash(value);
    if (normalizeCode(value).length < 12) return null;
    const record = codes().codes.find((item) => item.hash === hash);
    if (!record || record.usedAt) return null;
    if (Date.parse(record.expiresAt) <= Date.now()) return null;
    const actual = Buffer.from(hash, "hex");
    const expected = Buffer.from(record.hash, "hex");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    return { id: record.id, label: record.label, expiresAt: record.expiresAt };
  }

  function verifyCodeById(id) {
    const record = codes().codes.find((item) => item.id === id);
    if (!record || record.usedAt) return null;
    if (Date.parse(record.expiresAt) <= Date.now()) return null;
    return { id: record.id, label: record.label, expiresAt: record.expiresAt };
  }

  function burnCode(id) {
    const store = codes();
    const record = store.codes.find((item) => item.id === id);
    if (!record || record.usedAt) return false;
    if (Date.parse(record.expiresAt) <= Date.now()) return false;
    record.usedAt = nowIso();
    writeJson(codesPath, store);
    return true;
  }

  function restoreCode(id) {
    const store = codes();
    const record = store.codes.find((item) => item.id === id);
    if (!record) return;
    record.usedAt = null;
    writeJson(codesPath, store);
  }

  function listCodes() {
    return codes().codes.map((item) => ({
      id: item.id,
      label: item.label,
      createdAt: item.createdAt,
      expiresAt: item.expiresAt,
      usedAt: item.usedAt
    })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  return {
    bootstrap,
    verifyUser,
    createUser,
    setPassword,
    setDisabled,
    listUsers,
    userById,
    createEmploymentCode,
    verifyCode,
    verifyCodeById,
    burnCode,
    restoreCode,
    listCodes
  };
}
