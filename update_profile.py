#!/usr/bin/env python3
"""Small command-line editor for profile.json, for humans and AI assistants.

Examples:
  python update_profile.py timeline add --date 2027-01-02 --title "新进展" \
      --summary "做了什么" --status done --project wuming-xingzhe --tags "3D,角色"
  python update_profile.py focus set --project wuming-xingzhe --title "当前重点标题" \
      --summary "当前重点说明" --next-step "下一步最小动作" --updated 2027-01-02
  python update_profile.py focus list
  python update_profile.py rebuild

Every mutation updates updated_at and rebuilds generated files.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
PROFILE_PATH = ROOT / "profile.json"
TIMELINE_STATUSES = ["done", "ongoing", "planned", "paused", "archived"]


def now_utc() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def load() -> dict[str, Any]:
    return json.loads(PROFILE_PATH.read_text(encoding="utf-8"))


def save(profile: dict[str, Any]) -> None:
    profile["updated_at"] = now_utc()
    PROFILE_PATH.write_text(json.dumps(profile, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")


def rebuild() -> int:
    # Import here so running update_profile.py always works from any cwd.
    sys.path.insert(0, str(ROOT))
    import build_profile

    return build_profile.main()


def make_event_id(profile: dict[str, Any], date: str, title: str) -> str:
    digest = hashlib.sha1(f"{date}|{title}".encode("utf-8")).hexdigest()[:6]
    base = f"{date}-{digest}"
    existing = {event["id"] for event in profile.get("timeline", [])}
    candidate = base
    n = 2
    while candidate in existing:
        candidate = f"{base}-{n}"
        n += 1
    return candidate


def cmd_timeline_add(args: argparse.Namespace) -> int:
    profile = load()
    valid_projects = {project["id"] for project in profile.get("projects", [])}
    for project_id in args.project or []:
        if project_id not in valid_projects:
            print(f"Unknown project_id: {project_id}. Valid: {sorted(valid_projects)}", file=sys.stderr)
            return 2
    event = {
        "id": make_event_id(profile, args.date, args.title),
        "date": args.date,
        "title": args.title,
        "summary": args.summary,
        "status": args.status,
        "project_ids": args.project or [],
        "tags": [tag.strip() for tag in (args.tags or "").split(",") if tag.strip()],
        "source": args.source or "用户或 AI 助手确认",
    }
    profile.setdefault("timeline", []).append(event)
    profile["timeline"].sort(key=lambda e: e["date"], reverse=True)
    save(profile)
    print(f"Added timeline event {event['id']}; updated_at -> {profile['updated_at']}")
    return rebuild()


def cmd_focus_set(args: argparse.Namespace) -> int:
    profile = load()
    valid_projects = {project["id"] for project in profile.get("projects", [])}
    if args.project and args.project not in valid_projects:
        print(f"Unknown project_id: {args.project}. Valid: {sorted(valid_projects)}", file=sys.stderr)
        return 2
    focus = {
        "project_id": args.project or "",
        "title": args.title,
        "summary": args.summary,
        "next_step": args.next_step,
        "updated": args.updated,
    }
    current = profile.setdefault("current_focus", [])
    current = [item for item in current if not (args.project and item.get("project_id") == args.project)]
    current.insert(0, focus)
    profile["current_focus"] = current
    save(profile)
    print(f"Updated current focus for {args.project or 'general'}; updated_at -> {profile['updated_at']}")
    return rebuild()


def cmd_focus_list(_: argparse.Namespace) -> int:
    profile = load()
    for i, item in enumerate(profile.get("current_focus", []), 1):
        print(f"{i}. [{item.get('project_id', '-')}] {item['title']} ({item['updated']})")
        print(f"   {item['summary']}")
        print(f"   下一步：{item['next_step']}")
    return 0


def cmd_focus_remove(args: argparse.Namespace) -> int:
    profile = load()
    current = profile.get("current_focus", [])
    kept = [item for item in current if item.get("project_id") != args.project]
    if len(kept) == len(current):
        print(f"No current focus for {args.project}", file=sys.stderr)
        return 1
    profile["current_focus"] = kept
    save(profile)
    print(f"Removed current focus for {args.project}")
    return rebuild()


def cmd_rebuild(_: argparse.Namespace) -> int:
    return rebuild()


def main() -> int:
    parser = argparse.ArgumentParser(description="Edit profile.json safely and rebuild generated files.")
    sub = parser.add_subparsers(dest="command", required=True)

    timeline = sub.add_parser("timeline", help="manage timeline events")
    tsub = timeline.add_subparsers(dest="timeline_command", required=True)
    tadd = tsub.add_parser("add", help="add a timeline event")
    tadd.add_argument("--date", required=True, help="ISO date, e.g. 2027-01-02")
    tadd.add_argument("--title", required=True)
    tadd.add_argument("--summary", required=True)
    tadd.add_argument("--status", required=True, choices=TIMELINE_STATUSES)
    tadd.add_argument("--project", action="append", default=[], help="project id (repeatable)")
    tadd.add_argument("--tags", default="", help="comma-separated tags")
    tadd.add_argument("--source", default="")
    tadd.set_defaults(func=cmd_timeline_add)

    focus = sub.add_parser("focus", help="manage current focus")
    fsub = focus.add_subparsers(dest="focus_command", required=True)
    fset = fsub.add_parser("set", help="add or replace current focus for a project")
    fset.add_argument("--project", default="")
    fset.add_argument("--title", required=True)
    fset.add_argument("--summary", required=True)
    fset.add_argument("--next-step", required=True)
    fset.add_argument("--updated", required=True, help="ISO date, e.g. 2027-01-02")
    fset.set_defaults(func=cmd_focus_set)
    flist = fsub.add_parser("list", help="show current focus")
    flist.set_defaults(func=cmd_focus_list)
    frem = fsub.add_parser("remove", help="remove current focus for a project")
    frem.add_argument("--project", required=True)
    frem.set_defaults(func=cmd_focus_remove)

    rebuild_parser = sub.add_parser("rebuild", help="rebuild generated files from profile.json")
    rebuild_parser.set_defaults(func=cmd_rebuild)

    args = parser.parse_args()
    try:
        return args.func(args)
    except Exception as exc:  # keep CLI errors short
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
