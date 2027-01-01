#!/usr/bin/env python3
"""Validation for the AI profile data and generated outputs. Standard library only."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import build_profile  # noqa: E402

TIMELINE_STATUSES = {"done", "ongoing", "planned", "paused", "archived"}
PROJECT_STATUSES = {"live", "active", "maintained", "paused", "archived"}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
PRIVATE_PATTERNS = [
    r"[A-Za-z]:\\",
    r"\\Users\\",
    r"Desktop",
    r"舒浩杰",
    r"\bD:\\game\b",
    r"\bC:\\Users\b",
]


def fail(errors: list[str], message: str) -> None:
    errors.append(message)


def scan_private(path: Path, errors: list[str]) -> None:
    text = path.read_text(encoding="utf-8")
    for pat in PRIVATE_PATTERNS:
        if re.search(pat, text, flags=re.IGNORECASE):
            fail(errors, f"Possible private/local path marker in {path.name}: {pat}")


def main() -> int:
    errors: list[str] = []
    profile = json.loads((ROOT / "profile.json").read_text(encoding="utf-8"))
    schema = json.loads((ROOT / "profile.schema.json").read_text(encoding="utf-8"))

    for key in [
        "schema_version", "updated_at", "identity", "links", "quick_read", "communication",
        "creative_habits", "working_style", "creative_principles", "collaboration_protocol",
        "avoid", "projects", "current_focus", "timeline", "sources", "maintenance",
    ]:
        if key not in profile:
            fail(errors, f"Missing top-level key: {key}")

    ident = profile.get("identity", {})
    for key in ["handle", "display_name", "title", "tagline", "summary", "primary_language", "public_github", "scope_note"]:
        if not ident.get(key):
            fail(errors, f"Missing identity.{key}")
    if ident.get("handle") != "1zhixiaoxiaoliang":
        fail(errors, "Unexpected handle")

    project_ids = [p["id"] for p in profile.get("projects", [])]
    if len(project_ids) != len(set(project_ids)):
        fail(errors, "Duplicate project ids")
    project_set = set(project_ids)
    for p in profile.get("projects", []):
        for key in ["id", "name", "kind", "status", "period", "summary", "highlights", "tech", "links", "notes"]:
            if key not in p:
                fail(errors, f"Project {p.get('id', '?')} missing {key}")
        if p.get("status") not in PROJECT_STATUSES:
            fail(errors, f"Project {p.get('id')} has unknown status {p.get('status')}")
        for link in p.get("links", []):
            if not str(link.get("url", "")).startswith("https://"):
                fail(errors, f"Project {p.get('id')} has non-https link")
        for text in [p.get("summary", ""), p.get("notes", ""), *p.get("highlights", []), *p.get("tech", [])]:
            if not isinstance(text, str):
                fail(errors, f"Project {p.get('id')} has non-string text")

    habit_ids = [h["id"] for h in profile.get("creative_habits", [])]
    if len(habit_ids) != len(set(habit_ids)):
        fail(errors, "Duplicate habit ids")
    for h in profile.get("creative_habits", []):
        for key in ["id", "title", "summary", "how_to_apply", "keywords"]:
            if not h.get(key):
                fail(errors, f"Habit {h.get('id', '?')} missing {key}")

    ws_ids = [h["id"] for h in profile.get("working_style", [])]
    if len(ws_ids) != len(set(ws_ids)):
        fail(errors, "Duplicate working_style ids")

    timeline = profile.get("timeline", [])
    if len(timeline) < 3:
        fail(errors, "Timeline is unexpectedly short")
    event_ids = [e["id"] for e in timeline]
    if len(event_ids) != len(set(event_ids)):
        fail(errors, "Duplicate timeline ids")
    for event in timeline:
        if not DATE_RE.match(str(event.get("date", ""))):
            fail(errors, f"Timeline {event.get('id')} has invalid date")
        if event.get("status") not in TIMELINE_STATUSES:
            fail(errors, f"Timeline {event.get('id')} has invalid status {event.get('status')}")
        for pid in event.get("project_ids", []):
            if pid not in project_set:
                fail(errors, f"Timeline {event.get('id')} references unknown project {pid}")
        for key in ["title", "summary", "source"]:
            if not event.get(key):
                fail(errors, f"Timeline {event.get('id')} missing {key}")

    for focus in profile.get("current_focus", []):
        if focus.get("project_id") and focus["project_id"] not in project_set:
            fail(errors, f"current_focus references unknown project {focus['project_id']}")
        for key in ["title", "summary", "next_step", "updated"]:
            if not focus.get(key):
                fail(errors, f"current_focus missing {key}")
        if not DATE_RE.match(str(focus.get("updated", ""))):
            fail(errors, "current_focus has invalid updated date")

    if not profile.get("schema_version"):
        fail(errors, "Missing schema_version")
    if schema.get("$schema") != "https://json-schema.org/draft/2020-12/schema":
        fail(errors, "Schema does not declare JSON Schema 2020-12")
    for key in profile.get("links", {}).values():
        if not str(key).startswith("https://"):
            fail(errors, f"Non-https link in profile.links: {key}")

    # Generated files must match the generator output.
    snapshot = build_profile.load_snapshot()
    expected = {
        "AI_PROFILE.md": build_profile.generate_ai_profile(profile, snapshot),
        "README.md": build_profile.generate_readme(profile, snapshot),
        "llms.txt": build_profile.generate_llms(profile),
        "index.html": build_profile.generate_html(profile, snapshot),
        "sitemap.xml": build_profile.generate_sitemap(profile),
        "robots.txt": build_profile.generate_robots(profile),
    }
    for name, content in expected.items():
        path = ROOT / name
        if not path.exists():
            fail(errors, f"Missing generated file: {name}")
            continue
        if path.read_text(encoding="utf-8") != content:
            fail(errors, f"Generated file is stale or hand-edited: {name}")
        scan_private(path, errors)
        if not content.strip():
            fail(errors, f"Generated file empty: {name}")

    scan_private(ROOT / "profile.json", errors)

    # Essential links and content hooks.
    readme = expected["README.md"]
    for needle in [
        "https://1zhixiaoxiaoliang.github.io/ai-profile/",
        "https://1zhixiaoxiaoliang.github.io/ai-profile/AI_PROFILE.md",
        "https://raw.githubusercontent.com/1zhixiaoxiaoliang/ai-profile/main/profile.json",
        "profile.json",
    ]:
        if needle not in readme:
            fail(errors, f"README missing expected needle: {needle}")
    html_text = expected["index.html"]
    if '"handle":"1zhixiaoxiaoliang"' not in html_text:
        fail(errors, "index.html is missing embedded profile data")
    if "__PROFILE_DATA__" in html_text or "__GITHUB_SNAPSHOT__" in html_text:
        fail(errors, "index.html still contains template placeholders")

    if errors:
        print("PROFILE VALIDATION FAILED")
        for err in errors:
            print(f" - {err}")
        return 1
    print(
        "PROFILE VALIDATION OK: "
        f"{len(profile['projects'])} projects, {len(profile['creative_habits'])} habits, "
        f"{len(profile['working_style'])} work-style items, {len(profile['timeline'])} timeline events"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
