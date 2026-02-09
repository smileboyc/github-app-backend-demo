import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

export type InstallationRecord = {
    installationId: number;
    accountLogin: string;
    repos: string[];
    token?: string;
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "..", "data");
const DATA_FILE = path.join(DATA_DIR, "installations.json");

const installations = new Map<number, InstallationRecord>();


function loadFromFile(): void {
    try {
        if (!fs.existsSync(DATA_FILE)) {
            console.log("[installation] data file not found, using empty store:", DATA_FILE);
            return;
        }
        const raw = fs.readFileSync(DATA_FILE, "utf8");
        const list = JSON.parse(raw) as (InstallationRecord & { userId?: string; platformUserId?: string })[];
        installations.clear();
        for (const record of list) {
            const token = record.token ?? record.userId ?? record.platformUserId;
            const r: InstallationRecord = {
                installationId: record.installationId,
                accountLogin: record.accountLogin,
                repos: record.repos,
                ...(token != null && { token }),
            };
            installations.set(record.installationId, r);
        }
        console.log("[installation] loaded", installations.size, "from", DATA_FILE);
    } catch (err) {
        console.error("[installation] load error:", err);
    }
}

function saveToFile(): void {
    try {
        if (!fs.existsSync(DATA_DIR)) {
            fs.mkdirSync(DATA_DIR, { recursive: true });
        }
        const list = Array.from(installations.values()).map((r) => ({
            installationId: r.installationId,
            accountLogin: r.accountLogin,
            repos: r.repos,
            ...(r.token != null && { token: r.token }),
        }));
        fs.writeFileSync(DATA_FILE, JSON.stringify(list, null, 2), "utf8");
    } catch (err) {
        console.error("[installation] failed to write file:", DATA_FILE, err);
    }
}

loadFromFile();

export function saveInstallation(payload: any): void {
    const installationId = payload.installation.id;
    const repos = (payload.repositories || []).map((r: any) => r.full_name);
    const accountLogin = payload.installation.account.login;
    const existing = installations.get(installationId);
    const token = existing?.token;

    installations.set(installationId, {
        installationId,
        accountLogin,
        repos,
        ...(token != null && { token }),
    });

    saveToFile();
    console.log("[installation saved]", installationId, "account:", accountLogin, "repos:", repos.length, token != null ? "token saved" : "");
}

export function setInstallationToken(installationId: number, token: string): void {
    const record = installations.get(installationId);
    if (record) {
        record.token = token;
        saveToFile();
        console.log("[installation] token set", installationId);
    } else {
        installations.set(installationId, {
            installationId,
            accountLogin: "",
            repos: [],
            token,
        });
        saveToFile();
        console.log("[installation] callback first: saved to installations.json", installationId, "(webhook will fill accountLogin/repos)");
    }
}

export function removeInstallation(installationId: number): void {
    installations.delete(installationId);
    saveToFile();
    console.log("[installation removed]", installationId);
}

export function getInstallation(id: number): InstallationRecord | undefined {
    return installations.get(id);
}

export function getAllInstallations(): InstallationRecord[] {
    return Array.from(installations.values());
}
