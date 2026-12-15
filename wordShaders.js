// The GPU half: bend each sheet into a petal, fly the words in, light them, add glow.
const WORD_VERTEX = `#version 300 es
precision highp float; precision highp sampler2D;
layout(location=0) in vec2 corner;   // along the word, across the word
layout(location=1) in vec4 place;    // x, y on the sheet, direction, sheet id
layout(location=2) in vec4 size;     // width, height, random, is-edge
layout(location=3) in vec4 glyph;    // rectangle in the lettering atlas
layout(location=4) in vec4 fly;      // where it starts, when it lands
uniform sampler2D sheets;
uniform mat4 view, proj;
uniform vec3 eye;
uniform float time, focus, sway;
out vec2 uv; out vec3 tint; out float fade;

vec3 bend(vec2 q, vec4 a, vec4 b, vec4 c, vec4 d, float open, out vec3 n) {
  if (d.z > 1.5) {                                     // stem: wrap the sheet into a tube
    float y = q.y, g = q.x / ${STEM_RADIUS};
    vec3 mid = vec3(.2*sin(y*.62)*smoothstep(0.,1.6,y), -y, .1*sin(y*.9)*smoothstep(0.,2.,y));
    n = vec3(cos(g), 0., sin(g));
    return mid + n * ${STEM_RADIUS} * (1. + .25*smoothstep(.25,0.,y));
  }
  float L = c.x, from = mix(b.x, b.z, open), to = mix(b.y, b.w, open) + sway*.02*sin(time*.9 + d.y);
  float k = (to - from) / L; if (abs(k) < .001) k = .001;
  float th = from + k*q.y;
  float r = (cos(from) - cos(th)) / k, z = (sin(th) - sin(from)) / k;
  vec2 N = vec2(-cos(th), sin(th));
  float wrap = d.z < .5 ? 1. / max(r*1.04 + .03, .16) : c.y;
  float cup = mix(wrap, c.y, open), g = q.x * cup;
  float edge = smoothstep(.25, 1., q.y/L) * (.3 + .7*open);
  float wave = d.x * edge * (sin(q.x*7. + d.y + q.y*2.) + .6*sin(q.x*13. - d.y*2. + q.y*5.));
  float inward = (1. - cos(g)) / cup + wave, side = sin(g) / cup;
  vec2 p = vec2(r, z) + N*inward;
  float cs = cos(a.w), sn = sin(a.w);
  vec3 nl = vec3(N.x*cos(g), N.y*cos(g), -sin(g));
  n = vec3(nl.x*cs - nl.z*sn, nl.y, nl.x*sn + nl.z*cs);
  return a.xyz + vec3(p.x*cs - side*sn, p.y, p.x*sn + side*cs);
}

void main() {
  int id = int(place.w + .5);
  vec4 a = texelFetch(sheets, ivec2(0,id), 0), b = texelFetch(sheets, ivec2(1,id), 0),
       c = texelFetch(sheets, ivec2(2,id), 0), d = texelFetch(sheets, ivec2(3,id), 0);
  float open = smoothstep(c.w, c.w + 2.7, time);
  vec2 dir = vec2(cos(place.z), sin(place.z)), up = vec2(-dir.y, dir.x);
  vec3 n, n0;
  vec3 mid = bend(place.xy, a, b, c, d, open, n0);
  vec3 ahead = bend(place.xy + dir*.01, a, b, c, d, open, n), over = bend(place.xy + up*.01, a, b, c, d, open, n);
  // keep lettering readable from both sides of a petal
  float face = dot(cross(ahead - mid, over - mid), eye - mid) < 0. ? -1. : 1.;
  vec3 home = bend(place.xy + dir*corner.x*size.x + up*corner.y*size.y, a, b, c, d, open, n);

  float t = clamp((time - fly.w + 1.3) / 1.3, 0., 1.), away = 1. - t;
  away = away*away*away;
  vec3 right = vec3(view[0][0], view[1][0], view[2][0]), top = vec3(view[0][1], view[1][1], view[2][1]);
  vec3 start = fly.xyz + right*corner.x*size.x*3.*(1. + 2.5*away)*face + top*corner.y*size.y*3.;
  vec3 pos = mix(home, start, away);

  bool green = d.z > .5;
  float along = place.y / c.x;
  vec3 toEye = normalize(eye - mid), sun = normalize(vec3(0.,.75,0.) + right*-.4 + (eye - mid)/distance(eye, mid)*.6);
  float facing = dot(n0, toEye) < 0. ? -1. : 1.;
  float lit = .5 + .5*dot(n0*facing, sun), through = .5 + .5*dot(-n0*facing, sun);
  float light = .42 + .95*lit*lit + .25*through;
  vec3 deep = vec3(.60,.07,.21), rose = vec3(.97,.30,.46), pale = vec3(1.,.66,.74);
  vec3 col = green ? mix(vec3(.10,.42,.29), vec3(.35,.80,.58), size.z*.7 + .3*lit)
                   : mix(mix(deep, rose, smoothstep(.0,.75,along)), pale, size.z*size.z*.45);
  if (!green) light *= mix(.45, 1., smoothstep(.0,.5,along)) * mix(.82, 1.05, b.w*.4);
  if (size.w > .5) { col = mix(col, green ? vec3(.62,.95,.80) : vec3(1.,.80,.84), .75); light = light*.6 + .5; }
  float air = exp(-max(0., distance(eye, mid) - focus*1.15 - .25) * .3);
  tint = col * light * air;
  vec3 spark = green ? vec3(.35,1.,.72) : mix(vec3(1.,.45,.85), vec3(.80,.50,1.), size.z);
  float landing = smoothstep(1.6, 0., time - fly.w);
  tint = mix(tint, spark*.62, landing*.75);
  fade = smoothstep(0., .25, t);
  float u = face > 0. ? corner.x : -corner.x;
  uv = vec2(mix(glyph.x, glyph.z, u + .5), mix(glyph.w, glyph.y, corner.y + .5));
  gl_Position = t <= 0. ? vec4(2.,2.,2.,1.) : proj * view * vec4(pos, 1.);
}`;

const WORD_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D atlas;
in vec2 uv; in vec3 tint; in float fade; out vec4 color;
void main() {
  float ink = texture(atlas, uv).r;
  float texels = length(fwidth(uv * vec2(textureSize(atlas, 0))));
  ink = mix(smoothstep(.28, .72, ink), min(1., ink*(1.75 + .05*clamp(texels - 16., 0., 40.))), clamp(texels - .6, 0., 1.)) * fade;
  if (ink < .12) discard;
  color = vec4(tint, ink);          // alpha becomes MSAA coverage, so no sorting is needed
}`;

const SCREEN_VERTEX = `#version 300 es
out vec2 uv; void main(){ uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv*2. - 1., 0., 1.); }`;

const BLUR_FRAGMENT = `#version 300 es
precision highp float; uniform sampler2D image; uniform vec2 stride; in vec2 uv; out vec4 color;
void main(){ vec3 s = texture(image, uv).rgb * .227;
  s += (texture(image, uv + stride*1.385).rgb + texture(image, uv - stride*1.385).rgb) * .316;
  s += (texture(image, uv + stride*3.231).rgb + texture(image, uv - stride*3.231).rgb) * .0703; color = vec4(s, 1.); }`;

const FINISH_FRAGMENT = `#version 300 es
precision highp float; uniform sampler2D image, glow; uniform float power; in vec2 uv; out vec4 color;
void main(){ vec2 p = uv - .5; vec3 c = texture(image, uv).rgb + texture(glow, uv).rgb * power;
  c += vec3(.028,.012,.034) * (1. - dot(p,p)*1.8);
  c *= 1. - dot(p,p)*.55;
  color = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453) - .5)/255., 1.); }`;
