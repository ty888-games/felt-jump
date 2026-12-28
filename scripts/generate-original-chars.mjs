/**
 * 生成 15 款 100% 原创毛毡手办风透明 PNG 角色（256×256），同时写入：
 *   - public/assets/chars/
 *   - douyin-app/assets/chars/
 * 使用本机无头 Chrome 渲染 SVG（透明背景），并生成 5×3 预览接触表供目视验收。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const PUB_DIR = path.join(ROOT, 'public/assets/chars');
const DY_DIR = path.join(ROOT, 'douyin-app/assets/chars');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHEET_OUT = process.env.CONTACT_SHEET_OUT || '';

fs.mkdirSync(PUB_DIR, { recursive: true });
fs.mkdirSync(DY_DIR, { recursive: true });

function sharedDefs() {
  return `
    <defs>
      <radialGradient id="yBody" cx="38%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#FFF59E"/>
        <stop offset="50%" stop-color="#FFD53E"/>
        <stop offset="100%" stop-color="#F0A116"/>
      </radialGradient>
      <radialGradient id="creamBody" cx="38%" cy="26%" r="74%">
        <stop offset="0%" stop-color="#FFFFFF"/>
        <stop offset="60%" stop-color="#FFF5E4"/>
        <stop offset="100%" stop-color="#EBD7BE"/>
      </radialGradient>
      <radialGradient id="shibaBody" cx="38%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#FFD89E"/>
        <stop offset="52%" stop-color="#E5A250"/>
        <stop offset="100%" stop-color="#BD762D"/>
      </radialGradient>
      <radialGradient id="peachBody" cx="38%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#FFE0EA"/>
        <stop offset="55%" stop-color="#F7A8C2"/>
        <stop offset="100%" stop-color="#DB7B9C"/>
      </radialGradient>
      <radialGradient id="bearBody" cx="38%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#E3B386"/>
        <stop offset="55%" stop-color="#BD7E4E"/>
        <stop offset="100%" stop-color="#8C532E"/>
      </radialGradient>
      <radialGradient id="duckBody" cx="38%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#FFF9B8"/>
        <stop offset="55%" stop-color="#FFE15C"/>
        <stop offset="100%" stop-color="#EBB42A"/>
      </radialGradient>
      <radialGradient id="frogBody" cx="38%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#C8F0A8"/>
        <stop offset="55%" stop-color="#7CC468"/>
        <stop offset="100%" stop-color="#4B9142"/>
      </radialGradient>
      <radialGradient id="foxBody" cx="38%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#FFC68C"/>
        <stop offset="55%" stop-color="#F07F3E"/>
        <stop offset="100%" stop-color="#C75422"/>
      </radialGradient>
      <radialGradient id="sheepBody" cx="38%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#FFFFFF"/>
        <stop offset="62%" stop-color="#FFF4F0"/>
        <stop offset="100%" stop-color="#E8D2CC"/>
      </radialGradient>
      <radialGradient id="hamsterBody" cx="38%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#FFE2BA"/>
        <stop offset="58%" stop-color="#E8AE68"/>
        <stop offset="100%" stop-color="#BD7F3E"/>
      </radialGradient>
      <radialGradient id="whaleBody" cx="38%" cy="26%" r="74%">
        <stop offset="0%" stop-color="#A8E4FF"/>
        <stop offset="55%" stop-color="#4DA8E8"/>
        <stop offset="100%" stop-color="#2B72B8"/>
      </radialGradient>
      <radialGradient id="penguinBody" cx="38%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#8FD4F5"/>
        <stop offset="55%" stop-color="#428FC2"/>
        <stop offset="100%" stop-color="#275D8A"/>
      </radialGradient>
      <radialGradient id="dragonBody" cx="38%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#C4F5DE"/>
        <stop offset="55%" stop-color="#68C9A4"/>
        <stop offset="100%" stop-color="#3B9475"/>
      </radialGradient>
      <radialGradient id="chickBody" cx="38%" cy="28%" r="74%">
        <stop offset="0%" stop-color="#FFF8BA"/>
        <stop offset="54%" stop-color="#FFDA4A"/>
        <stop offset="100%" stop-color="#EFA31A"/>
      </radialGradient>
      <radialGradient id="belly" cx="50%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#FFFFFF"/>
        <stop offset="100%" stop-color="#FFF0C8"/>
      </radialGradient>
      <filter id="drop" x="-20%" y="-20%" width="140%" height="150%">
        <feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#241838" flood-opacity="0.22"/>
      </filter>
    </defs>
  `;
}

// 通用晶莹萌系大眼
function eyes(lx = -26, rx = 26, y = -12, r = 13) {
  return `
    <g transform="translate(${lx},${y})">
      <ellipse cx="0" cy="0" rx="${r * 0.88}" ry="${r}" fill="#2A1B24"/>
      <ellipse cx="${-r * 0.28}" cy="${-r * 0.3}" rx="${r * 0.34}" ry="${r * 0.38}" fill="#FFFFFF"/>
      <circle cx="${r * 0.28}" cy="${r * 0.3}" r="${r * 0.18}" fill="#FFFFFF" opacity="0.9"/>
    </g>
    <g transform="translate(${rx},${y})">
      <ellipse cx="0" cy="0" rx="${r * 0.88}" ry="${r}" fill="#2A1B24"/>
      <ellipse cx="${-r * 0.28}" cy="${-r * 0.3}" rx="${r * 0.34}" ry="${r * 0.38}" fill="#FFFFFF"/>
      <circle cx="${r * 0.28}" cy="${r * 0.3}" r="${r * 0.18}" fill="#FFFFFF" opacity="0.9"/>
    </g>
  `;
}

function cheeks(lx = -44, rx = 44, y = 6, color = '#FF827A') {
  return `
    <ellipse cx="${lx}" cy="${y}" rx="14" ry="8.5" fill="${color}" opacity="0.72"/>
    <ellipse cx="${rx}" cy="${y}" rx="14" ry="8.5" fill="${color}" opacity="0.72"/>
  `;
}

function smileMouth(y = 6, open = true) {
  if (!open) {
    return `<path d="M -13 ${y - 2} Q -6 ${y + 6} 0 ${y + 1} Q 6 ${y + 6} 13 ${y - 2}" fill="none" stroke="#3B2120" stroke-width="3.2" stroke-linecap="round"/>`;
  }
  return `
    <path d="M -9 ${y} Q 0 ${y - 5} 9 ${y} Q 7 ${y + 16} 0 ${y + 16} Q -7 ${y + 16} -9 ${y} Z" fill="#63292E"/>
    <path d="M -6 ${y + 8} Q 0 ${y + 5} 6 ${y + 8} Q 4 ${y + 14} 0 ${y + 14} Q -4 ${y + 14} -6 ${y + 8} Z" fill="#FF7F8A"/>
    <path d="M -14 ${y - 3} Q -6 ${y + 5} 0 ${y} Q 6 ${y + 5} 14 ${y - 3}" fill="none" stroke="#3B2120" stroke-width="3.2" stroke-linecap="round"/>
  `;
}

function paws(bodyColor = '#D98B0E', fillRef = 'url(#yBody)') {
  return `
    <g transform="translate(-32,68) rotate(18)">
      <ellipse cx="0" cy="0" rx="18" ry="20" fill="${bodyColor}"/>
      <ellipse cx="1" cy="-2" rx="15" ry="17" fill="${fillRef}"/>
    </g>
    <g transform="translate(32,66) rotate(-18)">
      <ellipse cx="0" cy="0" rx="18" ry="20" fill="${bodyColor}"/>
      <ellipse cx="-1" cy="-2" rx="15" ry="17" fill="${fillRef}"/>
    </g>
    <g transform="translate(-68,-12) rotate(-38)">
      <ellipse cx="0" cy="0" rx="16" ry="26" fill="${bodyColor}"/>
      <ellipse cx="2" cy="-2" rx="13" ry="23" fill="${fillRef}"/>
    </g>
    <g transform="translate(68,-16) rotate(42)">
      <ellipse cx="0" cy="0" rx="16" ry="26" fill="${bodyColor}"/>
      <ellipse cx="-2" cy="-2" rx="13" ry="23" fill="${fillRef}"/>
    </g>
  `;
}

function baseBody(edgeColor, fillRef, bellyRef = 'url(#belly)', stitch = '#FFF5C2') {
  return `
    <ellipse cx="0" cy="4" rx="72" ry="70" fill="${edgeColor}"/>
    <ellipse cx="0" cy="0" rx="70" ry="68" fill="${fillRef}"/>
    <path d="M -52 -32 A 58 56 0 0 1 52 -32" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity="0.62"/>
    <ellipse cx="0" cy="24" rx="46" ry="36" fill="${bellyRef}"/>
    <ellipse cx="0" cy="0" rx="63" ry="61" fill="none" stroke="${stitch}" stroke-width="2" stroke-dasharray="6 6" opacity="0.42"/>
  `;
}

const CHARS = [
  {
    id: 'sky-bunny',
    name: '飞天萌兔',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        <g transform="translate(-44,-72) rotate(-24)">
          <ellipse cx="0" cy="-6" rx="20" ry="38" fill="#E39A16"/>
          <ellipse cx="1" cy="-8" rx="18" ry="34" fill="url(#yBody)"/>
          <ellipse cx="2" cy="-10" rx="9" ry="22" fill="#FFE8A3"/>
        </g>
        <g transform="translate(44,-72) rotate(22)">
          <ellipse cx="0" cy="-6" rx="20" ry="38" fill="#E39A16"/>
          <ellipse cx="-1" cy="-8" rx="18" ry="34" fill="url(#yBody)"/>
          <ellipse cx="-2" cy="-10" rx="9" ry="22" fill="#FFE8A3"/>
        </g>
        <circle cx="-58" cy="28" r="15" fill="#FFF7D9" stroke="#E09412" stroke-width="2.5"/>
        ${paws('#E09210', 'url(#yBody)')}
        ${baseBody('#D98B0E', 'url(#yBody)')}
        <g transform="translate(0,42)">
          <path d="M -50 -6 Q 0 14 50 -6 Q 53 8 46 12 Q 0 28 -46 12 Q -53 8 -50 -6 Z" fill="#E5534B" stroke="#FFF6E8" stroke-width="2.2"/>
          <path d="M -28 2 L -25 16 M -8 6 L -7 19 M 12 6 L 11 19 M 30 2 L 27 16" stroke="#FFF7EB" stroke-width="5" stroke-linecap="round"/>
          <path d="M -32 8 Q -66 20 -78 46 Q -62 50 -52 40 Q -42 26 -22 14 Z" fill="#E5534B" stroke="#FFF6E8" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M -50 20 L -42 32 M -66 32 L -56 42" stroke="#FFF7EB" stroke-width="4.5" stroke-linecap="round"/>
        </g>
        <path d="M -9 -64 Q -2 -88 10 -78 Q 14 -72 5 -63 Z" fill="#FFDD4D" stroke="#FFF7C8" stroke-width="2"/>
        ${eyes(-24, 24, -12, 13)}
        ${cheeks(-42, 42, 7)}
        ${smileMouth(6, true)}
        <g transform="translate(0,-50)">
          <path d="M -24 2 Q 0 -6 24 2" fill="none" stroke="#7A4F38" stroke-width="5" stroke-linecap="round"/>
          <circle cx="-14" cy="-1" r="10" fill="#E8F6FF" stroke="#8F5D3E" stroke-width="3.5"/>
          <circle cx="14" cy="-1" r="10" fill="#E8F6FF" stroke="#8F5D3E" stroke-width="3.5"/>
          <path d="M -18 -5 Q -14 -9 -9 -5 M 10 -5 Q 14 -9 19 -5" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
        </g>
      </g>
    `,
  },
  {
    id: 'cloud-cat',
    name: '云朵奶猫',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        <polygon points="-58,-34 -44,-82 -14,-52" fill="#EBD7BE"/>
        <polygon points="-53,-36 -42,-74 -18,-50" fill="url(#creamBody)"/>
        <polygon points="-46,-42 -40,-64 -26,-48" fill="#FFB8C6"/>
        <polygon points="58,-34 44,-82 14,-52" fill="#EBD7BE"/>
        <polygon points="53,-36 42,-74 18,-50" fill="url(#creamBody)"/>
        <polygon points="46,-42 40,-64 26,-48" fill="#FFB8C6"/>
        <path d="M -60 28 Q -98 16 -86 -16" fill="none" stroke="#FFF8EB" stroke-width="16" stroke-linecap="round"/>
        <path d="M -60 28 Q -98 16 -86 -16" fill="none" stroke="#E5D0B8" stroke-width="3" stroke-linecap="round" opacity="0.5"/>
        ${paws('#DFC8B0', 'url(#creamBody)')}
        ${baseBody('#DFC8B0', 'url(#creamBody)', '#FFFFFF', '#D6B89A')}
        <path d="M -42 -48 Q -22 -64 -4 -50 M -12 -52 Q 0 -68 12 -52" fill="none" stroke="#C4DCF7" stroke-width="5" stroke-linecap="round" opacity="0.7"/>
        <g transform="translate(0,46)">
          <polygon points="0,0 -24,-12 -24,14" fill="#6BB6F0" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
          <polygon points="0,0 24,-12 24,14" fill="#6BB6F0" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
          <circle cx="0" cy="1" r="8" fill="#FFE066" stroke="#FFFFFF" stroke-width="2.5"/>
        </g>
        <path d="M -78 -2 L -56 2 M -76 10 L -54 8 M 78 -2 L 56 2 M 76 10 L 54 8" stroke="#C7A88C" stroke-width="2.6" stroke-linecap="round"/>
        ${eyes(-24, 24, -10, 12.5)}
        ${cheeks(-42, 42, 8, '#FFA0B2')}
        ${smileMouth(6, false)}
        <polygon points="0,-2 -6,-8 6,-8" fill="#FF8FA8"/>
      </g>
    `,
  },
  {
    id: 'mochi-shiba',
    name: '麻薯柴犬',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        <polygon points="-58,-30 -48,-76 -18,-50" fill="#B56E27"/>
        <polygon points="-53,-32 -45,-68 -22,-48" fill="url(#shibaBody)"/>
        <polygon points="-46,-38 -42,-58 -29,-46" fill="#FFE8C2"/>
        <polygon points="58,-30 48,-76 18,-50" fill="#B56E27"/>
        <polygon points="53,-32 45,-68 22,-48" fill="url(#shibaBody)"/>
        <polygon points="46,-38 42,-58 29,-46" fill="#FFE8C2"/>
        <circle cx="-64" cy="24" r="18" fill="#FFF3DB" stroke="#CC8840" stroke-width="3"/>
        ${paws('#B8722B', 'url(#shibaBody)')}
        ${baseBody('#B56E27', 'url(#shibaBody)', '#FFF8E8', '#FFE4B5')}
        <ellipse cx="-24" cy="-34" rx="10" ry="6" fill="#FFF7DE" transform="rotate(-14 -24 -34)"/>
        <ellipse cx="24" cy="-34" rx="10" ry="6" fill="#FFF7DE" transform="rotate(14 24 -34)"/>
        <ellipse cx="0" cy="14" rx="44" ry="30" fill="#FFF8E8"/>
        <g transform="translate(0,44)">
          <path d="M -48 -8 Q 0 12 48 -8 L 30 22 Q 0 36 -30 22 Z" fill="#5BC4A8" stroke="#FFFFFF" stroke-width="3" stroke-linejoin="round"/>
          <circle cx="0" cy="14" r="6" fill="#FFE675"/>
        </g>
        ${eyes(-24, 24, -10, 11.5)}
        ${cheeks(-44, 44, 8, '#FF8F7A')}
        <ellipse cx="0" cy="2" rx="7" ry="5" fill="#3B241A"/>
        ${smileMouth(9, true)}
      </g>
    `,
  },
  {
    id: 'peach-pig',
    name: '蜜桃猪猪',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        <ellipse cx="-48" cy="-46" rx="22" ry="20" fill="#D97395" transform="rotate(-24 -48 -46)"/>
        <ellipse cx="-47" cy="-45" rx="14" ry="12" fill="#FFD1DF" transform="rotate(-24 -47 -45)"/>
        <ellipse cx="48" cy="-46" rx="22" ry="20" fill="#D97395" transform="rotate(24 48 -46)"/>
        <ellipse cx="47" cy="-45" rx="14" ry="12" fill="#FFD1DF" transform="rotate(24 47 -45)"/>
        ${paws('#D47292', 'url(#peachBody)')}
        ${baseBody('#D47292', 'url(#peachBody)', '#FFEBF1', '#FFE0EC')}
        <g transform="translate(0,-68)">
          <polygon points="-24,14 -28,-10 -10,2 0,-18 10,2 28,-10 24,14" fill="#FFD54F" stroke="#FFF9DE" stroke-width="3" stroke-linejoin="round"/>
          <circle cx="0" cy="-16" r="4" fill="#FFFFFF"/>
        </g>
        ${eyes(-24, 24, -14, 12)}
        ${cheeks(-44, 44, 8, '#F26B94')}
        <ellipse cx="0" cy="10" rx="22" ry="15" fill="#FFC9D9" stroke="#D96B90" stroke-width="2.5"/>
        <ellipse cx="-7" cy="10" rx="3.5" ry="5" fill="#9E4262"/>
        <ellipse cx="7" cy="10" rx="3.5" ry="5" fill="#9E4262"/>
        <path d="M -10 31 Q 0 38 10 31" fill="none" stroke="#8F3B58" stroke-width="3.2" stroke-linecap="round"/>
      </g>
    `,
  },
  {
    id: 'astro-bear',
    name: '宇航小熊',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        <circle cx="-48" cy="-50" r="24" fill="#8A512C"/>
        <circle cx="-48" cy="-50" r="19" fill="url(#bearBody)"/>
        <circle cx="-48" cy="-50" r="11" fill="#F2CFA8"/>
        <circle cx="48" cy="-50" r="24" fill="#8A512C"/>
        <circle cx="48" cy="-50" r="19" fill="url(#bearBody)"/>
        <circle cx="48" cy="-50" r="11" fill="#F2CFA8"/>
        ${paws('#8A512C', 'url(#bearBody)')}
        ${baseBody('#8A512C', 'url(#bearBody)', '#F7E0C4', '#F0CFA8')}
        <!-- 太空头盔光环与星徽 -->
        <circle cx="0" cy="-4" r="78" fill="rgba(180,232,255,0.16)" stroke="#FFFFFF" stroke-width="3.5" opacity="0.82"/>
        <path d="M -52 -52 A 64 64 0 0 1 -16 -72" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity="0.72"/>
        <g transform="translate(0,48)">
          <rect x="-32" y="-12" width="64" height="22" rx="11" fill="#4672C4" stroke="#FFFFFF" stroke-width="2.5"/>
          <polygon points="0,-7 2.5,-1 9,-1 4,3 5.5,9 0,5.5 -5.5,9 -4,3 -9,-1 -2.5,-1" fill="#FFE066"/>
        </g>
        <ellipse cx="0" cy="10" rx="26" ry="20" fill="#FFF2DC"/>
        <ellipse cx="0" cy="3" rx="8" ry="6" fill="#3B2418"/>
        ${eyes(-24, 24, -12, 11.5)}
        ${cheeks(-44, 44, 6, '#F28A7A')}
        ${smileMouth(12, false)}
      </g>
    `,
  },
  {
    id: 'pudding-duck',
    name: '布丁小鸭',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        ${paws('#E09F18', 'url(#duckBody)')}
        ${baseBody('#E09F18', 'url(#duckBody)', '#FFFCE0', '#FFF6BA')}
        <!-- 头顶小荷叶 -->
        <g transform="translate(0,-66)">
          <ellipse cx="0" cy="0" rx="32" ry="12" fill="#5CB86E" stroke="#E4FCE8" stroke-width="2.5"/>
          <line x1="0" y1="0" x2="0" y2="-16" stroke="#469658" stroke-width="4" stroke-linecap="round"/>
          <path d="M 0 -16 Q 16 -24 22 -10 Q 10 -6 0 -16 Z" fill="#7CE08A"/>
        </g>
        <!-- 橙色小扁嘴 -->
        <ellipse cx="0" cy="10" rx="22" ry="12" fill="#FF9233" stroke="#FFF2D6" stroke-width="2.5"/>
        <path d="M -16 10 Q 0 18 16 10" fill="none" stroke="#C75E14" stroke-width="2.8" stroke-linecap="round"/>
        ${eyes(-25, 25, -12, 12)}
        ${cheeks(-44, 44, 8, '#FF7D75')}
        <!-- 蓝色小水手结 -->
        <g transform="translate(0,48)">
          <path d="M -30 -4 L 0 10 L 30 -4 L 18 14 L -18 14 Z" fill="#4BA3E8" stroke="#FFFFFF" stroke-width="2.2" stroke-linejoin="round"/>
        </g>
      </g>
    `,
  },
  {
    id: 'matcha-frog',
    name: '抹茶蛙蛙',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        <circle cx="-36" cy="-54" r="24" fill="#4B9142"/>
        <circle cx="-36" cy="-54" r="21" fill="url(#frogBody)"/>
        <circle cx="36" cy="-54" r="24" fill="#4B9142"/>
        <circle cx="36" cy="-54" r="21" fill="url(#frogBody)"/>
        ${paws('#4B9142', 'url(#frogBody)')}
        ${baseBody('#4B9142', 'url(#frogBody)', '#EEFAD9', '#D6F5C4')}
        <!-- 雨滴领结斗篷 -->
        <path d="M -52 38 Q 0 60 52 38 Q 42 66 0 70 Q -42 66 -52 38 Z" fill="#FFD94D" stroke="#FFFFFF" stroke-width="2.5"/>
        <circle cx="0" cy="48" r="7" fill="#FF7B59" stroke="#FFFFFF" stroke-width="2"/>
        <!-- 大圆眼在顶部隆起处 -->
        ${eyes(-36, 36, -54, 13)}
        ${cheeks(-42, 42, -6, '#FF8080')}
        <path d="M -26 -2 Q 0 24 26 -2" fill="none" stroke="#2D5E29" stroke-width="4" stroke-linecap="round"/>
        <ellipse cx="0" cy="4" rx="10" ry="6" fill="#FF8590" opacity="0.72"/>
      </g>
    `,
  },
  {
    id: 'dango-fox',
    name: '团子赤狐',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        <polygon points="-60,-28 -52,-84 -12,-50" fill="#BA4B1D"/>
        <polygon points="-55,-30 -48,-76 -16,-48" fill="url(#foxBody)"/>
        <polygon points="-48,-36 -44,-64 -26,-48" fill="#FFF7E6"/>
        <polygon points="60,-28 52,-84 12,-50" fill="#BA4B1D"/>
        <polygon points="55,-30 48,-76 16,-48" fill="url(#foxBody)"/>
        <polygon points="48,-36 44,-64 26,-48" fill="#FFF7E6"/>
        <!-- 白尖蓬松大尾巴 -->
        <g transform="translate(-56,28) rotate(-25)">
          <ellipse cx="-18" cy="0" rx="34" ry="22" fill="url(#foxBody)"/>
          <ellipse cx="-42" cy="-2" rx="14" ry="16" fill="#FFFFFF"/>
        </g>
        ${paws('#BA4B1D', 'url(#foxBody)')}
        ${baseBody('#BA4B1D', 'url(#foxBody)', '#FFF9EE', '#FFE4BF')}
        <path d="M -68 2 Q -26 24 0 18 Q 26 24 68 2 Q 66 56 0 66 Q -66 56 -68 2 Z" fill="#FFF9EE"/>
        <!-- 金铃铛红绳 -->
        <path d="M -46 42 Q 0 58 46 42" fill="none" stroke="#E0443E" stroke-width="6" stroke-linecap="round"/>
        <circle cx="0" cy="52" r="10" fill="#FFD94D" stroke="#FFF9DE" stroke-width="2.5"/>
        <circle cx="0" cy="52" r="2.6" fill="#9E6214"/>
        ${eyes(-24, 24, -12, 12)}
        ${cheeks(-44, 44, 6, '#FF887A')}
        <ellipse cx="0" cy="2" rx="7" ry="5" fill="#3B2118"/>
        ${smileMouth(9, true)}
      </g>
    `,
  },
  {
    id: 'berry-sheep',
    name: '草莓绵羊',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        <!-- 卷毛蓬松云朵外圈 -->
        <g fill="url(#sheepBody)" stroke="#DFC5BF" stroke-width="2.5">
          <circle cx="-54" cy="-34" r="26"/>
          <circle cx="-18" cy="-58" r="28"/>
          <circle cx="22" cy="-56" r="28"/>
          <circle cx="56" cy="-30" r="25"/>
          <circle cx="-64" cy="10" r="24"/>
          <circle cx="64" cy="10" r="24"/>
          <circle cx="-46" cy="48" r="24"/>
          <circle cx="46" cy="48" r="24"/>
        </g>
        <!-- 小羊角 -->
        <path d="M -42 -66 Q -62 -86 -44 -90 Q -32 -90 -30 -72" fill="#F2D096" stroke="#C99A55" stroke-width="3"/>
        <path d="M 42 -66 Q 62 -86 44 -90 Q 32 -90 30 -72" fill="#F2D096" stroke="#C99A55" stroke-width="3"/>
        ${paws('#C99A88', '#F2DFD5')}
        <ellipse cx="0" cy="2" rx="64" ry="60" fill="url(#sheepBody)"/>
        <ellipse cx="0" cy="0" rx="48" ry="44" fill="#FFE8DC"/>
        <!-- 头顶小草莓 -->
        <g transform="translate(0,-66)">
          <path d="M -12 0 Q 0 -18 12 0 Q 10 16 0 20 Q -10 16 -12 0 Z" fill="#F2576B" stroke="#FFFFFF" stroke-width="2"/>
          <path d="M -10 -4 Q 0 -12 10 -4 L 0 4 Z" fill="#63C776"/>
          <circle cx="-4" cy="4" r="1.6" fill="#FFF7D9"/><circle cx="4" cy="5" r="1.6" fill="#FFF7D9"/><circle cx="0" cy="11" r="1.6" fill="#FFF7D9"/>
        </g>
        ${eyes(-20, 20, -6, 11.5)}
        ${cheeks(-34, 34, 10, '#FF90A6')}
        ${smileMouth(8, false)}
      </g>
    `,
  },
  {
    id: 'cheese-hamster',
    name: '芝士仓鼠',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        <circle cx="-46" cy="-52" r="20" fill="#BA7B3A"/>
        <circle cx="-46" cy="-52" r="14" fill="#FFC4C8"/>
        <circle cx="46" cy="-52" r="20" fill="#BA7B3A"/>
        <circle cx="46" cy="-52" r="14" fill="#FFC4C8"/>
        ${paws('#BA7B3A', 'url(#hamsterBody)')}
        <!-- 鼓囊囊圆脸颊底座 -->
        <ellipse cx="0" cy="6" rx="76" ry="66" fill="#BA7B3A"/>
        <ellipse cx="0" cy="2" rx="74" ry="64" fill="url(#hamsterBody)"/>
        <ellipse cx="0" cy="26" rx="58" ry="38" fill="#FFF9ED"/>
        <!-- 头顶小三角奶酪 -->
        <g transform="translate(18,-62) rotate(14)">
          <polygon points="-20,12 20,12 6,-16" fill="#FFD94D" stroke="#FFF8D4" stroke-width="2.5" stroke-linejoin="round"/>
          <circle cx="-4" cy="5" r="3" fill="#E8A21A"/>
          <circle cx="7" cy="6" r="2.2" fill="#E8A21A"/>
        </g>
        ${eyes(-24, 24, -14, 12.5)}
        ${cheeks(-48, 48, 10, '#FF8F8C')}
        <ellipse cx="0" cy="-2" rx="6" ry="4.5" fill="#FF8C9C"/>
        ${smileMouth(6, true)}
        <!-- 抱一颗小葵花籽 -->
        <ellipse cx="0" cy="48" rx="14" ry="18" fill="#63534A" stroke="#FFFFFF" stroke-width="2"/>
        <path d="M -5 36 L -5 60 M 5 36 L 5 60" stroke="#EFE8DC" stroke-width="2"/>
      </g>
    `,
  },
  {
    id: 'star-whale',
    name: '星河蓝鲸',
    svg: `
      <g transform="translate(128,146)" filter="url(#drop)">
        <!-- 左右小鳍 & 小尾鳍 -->
        <ellipse cx="-72" cy="14" rx="22" ry="13" fill="#2B72B8" transform="rotate(-24 -72 14)"/>
        <ellipse cx="72" cy="14" rx="22" ry="13" fill="#2B72B8" transform="rotate(24 72 14)"/>
        <!-- 头顶水花喷泉 + 金星 -->
        <path d="M 0 -64 Q -12 -96 -28 -86 M 0 -64 Q 12 -96 28 -86" fill="none" stroke="#C8F0FF" stroke-width="7" stroke-linecap="round"/>
        <polygon points="0,-96 4,-86 14,-86 6,-80 9,-70 0,-76 -9,-70 -6,-80 -14,-86 -4,-86" fill="#FFE066" stroke="#FFFFFF" stroke-width="2"/>
        <ellipse cx="0" cy="4" rx="76" ry="64" fill="#2B72B8"/>
        <ellipse cx="0" cy="0" rx="74" ry="62" fill="url(#whaleBody)"/>
        <path d="M -52 -32 A 58 50 0 0 1 52 -32" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity="0.62"/>
        <ellipse cx="0" cy="30" rx="60" ry="30" fill="#EBF8FF"/>
        <path d="M -28 24 L -24 52 M 0 22 L 0 56 M 28 24 L 24 52" stroke="#B8E0FA" stroke-width="3" stroke-linecap="round"/>
        ${eyes(-28, 28, -4, 12.5)}
        ${cheeks(-48, 48, 12, '#FF9AB2')}
        ${smileMouth(12, false)}
      </g>
    `,
  },
  {
    id: 'candy-penguin',
    name: '奶糖企鹅',
    svg: `
      <g transform="translate(128,146)" filter="url(#drop)">
        <ellipse cx="-26" cy="70" rx="18" ry="10" fill="#FF9C38" stroke="#FFF2D6" stroke-width="2"/>
        <ellipse cx="26" cy="70" rx="18" ry="10" fill="#FF9C38" stroke="#FFF2D6" stroke-width="2"/>
        <ellipse cx="-68" cy="14" rx="16" ry="28" fill="#275D8A" transform="rotate(22 -68 14)"/>
        <ellipse cx="68" cy="14" rx="16" ry="28" fill="#275D8A" transform="rotate(-22 68 14)"/>
        ${baseBody('#275D8A', 'url(#penguinBody)', '#FFFFFF', '#A8DCF7')}
        <ellipse cx="0" cy="-12" rx="52" ry="38" fill="#FFFFFF"/>
        <!-- 粉色毛线帽 -->
        <path d="M -56 -32 Q 0 -92 56 -32 Z" fill="#FF7CA3" stroke="#FFFFFF" stroke-width="3"/>
        <rect x="-60" y="-42" width="120" height="18" rx="9" fill="#FFACC6" stroke="#FFFFFF" stroke-width="2.5"/>
        <circle cx="0" cy="-84" r="14" fill="#FFFFFF" stroke="#FFD6E4" stroke-width="2.5"/>
        <!-- 小橘嘴 -->
        <polygon points="-11,2 11,2 0,16" fill="#FF9D38" stroke="#FFF2D6" stroke-width="2" stroke-linejoin="round"/>
        ${eyes(-22, 22, -12, 11.5)}
        ${cheeks(-38, 38, 4, '#FF8FA8')}
      </g>
    `,
  },
  {
    id: 'rice-dragon',
    name: '年糕小龙',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        <!-- 小翅膀 -->
        <polygon points="-64,-6 -94,-24 -86,16" fill="#FF9466" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
        <polygon points="64,-6 94,-24 86,16" fill="#FF9466" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
        <!-- 珊瑚橙小背刺/头冠 -->
        <polygon points="-24,-62 -14,-82 -2,-66" fill="#FF895E" stroke="#FFFFFF" stroke-width="2"/>
        <polygon points="-4,-66 8,-86 20,-62" fill="#FFAA66" stroke="#FFFFFF" stroke-width="2"/>
        ${paws('#3B9475', 'url(#dragonBody)')}
        ${baseBody('#3B9475', 'url(#dragonBody)', '#FFFCE8', '#C8F5E0')}
        <ellipse cx="0" cy="4" rx="22" ry="12" fill="transparent"/>
        ${eyes(-24, 24, -14, 12)}
        ${cheeks(-44, 44, 6, '#FF8C82')}
        <circle cx="-6" cy="2" r="2.8" fill="#2A6B54"/>
        <circle cx="6" cy="2" r="2.8" fill="#2A6B54"/>
        ${smileMouth(12, true)}
        <!-- 小白肚条纹 -->
        <path d="M -26 42 Q 0 50 26 42 M -20 52 Q 0 58 20 52" fill="none" stroke="#E0C98D" stroke-width="3" stroke-linecap="round"/>
      </g>
    `,
  },
  {
    id: 'panda-bun',
    name: '芝麻熊猫',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        <circle cx="-48" cy="-50" r="22" fill="#2D2832"/>
        <circle cx="48" cy="-50" r="22" fill="#2D2832"/>
        ${paws('#2D2832', '#3B3442')}
        ${baseBody('#D6CEC2', '#FFFFFF', '#FFFFFF', '#E6E0D6')}
        <!-- 萌系黑眼圈 -->
        <ellipse cx="-26" cy="-12" rx="20" ry="18" fill="#2D2832" transform="rotate(-14 -26 -12)"/>
        <ellipse cx="26" cy="-12" rx="20" ry="18" fill="#2D2832" transform="rotate(14 26 -12)"/>
        <!-- 头顶小竹叶 -->
        <g transform="translate(0,-66)">
          <line x1="0" y1="6" x2="0" y2="-16" stroke="#4D9E5A" stroke-width="4" stroke-linecap="round"/>
          <path d="M 0 -14 Q -18 -26 -24 -10 Q -12 -4 0 -14 Z" fill="#6FD17D"/>
          <path d="M 0 -14 Q 18 -26 24 -10 Q 12 -4 0 -14 Z" fill="#88DE94"/>
        </g>
        <!-- 黑白小围巾 -->
        <path d="M -48 44 Q 0 60 48 44" fill="none" stroke="#63C776" stroke-width="10" stroke-linecap="round"/>
        <g transform="translate(-26,-12)">
          <circle cx="0" cy="0" r="8" fill="#FFFFFF"/>
          <circle cx="-2" cy="-2" r="4" fill="#1E1824"/>
          <circle cx="-3.5" cy="-3.5" r="1.8" fill="#FFFFFF"/>
        </g>
        <g transform="translate(26,-12)">
          <circle cx="0" cy="0" r="8" fill="#FFFFFF"/>
          <circle cx="2" cy="-2" r="4" fill="#1E1824"/>
          <circle cx="0.5" cy="-3.5" r="1.8" fill="#FFFFFF"/>
        </g>
        ${cheeks(-46, 46, 10, '#FF90A2')}
        <ellipse cx="0" cy="2" rx="8" ry="6" fill="#2D2832"/>
        ${smileMouth(9, false)}
      </g>
    `,
  },
  {
    id: 'sun-chick',
    name: '向日葵鸡',
    svg: `
      <g transform="translate(128,144)" filter="url(#drop)">
        <!-- 向日葵花瓣头套 -->
        <g>
          ${Array.from({ length: 12 })
            .map((_, i) => {
              const a = i * 30;
              const col = i % 2 === 0 ? '#FF8F24' : '#FFB833';
              return `<ellipse cx="0" cy="-76" rx="16" ry="26" fill="${col}" stroke="#FFF7D4" stroke-width="2" transform="rotate(${a})"/>`;
            })
            .join('')}
        </g>
        ${paws('#E09516', 'url(#chickBody)')}
        ${baseBody('#E09516', 'url(#chickBody)', '#FFFCE0', '#FFF7BA')}
        ${eyes(-22, 22, -12, 12)}
        ${cheeks(-40, 40, 6, '#FF7D72')}
        <polygon points="-10,2 10,2 0,15" fill="#FF7B29" stroke="#FFF4D6" stroke-width="2" stroke-linejoin="round"/>
        <!-- 绿叶小领结 -->
        <g transform="translate(0,48)">
          <path d="M 0 0 Q -20 -10 -24 6 Q -10 12 0 0 Z" fill="#5BC46E" stroke="#FFFFFF" stroke-width="2"/>
          <path d="M 0 0 Q 20 -10 24 6 Q 10 12 0 0 Z" fill="#5BC46E" stroke="#FFFFFF" stroke-width="2"/>
        </g>
      </g>
    `,
  },
];

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'felt-orig-chars-'));

try {
  for (const ch of CHARS) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      * { margin: 0; padding: 0; }
      html, body { width: 256px; height: 256px; background: transparent; overflow: hidden; }
    </style></head><body>
      <svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
        ${sharedDefs()}
        ${ch.svg}
      </svg>
    </body></html>`;
    const htmlPath = path.join(tmpDir, `${ch.id}.html`);
    const pubOut = path.join(PUB_DIR, `${ch.id}.png`);
    const dyOut = path.join(DY_DIR, `${ch.id}.png`);
    fs.writeFileSync(htmlPath, html, 'utf8');

    const res = spawnSync(
      CHROME,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--default-background-color=00000000',
        '--force-device-scale-factor=1',
        '--window-size=256,256',
        `--screenshot=${pubOut}`,
        `file://${htmlPath}`,
      ],
      { encoding: 'utf8', stdio: 'pipe' }
    );
    if (res.status !== 0) {
      throw new Error(`Render failed for ${ch.id}: ${res.stderr || res.stdout}`);
    }
    fs.copyFileSync(pubOut, dyOut);
    console.log(`OK ${ch.id}.png (${ch.name})`);
  }

  if (SHEET_OUT) {
    const cards = CHARS.map((ch) => {
      const b64 = fs.readFileSync(path.join(PUB_DIR, `${ch.id}.png`)).toString('base64');
      return `<div class="cell">
        <div class="checker"><img src="data:image/png;base64,${b64}" /></div>
        <div class="label">${ch.name}</div>
      </div>`;
    }).join('');
    const sheetHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { width: 1120px; height: 760px; background: #26293d; font-family: "PingFang SC", sans-serif; padding: 24px; }
      .grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 16px; }
      .cell { background: #363a52; border-radius: 16px; padding: 10px; text-align: center; }
      .checker {
        border-radius: 12px;
        background-image: linear-gradient(45deg,#d8dce8 25%,transparent 25%),linear-gradient(-45deg,#d8dce8 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#d8dce8 75%),linear-gradient(-45deg,transparent 75%,#d8dce8 75%);
        background-size: 20px 20px;
        background-position: 0 0, 0 10px, 10px -10px, -10px 0;
        background-color: #eef1f7;
        padding: 4px;
      }
      img { width: 170px; height: 170px; display: block; margin: 0 auto; }
      .label { color: #fff; font-size: 16px; font-weight: 700; margin-top: 8px; }
    </style></head><body><div class="grid">${cards}</div></body></html>`;
    const sheetHtmlPath = path.join(tmpDir, 'sheet.html');
    fs.writeFileSync(sheetHtmlPath, sheetHtml, 'utf8');
    const res = spawnSync(
      CHROME,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        '--window-size=1120,760',
        `--screenshot=${SHEET_OUT}`,
        `file://${sheetHtmlPath}`,
      ],
      { encoding: 'utf8', stdio: 'pipe' }
    );
    if (res.status !== 0) {
      throw new Error(`Sheet failed: ${res.stderr || res.stdout}`);
    }
    console.log(`SHEET OK ${SHEET_OUT}`);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
