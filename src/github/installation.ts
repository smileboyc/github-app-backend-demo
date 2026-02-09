import fetch from "node-fetch";
import { getAppJwt } from "./jwt";

export async function getInstallationToken(installationId: number): Promise<string> {
    const jwt = getAppJwt();
    const url = `https://api.github.com/app/installations/${installationId}/access_tokens`;
    const res = await fetch(url, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${jwt}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        },
    });
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`GitHub installation token failed: ${res.status} ${text}`);
    }
    const data = (await res.json()) as { token: string };
    return data.token;
}
