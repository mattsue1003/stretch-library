#!/usr/bin/env python3
"""伸展資料庫：把兩份人工整理的清單寫成網頁用的資料檔。

用法：python3 -I build.py

一、videos.json（影片）→ data.js
  id YouTube 影片 ID；short true＝短影音；lang zh/en/ja/ko/es…；seconds 片長；views／likes 整理當下的紀錄
  parts[] 部位；scene 情境；aud[] 對象；tags[] 標籤；note 一句話說明
  標題與頻道來自 YouTube oEmbed（快取在 raw/oembed.json）；抓不到的影片（下架／私人／不開放嵌入）自動略過。

二、moves.json（動作圖鑑）→ moves-data.js ＋ img/<id>-0.jpg、-1.jpg
  照片來自公眾領域的 Free Exercise DB（github.com/yuhonas/free-exercise-db，Unlicense），
  id 就是該資料庫的動作 ID；中文名稱、步驟、劑量與提醒是依原文步驟重寫的。
  img/ 裡沒有的照片會自動抓回來並縮成 640 px 寬。
"""
import json, os, subprocess, sys, time, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "raw", "oembed.json")
PARTS = ["全身", "頸部", "肩膀", "胸部", "背部", "腰部", "手臂手腕", "髖部臀部", "大腿", "小腿足部"]
SCENES = {"日常保養", "晨間喚醒", "睡前放鬆", "辦公室久坐", "運動前暖身", "運動後收操", "痠痛舒緩"}
AUDS = {"一般", "初學者", "銀髮", "上班族", "運動族群"}
TYPES = {"靜態伸展", "動態伸展", "關節活動", "雙人協助"}
POSES = {"站姿", "坐椅子", "坐地板", "跪姿", "仰躺", "俯臥", "側躺"}
GEARS = {"徒手", "椅子", "牆面", "毛巾或彈力帶", "棍棒", "抗力球", "台階", "單槓"}
SRC = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/"


def curl(*args):
    return subprocess.run(["curl", "-sL", "-m", "30", *args], capture_output=True, text=True)


def fetch(vid):
    q = urllib.parse.urlencode({"url": f"https://www.youtube.com/watch?v={vid}", "format": "json"})
    r = curl("-A", "stretch-library-catalog", "https://www.youtube.com/oembed?" + q)
    try:
        d = json.loads(r.stdout)
        return {"title": d["title"], "channel": d["author_name"], "channelUrl": d["author_url"]}
    except Exception:  # Not Found = 已移除；Unauthorized = 不可嵌入或私人
        return {"error": (r.stdout or r.stderr or "no response").strip()[:80]}


def build_videos():
    path = os.path.join(HERE, "videos.json")
    if not os.path.exists(path):
        print("沒有 videos.json，略過影片")
        return
    vids = json.load(open(path, encoding="utf8"))
    ids = [v["id"] for v in vids]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        sys.exit(f"重複的影片 ID：{dup}")
    for v in vids:
        bad = (set(v["parts"]) - set(PARTS)) | ({v["scene"]} - SCENES) | (set(v["aud"]) - AUDS)
        if bad or not v["parts"] or not v["aud"]:
            sys.exit(f"{v['id']} 分類用了清單外的值：{bad}")
    cache = json.load(open(CACHE, encoding="utf8")) if os.path.exists(CACHE) else {}
    out, skipped = [], []
    for v in vids:
        vid = v["id"]
        if vid not in cache or "error" in cache[vid]:
            cache[vid] = fetch(vid)
            time.sleep(0.25)
        m = cache[vid]
        if "error" in m:
            skipped.append((vid, m["error"]))
            continue
        if v.get("short") and "vthumb" not in m:  # 少數短影音沒有直式縮圖（oar2）
            code = curl("-o", "/dev/null", "-w", "%{http_code}", "-I", f"https://i.ytimg.com/vi/{vid}/oar2.jpg").stdout.strip()
            if code in ("200", "404"):
                m["vthumb"] = code == "200"
        out.append({"id": vid, "vthumb": bool(m.get("vthumb")), "title": m["title"], "channel": m["channel"], "channelUrl": m["channelUrl"],
                    "short": bool(v.get("short")), "lang": v.get("lang", "zh"), "seconds": v.get("seconds"),
                    "views": v.get("views"), "likes": v.get("likes"),
                    "parts": v["parts"], "scene": v["scene"], "aud": v["aud"], "tags": v.get("tags", []), "note": v["note"]})
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    json.dump(cache, open(CACHE, "w", encoding="utf8"), ensure_ascii=False, indent=1)
    with open(os.path.join(HERE, "data.js"), "w", encoding="utf8") as f:
        f.write("// 由 build.py 產生，請勿手改\nwindow.STRETCH_UPDATED = %s;\nwindow.STRETCH_VIDEOS = %s;\n"
                % (json.dumps(time.strftime("%Y-%m-%d")), json.dumps(out, ensure_ascii=False, indent=1)))
    print(f"影片：寫入 {len(out)} 支（長 {sum(not v['short'] for v in out)}／短 {sum(v['short'] for v in out)}）；略過 {len(skipped)} 支")
    for s in skipped:
        print("  略過", *s)


def ai_images(mid):
    """raw/gen/stretchai_<id>.png（左右兩格的 3:2 圖）→ -0 起始、-1 完成（各半張）、-2 整張（卡片縮圖）"""
    outs = [os.path.join(HERE, "img", f"{mid}-{k}.jpg") for k in (0, 1, 2)]
    if all(os.path.exists(o) for o in outs):
        return
    from PIL import Image
    src = os.path.join(HERE, "raw", "gen", f"stretchai_{mid}.png")
    if not os.path.exists(src):
        sys.exit(f"缺 AI 示意圖原檔：{src}")
    im = Image.open(src).convert("RGB")
    w, h = im.size
    gap = round(w * 0.004)  # 中間的白色分隔線
    parts = [im.crop((0, 0, w // 2 - gap, h)), im.crop((w // 2 + gap, 0, w, h)), im]
    for part, out, width in zip(parts, outs, (480, 480, 640)):
        part = part.resize((width, round(part.height * width / part.width)), Image.LANCZOS)
        part.save(out, quality=82, optimize=True, progressive=True)


def build_moves():
    moves = json.load(open(os.path.join(HERE, "moves.json"), encoding="utf8"))
    # ai-moves.json：照片來源沒有的動作，圖是 AI 生成的示意圖（left/right/arrow 是生圖提示詞，不輸出）
    for m in json.load(open(os.path.join(HERE, "ai-moves.json"), encoding="utf8")):
        moves.append(dict({k: v for k, v in m.items() if k not in ("left", "right", "arrow")}, art="ai"))
    for key in ("id", "zh"):
        vals = [m[key] for m in moves]
        dup = {x for x in vals if vals.count(x) > 1}
        if dup:
            sys.exit(f"動作重複（{key}）：{dup}")
    for m in moves:
        bad = (set(m["parts"]) - set(PARTS)) | ({m["type"]} - TYPES) | ({m["pose"]} - POSES) | ({m["gear"]} - GEARS) | ({m["level"]} - {"入門", "進階"})
        if bad or not m["parts"] or not m["steps"] or not m["dose"]:
            sys.exit(f"{m['id']} 欄位有問題：{bad}")
    os.makedirs(os.path.join(HERE, "img"), exist_ok=True)
    for m in moves:
        if m.get("art") == "ai":
            ai_images(m["id"])
            continue
        for k in (0, 1):
            out = os.path.join(HERE, "img", f"{m['id']}-{k}.jpg")
            if os.path.exists(out):
                continue
            from PIL import Image
            tmp = out + ".src"
            curl("-o", tmp, f"{SRC}{urllib.parse.quote(m['id'])}/{k}.jpg")
            try:
                im = Image.open(tmp).convert("RGB")
            except Exception:
                sys.exit(f"抓不到照片：{m['id']}/{k}.jpg")
            im.thumbnail((640, 640))
            im.save(out, quality=80, optimize=True, progressive=True)
            os.remove(tmp)
    with open(os.path.join(HERE, "moves-data.js"), "w", encoding="utf8") as f:
        f.write("// 由 build.py 產生，請勿手改\nwindow.STRETCH_MOVES = %s;\n" % json.dumps(moves, ensure_ascii=False, indent=1))
    print(f"動作：寫入 {len(moves)} 個")


if __name__ == "__main__":
    build_moves()
    build_videos()
