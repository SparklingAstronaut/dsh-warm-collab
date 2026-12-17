#!/usr/bin/env python3
"""Build abstract, color-led icon candidates without touching the installed plugin."""
from pathlib import Path

HERE = Path(__file__).resolve().parent


def svg(body, defs=""):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36" fill="none">\n'
        f"  <defs>{defs}</defs>\n{body}\n</svg>\n"
    )


def toggle(body, defs=""):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">\n'
        f"  <defs>{defs}</defs>\n{body}\n</svg>\n"
    )


def lin(gid, a, b):
    return (
        f'<linearGradient id="{gid}" x1="0" y1="0" x2="0.8" y2="1">'
        f'<stop stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>'
    )


duotone = {
    "1A": ("杏桃 × 暮紫", ("#FFC17A", "#FF755F"), ("#C6B2FF", "#7468EC"), "暖杏一碰冷紫，重合处变成柔和的莓色。"),
    "1B": ("柚橙 × 青瓷", ("#FFC361", "#F37D42"), ("#8BE0CB", "#25A99C"), "橙色负责暖，青绿把它往清爽里拉。"),
    "1C": ("莓果 × 蓝墨", ("#FFA0B5", "#F24F7A"), ("#A7B8FF", "#5662E8"), "更高饱和的一对，像傍晚的粉、蓝两层天光。"),
}

spectrum = {
    "2A": ("珊瑚 · 蜜杏 · 琥珀", ("#FF6B5E", "#FFA45F", "#FFC857"), "整体调暖的一截色谱，像傍晚最后一段日光。"),
    "2B": ("柿子 · 蜜糖 · 薄荷", ("#FF7E4D", "#FFD16B", "#79C9B6"), "最像一杯水果茶的三色，暖里带一点清新。"),
    "2C": ("玫果 · 紫罗兰 · 靛蓝", ("#FF6F95", "#B594FF", "#5E82E7"), "更鲜明的冷紫撞暖粉，识别度最高。"),
}

aura = {
    "3A": ("蜜桃晚霞", ("#FFF4D4", "#FFC89B", "#FF8C86"), "从奶油蜜桃过渡到晚霞粉，最轻、最软的一团。"),
    "3B": ("杏子奶油", ("#FFF9DB", "#FFD786", "#F69A5B"), "奶油黄到熟杏橙，偏日常、偏食物感的暖。"),
    "3C": ("玫瑰雾", ("#FFF0F8", "#FFBAD1", "#C18AFF"), "粉到紫的雾，既有暖意又带一点夜里霓虹的感觉。"),
}

for code, (name, warm, cool, _) in duotone.items():
    defs = lin("warmGrad", *warm) + lin("coolGrad", *cool)
    plugin = svg(
        '  <g>\n'
        '    <rect x="5.2" y="6.4" width="14.7" height="23.2" rx="7.35" transform="rotate(-19 12.55 18)" fill="url(#warmGrad)" opacity=".95"/>\n'
        '    <rect x="16.2" y="6.4" width="14.7" height="23.2" rx="7.35" transform="rotate(19 23.55 18)" fill="url(#coolGrad)" opacity=".82"/>\n'
        '  </g>',
        defs,
    )
    on = toggle(
        '  <circle cx="9.2" cy="12" r="4.8" fill="url(#warmGrad)"/>\n'
        '  <circle cx="14.8" cy="12" r="4.8" fill="url(#coolGrad)" opacity=".82"/>',
        defs,
    )
    off = toggle(
        '  <g fill="none" stroke="#8D949E" stroke-width="1.6">\n'
        '    <circle cx="9.2" cy="12" r="4.8"/>\n'
        '    <circle cx="14.8" cy="12" r="4.8" opacity=".55"/>\n'
        '  </g>'
    )
    for suffix, content in (("plugin", plugin), ("toggle-on", on), ("toggle-off", off)):
        (HERE / f"{code}-{suffix}.svg").write_text(content, encoding="utf-8")

for code, (name, colors, _) in spectrum.items():
    defs = "".join(
        f'<linearGradient id="bar{i}" x1="0" y1="0" x2="0.5" y2="1">'
        f'<stop stop-color="{color}"/><stop offset="1" stop-color="{color}" stop-opacity=".72"/></linearGradient>'
        for i, color in enumerate(colors, 1)
    )
    bars = "\n".join(
        f'    <rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="url(#bar{i})"/>'
        for i, (x, y, w, h, rx) in enumerate(
            ((6.1, 10.2, 6.4, 17.8, 3.2), (15, 5.2, 6.8, 25.6, 3.4), (23.9, 12.1, 6.3, 13.6, 3.15)), 1
        )
    )
    plugin = svg(f'  <g transform="rotate(-9 18 18)">\n{bars}\n  </g>', defs)
    small = "\n".join(
        f'    <rect x="{x}" y="{y}" width="2.9" height="{h}" rx="1.45" fill="{color}"/>'
        for x, y, h, color in ((5.9, 11, 7, colors[0]), (10.55, 5.8, 12.6, colors[1]), (15.2, 9.3, 9.3, colors[2]))
    )
    on = toggle(f"  <g>\n{small}\n  </g>")
    off = toggle(
        '  <g fill="none" stroke="#8D949E" stroke-width="1.3">\n'
        '    <rect x="5.9" y="11" width="2.9" height="7" rx="1.45"/>\n'
        '    <rect x="10.55" y="5.8" width="2.9" height="12.6" rx="1.45"/>\n'
        '    <rect x="15.2" y="9.3" width="2.9" height="9.3" rx="1.45"/>\n'
        '  </g>'
    )
    for suffix, content in (("plugin", plugin), ("toggle-on", on), ("toggle-off", off)):
        (HERE / f"{code}-{suffix}.svg").write_text(content, encoding="utf-8")

for code, (name, colors, _) in aura.items():
    stops = (
        f'<stop stop-color="{colors[0]}"/><stop offset=".36" stop-color="{colors[1]}"/>'
        f'<stop offset=".78" stop-color="{colors[2]}"/><stop offset="1" stop-color="{colors[2]}" stop-opacity="0"/>'
    )
    defs = f'<radialGradient id="glow" cx="38%" cy="32%" r="70%">{stops}</radialGradient>'
    plugin = svg('  <circle cx="18" cy="18" r="15.5" fill="url(#glow)"/>', defs)
    smalldefs = f'<radialGradient id="glowSmall" cx="38%" cy="32%" r="70%">{stops}</radialGradient>'
    on = toggle('  <circle cx="12" cy="12" r="8.2" fill="url(#glowSmall)"/>', smalldefs)
    off = toggle(
        '  <circle cx="12" cy="12" r="7.2" fill="none" stroke="#8D949E" stroke-width="1.6"/>\n'
        '  <circle cx="12" cy="12" r="1.8" fill="#8D949E" opacity=".6"/>'
    )
    for suffix, content in (("plugin", plugin), ("toggle-on", on), ("toggle-off", off)):
        (HERE / f"{code}-{suffix}.svg").write_text(content, encoding="utf-8")

rows = []
for direction, data, blurb in (
    ("01", duotone, "两片半透明色形相叠，第二色覆上来，重合处混成第三色。没有物件，只有“暖色 + 另一种声音”碰在一起。"),
    ("02", spectrum, "三根圆头色条错落站在一起，像一小截色谱。颜色的关系本身就是标记，不讲任何具体东西。"),
    ("03", aura, "颜色从中心亮处向边缘化开，没有硬轮廓。暖意靠光的过渡，而不是一个形状。"),
):
    cards = []
    for code, (name, *rest) in data.items():
        description = rest[-1]
        swatches = rest[0] if direction != "03" else rest[0]
        if direction == "01":
            swatches = [rest[0][0], rest[1][1], rest[0][1], rest[1][0]]
        elif direction == "03":
            swatches = list(rest[0])
        swatch_html = "".join(
            f'<span class="swatch" style="background:{color}" title="{color}"></span>' for color in swatches
        )
        card = f"""
      <article class="card">
        <div class="art"><img class="plugin" src="{code}-plugin.svg" alt="{name} 插件图标"></div>
        <div class="cardbody">
          <div class="eyebrow">{code}</div>
          <h3>{name}</h3>
          <p>{description}</p>
          <div class="swatches">{swatch_html}</div>
          <div class="themes">
            <div class="theme light"><span class="lab">浅色</span><span class="toggle"><img src="{code}-toggle-on.svg" alt=""><b>开</b></span><span class="toggle"><img src="{code}-toggle-off.svg" alt=""><b>关</b></span></div>
            <div class="theme dark"><span class="lab">深色</span><span class="toggle"><img src="{code}-toggle-on.svg" alt=""><b>开</b></span><span class="toggle"><img src="{code}-toggle-off.svg" alt=""><b>关</b></span></div>
          </div>
        </div>
      </article>"""
        cards.append(card)
    rows.append(f"""
  <section class="direction">
    <div class="lead"><span class="num">{direction}</span><div><h2>{["双色叠光", "色谱短条", "暖色雾团"][int(direction) - 1]}</h2><p>{blurb}</p></div></div>
    <div class="cards">{''.join(cards)}</div>
  </section>""")

html = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>暖流 · 第二轮图标方向</title>
<style>
  * {{ box-sizing: border-box; }}
  :root {{ font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif; }}
  body {{ margin: 0; padding: 32px 38px 34px; background: #f2f1ef; color: #1d2228; }}
  h1 {{ margin: 0 0 5px; font-size: 29px; letter-spacing: -.4px; }}
  .sub {{ margin: 0 0 24px; color: #6d737b; font-size: 13px; }}
  .direction {{ margin-bottom: 23px; }}
  .lead {{ display: flex; gap: 14px; align-items: flex-start; margin-bottom: 10px; }}
  .num {{ font-family: ui-monospace, SFMono-Regular, monospace; font-size: 13px; font-weight: 700; color: #a55229; padding-top: 5px; letter-spacing: 1px; }}
  .lead h2 {{ margin: 0 0 2px; font-size: 20px; }}
  .lead p {{ margin: 0; font-size: 13px; line-height: 1.5; color: #5e6671; }}
  .cards {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }}
  .card {{ display: flex; gap: 13px; align-items: flex-start; padding: 14px; background: #fffdfa; border: 1px solid #dfdbd3; border-radius: 15px; }}
  .art {{ flex: 0 0 92px; height: 116px; border-radius: 12px; background: #f3f1ec; display: flex; align-items: center; justify-content: center; }}
  .plugin {{ width: 88px; height: 88px; display: block; }}
  .cardbody {{ min-width: 0; flex: 1; }}
  .eyebrow {{ font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11px; font-weight: 700; color: #a55229; margin-bottom: 1px; }}
  .card h3 {{ margin: 0 0 4px; font-size: 16px; letter-spacing: -.2px; }}
  .card p {{ margin: 0 0 7px; font-size: 12px; line-height: 1.5; color: #555e69; min-height: 36px; }}
  .swatches {{ display: flex; gap: 4px; margin-bottom: 8px; }}
  .swatch {{ width: 15px; height: 15px; border-radius: 50%; display: inline-block; box-shadow: inset 0 0 0 1px rgba(0,0,0,.07); }}
  .themes {{ display: flex; flex-wrap: wrap; gap: 5px; }}
  .theme {{ border-radius: 7px; display: flex; align-items: center; gap: 2px; padding: 3px 4px 2px; }}
  .theme img {{ width: 20px; height: 20px; display: block; }}
  .theme.light {{ background: #fff; border: 1px solid #e5e0d7; }}
  .theme.dark {{ background: #202329; border: 1px solid #343841; }}
  .theme .lab {{ font-size: 9px; line-height: 1; white-space: nowrap; margin-right: 1px; }}
  .toggle {{ display: inline-flex; flex-direction: column; align-items: center; line-height: 1; }}
  .toggle b {{ font-weight: 400; font-size: 7px; opacity: .65; margin-top: -2px; }}
  .light .lab {{ color: #7a828d; }}
  .dark .lab {{ color: #aeb5c0; }}
  .example-label {{ font-weight: 600; color: #3c454f; }}
</style>
</head>
<body>
  <h1>暖流 · 颜色本身就是图标</h1>
  <p class="sub">第二轮：没有茶杯、火苗和太阳。每个方向 3 组颜色；左边是 36px 插件图标，右边是 24px 开关（浅/深底色、开/关都列了）。</p>
  {''.join(rows)}
  <p class="sub">2A 已选并装到插件里（暖调版）；其他只是备选，未安装。实际开关比样张略粗，并紧贴「完全权限」。</p>
</body>
</html>
"""

(HERE / "preview.html").write_text(html, encoding="utf-8")
print("generated", len(list(HERE.glob("*.svg"))), "svg files")
