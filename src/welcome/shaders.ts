export const QUAD_VS = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`

/** Стикеры рисуются в отдельную текстуру, чтобы стекло могло их преломлять. */
export const STICKER_VS = `#version 300 es
in vec2 aPos;
in vec2 aUv;
in float aAlpha;
uniform vec2 uRes;
out vec2 vUv;
out float vAlpha;
void main() {
  vUv = aUv;
  vAlpha = aAlpha;
  gl_Position = vec4(aPos.x / uRes.x * 2.0 - 1.0, 1.0 - aPos.y / uRes.y * 2.0, 0.0, 1.0);
}`

export const STICKER_FS = `#version 300 es
precision mediump float;
in vec2 vUv;
in float vAlpha;
uniform sampler2D uAtlas;
out vec4 outColor;
void main() { outColor = texture(uAtlas, vUv, -0.5) * vAlpha; }`

/**
 * Основной шейдер. Координаты везде в CSS-пикселях, y вниз, как в DOM.
 *
 * scene(p) умеет посчитать цвет в любой точке, даже за краем экрана.
 * Стекло просто спрашивает её не в своей точке, а в сдвинутой: это и есть
 * displacement. Три сдвига чуть разной силы для R, G и B дают радужную кромку.
 */
export const MAIN_FS = `#version 300 es
precision highp float;

uniform vec2 uRes;
uniform float uScale;      // пикселей канваса в одном CSS-пикселе
uniform float uTime;

uniform vec4 uOrb;         // x, y, радиус по x, радиус по y
uniform float uWobble;     // насколько «жидкая» кромка
uniform float uMilk;       // молочность: 0 чистое стекло, 1 кнопка
uniform float uReveal;     // 1: внутри шара дыра, видно приложение

uniform vec4 uHill;        // x, y, радиус, непрозрачность
uniform vec3 uHillCol[4];
uniform vec3 uBg;
uniform vec4 uBlob[4];
uniform vec3 uInk;
uniform float uDark;

uniform vec4 uLogoRect;    // x, y, ширина, высота
uniform float uLogoBlur;   // радиус размытия, CSS-пиксели
uniform float uLogoAlpha;
uniform float uLogoTexScale;
uniform sampler2D uLogo;

uniform sampler2D uStickers;
uniform float uStickersOn;

out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 background(vec2 p) {
  vec3 col = uBg;
  vec2 u = p / uRes;
  float asp = uRes.y / uRes.x;
  // Верхний край чистый: в PWA к нему примыкает статус-бар цвета фона
  float fade = smoothstep(-20.0, 130.0, p.y);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    vec2 c = vec2(i == 0 || i == 3 ? 0.08 : 0.94, 0.06 + fi * 0.27);
    c += 0.09 * vec2(sin(uTime * 0.21 + fi * 1.9), cos(uTime * 0.17 + fi * 2.7));
    vec2 d = (u - c) * vec2(1.0, asp);
    col = mix(col, uBlob[i].rgb, uBlob[i].a * fade * exp(-dot(d, d) * 5.5));
  }
  return col;
}

vec3 hillColor(float t) {
  vec3 c = mix(uHillCol[0], uHillCol[1], smoothstep(0.02, 0.36, t));
  c = mix(c, uHillCol[2], smoothstep(0.34, 0.66, t));
  return mix(c, uHillCol[3], smoothstep(0.64, 0.98, t));
}

vec3 hill(vec2 p, vec3 under) {
  vec2 q = (p - uHill.xy) / uHill.z;
  float l = length(q);
  float sd = (l - 1.0) * uHill.z;
  float t = q.x / 1.24 + 0.5 + 0.05 * sin(q.y * 7.0 + uTime * 0.4);
  vec3 base = hillColor(clamp(t, 0.0, 1.0));

  // Ямочки шестиугольной сеткой, натянутой на шар: к горизонту сжимаются
  float theta = asin(min(l, 1.0));
  vec2 s = (l > 0.0001 ? q / l : vec2(0.0)) * theta * uHill.z / 10.0;
  // Где стекло сжимает сетку мельче пикселя, гасим её, иначе пойдёт муар
  float grain = max(length(dFdx(s)), length(dFdy(s)));

  // Мягкое цветное сияние над кромкой
  vec3 col = mix(under, base, 0.42 * exp(-max(sd, 0.0) / 16.0) * uHill.w);
  if (sd > 1.5) return col;

  float z = sqrt(max(1.0 - l * l, 0.0));

  const vec2 hexStep = vec2(1.0, 1.7320508);
  vec2 a = mod(s, hexStep) - hexStep * 0.5;
  vec2 b = mod(s - hexStep * 0.5, hexStep) - hexStep * 0.5;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  float gl = length(g) * 2.0;
  float dent = smoothstep(0.98, 0.45, gl) * smoothstep(0.06, 0.42, z) * smoothstep(0.24, 0.1, grain);

  vec3 n = normalize(vec3(q + g * dent * 0.85, z + 0.08));
  float diff = clamp(dot(n, normalize(vec3(-0.35, -0.85, 0.42))), 0.0, 1.0);
  float spec = pow(clamp(dot(n, normalize(vec3(-0.15, -0.78, 0.62))), 0.0, 1.0), 26.0);

  vec3 body = base * (0.44 + 0.62 * diff);
  body += spec * mix(vec3(1.0), base, 0.35) * 0.34;
  body += pow(1.0 - z, 4.0) * mix(vec3(1.0), base, 0.45) * 0.28;
  body *= mix(1.0, 0.8, uDark);

  float cover = smoothstep(0.8, -0.8, sd) * uHill.w;
  return mix(col, body, cover);
}

float logoMask(vec2 p, float blur) {
  vec2 uv = (p - uLogoRect.xy) / uLogoRect.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
  // Уровень задаём явно: автоматический на краю прямоугольника рисует полоску
  if (blur < 0.35) return textureLod(uLogo, uv, max(log2(uLogoTexScale / uScale), 0.0)).a;

  // Диск Фогеля поверх уменьшенной копии: гладкое размытие за 18 выборок
  float lod = max(log2(blur * uLogoTexScale * 0.42), 0.0);
  float sum = 0.0;
  float total = 0.0;
  for (int i = 0; i < 18; i++) {
    float r = sqrt((float(i) + 0.5) / 18.0);
    float an = float(i) * 2.39996323;
    float w = exp(-r * r * 1.6);
    sum += w * textureLod(uLogo, uv + vec2(cos(an), sin(an)) * r * blur * 1.7 / uLogoRect.zw, lod).a;
    total += w;
  }
  return sum / total;
}

vec3 scene(vec2 p, float blur) {
  vec3 col = hill(p, background(p));
  if (uLogoAlpha > 0.003) col = mix(col, uInk, logoMask(p, blur) * uLogoAlpha);
  if (uStickersOn > 0.003 && p.x > 0.0 && p.y > 0.0 && p.x < uRes.x && p.y < uRes.y) {
    vec4 s = texture(uStickers, vec2(p.x / uRes.x, 1.0 - p.y / uRes.y)) * uStickersOn;
    col = col * (1.0 - s.a) + s.rgb;
  }
  return col;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uScale - gl_FragCoord.y) / uScale;

  vec2 rel = p - uOrb.xy;
  vec2 d = rel / uOrb.zw;
  float an = atan(d.y, d.x);
  float liquid = 1.0 + uWobble * (0.6 * sin(an * 3.0 + uTime * 4.1) + 0.4 * sin(an * 2.0 - uTime * 3.2));
  d /= liquid;
  float l = length(d);
  float r = min(uOrb.z, uOrb.w);
  float sd = (l - 1.0) * r;
  float cover = smoothstep(0.75, -0.75, sd);

  vec3 outside = vec3(0.0);
  if (cover < 1.0) {
    outside = scene(p, uLogoBlur);
    // Тень под шаром и тонкий светлый ореол от преломления
    float sh = length((rel - vec2(0.0, r * 0.13)) / uOrb.zw) - 1.0;
    outside *= 1.0 - (0.15 + 0.2 * uDark) * exp(-max(sh, 0.0) * 6.5) * (1.0 - uReveal);
    outside += vec3(0.75, 0.9, 1.0) * 0.12 * exp(-max(sd, 0.0) / 5.0) * (1.0 - uReveal);
  }

  vec3 inside = vec3(0.0);
  float insideA = 1.0;
  if (cover > 0.0) {
    float edge = smoothstep(0.62, 1.0, l);
    // В центре лёгкое увеличение, у кромки картинка выворачивается
    float f = mix(0.88, -0.5, pow(edge, 2.1));
    float ca = 0.012 + 0.11 * edge * edge;
    vec2 off = d * uOrb.zw;
    vec3 far = scene(uOrb.xy + off * (f - ca), 0.0);
    vec3 mid = scene(uOrb.xy + off * f, 0.0);
    vec3 near = scene(uOrb.xy + off * (f + ca), 0.0);
    inside = vec3(near.r, mid.g, far.b);

    // Толщина стекла: чуть темнее перед кромкой
    inside *= 1.0 - 0.13 * smoothstep(0.66, 0.95, l) * (1.0 - smoothstep(0.95, 1.0, l));
    inside = mix(inside, mix(vec3(1.0), vec3(0.34, 0.34, 0.42), uDark), uMilk * 0.34 * (1.0 - 0.35 * edge));

    // Радужная плёнка у самой кромки
    vec3 film = 0.5 + 0.5 * cos(6.28318 * (l * 2.6 + an * 0.16 + uTime * 0.05 + vec3(0.0, 0.33, 0.67)));
    float filmAmt = smoothstep(0.8, 0.97, l) * 0.24 * (1.0 - 0.6 * uMilk);
    inside = mix(inside, film, filmAmt);

    // Блики: яркая дуга сверху слева, слабая напротив
    vec2 dir = l > 0.0001 ? d / l : vec2(0.0);
    float key = pow(max(dot(dir, normalize(vec2(-0.55, -0.83))), 0.0), 2.2);
    float back = pow(max(dot(dir, normalize(vec2(0.55, 0.83))), 0.0), 3.0);
    float w = clamp(3.2 / r, 0.012, 0.09);
    float rim = smoothstep(1.0 - w * 2.2, 1.0 - w * 0.7, l);
    float light = rim * (0.24 + 0.74 * key + 0.42 * back);
    vec2 gp = (d - vec2(-0.3, -0.56)) / vec2(0.5, 0.2);
    light += 0.16 * exp(-dot(gp, gp) * 1.6) * (1.0 - uMilk * 0.5);
    light *= mix(1.0, 0.8, uDark);

    inside = inside * (1.0 - light) + vec3(light);

    // Когда шар раскрывается в приложение, от стекла остаются одни блики
    float ghost = clamp(light + filmAmt * 0.9, 0.0, 1.0);
    // Цвета уже умножены на альфу, поэтому плёнка не красит середину по пути
    inside = mix(inside, min(film * filmAmt * 0.9 + light, vec3(ghost)), uReveal);
    insideA = mix(1.0, ghost, uReveal);
  }

  float alpha = mix(1.0, insideA, cover);
  vec3 col = outside * (1.0 - cover) + inside * cover;
  col += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0 * alpha;
  outColor = vec4(clamp(col, 0.0, alpha), alpha);
}`
