/* A small offscreen renderer for the pictures of the stages: one camera, and for every pixel the whole mixing of a material, layer by layer. */
#include <math.h>
#include <stdint.h>

enum { KEEP, REPLACE, MULTIPLY, ADD, SUBTRACT, MIX, ALPHA_MASK, RGB_MASK };   /* how a layer is laid onto those below it */
enum { ZERO, ONE, OTHER_COLOUR, NOT_OTHER_COLOUR, ALPHA, NOT_ALPHA };   /* the share of a surface and of the picture behind it */
enum { X, Y, Z, RED, GREEN, BLUE, OPACITY, UV, LAYERS = 8, VALUES = UV + 2 * LAYERS };

typedef struct {
    const uint8_t *texels;
    int32_t w, h, wrap_s, wrap_t, colour, alpha;
    float part;
} Layer;
typedef struct {
    float *picture, *depth;
    int32_t w, h;
    float focal;
} View;
typedef struct {
    const Layer *layers;
    int32_t count, lit, source, target, side;                 /* side: -1 is only seen from the front, 1 only from the back */
    float least, firm;   /* so opaque a pixel must be to be drawn, and to hide what is behind it */
} Surface;

static int wrapped(int at, int size, int mode)
{
    if (!mode)
        return at < 0 ? 0 : at >= size ? size - 1 : at;
    int period = mode == 2 ? 2 * size : size;
    at %= period;
    if (at < 0)
        at += period;
    return at < size ? at : 2 * size - 1 - at;
}

static int sample(const Layer *l, float u, float v, float *texel)
{
    u = u * l->w - .5f;
    v = v * l->h - .5f;
    if (!(fabsf(u) < 1e9f && fabsf(v) < 1e9f))
        return 0;
    int left = (int)floorf(u), top = (int)floorf(v);
    u -= left;
    v -= top;
    const uint8_t *row0 = l->texels + 4 * l->w * wrapped(top, l->h, l->wrap_t), *row1 = l->texels + 4 * l->w * wrapped(top + 1, l->h, l->wrap_t);
    int a = 4 * wrapped(left, l->w, l->wrap_s), b = 4 * wrapped(left + 1, l->w, l->wrap_s);
    for (int k = 0; k < 4; k++)
        texel[k] = ((row0[a + k] * (1 - u) + row0[b + k] * u) * (1 - v) + (row1[a + k] * (1 - u) + row1[b + k] * u) * v) / 255;
    return 1;
}

static float limited(float value)
{
    return value < 0 ? 0 : value > 1 ? 1 : value;
}

static float laid(int mode, float below, float texel, float alpha, float part)
{
    switch (mode) {
    case REPLACE: return texel;
    case MULTIPLY: return below * texel;
    case ADD: return limited(below + texel);
    case SUBTRACT: return limited(below - texel);
    case MIX: return below + (texel - below) * part;
    case ALPHA_MASK: return below + (texel - below) * alpha;
    case RGB_MASK: return below + (texel - below) * texel;
    default: return below;
    }
}

static float share(int mode, float other, float alpha)
{
    switch (mode) {
    case ONE: return 1;
    case OTHER_COLOUR: return other;
    case NOT_OTHER_COLOUR: return 1 - other;
    case ALPHA: return alpha;
    case NOT_ALPHA: return 1 - alpha;
    default: return 0;
    }
}

static void pixel(const View *view, const Surface *s, int at, float depth, const float *in)
{
    float colour[4] = {s->lit ? 1 : in[RED], s->lit ? 1 : in[GREEN], s->lit ? 1 : in[BLUE], in[OPACITY]}, texel[4];
    for (int i = 0; i < s->count; i++) {
        const Layer *l = s->layers + i;
        if (!sample(l, in[UV + 2 * i], in[UV + 2 * i + 1], texel))
            return;
        for (int k = 0; k < 4; k++)
            colour[k] = laid(k < 3 ? l->colour : l->alpha, colour[k], texel[k], texel[3], l->part);
    }
    if (s->lit)
        for (int k = 0; k < 3; k++)
            colour[k] *= in[RED + k];
    if (colour[3] < s->least)
        return;
    float *out = view->picture + 3 * at;
    for (int k = 0; k < 3; k++) {
        float new = limited(colour[k]), old = out[k];
        out[k] = limited(new * share(s->source, old, colour[3]) + old * share(s->target, new, colour[3]));
    }
    if (colour[3] >= s->firm)
        view->depth[at] = depth;
}

static void triangle(const View *view, const Surface *s, const float *const corner[3])
{
    const int values = UV + 2 * s->count;
    float x[3], y[3], p[3][VALUES];
    for (int i = 0; i < 3; i++) {
        float near = 1 / corner[i][Z];
        x[i] = view->w * .5f + view->focal * corner[i][X] * near;
        y[i] = view->h * .5f - view->focal * corner[i][Y] * near;
        p[i][Z] = near;
        for (int k = RED; k < values; k++)
            p[i][k] = corner[i][k] * near;
    }
    float area = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]);
    if (!isfinite(area) || fabsf(area) < .0001f || area * s->side < 0)
        return;
    int x0 = (int)fmaxf(0, fminf(x[0], fminf(x[1], x[2]))), x1 = (int)fminf(view->w - 1, fmaxf(x[0], fmaxf(x[1], x[2])));
    int y0 = (int)fmaxf(0, fminf(y[0], fminf(y[1], y[2]))), y1 = (int)fminf(view->h - 1, fmaxf(y[0], fmaxf(y[1], y[2])));
    for (int j = y0; j <= y1; j++)
        for (int i = x0; i <= x1; i++) {
            float dx = i + .5f - x[2], dy = j + .5f - y[2];
            float a = ((y[1] - y[2]) * dx + (x[2] - x[1]) * dy) / area, b = ((y[2] - y[0]) * dx + (x[0] - x[2]) * dy) / area, c = 1 - a - b;
            if (a < -.00001f || b < -.00001f || c < -.00001f)
                continue;
            float depth = a * p[0][Z] + b * p[1][Z] + c * p[2][Z], in[VALUES];
            if (depth <= 0 || depth < view->depth[j * view->w + i])
                continue;
            for (int k = RED; k < values; k++)
                in[k] = (a * p[0][k] + b * p[1][k] + c * p[2][k]) / depth;
            pixel(view, s, j * view->w + i, depth, in);
        }
}

/* Floors and walls may reach behind the camera, so every triangle is cut at a plane just before it. */
void draw(const View *view, const Surface *s, const float *corners, int32_t triangles)
{
    const int values = UV + 2 * s->count;
    const float plane = .35f;
    for (int t = 0; t < triangles; t++, corners += 3 * values) {
        float cut[4][VALUES];
        const float *in[4];
        int count = 0, made = 0;
        for (int i = 0; i < 3; i++) {
            const float *a = corners + i * values, *b = corners + (i + 1) % 3 * values;
            if (a[Z] >= plane)
                in[count++] = a;
            if ((a[Z] >= plane) != (b[Z] >= plane)) {
                float part = (plane - a[Z]) / (b[Z] - a[Z]), *c = cut[made++];
                for (int k = 0; k < values; k++)
                    c[k] = a[k] + (b[k] - a[k]) * part;
                c[Z] = plane;
                in[count++] = c;
            }
        }
        for (int i = 2; i < count; i++)
            triangle(view, s, (const float *const[3]){in[0], in[i - 1], in[i]});
    }
}
