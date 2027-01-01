#!/usr/bin/env python3
"""Build the public AI profile from profile.json.

Generated files (do not edit by hand):
  README.md, AI_PROFILE.md, llms.txt, index.html, robots.txt, sitemap.xml
Source files: profile.json, github_snapshot.json (auto), index.template.html, style.css, app.js
Standard library only.
"""
from __future__ import annotations

import html
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
PROFILE_PATH = ROOT / "profile.json"
SNAPSHOT_PATH = ROOT / "github_snapshot.json"
TEMPLATE_PATH = ROOT / "index.template.html"
CN_TZ = timezone(timedelta(hours=8))

GENERATED_NOTE = "本文件由 build_profile.py 根据 profile.json 自动生成，请勿手改。"


def load_profile() -> dict[str, Any]:
    with PROFILE_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def load_snapshot() -> dict[str, Any] | None:
    if not SNAPSHOT_PATH.exists():
        return None
    with SNAPSHOT_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def parse_dt(value: str) -> datetime:
    value = value.strip()
    if value.endswith("Z"):
        value = value[:-1] + "+00:00"
    if len(value) == 10:
        value += "T00:00:00+00:00"
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def fmt_date(value: str) -> str:
    """2027-01-01 -> 2027.01.01"""
    return value[:10].replace("-", ".")


def fmt_dt(value: str) -> str:
    dt = parse_dt(value).astimezone(CN_TZ)
    return dt.strftime("%Y.%m.%d %H:%M")


def status_label(profile: dict[str, Any], status: str) -> str:
    return profile.get("status_labels", {}).get(status, status)


def md_inline(value: str) -> str:
    """Escape a value for safe use in a Markdown table / single line."""
    return str(value).replace("|", "\\|").replace("\n", " ").strip()


def site_meta(profile: dict[str, Any]) -> tuple[str, str]:
    links = profile["links"]
    return links["site"], links["repo"]


def starter_prompt(profile: dict[str, Any]) -> str:
    links = profile["links"]
    return (
        "你现在要与 1zhixiaoxiaoliang 协作。请先读取：\n"
        f"1. AI 速读档案：{links['ai_profile']}\n"
        f"2. 结构化档案：{links['profile_raw']}\n"
        "把其中的“沟通方式”“创作习惯”“做事风格”“红线”和“当前重点”当作协作偏好；"
        "如果和最新用户要求冲突，以最新要求为准。先用 1–2 句话复述目标与限制，然后直接开始最小下一步。"
    )


def project_line(profile: dict[str, Any], project: dict[str, Any]) -> str:
    links = project.get("links", [])
    parts = []
    for link in links:
        label = md_inline(link["label"])
        url = link["url"]
        parts.append(f"[{label}]({url})")
    links_text = " · ".join(parts) if parts else "暂无公开链接"
    return (
        f"### {project['name']} · {status_label(profile, project['status'])}\n\n"
        f"- **类型**：{project['kind']}　｜　**时间**：{project['period']}\n"
        f"- **是什么**：{project['summary']}\n"
        f"- **关键内容**：{'；'.join(project['highlights'])}\n"
        f"- **技术**：{'、'.join(project['tech'])}\n"
        f"- **链接**：{links_text}\n"
        f"- **注意**：{project['notes']}"
    )


def generate_ai_profile(profile: dict[str, Any], snapshot: dict[str, Any] | None) -> str:
    ident = profile["identity"]
    links = profile["links"]
    out: list[str] = []
    out.append(f"# AI 个人档案 — {ident['handle']}\n")
    out.append(
        f"> 给 AI 协作者的速读版。最后内容更新：{fmt_date(profile['updated_at'])}（北京时间 {fmt_dt(profile['updated_at'])}）。\n"
        f"> 网页：{links['site']}　·　JSON：{links['profile_raw']}　·　索引：{links['llms']}\n"
    )
    out.append("## 30 秒速读\n")
    for item in profile["quick_read"]:
        out.append(f"- {item}")
    out.append("\n## 我是谁\n")
    out.append(f"**{ident['display_name']}** · {ident['title']}\n")
    out.append(f"{ident['summary']}\n")
    out.append(f"{ident['scope_note']}\n")
    out.append(f"- 主要语言：简体中文（zh-CN）\n- 关键词：{'、'.join(ident['keywords'])}\n- GitHub：{ident['public_github']}\n")

    out.append("## 怎么和我沟通\n")
    for i, item in enumerate(profile["communication"], 1):
        out.append(f"{i}. {item}")

    out.append("\n## 创作习惯\n")
    for habit in profile["creative_habits"]:
        out.append(f"### {habit['id']} · {habit['title']}\n")
        out.append(f"{habit['summary']}\n")
        out.append(f"- **怎么配合**：{habit['how_to_apply']}")
        out.append(f"- **关键词**：{' / '.join(habit['keywords'])}\n")

    out.append("## 做事风格\n")
    for item in profile["working_style"]:
        out.append(f"- **{item['id']} {item['title']}**：{item['summary']}")

    out.append("\n## 游戏设计上反复回到的判断\n")
    out.append(f"> {profile['creative_principles']['note']}\n")
    for item in profile["creative_principles"]["items"]:
        out.append(f"- {item}")

    out.append("\n## 和 AI 协作的启动方式\n")
    for i, item in enumerate(profile["collaboration_protocol"], 1):
        out.append(f"{i}. {item}")

    out.append("\n## 红线：不要这样做\n")
    for item in profile["avoid"]:
        out.append(f"- {item}")

    out.append("\n## 当前重点\n")
    for focus in profile["current_focus"]:
        out.append(
            f"### {focus['title']}\n"
            f"- {focus['summary']}\n"
            f"- **下一步**：{focus['next_step']}\n"
            f"- **更新**：{fmt_date(focus['updated'])}\n"
        )

    out.append("## 项目与做过的事\n")
    for project in profile["projects"]:
        out.append(project_line(profile, project))
        out.append("")

    out.append("## 时间线（最新在前）\n")
    for event in sorted(profile["timeline"], key=lambda e: e["date"], reverse=True):
        status = status_label(profile, event["status"])
        projects = "、".join(event.get("project_ids", [])) or "—"
        tags = " / ".join(event.get("tags", [])) or "—"
        out.append(
            f"- **{fmt_date(event['date'])} · {event['title']}**（{status}；项目：{projects}；标签：{tags}）  \n"
            f"  {event['summary']}"
        )
    out.append("")

    if profile.get("open_questions"):
        out.append("## 还没确定的事\n")
        for item in profile["open_questions"]:
            out.append(f"- {item}")
        out.append("")

    if snapshot:
        out.append("## 公开 GitHub 动态（自动同步快照）\n")
        out.append(
            f"> 自动同步于 {fmt_dt(snapshot['fetched_at'])}（北京时间）。实时数据见网页或 GitHub API。\n"
        )
        for event in snapshot.get("events", [])[:8]:
            when = fmt_date(event["created_at"])
            out.append(f"- `{when}` {event['summary']}")
        out.append("")

    out.append("## 维护与来源\n")
    out.append(f"- 唯一数据源：`profile.json`（schema `{profile['schema_version']}`）。")
    out.append(f"- 人工更新：{profile['maintenance']['manual_update']}")
    out.append(f"- 自动同步：{profile['maintenance']['auto_sync']}")
    out.append(f"- 给 AI / 开发者的维护说明：`AGENTS.md`；机器可读索引：{links['llms']}。")
    out.append("\n### 来源\n")
    for source in profile["sources"]:
        if source.get("url"):
            out.append(f"- [{source['label']}]({source['url']})——{source['note']}")
        else:
            out.append(f"- {source['label']}——{source['note']}")
    out.append("")
    return "\n".join(out).rstrip() + "\n"


def generate_readme(profile: dict[str, Any], snapshot: dict[str, Any] | None) -> str:
    ident = profile["identity"]
    links = profile["links"]
    out: list[str] = []
    out.append('<div align="center">\n')
    out.append(f"# {ident['display_name']} · AI 个人档案\n")
    out.append(f"**{ident['title']}**\n")
    out.append(f"> {ident['tagline']}\n")
    out.append(
        f"[网页版]({links['site']})　·　[AI 速读版]({links['ai_profile']})　·　"
        f"[profile.json]({links['profile_raw']})　·　[llms.txt]({links['llms']})\n"
    )
    out.append("</div>\n")
    out.append(f"> 最后内容更新：**{fmt_date(profile['updated_at'])}**　｜　{ident['scope_note']}\n")

    out.append("## 给下一个 AI 的三句话\n")
    for item in profile["quick_read"][:3]:
        out.append(f"- {item}")

    out.append("\n## 把这段复制给 AI\n")
    out.append("```text\n" + starter_prompt(profile) + "\n```\n")

    out.append("## 现在在做什么\n")
    for focus in profile["current_focus"]:
        out.append(f"### {focus['title']}\n{focus['summary']}\n\n- **下一步**：{focus['next_step']}\n")

    out.append("## 创作习惯速览\n")
    out.append("| 习惯 | 说明 | 怎么配合 |")
    out.append("|---|---|---|")
    for habit in profile["creative_habits"]:
        out.append(
            f"| **{md_inline(habit['title'])}** | {md_inline(habit['summary'])} | {md_inline(habit['how_to_apply'])} |"
        )
    out.append("\n## 做事风格\n")
    for item in profile["working_style"]:
        out.append(f"- **{md_inline(item['title'])}**：{item['summary']}")

    out.append("\n## 做过的事\n")
    timeline = sorted(profile["timeline"], key=lambda e: e["date"], reverse=True)
    for event in timeline[:7]:
        out.append(
            f"- **{fmt_date(event['date'])}** · {event['title']} `{status_label(profile, event['status'])}`  \n"
            f"  {event['summary']}"
        )
    out.append(f"\n[查看完整时间线]({links['ai_profile']}#时间线最新在前)\n")

    out.append("## 项目\n")
    for project in profile["projects"]:
        plinks = " · ".join(f"[{l['label']}]({l['url']})" for l in project.get("links", []))
        suffix = f"　{plinks}" if plinks else ""
        out.append(
            f"- **{project['name']}** `{status_label(profile, project['status'])}` — {project['summary']}{suffix}"
        )

    out.append("\n## 公开 GitHub 动态\n")
    if snapshot:
        out.append(
            f"> 由 `sync_github.py` 自动同步；快照时间 {fmt_dt(snapshot['fetched_at'])}（北京时间）。"
            f"页面打开时会直接读取 GitHub 实时事件。\n"
        )
        events = snapshot.get("events", [])
        if events:
            for event in events[:5]:
                out.append(f"- `{fmt_date(event['created_at'])}` {event['summary']}")
        else:
            out.append("- 暂无公开动态。")
    else:
        out.append("> 尚未同步首次公开动态快照。GitHub Actions 会在推送到主分支后自动生成。")
    out.append("")

    out.append("## 这个档案怎么保持更新\n")
    out.append("- **内容源**：只改 [`profile.json`](profile.json)，或运行 `python update_profile.py`；不要手改生成文件。")
    out.append("- **自动同步**：GitHub Actions 每小时抓取公开仓库与公开事件到 `github_snapshot.json`，然后重新生成本页和网页。")
    out.append("- **给 AI 的维护说明**：[AGENTS.md](AGENTS.md)。")
    out.append("- **提醒**：GitHub 活动可以自动更新；‘当前重点、创作习惯、做过的事’等需要用户或 AI 助手确认后更新。")
    out.append(f"\n_内容更新 {fmt_date(profile['updated_at'])} · {GENERATED_NOTE}_\n")
    return "\n".join(out).rstrip() + "\n"


def generate_llms(profile: dict[str, Any]) -> str:
    ident = profile["identity"]
    links = profile["links"]
    out = [
        f"# {ident['handle']} · AI Profile",
        "",
        f"> {ident['tagline']} {ident['summary']}",
        "> 给 AI 协作者的公开档案：先读 AI_PROFILE.md；需要结构化数据时读 profile.json。最新用户要求优先于本档案。",
        "",
        "## Core",
        f"- [AI_PROFILE.md]({links['ai_profile']}): 中文速读版；沟通方式、创作习惯、做事风格、红线、当前重点、时间线。",
        f"- [profile.json]({links['profile_raw']}): 机器可读的完整档案（schema {profile['schema_version']}）。",
        f"- [profile.schema.json]({links['site']}profile.schema.json): JSON Schema，说明字段与状态值。",
        f"- [AGENTS.md]({links['site']}AGENTS.md): 给维护档案的 AI 的规则和更新步骤。",
        "",
        "## Optional",
        f"- [网页版]({links['site']}): 可视化档案、复制给 AI 的启动提示词、实时 GitHub 动态。",
        f"- [llms.txt]({links['llms']}): 本索引。",
        f"- [GitHub 仓库]({links['repo']}): issues / pull requests / 历史记录。",
        f"- [墨刃在线试玩](https://1zhixiaoxiaoliang.github.io/moran/): 当前公开可玩项目。",
        "",
        "## Freshness",
        f"- 内容最后更新：{profile['updated_at']}",
        "- 公开 GitHub 动态：GitHub Actions 每小时同步；网页实时读取 GitHub public events。",
        "- README / AI_PROFILE.md / index.html are generated from profile.json.",
        "",
    ]
    return "\n".join(out)


def generate_sitemap(profile: dict[str, Any]) -> str:
    site = profile["links"]["site"]
    lastmod = profile["updated_at"][:10]
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        "  <url>\n"
        f"    <loc>{html.escape(site)}</loc>\n"
        f"    <lastmod>{lastmod}</lastmod>\n"
        "    <changefreq>daily</changefreq>\n"
        "    <priority>1.0</priority>\n"
        "  </url>\n"
        "</urlset>\n"
    )


def generate_robots(profile: dict[str, Any]) -> str:
    site = profile["links"]["site"]
    return (
        "User-agent: *\n"
        "Allow: /\n"
        "\n"
        "# AI-readable profile: AI_PROFILE.md, profile.json, llms.txt\n"
        f"Sitemap: {site}sitemap.xml\n"
    )


def safe_json_for_script(data: Any) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def generate_html(profile: dict[str, Any], snapshot: dict[str, Any] | None) -> str:
    if not TEMPLATE_PATH.exists():
        raise FileNotFoundError(f"Missing template: {TEMPLATE_PATH}")
    template = TEMPLATE_PATH.read_text(encoding="utf-8")
    if "__PROFILE_DATA__" not in template or "__GITHUB_SNAPSHOT__" not in template:
        raise ValueError("Template is missing required data placeholders.")
    out = template.replace("__PROFILE_DATA__", safe_json_for_script(profile))
    out = out.replace("__GITHUB_SNAPSHOT__", safe_json_for_script(snapshot or {}))
    return out


def main() -> int:
    profile = load_profile()
    snapshot = load_snapshot()
    outputs: dict[str, str] = {
        "AI_PROFILE.md": generate_ai_profile(profile, snapshot),
        "README.md": generate_readme(profile, snapshot),
        "llms.txt": generate_llms(profile),
        "index.html": generate_html(profile, snapshot),
        "sitemap.xml": generate_sitemap(profile),
        "robots.txt": generate_robots(profile),
    }
    for name, content in outputs.items():
        path = ROOT / name
        path.write_text(content, encoding="utf-8", newline="\n")
        print(f"wrote {name} ({len(content.encode('utf-8'))} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
