import fetch from "node-fetch";
import { getInstallationToken } from "./installation";

export async function getFileContent(
    installationId: number,
    owner: string,
    repo: string,
    path: string,
    ref: string
): Promise<string | null> {
    const token = await getInstallationToken(installationId);
    const url = `https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}?ref=${encodeURIComponent(ref)}`;
    const res = await fetch(url, {
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github+json",
        },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { content?: string; encoding?: string };
    if (!data.content || data.encoding !== "base64") return null;
    return Buffer.from(data.content, "base64").toString("utf8");
}
