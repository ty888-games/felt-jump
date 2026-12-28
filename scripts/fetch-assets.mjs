#!/usr/bin/env node
/**
 * 下载并离线优化《绒毛奇遇》网络素材（角色透明 PNG + 背景 9:16 JPG）
 * 输出到 public/assets/{chars,bgs}/ 并同步复制到 douyin-app/assets/{chars,bgs}/
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const webAssets = path.join(rootDir, 'public', 'assets');
const dyAssets = path.join(rootDir, 'douyin-app', 'assets');
const sheetOut = process.argv[2] || '';

fs.mkdirSync(path.join(webAssets, 'chars'), { recursive: true });
fs.mkdirSync(path.join(webAssets, 'bgs'), { recursive: true });
fs.mkdirSync(path.join(dyAssets, 'chars'), { recursive: true });
fs.mkdirSync(path.join(dyAssets, 'bgs'), { recursive: true });

const pyCode = `
import io, os, sys, time, urllib.request, urllib.error
from PIL import Image, ImageOps, ImageDraw, ImageFilter

web_dir, dy_dir, sheet_out = sys.argv[1], sys.argv[2], sys.argv[3]

CHARS = [
    ('pikachu', 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/25.png'),
    ('squirtle', 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/7.png'),
    ('eevee', 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/133.png'),
    ('psyduck', 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/54.png'),
    ('jigglypuff', 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/39.png'),
    ('mario', 'https://upload.wikimedia.org/wikipedia/en/5/5c/Mario_by_Shigehisa_Nakaue.png'),
    ('patrick', 'https://upload.wikimedia.org/wikipedia/commons/2/28/Patrick_Star_character.png'),
    ('spongebob', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a2/SpongeBob_character.svg/330px-SpongeBob_character.svg.png'),
    ('tom-jerry', 'https://upload.wikimedia.org/wikipedia/commons/0/0d/Tom_and_Jerry_art_in_MultiVersus.png'),
    ('kirby', 'https://upload.wikimedia.org/wikipedia/en/4/4e/Kirby_Nintendo.png'),
    ('doraemon', 'https://upload.wikimedia.org/wikipedia/en/b/bd/Doraemon_character.png'),
]

BGS = [
    ('sky-clouds', 'https://upload.wikimedia.org/wikipedia/commons/9/9b/Blue_Sky_with_Fluffy_Clouds.jpg'),
    ('pastel-sunset', 'https://upload.wikimedia.org/wikipedia/commons/6/62/Pastel_clouds_at_sunset_in_Tuntorp.jpg'),
    ('starry-milkyway', 'https://upload.wikimedia.org/wikipedia/commons/9/92/Milky_Way_Starry_sky_at_Nan%27ao.jpg'),
    ('spring-meadow', 'https://upload.wikimedia.org/wikipedia/commons/e/e4/Green_Please_%28146827425%29.jpeg'),
    ('ink-shanshui', 'https://upload.wikimedia.org/wikipedia/commons/b/b6/%27Lofty_Hermitage_in_Cloudy_Mountains%27%2C_ink_on_paper_by_Fang_Fanghu.jpg'),
]

def download(url, retries=2):
    headers = {'User-Agent': 'FeltJumpAssetFetcher/1.0 (personal-prototype)'}
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < retries:
                wait = 3.5 * (attempt + 1)
                print(f'  429 rate limited, waiting {wait}s for {url}')
                time.sleep(wait)
                continue
            raise
        except Exception:
            if attempt < retries:
                time.sleep(2.0)
                continue
            raise

def has_real_alpha(im):
    alpha = im.split()[-1]
    mn, mx = alpha.getextrema()
    if mn >= 240:
        return False
    # check if edges are mostly transparent
    w, h = im.size
    corners = [alpha.getpixel((0, 0)), alpha.getpixel((w-1, 0)), alpha.getpixel((0, h-1)), alpha.getpixel((w-1, h-1))]
    return min(corners) < 128

def remove_white_bg(im):
    # flood-fill style simple outer near-white removal for non-alpha cutouts
    im = im.convert('RGBA')
    px = im.load()
    w, h = im.size
    visited = set()
    stack = []
    for x in range(w):
        stack.append((x, 0))
        stack.append((x, h - 1))
    for y in range(h):
        stack.append((0, y))
        stack.append((w - 1, y))
    while stack:
        x, y = stack.pop()
        if (x, y) in visited or x < 0 or y < 0 or x >= w or y >= h:
            continue
        r, g, b, a = px[x, y]
        if a > 0 and r > 238 and g > 238 and b > 238:
            visited.add((x, y))
            px[x, y] = (r, g, b, 0)
            stack.append((x + 1, y))
            stack.append((x - 1, y))
            stack.append((x, y + 1))
            stack.append((x, y - 1))
    return im

def save_char(cid, raw):
    im = Image.open(io.BytesIO(raw)).convert('RGBA')
    if not has_real_alpha(im):
        print(f'  [bg-strip] {cid} had opaque background, stripping outer white')
        im = remove_white_bg(im)
    alpha = im.split()[-1]
    mask = alpha.point(lambda p: 255 if p > 12 else 0)
    bbox = mask.getbbox()
    if bbox:
        im = im.crop(bbox)
    # Fit inside 180x180 centered on 192x192 transparent canvas
    target_box = 178
    w, h = im.size
    scale = min(target_box / max(1, w), target_box / max(1, h))
    nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    im = im.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new('RGBA', (192, 192), (0, 0, 0, 0))
    canvas.paste(im, ((192 - nw) // 2, (192 - nh) // 2), im)

    # Quantize slightly to keep PNG super compact & crisp for XHS/Douyin offline zip
    out_web = os.path.join(web_dir, 'chars', cid + '.png')
    out_dy = os.path.join(dy_dir, 'chars', cid + '.png')
    canvas.save(out_web, 'PNG', optimize=True)
    canvas.save(out_dy, 'PNG', optimize=True)
    sz = os.path.getsize(out_web)
    print(f'CHAR {cid:12s} {w}x{h} -> 192x192  alpha_ok={has_real_alpha(canvas)}  size={sz/1024:.1f} KB')
    return canvas, sz

def save_bg(bid, raw):
    im = Image.open(io.BytesIO(raw)).convert('RGB')
    w, h = im.size
    fitted = ImageOps.fit(im, (540, 960), method=Image.LANCZOS, centering=(0.5, 0.5))
    # Very gentle blur (0.7) so foreground platforms & sprites always pop clearly
    fitted = fitted.filter(ImageFilter.GaussianBlur(radius=0.6))
    out_web = os.path.join(web_dir, 'bgs', bid + '.jpg')
    out_dy = os.path.join(dy_dir, 'bgs', bid + '.jpg')
    fitted.save(out_web, 'JPEG', quality=80, optimize=True)
    fitted.save(out_dy, 'JPEG', quality=80, optimize=True)
    sz = os.path.getsize(out_web)
    print(f'BG   {bid:16s} {w}x{h} -> 540x960  size={sz/1024:.1f} KB')
    return fitted, sz

total = 0
char_imgs = []
bg_imgs = []
failed = []

for cid, url in CHARS:
    try:
        if 'wikimedia' in url:
            time.sleep(1.3)
        raw = download(url)
        im, sz = save_char(cid, raw)
        char_imgs.append((cid, im))
        total += sz
    except Exception as e:
        print(f'FAIL CHAR {cid}: {e}')
        failed.append(('char', cid, str(e)))

for bid, url in BGS:
    try:
        if 'wikimedia' in url:
            time.sleep(1.3)
        raw = download(url)
        im, sz = save_bg(bid, raw)
        bg_imgs.append((bid, im))
        total += sz
    except Exception as e:
        print(f'FAIL BG {bid}: {e}')
        failed.append(('bg', bid, str(e)))

print(f'TOTAL ASSETS SIZE: {total/1024:.1f} KB ({total/1024/1024:.2f} MiB)')
print(f'FAILED COUNT: {len(failed)}', failed)

if sheet_out:
    # Build contact sheet: checkerboard behind chars to verify transparency, plus 5 bgs
    sw, sh = 1280, 960
    sheet = Image.new('RGB', (sw, sh), (235, 232, 224))
    draw = ImageDraw.Draw(sheet)
    # Chars 6x2 at top
    cw, ch = 200, 210
    for i, (cid, im) in enumerate(char_imgs):
        col, row = i % 6, i // 6
        x0, y0 = 30 + col * (cw + 8), 20 + row * (ch + 12)
        # Checkerboard
        sq = 16
        for yy in range(0, 192, sq):
            for xx in range(0, 192, sq):
                color = (220, 220, 220) if ((xx // sq + yy // sq) % 2 == 0) else (190, 190, 190)
                draw.rectangle([x0 + xx, y0 + yy, x0 + xx + sq, y0 + yy + sq], fill=color)
        sheet.paste(im, (x0, y0), im)
        draw.text((x0 + 6, y0 + 194), cid, fill=(30, 30, 30))
    # BGs 5 in a row at bottom
    bw, bh = 230, 408
    for i, (bid, im) in enumerate(bg_imgs):
        x0 = 30 + i * (bw + 16)
        y0 = 490
        thumb = im.resize((bw, bh), Image.LANCZOS)
        sheet.paste(thumb, (x0, y0))
        draw.text((x0 + 6, y0 + bh + 6), bid, fill=(30, 30, 30))
    sheet.save(sheetOut := sheet_out, 'PNG')
    print('Saved contact sheet:', sheetOut)
`;

execFileSync('python3', ['-c', pyCode, webAssets, dyAssets, sheetOut], { stdio: 'inherit' });
