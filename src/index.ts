import crypto from "crypto";
import express from "express";
import bodyParser from "body-parser";
import { handleGithubWebhook } from "./webhook/github";
import { setInstallationToken } from "./db/installation";

const APP_SLUG = "2026githubapp";
const TOKEN_BYTES = 32;

function generateToken(): string {
    return crypto.randomBytes(TOKEN_BYTES).toString("hex");
}

const app = express();
app.use(bodyParser.json());

app.use("/github", (req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    if (req.method === "OPTIONS") {
        res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type, Ngrok-Skip-Browser-Warning");
        return res.sendStatus(204);
    }
    next();
});

app.get("/github/install-url", (req, res) => {
    const token = generateToken();
    const url = `https://github.com/apps/${APP_SLUG}/installations/select_target?state=${encodeURIComponent(token)}`;
    res.json({ url });
});

app.get("/github/setup-callback", (req, res) => {
    console.log("[setup-callback] received");
    const installationId = req.query.installation_id;
    const state = (req.query.state as string)?.trim();
    if (!installationId || !state) {
        res.status(400).send("Missing installation_id or state");
        return;
    }
    const id = Number(installationId);
    if (!Number.isInteger(id)) {
        res.status(400).send("Invalid installation_id");
        return;
    }
    setInstallationToken(id, state);
    res.send(
        `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Installed</title></head><body><p>Installation linked. Token saved. You can close this window.</p></body></html>`
    );
});

app.post("/webhook/github", async (req, res) => {
    const event = req.headers["x-github-event"] as string | undefined;
    await handleGithubWebhook(event, req.body);
    res.send("ok");
});

app.listen(3000, () => {
    console.log("🚀 GitHub App listening on 3000");
});
