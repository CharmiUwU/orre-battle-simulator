/* ---- What the battle menus show of Mega Evolution, Z-Moves and Dynamax (host/battle_controls.inc has the rules) ----
 * Included by host/movecategory.c, whose drawing functions it uses; both games.
 *
 * The sign: a tab of the move window's own beside the Pokemon's name, on the window's top edge, as the window draws its
 * tabs (in Colosseum the name tab's steel frame once more; in XD a pill after the name bar, as its bars are). It
 * has the button (R as the controller in use shows it), the symbol of what the button switches to and its name. Switched
 * on it is lit: Mega Evolution's pearl, the Z-Moves' gold, Dynamax's magenta, in a glow of that colour. As long as a
 * Dynamax lasts it stays lit without the button, with a lamp for each turn that is left.
 * The window's cursor can be put on it (host/quickmoves.c): its sprites are drawn there, in the button's place, since A
 * does then what the button does. XD's Quick Battle has no such window: there the sign follows its panel's tab, and the
 * button is L (R shows the moves there).
 *
 * The moves: the list has the names of the Z-Moves or Max Moves, in a tint of the sign's colour, and those that can't be
 * chosen dim; the panel has the move's type, category, power and PP as such a move.
 *
 * Mega Evolution's symbol, the Z-Power emblem and the pearly and golden surfaces come from the player's own 3DS game when
 * the launcher has made them (the Mega Evolution effect file, version 4); everything else, and these without that file,
 * is drawn here. */
extern gptr colo_gen6_ui_picture(u32 i);
extern gptr colo_gen6_ui_file(void);
extern int colo_special_button_focus(gptr window);
extern u32 colo_retrace_count(void);
extern int colo_menu_button(gptr window, gptr sprite, int glyph, s32 x, s32 y, s32 size, u32 alpha);
#if COLO_XD
enum { W_ITEMS = 0x24, W_CURSOR_SPRITES = 0x28 };   /* the window's item and cursor sprites (their places +0x50, the screen's) */
enum { NAME_RIGHT = 0x108 };                        /* the name bar's right end */
#else
enum { W_ITEMS = 0x1C, W_CURSOR_SPRITES = 0x20 };
enum { NAME_MIDDLE = 0xBA, NAME_RIGHT = 0xBB };     /* the name tab's middle and its right end */
#endif
enum { UI_MEGA_SYMBOL, UI_Z_SYMBOL, UI_PEARL, UI_GOLD, UI_COUNT };   /* the effect file's pictures */

/* the port's picture numbers in XD (host/xd/menutex.c), after host/quickmoves.c's and the tags' */
enum { SIGN_PICTURES = 0x180, SIGN_FILE_PICTURE = 0x01, SIGN_TAB = 0x10, SIGN_DRAWN = 0x30 };

static gptr make_texture(u32 w, u32 h, const u8* rgba)   /* rows top to bottom -> a GStextureHandle, GX RGBA8 */
{
    gptr t = TEX_ALLOC(TEX_HEAD + w * h * 4);
    if (!t) return 0;
    memset(G(t), 0, TEX_HEAD);
    wr16(t, (u16)w); wr16(t + 2, (u16)h); wr8(t + 4, 32); wr8(t + 5, 1); wr8(t + 6, 1);
    wr32(t + 8, 0x45); wr32(t + 0x18, 2); wr32(t + 0x1C, 2);
    wr32(t + 0x28, TEX_HEAD); wr32(t + 0x4C, w * h * 4);
    u8* out = (u8*)G(t + TEX_HEAD);
    for (u32 y = 0; y < h; y++)
        for (u32 x = 0; x < w; x++) {
            const u8* c = rgba + (y * w + x) * 4;
            u32 block = ((y / 4) * (w / 4) + x / 4) * 64, i = (y % 4) * 4 + x % 4;
            out[block + i * 2] = c[3]; out[block + i * 2 + 1] = c[0];
            out[block + 32 + i * 2] = c[1]; out[block + 32 + i * 2 + 1] = c[2];
        }
    return GStextureLoad(t);
}
/* rgb in the light of a colour of the window's (RGBA, menuSubCalcColor's: the games darken a window while another one has
 * the keys), and `part` fifths of it */
static u32 tint(u32 light, u32 rgb, u32 part)
{
    u32 tinted = light & 0xFF;
    for (int k = 8; k < 32; k += 8) tinted |= (light >> k & 0xFF) * (rgb >> (k - 8) & 0xFF) / 255 * part / 5 << k;
    return tinted;
}
/* part u..u+uw of texture tex (tw x th texels) at x, y, w x h, in colour rgb and alpha a */
static void tex_quad(gptr window, gptr sprite, u32 n, gptr tex, u32 tw, u32 th, s32 x, s32 y, s32 w, s32 h, u32 u, u32 uw, u32 rgb, u32 a)
{
#if COLO_XD
    extern void colo_xd_menu_texture_rgba(gptr window, gptr sprite, u32 n, gptr tex, s32 x, s32 y, s32 w, s32 h, s32 u, s32 uw, s32 th, u32 rgba);
    (void)tw;
    colo_xd_menu_texture_rgba(window, sprite, SIGN_PICTURES + n, tex, x, y, w, h, (s32)u, (s32)uw, (s32)th, rgb << 8 | (a & 0xFF));
#else
    (void)n; (void)th;
    rgb = tint(menuSubCalcColor(window, sprite), rgb, 5) >> 8;
    const s32 xs[4] = {x, x, x + w, x + w}, ys[4] = {y + h, y, y, y + h};
    const f32 u0 = (f32)u / (f32)tw, u1 = (f32)(u + uw) / (f32)tw;
    const f32 us[4] = {u0, u0, u1, u1}, vs[4] = {1, 0, 0, 1};
    gfxSetFlags(3);
    gfxClearFlags(4);
    gfxLoadTexture(0, tex);
    gfxSetPrimitive(6);
    gfxSetVtxDesc(VTX_TEXTURE);
    gfxBegin(4);
    for (int i = 0; i < 4; i++) {
        gfxVtxPos2s16(xs[i], ys[i]);
        gfxVtxColor4u8(0, rgb >> 16 & 0xFF, rgb >> 8 & 0xFF, rgb & 0xFF, a);
        gfxVtxTexCoord(0, us[i], vs[i]);
    }
    gfxEnd();
#endif
}

/* ---- the pictures drawn here ---- */
enum { DRAWN = 64 };
enum { DRAWN_MEGA, DRAWN_Z, DRAWN_MAX, DRAWN_GMAX, DRAWN_L, DRAWN_R, DRAWN_LAMP, DRAWINGS };
enum { NOTHING, BODY, ACCENT };
static float distance_to(float x, float y, float ax, float ay, float bx, float by)   /* to the line from a to b */
{
    const float dx = bx - ax, dy = by - ay;
    const float t = clampf(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    const float ex = x - ax - t * dx, ey = y - ay - t * dy;
    return __builtin_sqrtf(ex * ex + ey * ey);
}
static float least(float a, float b) { return a < b ? a : b; }
/* an arrow head pointing up: its point at (0, y), its arms w to each side, t thick each way */
static float arrow_head(float u, float v, float y, float w, float t) { return distance_to(__builtin_fabsf(u), v, 0, y, w, y + 0.55f * w) - t; }
/* how far (u, v), each in -1..1 with v down, is outside drawing d's body and its accents (less than 0: inside) */
static void drawing_at(int d, float u, float v, float* body, float* accent)
{
    *accent = 1;
    switch (d) {
    case DRAWN_MEGA: {   /* two strands that wind round each other, and the rungs between them */
        const float half = 0.52f * __builtin_cosf(2.1f * v), slope = 1.092f * __builtin_sinf(2.1f * v);
        const float lean = __builtin_sqrtf(1 + slope * slope), past = __builtin_fabsf(v) - 0.86f;
        *body = least(__builtin_fabsf(u - half), __builtin_fabsf(u + half)) / lean - 0.14f;
        if (past > *body) *body = past;
        for (int k = -1; k <= 1; k++) *accent = least(*accent, __builtin_fabsf(v - 0.3f * (float)k) - 0.055f);
        if (__builtin_fabsf(u) - __builtin_fabsf(half) > *accent) *accent = __builtin_fabsf(u) - __builtin_fabsf(half);
        break;
    }
    case DRAWN_Z:   /* a broad Z */
        *body = least(least(distance_to(u, v, -0.56f, -0.6f, 0.56f, -0.6f), distance_to(u, v, 0.56f, -0.6f, -0.56f, 0.6f)), distance_to(u, v, -0.56f, 0.6f, 0.56f, 0.6f)) - 0.17f;
        break;
    case DRAWN_MAX:   /* three arrow heads that grow on their way up */
        *body = least(arrow_head(u, v, -0.62f, 0.72f, 0.16f), least(arrow_head(u, v, -0.06f, 0.48f, 0.12f), arrow_head(u, v, 0.42f, 0.28f, 0.09f)));
        break;
    case DRAWN_GMAX: {   /* two of them under a star of four points */
        const float across = __builtin_sqrtf(__builtin_fabsf(u)) + __builtin_sqrtf(__builtin_fabsf(v + 0.44f));
        *accent = (across - 0.70f) * 0.55f;
        *body = least(arrow_head(u, v, 0.06f, 0.74f, 0.15f), arrow_head(u, v, 0.52f, 0.44f, 0.11f));
        break;
    }
    case DRAWN_L: case DRAWN_R: {   /* a shoulder button: a broad rounded key with its letter */
        const float x = __builtin_fabsf(u) - 0.52f, y = __builtin_fabsf(v) - 0.26f, ox = x > 0 ? x : 0, oy = y > 0 ? y : 0;
        *body = __builtin_sqrtf(ox * ox + oy * oy) - 0.4f;
        const float stem = distance_to(u, v, -0.24f, -0.36f, -0.24f, 0.36f);
        if (d == DRAWN_L) { *accent = least(stem, distance_to(u, v, -0.24f, 0.36f, 0.24f, 0.36f)) - 0.09f; break; }
        const float bow = u > 0.06f ? __builtin_fabsf(__builtin_sqrtf((u - 0.06f) * (u - 0.06f) + (v + 0.17f) * (v + 0.17f)) - 0.19f) : 1;
        *accent = least(least(least(stem, bow), least(distance_to(u, v, -0.24f, -0.36f, 0.06f, -0.36f), distance_to(u, v, -0.24f, 0.02f, 0.06f, 0.02f))),
                        distance_to(u, v, 0.02f, 0.02f, 0.27f, 0.36f)) - 0.09f;
        break;
    }
    case DRAWN_LAMP:
        *body = __builtin_sqrtf(u * u + v * v) - 0.72f;
        break;
    }
}
/* drawing d: a body from its colour at the top to that at its foot, accents, and a dark edge round both, so that it
 * stands out on a dark tab as on a lit one */
static gptr drawing(int d)
{
    static const struct { u8 top[3], foot[3], accent[3], edge[3]; } inks[DRAWINGS] = {
        [DRAWN_MEGA] = { {255, 150, 214}, {116, 206, 255}, {255, 244, 176}, {30, 22, 52} },
        [DRAWN_Z] = { {255, 240, 150}, {240, 168, 40}, {0}, {58, 34, 0} },
        [DRAWN_MAX] = { {255, 214, 226}, {255, 70, 126}, {0}, {62, 0, 26} },
        [DRAWN_GMAX] = { {255, 150, 184}, {255, 60, 118}, {255, 240, 214}, {62, 0, 26} },
        [DRAWN_L] = { {236, 236, 240}, {164, 164, 174}, {44, 44, 54}, {28, 28, 34} },
        [DRAWN_R] = { {236, 236, 240}, {164, 164, 174}, {44, 44, 54}, {28, 28, 34} },
        [DRAWN_LAMP] = { {255, 255, 255}, {236, 236, 236}, {0}, {40, 0, 18} },
    };
    enum { SAMPLES = 4 };
    static gptr made[DRAWINGS];
    if (made[d]) return made[d];
    static u8 px[DRAWN * DRAWN * 4];
    const float edge = d == DRAWN_L || d == DRAWN_R ? 0.05f : 0.10f;
    for (int y = 0; y < DRAWN; y++)
        for (int x = 0; x < DRAWN; x++) {
            float sum[3] = { 0, 0, 0 }; int in = 0;
            for (int s = 0; s < SAMPLES * SAMPLES; s++) {
                const float u = ((float)x + ((float)(s % SAMPLES) + 0.5f) / SAMPLES) / DRAWN * 2 - 1, v = ((float)y + ((float)(s / SAMPLES) + 0.5f) / SAMPLES) / DRAWN * 2 - 1;
                float body, accent;
                drawing_at(d, u, v, &body, &accent);
                if (least(body, accent) > edge) continue;
                in++;
                const float down = (v + 1) / 2;
                for (int k = 0; k < 3; k++)
                    sum[k] += accent < 0 ? inks[d].accent[k] : body < 0 ? inks[d].top[k] + (inks[d].foot[k] - inks[d].top[k]) * down : inks[d].edge[k];
            }
            u8* o = px + (y * DRAWN + x) * 4;
            for (int k = 0; k < 3; k++) o[k] = in ? (u8)(sum[k] / (float)in) : 0;
            o[3] = (u8)(in * 255 / (SAMPLES * SAMPLES));
        }
    return made[d] = make_texture(DRAWN, DRAWN, px);
}
static void draw_drawing(gptr window, gptr sprite, int d, s32 x, s32 y, s32 size, u32 rgb, u32 alpha)
{
    gptr tex = drawing(d);
    if (tex) tex_quad(window, sprite, SIGN_DRAWN + (u32)d, tex, DRAWN, DRAWN, x, y, size, size, 0, DRAWN, rgb, alpha);
}

/* ---- the pictures of the player's own game ---- */
static gptr file_texture(u32 i)
{
    static gptr made[UI_COUNT];
    gptr rec = colo_gen6_ui_picture(i);
    if (!rec) return 0;
    if (!made[i]) {
        const u32 w = rd16(rec), h = rd16(rec + 2), bytes = w * h * 4;
        gptr t = TEX_ALLOC(TEX_HEAD + bytes);
        if (!t) return 0;
        memset(G(t), 0, TEX_HEAD);
        wr16(t, (u16)w); wr16(t + 2, (u16)h); wr8(t + 4, 32); wr8(t + 5, 1); wr8(t + 6, 1);
        wr32(t + 8, 0x45); wr32(t + 0x18, 2); wr32(t + 0x1C, 2);
        wr32(t + 0x28, TEX_HEAD); wr32(t + 0x4C, bytes);
        memcpy(G(t + TEX_HEAD), G(colo_gen6_ui_file() + rd32(rec + 12)), bytes);   /* (GX's tiled RGBA8 already) */
        made[i] = GStextureLoad(t);
    }
    return made[i];
}
/* the symbol of a kind, size units square */
static void draw_symbol(gptr window, gptr sprite, u32 kind, int gmax, s32 x, s32 y, s32 size, u32 alpha)
{
    const u32 i = kind == CONTROLS_MEGA ? UI_MEGA_SYMBOL : UI_Z_SYMBOL;
    gptr tex = kind == CONTROLS_DYNAMAX ? 0 : file_texture(i), rec = tex ? colo_gen6_ui_picture(i) : 0;
    if (rec) { tex_quad(window, sprite, SIGN_FILE_PICTURE + i, tex, rd16(rec), rd16(rec + 2), x, y, size, size, 0, rd16(rec), 0xFFFFFFu, alpha); return; }
    draw_drawing(window, sprite, kind == CONTROLS_MEGA ? DRAWN_MEGA : kind == CONTROLS_ZMOVE ? DRAWN_Z : gmax ? DRAWN_GMAX : DRAWN_MAX, x, y, size, 0xFFFFFFu, alpha);
}

/* ---- the tab ---- */
enum { LOOK_PLAIN, LOOK_CURSOR, LOOK_PEARL, LOOK_GOLD, LOOK_MAGENTA, LOOK_GLOW, LOOKS };
enum { TAB_W = 128, TAB_H = 64, GLOW_TEXELS = 16, GLOW_PAD = 8 };
#if COLO_XD
enum { TAB_PAD = 8, TAB_SYMBOL = 22, TAB_GAP = 4, TAB_LEAD = 20, TAB_BUTTON = 20, TAB_SPACE = 6, TAB_HEIGHT = 26, TAB_MIDDLE = 13, TAB_WORDS = 13, TAB_RIGHT = 624, TAB_LAMP = 9 };
#else
enum { TAB_PAD = 20, TAB_SYMBOL = 24, TAB_GAP = 4, TAB_LEAD = 22, TAB_BUTTON = 22, TAB_SPACE = 8, TAB_HEIGHT = 36, TAB_MIDDLE = 19, TAB_WORDS = 18, TAB_RIGHT = 588, TAB_LAMP = 10 };
/* the name tab is the top of a picture that goes on down the window: its height, to the line on the window's top edge
 * included, is TAB_HEIGHT; outside of it the picture has the frame's shadow, and inside its steel is the panel */
enum { SHADOW_SIDE = 6, SHADOW_TOP = 2, FRAME_SIDE = 14, FRAME_TOP = 4, FRAME_FOOT = 2 };
#endif
/* a lit surface's colour at (u, v), each 0..1 from the top left */
static void surface_at(int look, float u, float v, u8* rgb)
{
    if (look != LOOK_MAGENTA) {
        gptr rec = colo_gen6_ui_picture(look == LOOK_PEARL ? UI_PEARL : UI_GOLD);
        const u32 w = rec ? rd16(rec) : 0, h = rec ? rd16(rec + 2) : 0;
        if (w && h) {   /* (the file's, from its GX tiles) */
            const u32 x = (u32)(u * (float)w) % w, y = (u32)(v * (float)h) % h;
            const u8* tiles = (const u8*)G(colo_gen6_ui_file() + rd32(rec + 12));
            const u32 block = ((y / 4) * (w / 4) + x / 4) * 64, k = (y % 4) * 4 + x % 4;
            rgb[0] = tiles[block + k * 2 + 1]; rgb[1] = tiles[block + 32 + k * 2]; rgb[2] = tiles[block + 32 + k * 2 + 1];
            return;
        }
    }
    const float slant = u * 2 + v;   /* bands that lean, as light does on such a thing */
    for (int k = 0; k < 3; k++) {
        float c;
        if (look == LOOK_PEARL) c = 218 + 34 * __builtin_cosf(4.2f * slant + 2.1f * (float)k);
        else {
            static const float gold[3][3] = { {255, 240, 168}, {248, 200, 72}, {222, 152, 28} }, magenta[3][3] = { {255, 88, 140}, {226, 22, 88}, {134, 4, 56} };
            const float (*ink)[3] = look == LOOK_GOLD ? gold : magenta;
            c = v < 0.5f ? ink[0][k] + (ink[1][k] - ink[0][k]) * v * 2 : ink[1][k] + (ink[2][k] - ink[1][k]) * (v * 2 - 1);
            const float band = slant - __builtin_floorf(slant);
            if (band > 0.42f && band < 0.58f) c += (255 - c) * 0.16f;
        }
        rgb[k] = (u8)clampf(c, 0, 255);
    }
}
/* the tab's look: in XD a box with round ends filling the texture, in Colosseum (lit only) the panel in its steel frame,
 * in the frame's shadow at the top and the sides; or, for LOOK_GLOW, a soft white halo for a box GLOW_TEXELS inside it */
static gptr tab_texture(int look)
{
    static gptr made[LOOKS];
    if (made[look]) return made[look];
    static u8 px[TAB_W * TAB_H * 4];
    const int glow = look == LOOK_GLOW;
    const float pad = glow ? GLOW_TEXELS : 0.5f;
#if COLO_XD
    const int dark = look == LOOK_PLAIN || look == LOOK_CURSOR;
    const float radius = glow ? (TAB_H - 2 * GLOW_TEXELS) / 2.0f : TAB_H / 2.0f, foot = TAB_H - pad - radius, rim = 4.4f;
#else
    const float radius = glow ? 12.0f : 7.0f, foot = glow ? TAB_H - pad - radius : TAB_H;   /* (the panel goes down to the frame's foot) */
#endif
    for (int y = 0; y < TAB_H; y++)
        for (int x = 0; x < TAB_W; x++) {
            /* distance inside the rounded box (negative outside) */
            const float px_ = (float)x + 0.5f, py = (float)y + 0.5f;
            const float dx = px_ - clampf(px_, pad + radius, TAB_W - pad - radius), dy = py - clampf(py, pad + radius, foot);
            const float d = radius - __builtin_sqrtf(dx * dx + dy * dy), alpha = clampf(d + 0.5f, 0, 1);
            u8* o = px + (y * TAB_W + x) * 4;
            if (glow) {
                const float a = d >= 0 ? 1.0f : clampf(1.0f + d / GLOW_TEXELS, 0, 1);
                o[0] = o[1] = o[2] = 255; o[3] = (u8)(255 * a * a);
                continue;
            }
#if COLO_XD
            const float inner = clampf(d - rim, 0, 1);
            u8 body[4] = {24, 24, 26, 176}, line[4] = {255, 255, 255, 255};
            if (look == LOOK_PLAIN) line[0] = line[1] = line[2] = 150;
            if (!dark) { surface_at(look, px_ / TAB_W, py / TAB_H, body); body[3] = 255; }
            /* the light line across its top, inside the rim, as the game's bars have */
            const float shine = dark && py > rim + 2 && py < rim + 4.4f && d > rim ? 0.27f : 0.0f;
            for (int k = 0; k < 3; k++) {
                const float b = body[k] + (255 - body[k]) * shine;
                o[k] = (u8)(line[k] + (b - line[k]) * inner);
            }
            o[3] = (u8)((line[3] + (body[3] + (255 - body[3]) * shine - line[3]) * inner) * alpha);
#else
            const float light = 0.5f + 0.5f * clampf(d / radius, 0, 1);
            surface_at(look, px_ / TAB_W, py / TAB_H, o);
            for (int k = 0; k < 3; k++) o[k] = (u8)(o[k] * light);
            o[3] = (u8)(255 * alpha);
#endif
        }
    return made[look] = make_texture(TAB_W, TAB_H, px);
}
/* a tab texture (its ends kept, its middle stretched) at x, y, w x h */
static void tab_draw(gptr window, gptr sprite, int look, s32 x, s32 y, s32 w, s32 h, u32 rgb, u32 a)
{
    gptr tex = tab_texture(look);
    if (!tex) return;
    s32 end = h * (TAB_W / 4) / TAB_H;   /* (an end as wide as it is in the texture, to the tab's height) */
    if (2 * end > w) end = w / 2;
    const u32 n = SIGN_TAB + (u32)look;
    tex_quad(window, sprite, n, tex, TAB_W, TAB_H, x, y, end, h, 0, TAB_W / 4, rgb, a);
    tex_quad(window, sprite, n, tex, TAB_W, TAB_H, x + end, y, w - 2 * end, h, TAB_W / 4, TAB_W / 2, rgb, a);
    tex_quad(window, sprite, n, tex, TAB_W, TAB_H, x + w - end, y, end, h, TAB_W * 3 / 4, TAB_W / 4, rgb, a);
}
static gptr item_sprite(gptr window, u32 id)
{
    for (gptr p = rd32(window + W_ITEMS); p; p = rd32(p)) if (rd16(p + 6) == id) return p;
    return 0;
}
/* one of the window's own sprites once more at x, y, w x h (a width below 0: mirrored; a height below its own: its top),
 * in the item's units: a copy of it, drawn as the window draws a sprite's picture, so in the window's light and fade */
static void sprite_again(gptr window, gptr from, s32 x, s32 y, s32 w, s32 h)
{
    extern void winSpriteDrawTexture(gptr window, gptr sprite);
    static gptr copy;
    enum { SPRITE_BYTES = 0x78 };
    if (!copy && !(copy = colo_low_alloc(SPRITE_BYTES))) return;
    memcpy(G(copy), G(from), SPRITE_BYTES);
    wr32(copy, 0);
    wr16(copy + 0x50, (u16)x); wr16(copy + 0x52, (u16)y);
    wr16(copy + 0x54, (u16)w); wr16(copy + 0x56, (u16)h);
    if (h < (s16)rd16(from + 0x56)) wr16(copy + 0x62, (u16)h);
    winSpriteDrawTexture(window, copy);
}
/* the window's cursor, on the tab: its own sprites (the arrow, and its moving part) drawn at the tab's left, x and the
 * middle cy, as from where the game put them on the move (which they're hidden from): its own animation goes on */
static void cursor_to_tab(gptr window, s32 x, s32 cy, s32 ox, s32 oy)
{
    extern void winSpriteSetDisp(gptr sprite, u32 enable);
    gptr first = rd32(window + W_CURSOR_SPRITES);
    if (!first) return;
    s32 top = 0x7FFF, bottom = -0x7FFF;
    for (gptr c = first; c; c = rd32(c)) {
        s32 cy0 = (s16)rd16(c + 0x52), ch = (s16)rd16(c + 0x56);
        if (cy0 < top) top = cy0;
        if (cy0 + ch > bottom) bottom = cy0 + ch;
    }
    const s32 left = (s16)rd16(first + 0x50) - 9;   /* (from the arrow, not its moving part: still) */
    const s32 dx = x - left, dy = cy - (top + bottom) / 2;
    for (gptr c = first; c; c = rd32(c)) {
        sprite_again(window, c, (s16)rd16(c + 0x50) + dx - ox, (s16)rd16(c + 0x52) + dy - oy, (s16)rd16(c + 0x54), (s16)rd16(c + 0x56));
        winSpriteSetDisp(c, 0);
    }
}
/* text in no more room than `room` (a longer one is drawn narrower) */
static void print_fit(gptr window, gptr sprite, s32 x, s32 y, s32 room, u32 colour, u32 key)
{
#if COLO_XD
    extern s32 GSmsgPrintFit(s32 layer, s32 x, s32 y, s16 room, u32 colour, u32 key);
    GSmsgPrintFit(winSpriteGetLayerID(window, sprite), x, y, (s16)room, colour, key);
#else
    extern s32 GSmsgPrintFit(s32 x, s32 y, s16 room, s32 colour, u32 key);
    (void)window; (void)sprite;
    GSmsgPrintFit(x, y, (s16)room, (s32)colour, key);
#endif
}
static const struct { u32 glow, words, names; int look; } sign_ink[CONTROLS_KINDS] = {
    [CONTROLS_OFF] = { 0, 0, 0xFFFFFF, LOOK_PLAIN },
    [CONTROLS_MEGA] = { 0xFF60DC, 0x3A2860, 0xFFFFFF, LOOK_PEARL },
    [CONTROLS_ZMOVE] = { 0xFFC83C, 0x5A3200, 0xFFE48C, LOOK_GOLD },
    [CONTROLS_DYNAMAX] = { 0xFF1658, 0xFFFFFF, 0xFFBCD0, LOOK_MAGENTA },
};
enum { GLYPH_L = 5, GLYPH_R = 6 };   /* (colo_menu_button's) */
/* how wide a sign is for its words */
static s32 sign_width(const ControlsSign* s)
{
    s32 w = 2 * TAB_PAD + TAB_SYMBOL + TAB_GAP + (s16)(GSmsgGetRect(s->words) >> 16);
    w += s->turns ? TAB_GAP + s->most * TAB_LAMP : TAB_LEAD + TAB_GAP;
    for (u32 kind = CONTROLS_MEGA; kind < CONTROLS_KINDS; kind++) if (s->more >> kind & 1) w += TAB_GAP + TAB_SYMBOL;
    return w;
}
/* the sign at x, y (the item's units; ox, oy: the item's place on the screen), w wide; focus: the window's cursor is on it */
static void sign_draw(gptr window, gptr sprite, const ControlsSign* s, int glyph, int focus, s32 x, s32 y, s32 w, s32 ox, s32 oy)
{
#if COLO_XD
    const u32 alpha = 255;   /* (the sprite's own fade applies) */
#else
    const u32 alpha = rd8(window + 0x8B);
#endif
    const u32 t = colo_retrace_count() % 60, wave = t < 30 ? t : 60 - t;   /* 0..30..0 each second */
    const s32 middle = y + TAB_MIDDLE;
    if (s->on || focus)
        tab_draw(window, sprite, LOOK_GLOW, x - GLOW_PAD, y - GLOW_PAD, w + 2 * GLOW_PAD, TAB_HEIGHT + 2 * GLOW_PAD, s->on ? sign_ink[s->kind].glow : 0xFFFFFFu,
                 ((s->on ? 170 : 60) + wave * 2) * alpha / 255);
#if COLO_XD
    tab_draw(window, sprite, s->on ? sign_ink[s->kind].look : focus ? LOOK_CURSOR : LOOK_PLAIN, x, y, w, TAB_HEIGHT, 0xFFFFFFu, alpha);
#else
    /* the window's name tab a second time: its right end, mirrored for the left, and between them its middle */
    gptr end = item_sprite(window, NAME_RIGHT), between = item_sprite(window, NAME_MIDDLE);
    const s32 side = end ? (s16)rd16(end + 0x54) : 0;
    if (!end || !between) return;
    const s32 left = x - SHADOW_SIDE, right_end = x + w + SHADOW_SIDE - side, top = y - SHADOW_TOP, rows = TAB_HEIGHT + SHADOW_TOP;
    sprite_again(window, end, left, top, -side, rows);
    sprite_again(window, between, left + side, top, right_end - left - side, rows);
    sprite_again(window, end, right_end, top, side, rows);
    if (s->on)
        tab_draw(window, sprite, sign_ink[s->kind].look, x + FRAME_SIDE, y + FRAME_TOP, w - 2 * FRAME_SIDE, TAB_HEIGHT - FRAME_TOP - FRAME_FOOT, 0xFFFFFFu, alpha);
#endif
    s32 at = x + TAB_PAD;
    if (!s->turns) {
        if (focus) cursor_to_tab(window, at + ox - 1, middle + oy, ox, oy);
        else if (!colo_menu_button(window, sprite, glyph, at + (TAB_LEAD - TAB_BUTTON) / 2, middle - TAB_BUTTON / 2, TAB_BUTTON, alpha))
            draw_drawing(window, sprite, glyph == GLYPH_L ? DRAWN_L : DRAWN_R, at + (TAB_LEAD - TAB_BUTTON) / 2, middle - TAB_BUTTON / 2, TAB_BUTTON, 0xFFFFFFu, alpha);
        at += TAB_LEAD + TAB_GAP;
    }
    draw_symbol(window, sprite, s->kind, s->gmax, at, middle - TAB_SYMBOL / 2, TAB_SYMBOL, alpha);
    at += TAB_SYMBOL + TAB_GAP;
    /* from the right: the turns' lamps, the symbols of the others it could have */
    s32 right = x + w - TAB_PAD;
    for (u32 k = s->turns ? s->most : 0; k-- > 0;) {
        right -= TAB_LAMP;
        draw_drawing(window, sprite, DRAWN_LAMP, right, middle - TAB_LAMP / 2, TAB_LAMP, k < s->turns ? 0xFFFFFFu : 0x8C1C48u, alpha);
    }
    for (u32 kind = CONTROLS_KINDS - 1; kind; kind--)
        if (s->more >> kind & 1) {
            right -= TAB_SYMBOL;
            draw_symbol(window, sprite, kind, s->gmax, right, middle - TAB_SYMBOL / 2, TAB_SYMBOL, alpha * 5 / 8);
            right -= TAB_GAP;
        }
    u32 colour = menuSubCalcColor(window, sprite);
    if (s->on) colour = tint(colour, sign_ink[s->kind].words, 5);
    print_fit(window, sprite, at, y + TAB_WORDS - (s16)GSmsgGetRect(s->words) / 2, right - at - (s->turns ? TAB_GAP : 0), colour, s->words);
}
/* the move window's sign (drawn with its panel's item) */
static void draw_sign(gptr window, gptr sprite, gptr out)
{
    ControlsSign s;
    if (!controls_sign(out, &s)) return;
    /* beside the name, on the window's top edge; the screen's units */
    gptr name = item_sprite(window, NAME_RIGHT);
    if (!name) return;
    s32 w = sign_width(&s);
#if COLO_XD
    /* centred on the name bar, whose end is drawn mirrored: its width is negative */
    const s32 x = (s16)rd16(name + 0x50) - (s16)rd16(name + 0x54) + TAB_SPACE, y = (s16)rd16(name + 0x52) + ((s16)rd16(name + 0x56) - TAB_HEIGHT) / 2;
#else
    const s32 x = (s16)rd16(name + 0x50) + (s16)rd16(name + 0x54) - SHADOW_SIDE + TAB_SPACE, y = (s16)rd16(name + 0x52) + SHADOW_TOP;
#endif
    if (x + w > TAB_RIGHT) w = TAB_RIGHT - x;
    const s32 ox = (s16)rd16(sprite + 0x50), oy = (s16)rd16(sprite + 0x52);   /* (the item's place is the drawing's origin) */
    sign_draw(window, sprite, &s, GLYPH_R, colo_special_button_focus(window), x - ox, y - oy, w, ox, oy);
}
#if COLO_XD
/* XD's Quick Battle panel (host/quickmoves.c): its left end at x, its top at y, in the item's units */
void colo_sign_at(gptr window, gptr sprite, gptr out, s32 x, s32 y)
{
    ControlsSign s;
    if (controls_sign(out, &s)) sign_draw(window, sprite, &s, GLYPH_L, 0, x, y, sign_width(&s), 0, 0);
}
#endif

/* ---- the moves ---- */
/* where a move's name starts in its item of the list and the room it has there (in XD up to the end of the cursor's ring,
 * in Colosseum up to the place of the second column's arrow); and the games' message for it, which shows the letters of
 * a value */
#if COLO_XD
enum { NAME_X = 0x17, NAME_ROOM = 148, NAME_VALUE = 0x37, NAME_WORDS = 0x4277 };
#else
enum { NAME_X = 0, NAME_ROOM = 142, NAME_VALUE = 0x37, NAME_WORDS = 0xE7 };
#endif
/* a move's name (its own letters, or the changed move's) at x, y of its item, in no more than `room` */
static void draw_name(gptr window, gptr sprite, const ControlsMove* move, gptr own, s32 x, s32 y, s32 room)
{
    const u32 colour = tint(menuSubCalcColor(window, sprite), sign_ink[move->usable ? move->kind : CONTROLS_OFF].names, move->usable ? 5 : 2);
    msgctrlSetValue(NAME_VALUE, move->name ? move->name : own);
    print_fit(window, sprite, x, y, room, colour, NAME_WORDS);
}
/* the name of the move in the list's row `slot` (menuFightDrawWaza's item: host/quickmoves.c) as what is on, or running,
 * makes it; 0: the game draws its own. `real` is the game's drawing: it has a row without a name first, as in Colosseum
 * the cursor's ring is part of it. */
int colo_sign_move_name(gptr window, gptr sprite, u32 slot, void (*real)(gptr window, gptr sprite))
{
    gptr work = windowGetAllocPtr(window), row = work + 4 + 12 * slot;
    const gptr own = work ? rd32(row) : 0;
    ControlsMove move;
    if (!own || !controls_move(rd32(work + 0x40), slot, &move)) return 0;
    wr32(row, 0);
    real(window, sprite);
    wr32(row, own);
    draw_name(window, sprite, &move, own, NAME_X, 0, NAME_ROOM);
    return 1;
}
#if COLO_XD
/* Quick Battle's panel (0x9E; 0xA1, whose items are 0x35 on, for the second player): each move's name and the picture of
 * its type, which the game takes from the move itself */
extern u32 wazaGetStatus(gptr data, u32 id, u32 field, u32 index);
extern gptr GSmsgGetGSchar(u32 key);
extern void __real_menuFightDrawIPokemonStatus(gptr window, gptr sprite);
void __wrap_menuFightDrawIPokemonStatus(gptr window, gptr sprite)
{
    enum { PANEL_SECOND = 0xA1, SECOND_ITEMS = 0x35, NAMES = 0x14F, TYPES = 0x161 };   /* (a name, its PP, the next name...) */
    const u32 item = rd16(sprite + 6) - (rd32(window + 4) == PANEL_SECOND ? SECOND_ITEMS : 0);
    const int name = item >= NAMES && item < NAMES + 8 && !(item - NAMES & 1), type = item >= TYPES && item < TYPES + 4;
    gptr work = name || type ? windowGetAllocPtr(window) : 0, out = work ? rd32(work + 0x40) : 0;
    const u32 slot = name ? (item - NAMES) / 2 : item - TYPES;
    ControlsMove move;
    if (!out || !controls_move(out, slot, &move) || (type && !move.kind)) { __real_menuFightDrawIPokemonStatus(window, sprite); return; }
    if (type) { windowDrawSprite(0, 0, window, zokuseiBiosGetSpriteID(move.type), 0, winSpriteGetLayerID(window, sprite)); return; }
    const u32 own = pokemonGetStatus(fightOutPokemonGetPokemonPtr(out), 0, 0x7F, slot) & 0xFFFF;
    draw_name(window, sprite, &move, GSmsgGetGSchar(wazaGetStatus(0, own, 1, 0)), 0, ((s16)rd16(sprite + 0x56) - (s16)GSmsgGetRect(NAME_WORDS)) / 2, (s16)rd16(sprite + 0x54));
}
#endif
/* the panel's line for such a move's power: its letters */
static gptr power_line(u32 power)
{
    static gptr text;
    char line[16];
    if (!text && !(text = colo_low_alloc(2 * sizeof line))) return 0;
    snprintf(line, sizeof line, "POWER %u", power);
    for (u32 i = 0; i <= strlen(line); i++) wr16(text + 2 * i, (u8)line[i]);
    return text;
}
