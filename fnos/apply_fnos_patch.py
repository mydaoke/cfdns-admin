#!/usr/bin/env python3
"""飞牛 fnOS 版补丁：纯中文界面、跟随系统主题、我的 GitHub 仓库链接。

在复制 ../worker/worker.js 为 app/worker.mjs 之后执行。
"""
import json
import base64
import pathlib
import re
import sys

BASE = pathlib.Path(__file__).resolve().parent
PATH = BASE / "app" / "worker.mjs"
GH_URL = "https://github.com/mydaoke/cfdns-admin"
GH_SVG = (
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 '
    "0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04"
    "-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 "
    "1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605"
    "-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.535-1.523.105-3.176 "
    "0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 "
    "3.285-1.23 3.285-1.23.645 1.653.245 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 "
    "5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57"
    'C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>'
)


def main() -> None:
    s = PATH.read_text(encoding="utf-8")
    m1 = re.search(r"^const HTML_HEAD = (.*);$", s, re.M)
    m2 = re.search(r"^const MAIN_JS = (.*);$", s, re.M)
    if not m1 or not m2:
        print("worker.mjs format not recognized", file=sys.stderr)
        sys.exit(1)
    head = json.loads(m1.group(1))
    main_js = json.loads(m2.group(1))

    # 1) 样式与头部脚本：浅色/深色主题跟随 + 飞牛 JS SDK + 隐藏英文切换
    css = (BASE / "overrides.css").read_text(encoding="utf-8")
    head_extra = (BASE / "overrides_head.html").read_text(encoding="utf-8")
    if 'id="fnos-overrides"' not in head:
        block = '<style id="fnos-overrides">\n' + css + '\n</style>\n' + head_extra + '\n'
        head = head.replace("</head>", block + "</head>", 1)
    if 'name="theme-color"' not in head:
        head = head.replace(
            '<meta name="viewport" content="width=device-width, initial-scale=1">',
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta name="theme-color" content="#0b1120">',
            1,
        )
    # 浏览器本地访问时的标签页图标
    if 'rel="icon"' not in head:
        icon_b64 = base64.b64encode((BASE / "app" / "ui" / "images" / "icon_64.png").read_bytes()).decode("ascii")
        head = head.replace(
            "</head>",
            '<link rel="icon" type="image/png" href="data:image/png;base64,' + icon_b64 + '">\n</head>',
            1,
        )

    # 2) GitHub 仓库链接（带 GitHub 图标）
    if 'id="theme-toggle-top"' not in head:
        theme_btn = (
            '<button type="button" class="btn theme-toggle" id="theme-toggle-top" '
            'aria-label="主题切换" title="主题切换"></button>'
        )
        head = head.replace('<div class="top-actions">', '<div class="top-actions">\n      ' + theme_btn, 1)
        auth_btn = (
            '<button type="button" class="btn btn-sm theme-toggle" '
            'aria-label="主题切换" title="主题切换"></button>'
        )
        head = head.replace('<div class="auth-top">', '<div class="auth-top">' + auth_btn)
    if 'id="gh-link-top"' not in head:
        top_link = (
            '<a class="btn gh-link" id="gh-link-top" href="' + GH_URL +
            '" target="_blank" rel="noopener noreferrer" title="我的 GitHub 仓库" '
            'aria-label="我的 GitHub 仓库">' + GH_SVG + "</a>"
        )
        head = head.replace('<div class="top-actions">', '<div class="top-actions">\n      ' + top_link, 1)
    if 'class="auth-foot auth-gh"' not in head:
        auth_link = (
            '<a class="gh-inline gh-link" href="' + GH_URL +
            '" target="_blank" rel="noopener noreferrer" aria-label="我的 GitHub 仓库">' +
            GH_SVG + "GitHub 仓库</a>"
        )
        for key in ("setupFoot", "loginFoot"):
            pat = r'(<p class="auth-foot" data-i18n="' + key + r'">[^<]*</p>)'
            m = re.search(pat, head)
            if m:
                add = '\n    <p class="auth-foot auth-gh">' + auth_link + "</p>"
                head = head[: m.end(1)] + add + head[m.end(1):]

    # 3) 强制固定为中文，不读取浏览器/本地语言设置
    old_lang_init = """  let lang = 'zh';
  try {
    const saved = localStorage.getItem('cfdns_lang');
    if (saved === 'zh' || saved === 'en') lang = saved;
    else lang = ((navigator.language || 'zh').toLowerCase().indexOf('zh') === 0) ? 'zh' : 'en';
  } catch (e) {
    lang = ((navigator.language || 'zh').toLowerCase().indexOf('zh') === 0) ? 'zh' : 'en';
  }"""
    if old_lang_init in main_js:
        main_js = main_js.replace(old_lang_init, "  let lang = 'zh';", 1)
    elif "  let lang = 'zh';\n" in main_js and "localStorage.getItem('cfdns_lang')" not in main_js:
        pass
    else:
        print("language init block not found", file=sys.stderr)
        sys.exit(1)

    # 4) 暴露 toast 给主题切换按钮显示当前模式
    if "window.__cfdnsToast = toast" not in main_js:
        trimmed = main_js.rstrip()
        if trimmed.endswith("})();"):
            main_js = trimmed[:-5] + "  window.__cfdnsToast = toast;\n})();\n"
        else:
            print("main JS tail not recognized", file=sys.stderr)
            sys.exit(1)

    s = re.sub(
        r"^const HTML_HEAD = .*;$",
        lambda m: "const HTML_HEAD = " + json.dumps(head, ensure_ascii=False) + ";",
        s, count=1, flags=re.M,
    )
    s = re.sub(
        r"^const MAIN_JS = .*;$",
        lambda m: "const MAIN_JS = " + json.dumps(main_js, ensure_ascii=False) + ";",
        s, count=1, flags=re.M,
    )
    PATH.write_text(s, encoding="utf-8")
    print("fnOS patch applied: Chinese-only, theme switch, GitHub link")


if __name__ == "__main__":
    main()
