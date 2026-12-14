// 水墨圖示：手繪內嵌 SVG，墨色用 currentColor，點綴朱紅 / 金。以單一 sprite 注入，用 <use> 引用。
const V = '#b3261e';
const G = '#c8962e';
const brush = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';

function star(cx, cy, outer, inner, points) {
  const out = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI * i) / points - Math.PI / 2;
    out.push((cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1));
  }
  return out.join(' ');
}

const wash = '<circle cx="24" cy="24" r="21" fill="currentColor" opacity=".08"/>';

// 斷水刀：一刀劈開水波
const bladeBody = wash +
  '<path d="M4 38c4-3 6-1 9 0s6 2 9-1" ' + brush + ' stroke-width="2" opacity=".35"/>' +
  '<path d="M26 44c3-2 5-1 8 0s5 1 9-1" ' + brush + ' stroke-width="2" opacity=".35"/>' +
  '<path d="M13 36C24 32 35 21 42 5C40 24 30 37 15 41Z" fill="currentColor"/>' +
  '<path d="M17 36C27 31 35 22 40 10" fill="none" stroke="#f4ead0" stroke-width="1.2" stroke-linecap="round" opacity=".6"/>' +
  '<path d="M7 33l9 9" ' + brush + ' stroke-width="3.4"/>' +
  '<path d="M12 38l-6 6" fill="none" stroke="' + V + '" stroke-width="4.4" stroke-linecap="round"/>';

// 穿雲鏢：飛鏢刺穿雲層
const dartBody = wash +
  '<path d="M5 32q0-7 8-7q3-6 10-3q8-1 9 6q6 1 5 7q-1 5-8 4H12q-7 0-7-7Z" fill="currentColor" opacity=".2"/>' +
  '<path d="M9 36q5 2 10 0M27 38q5 1 9-1" ' + brush + ' stroke-width="1.6" opacity=".35"/>' +
  '<g transform="rotate(-45 24 24)">' +
  '<path d="M13 24L25 17.5L43 24L25 30.5Z" fill="currentColor"/>' +
  '<path d="M16 24h24" stroke="#f4ead0" stroke-width="1" opacity=".55"/>' +
  '<path d="M13 24H8" ' + brush + ' stroke-width="2.4"/>' +
  '<circle cx="5" cy="24" r="3.6" fill="none" stroke="' + V + '" stroke-width="2.4"/>' +
  '<path d="M1.4 24L-2 21M1.4 24L-2 27" ' + brush + ' stroke="' + V + '" stroke-width="1.4" opacity=".7"/>' +
  '</g>';

// 鎮岳符：黃符紙，朱砂符文
const talismanBody =
  '<g transform="rotate(-7 24 24)">' +
  '<path d="M18 4v3M24 3v4M30 4v3" ' + brush + ' stroke-width="1.6"/>' +
  '<rect x="12" y="7" width="24" height="38" rx="1.6" fill="#ecd388" stroke="currentColor" stroke-width="2.2"/>' +
  '<rect x="14.5" y="9.5" width="19" height="33" fill="none" stroke="' + V + '" stroke-width=".9" opacity=".7"/>' +
  '<path d="M17 18l7-7l7 7" ' + brush + ' stroke="' + V + '" stroke-width="2.4"/>' +
  '<path d="M24 19v13M18 24h12M19.5 29h9" ' + brush + ' stroke="' + V + '" stroke-width="2.2"/>' +
  '<rect x="19.5" y="34" width="9" height="7" fill="' + V + '"/>' +
  '<path d="M22 37.5h4" stroke="#f4ead0" stroke-width="1.4"/>' +
  '</g>';

const SHAPES = {
  blade: bladeBody,
  dart: dartBody,
  talisman: talismanBody,
  // 調息：墨圈（圓相）＋氣點
  tiaoxi: wash + '<path d="M35 11A17 17 0 1 0 41 27" ' + brush + ' stroke-width="5"/>' +
    '<path d="M35 11A17 17 0 0 1 40 19" ' + brush + ' stroke-width="2" opacity=".5"/>' +
    '<circle cx="24" cy="24" r="4.2" fill="' + V + '"/>',
  // 透勁：勁力穿透層層波紋
  toujin: wash + '<path d="M17 11q-8 13 0 26" ' + brush + ' stroke-width="3" opacity=".3"/>' +
    '<path d="M25 8q-10 16 0 32" ' + brush + ' stroke-width="3" opacity=".5"/>' +
    '<path d="M33 10q-9 14 0 28" ' + brush + ' stroke-width="3" opacity=".75"/>' +
    '<path d="M4 24h34" ' + brush + ' stroke-width="4.4"/>' +
    '<path d="M35 15l9 9-9 9z" fill="' + V + '"/>',
  // 留痕：足印漸淡
  liuhen: wash +
    '<g opacity=".3"><ellipse cx="32" cy="14" rx="5" ry="7" transform="rotate(14 32 14)" fill="currentColor"/>' +
    '<circle cx="27" cy="5" r="1.7" fill="currentColor"/><circle cx="31" cy="4" r="1.7" fill="currentColor"/><circle cx="35" cy="5.4" r="1.7" fill="currentColor"/><circle cx="38.4" cy="8" r="1.7" fill="currentColor"/></g>' +
    '<ellipse cx="17" cy="33" rx="6.4" ry="9" transform="rotate(14 17 33)" fill="currentColor"/>' +
    '<circle cx="11" cy="21" r="2.2" fill="currentColor"/><circle cx="16" cy="19.5" r="2.2" fill="currentColor"/><circle cx="21" cy="20.5" r="2.2" fill="currentColor"/><circle cx="25" cy="24" r="2.2" fill="' + V + '"/>',
  // 回春功：梅枝綻放
  regen: wash + '<path d="M5 43C13 36 18 30 21 21C23 15 28 14 31 15" ' + brush + ' stroke-width="3.6"/>' +
    '<path d="M16 32l-6-1M21 24l-1-7" ' + brush + ' stroke-width="2"/>' +
    '<g fill="' + V + '"><circle cx="34" cy="8.4" r="5"/><circle cx="41" cy="14" r="5"/><circle cx="38.4" cy="22" r="5"/><circle cx="29.6" cy="22" r="5"/><circle cx="27" cy="13.6" r="5"/></g>' +
    '<circle cx="34" cy="15.6" r="3" fill="' + G + '"/>' +
    '<circle cx="12" cy="24" r="3" fill="' + V + '" opacity=".6"/>',
  // 飲血式：血滴
  lifesteal: wash + '<path d="M24 5C24 5 10 22 10 31a14 14 0 0 0 28 0C38 22 24 5 24 5Z" fill="' + V + '"/>' +
    '<path d="M17 32a8 8 0 0 0 6 7" fill="none" stroke="#f4ead0" stroke-width="2.4" stroke-linecap="round" opacity=".75"/>' +
    '<path d="M4 44q10-5 22-3t18-2" ' + brush + ' stroke-width="3.4"/>',
  // 金鐘罩：古鐘
  shield: wash + '<path d="M24 3v5" ' + brush + ' stroke-width="3"/>' +
    '<path d="M24 8C14 8 12 20 10 34h28C36 20 34 8 24 8Z" fill="' + G + '" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>' +
    '<path d="M16 15q-3 8-3.6 15" fill="none" stroke="#fff3c4" stroke-width="2.4" stroke-linecap="round" opacity=".7"/>' +
    '<path d="M8 38h32" ' + brush + ' stroke-width="3.6"/>' +
    '<path d="M11 24h26M12 30h24" ' + brush + ' stroke-width="1.6" opacity=".6"/>' +
    '<circle cx="24" cy="43" r="3" fill="' + V + '"/>',
  // 鐵布衫：交領護衣
  ironskin: wash + '<path d="M16 6L5 13l5 10 6-3v22h16V20l6 3 5-10-11-7-8 7z" fill="currentColor" opacity=".85"/>' +
    '<path d="M16 6l8 11 8-11" fill="none" stroke="' + V + '" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<path d="M24 17v25" stroke="#f4ead0" stroke-width="1.2" opacity=".5"/>' +
    '<g fill="' + G + '"><circle cx="20" cy="28" r="1.8"/><circle cx="28" cy="28" r="1.8"/><circle cx="20" cy="35" r="1.8"/><circle cx="28" cy="35" r="1.8"/></g>',
  // 凌波微步：水面漣漪上的足跡
  swift: wash + '<ellipse cx="24" cy="38" rx="20" ry="5.4" ' + brush.replace('fill="none"', 'fill="none"') + ' stroke-width="2" opacity=".35"/>' +
    '<ellipse cx="24" cy="38" rx="12" ry="3.4" ' + brush + ' stroke-width="2.4" opacity=".6"/>' +
    '<ellipse cx="24" cy="38" rx="4.6" ry="1.4" fill="currentColor"/>' +
    '<ellipse cx="24" cy="21" rx="6" ry="9.6" transform="rotate(-10 24 21)" fill="currentColor"/>' +
    '<circle cx="18" cy="8" r="2.2" fill="currentColor"/><circle cx="23.4" cy="6" r="2.2" fill="currentColor"/><circle cx="29" cy="7" r="2.2" fill="currentColor"/><circle cx="33" cy="10.4" r="2.2" fill="' + V + '"/>',
  // 會心訣：致命一擊
  crit: wash + '<polygon points="' + star(24, 24, 20, 8.4, 8) + '" fill="' + V + '"/>' +
    '<path d="M7 41L41 7" ' + brush + ' stroke-width="4"/>' +
    '<path d="M7 41L41 7" stroke="#f4ead0" stroke-width="1" stroke-linecap="round" opacity=".5"/>' +
    '<circle cx="24" cy="24" r="3" fill="#f4ead0"/>',
};

// 進化路線：在原圖上疊加金色記號（A 直線／B 雙向或迴旋）
const GOLD = ' fill="none" stroke="' + G + '" stroke-linecap="round" stroke-linejoin="round"';
const VARIANTS = {
  'blade-A': '<path d="M3 46L47 2" stroke-width="2.4"' + GOLD + ' opacity=".9"/><path d="M33 3l4 4M40 10l4 4" stroke-width="2"' + GOLD + '/>',
  'blade-B': '<path d="M44 40C34 40 20 32 10 12" stroke-width="2.6"' + GOLD + ' opacity=".9" stroke-dasharray="1 5"/><path d="M8 10l4 6M8 10l7 1" stroke-width="2"' + GOLD + '/>',
  'dart-A': '<path d="M2 46L46 2" stroke-width="2.4"' + GOLD + ' opacity=".9"/><path d="M38 4l6 0 0 6" stroke-width="2"' + GOLD + '/>',
  'dart-B': '<path d="M6 8C30 2 46 14 40 40" stroke-width="2.6"' + GOLD + ' opacity=".9" stroke-dasharray="1 5"/><path d="M40 44l-4-6M40 44l4-6" stroke-width="2"' + GOLD + '/>',
  'talisman-A': '<circle cx="24" cy="24" r="22" stroke-width="2.4"' + GOLD + '/><circle cx="24" cy="24" r="17.5" stroke-width="1" stroke-dasharray="2 4"' + GOLD + '/>',
  'talisman-B': '<path d="M24 0v5M24 43v5M0 24h5M43 24h5M7 7l3.5 3.5M37.5 37.5L41 41M41 7l-3.5 3.5M10.5 37.5L7 41" stroke-width="2.4"' + GOLD + '/>',
};

export const ICON_KEYS = Object.keys(SHAPES);
export const ICON_VARIANTS = Object.keys(VARIANTS);

export function iconId(id, route) {
  return 'ic-' + (route && VARIANTS[id + '-' + route] ? id + '-' + route : id);
}

let installed = false;
export function installIcons() {
  if (installed || !SHAPES) return;
  installed = true;
  const symbols = [];
  for (const [id, body] of Object.entries(SHAPES)) {
    symbols.push('<symbol id="ic-' + id + '" viewBox="0 0 48 48">' + body + '</symbol>');
  }
  for (const [key, body] of Object.entries(VARIANTS)) {
    const [id] = key.split('-');
    symbols.push('<symbol id="ic-' + key + '" viewBox="0 0 48 48">' + SHAPES[id] + body + '</symbol>');
  }
  const holder = document.createElement('div');
  holder.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">' + symbols.join('') + '</svg>';
  document.body.prepend(holder.firstChild);
}

const NS = 'http://www.w3.org/2000/svg';
export function iconEl(id, route, className = 'ic') {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(NS, 'use');
  use.setAttribute('href', '#' + iconId(id, route));
  svg.append(use);
  return svg;
}
