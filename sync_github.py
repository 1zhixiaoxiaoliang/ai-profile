#!/usr/bin/env python3
"""Sync public GitHub metadata/events into github_snapshot.json.

This is the only auto-updating data source. profile.json stays human-curated.
Standard library only. Optional: GITHUB_TOKEN environment variable.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
PROFILE_PATH = ROOT / "profile.json"
SNAPSHOT_PATH = ROOT / "github_snapshot.json"
API = "https://api.github.com"


def request_json(url: str, token: str | None) -> Any:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "ai-profile-sync/1.0",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))


def short_ref(ref: str | None) -> str:
    if not ref:
        return "main"
    return ref.removeprefix("refs/heads/").removeprefix("refs/tags/")


def make_summary(event: dict[str, Any]) -> str:
    etype = event.get("type", "")
    payload = event.get("payload") or {}
    repo = event.get("repo") or {}
    repo_name = repo.get("name", "repository")

    if etype == "PushEvent":
        ref = short_ref(payload.get("ref"))
        commits = payload.get("commits") or []
        count = int(payload.get("size") or len(commits) or 0)
        msg = ""
        if commits and isinstance(commits[-1], dict):
            msg = str(commits[-1].get("message", "")).splitlines()[0].strip()
        action = f"向 {ref} 推送了 {count} 个提交" if count else f"推送到 {ref}"
        return f"{action}：{msg[:90]}" if msg else f"{action}（{repo_name}）"
    if etype == "CreateEvent":
        ref_type = payload.get("ref_type") or "资源"
        ref = payload.get("ref") or payload.get("master_branch") or ""
        label = {"branch": "分支", "tag": "标签", "repository": "仓库"}.get(ref_type, ref_type)
        if ref_type == "repository":
            return f"创建了公开仓库 {repo_name}"
        return f"创建了{label} {ref}" if ref else f"创建了一个{label}"
    if etype == "DeleteEvent":
        ref_type = payload.get("ref_type") or "资源"
        ref = payload.get("ref") or ""
        label = {"branch": "分支", "tag": "标签"}.get(ref_type, ref_type)
        return f"删除了{label} {ref}".strip()
    if etype == "PullRequestEvent":
        pr = payload.get("pull_request") or {}
        action = payload.get("action") or "更新"
        return f"Pull Request #{payload.get('number', '?')} {action}：{pr.get('title', '')}"
    if etype == "IssuesEvent":
        issue = payload.get("issue") or {}
        return f"Issue #{payload.get('number', '?')} {payload.get('action', '更新')}：{issue.get('title', '')}"
    if etype == "ReleaseEvent":
        release = payload.get("release") or {}
        return f"Release {payload.get('action', '更新')}：{release.get('name') or release.get('tag_name', '')}"
    if etype == "WatchEvent":
        return f"给 {repo_name} 点了 Star"
    if etype == "ForkEvent":
        return f"Fork 了 {repo_name}"
    if etype == "PublicEvent":
        return f"公开了仓库 {repo_name}"
    return f"{repo_name} · {etype}"


def normalize_event(event: dict[str, Any]) -> dict[str, Any]:
    etype = event.get("type", "")
    repo_name = (event.get("repo") or {}).get("name", "")
    labels = {
        "PushEvent": "提交",
        "CreateEvent": "创建",
        "DeleteEvent": "删除",
        "PullRequestEvent": "PR",
        "IssuesEvent": "Issue",
        "ReleaseEvent": "发布",
        "WatchEvent": "Star",
        "ForkEvent": "Fork",
        "PublicEvent": "公开",
    }
    return {
        "id": event.get("id"),
        "type": etype,
        "type_label": labels.get(etype, etype or "动态"),
        "created_at": event.get("created_at"),
        "repo_name": repo_name,
        "repo_url": f"https://github.com/{repo_name}" if repo_name else "https://github.com",
        "summary": make_summary(event),
        "url": f"https://github.com/{repo_name}" if repo_name else "https://github.com",
    }


def normalize_repo(repo: dict[str, Any]) -> dict[str, Any]:
    lic = repo.get("license") or {}
    return {
        "name": repo.get("name"),
        "description": repo.get("description"),
        "html_url": repo.get("html_url"),
        "homepage": repo.get("homepage") or "",
        "language": repo.get("language"),
        "topics": repo.get("topics") or [],
        "stargazers_count": repo.get("stargazers_count", 0),
        "forks_count": repo.get("forks_count", 0),
        "open_issues_count": repo.get("open_issues_count", 0),
        "fork": bool(repo.get("fork")),
        "archived": bool(repo.get("archived")),
        "has_pages": bool(repo.get("has_pages")),
        "created_at": repo.get("created_at"),
        "pushed_at": repo.get("pushed_at"),
        "license": lic.get("spdx_id") if isinstance(lic, dict) else None,
    }


def without_time(snapshot: dict[str, Any] | None) -> dict[str, Any] | None:
    if not snapshot:
        return None
    cleaned = dict(snapshot)
    cleaned.pop("fetched_at", None)
    return cleaned


def main() -> int:
    profile = json.loads(PROFILE_PATH.read_text(encoding="utf-8"))
    handle = (profile.get("identity") or {}).get("handle", "1zhixiaoxiaoliang")
    token = os.environ.get("GITHUB_TOKEN") or None
    prior = None
    if SNAPSHOT_PATH.exists():
        try:
            prior = json.loads(SNAPSHOT_PATH.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            prior = None

    try:
        user = request_json(f"{API}/users/{handle}", token)
        repos = request_json(f"{API}/users/{handle}/repos?per_page=100&sort=pushed", token)
        events = request_json(f"{API}/users/{handle}/events/public?per_page=30", token)
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, OSError) as exc:
        print(f"GitHub sync failed: {exc}", file=sys.stderr)
        if prior:
            print("Keeping the previous github_snapshot.json.", file=sys.stderr)
            return 0
        return 1

    normalized_events = [
        normalize_event(event) for event in events if isinstance(event, dict)
    ]
    # GitHub occasionally returns events slightly out of order; keep the list
    # stable and newest-first for both the snapshot and the page.
    normalized_events.sort(key=lambda item: item.get("created_at") or "", reverse=True)

    snapshot = {
        "source": "GitHub REST API",
        "fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "user": {
            "login": user.get("login"),
            "name": user.get("name"),
            "bio": user.get("bio"),
            "html_url": user.get("html_url"),
            "public_repos": user.get("public_repos", 0),
            "followers": user.get("followers", 0),
            "following": user.get("following", 0),
            "created_at": user.get("created_at"),
            "updated_at": user.get("updated_at"),
        },
        "repos": [normalize_repo(repo) for repo in repos if isinstance(repo, dict)],
        "events": normalized_events[:30],
    }

    if without_time(prior) == without_time(snapshot):
        print("No public GitHub changes; snapshot left as is.")
        return 0

    SNAPSHOT_PATH.write_text(
        json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
    )
    print(
        f"Wrote github_snapshot.json: {len(snapshot['repos'])} repos, "
        f"{len(snapshot['events'])} events, fetched {snapshot['fetched_at']}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
