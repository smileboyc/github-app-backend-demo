import jwt from "jsonwebtoken";
import fs from "fs";
import path from "path";

const APP_ID = process.env.GITHUB_APP_ID || "2826162";
const KEY_PATH =
    process.env.GITHUB_APP_PRIVATE_KEY_PATH ||
    path.join(process.cwd(), "2026githubapp.2026-02-08.private-key.pem");

export function getAppJwt(): string {
    const privateKey = fs.readFileSync(KEY_PATH, "utf8");
    const now = Math.floor(Date.now() / 1000);
    const payload = {
        iat: now - 60,
        exp: now + 9 * 60,
        iss: APP_ID,
    };
    return jwt.sign(payload, privateKey, { algorithm: "RS256" });
}
