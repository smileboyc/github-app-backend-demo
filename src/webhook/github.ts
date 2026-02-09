import fetch from "node-fetch";
import { getInstallationToken } from "../github/installation";
import { getFileContent } from "../github/contents";
import { saveInstallation, removeInstallation } from "../db/installation";

const README_PATH = "README.md";
const README_MAX_LENGTH = 30000;

const PR_ACTIONS_WITH_COMMENT = new Set(["opened", "synchronize"]);
const PR_COMMENT_BODY: Record<string, string> = {
    opened: "PR created. Bot is ready.",
    synchronize: "New commit(s) pushed to this PR.",
};

export async function handleGithubWebhook(event: string | undefined, payload: any) {
    if (event === "installation") {
        const action = payload.action ?? "?";
        const inst = payload.installation;
        const account = inst?.account?.login ?? "?";
        const instId = inst?.id ?? "?";
        if (action === "created") {
            saveInstallation(payload);
            console.log("\n[installation] action:", action, "| account:", account, "| installation_id:", instId);
        } else if (action === "deleted" && typeof payload.installation?.id === "number") {
            removeInstallation(payload.installation.id);
        }
    }
    if (event !== "pull_request") return;
    const prAction = payload.action;
    if (!PR_ACTIONS_WITH_COMMENT.has(prAction)) return;
    if (!payload.pull_request) return;

    const installationId = payload.installation?.id;
    if (typeof installationId !== "number") return;
    const intro = PR_COMMENT_BODY[prAction] ?? "Activity on this PR.";
    const head = payload.pull_request.head;
    const owner = head?.repo?.owner?.login;
    const repo = head?.repo?.name;
    const ref = head?.ref;

    let readmeSection = "";
    if (owner && repo && ref) {
        const readme = await getFileContent(installationId, owner, repo, README_PATH, ref);
        if (readme) {
            const truncated =
                readme.length > README_MAX_LENGTH
                    ? readme.slice(0, README_MAX_LENGTH) + "\n\n... (truncated)"
                    : readme;
            readmeSection = `\n\n---\n\n**${README_PATH}** (\`${ref}\`):\n\n\`\`\`md\n${truncated}\n\`\`\``;
        } else {
            readmeSection = `\n\n---\n\nNo \`${README_PATH}\` in this branch.`;
        }
    }

    const commentBody = intro + readmeSection;

    try {
        const token = await getInstallationToken(installationId);
        const commentsUrl = payload.pull_request.comments_url;
        const res = await fetch(commentsUrl, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/vnd.github+json",
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ body: commentBody }),
        });
        if (res.ok) {
            console.log("[PR comment]", prAction, "posted to", payload.pull_request.html_url);
        } else {
            const text = await res.text();
            console.error("[PR comment] failed", res.status, text);
        }
    } catch (err) {
        console.error("[PR comment] error", err);
    }
}
